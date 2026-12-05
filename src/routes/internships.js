const express = require('express');
const { ApiError } = require('../errors');
const { validateInternship, validateApplication } = require('../validate');

const SORTABLE = ['id', 'title', 'domain', 'mode', 'duration_weeks'];

// DB row -> API shape (SQLite 0/1 -> boolean)
const toApi = (r) => ({ ...r, applications_open: Boolean(r.applications_open) });

function parseIntParam(raw, name, { min, max, fallback }) {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max)
    throw new ApiError(400, 'VALIDATION_ERROR', `Invalid query parameter`, [
      { field: name, message: `${name} must be an integer between ${min} and ${max}` },
    ]);
  return n;
}

module.exports = function internshipsRouter(db) {
  const router = express.Router();

  const getOr404 = (id) => {
    const row = db.prepare('SELECT * FROM internships WHERE id = ?').get(id);
    if (!row) throw new ApiError(404, 'NOT_FOUND', `Internship ${id} not found`);
    return row;
  };

  // LIST  GET /api/internships?page=1&limit=10&domain=&mode=&applications_open=&q=&sort=title&order=asc
  router.get('/', (req, res) => {
    const page = parseIntParam(req.query.page, 'page', { min: 1, max: 1e6, fallback: 1 });
    const limit = parseIntParam(req.query.limit, 'limit', { min: 1, max: 100, fallback: 10 });

    const where = [];
    const params = [];
    if (req.query.domain) { where.push('LOWER(domain) = LOWER(?)'); params.push(String(req.query.domain)); }
    if (req.query.mode) { where.push('LOWER(mode) = LOWER(?)'); params.push(String(req.query.mode)); }
    if (req.query.applications_open !== undefined) {
      if (!['true', 'false'].includes(req.query.applications_open))
        throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid query parameter', [
          { field: 'applications_open', message: 'applications_open must be true or false' },
        ]);
      where.push('applications_open = ?');
      params.push(req.query.applications_open === 'true' ? 1 : 0);
    }
    if (req.query.q) { where.push('LOWER(title) LIKE ?'); params.push(`%${String(req.query.q).toLowerCase()}%`); }

    const sort = req.query.sort || 'id';
    if (!SORTABLE.includes(sort))
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid query parameter', [
        { field: 'sort', message: `sort must be one of: ${SORTABLE.join(', ')}` },
      ]);
    const order = String(req.query.order || 'asc').toLowerCase();
    if (!['asc', 'desc'].includes(order))
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid query parameter', [{ field: 'order', message: 'order must be asc or desc' }]);

    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS n FROM internships ${clause}`).get(...params).n;
    const rows = db
      .prepare(`SELECT * FROM internships ${clause} ORDER BY ${sort} ${order.toUpperCase()} LIMIT ? OFFSET ?`)
      .all(...params, limit, (page - 1) * limit);

    res.json({
      success: true,
      data: rows.map(toApi),
      meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
    });
  });

  // DETAIL
  router.get('/:id', (req, res) => {
    res.json({ success: true, data: toApi(getOr404(req.params.id)) });
  });

  // CREATE
  router.post('/', (req, res) => {
    const { errors, value } = validateInternship(req.body, { full: true });
    if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', errors);

    // Optional client-supplied id, otherwise INT-### auto-generated
    let id = req.body.id;
    if (id !== undefined) {
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{3,30}$/.test(id))
        throw new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', [
          { field: 'id', message: 'id must be 3-30 chars: letters, digits, _ or -' },
        ]);
    } else {
      const last = db.prepare("SELECT id FROM internships WHERE id GLOB 'INT-[0-9]*' ORDER BY CAST(SUBSTR(id, 5) AS INTEGER) DESC LIMIT 1").get();
      const next = last ? parseInt(last.id.slice(4), 10) + 1 : 1;
      id = `INT-${String(next).padStart(3, '0')}`;
    }
    if (db.prepare('SELECT 1 FROM internships WHERE id = ?').get(id))
      throw new ApiError(409, 'CONFLICT', `Internship ${id} already exists`);

    db.prepare(
      'INSERT INTO internships (id, title, domain, mode, duration_weeks, applications_open) VALUES (@id, @title, @domain, @mode, @duration_weeks, @applications_open)'
    ).run({ id, ...value });

    res.status(201).location(`/api/internships/${id}`).json({ success: true, data: toApi(getOr404(id)) });
  });

  const update = (full) => (req, res) => {
    getOr404(req.params.id);
    const { errors, value } = validateInternship(req.body, { full });
    if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', errors);
    const cols = Object.keys(value);
    db.prepare(`UPDATE internships SET ${cols.map((c) => `${c} = @${c}`).join(', ')} WHERE id = @id`).run({ ...value, id: req.params.id });
    res.json({ success: true, data: toApi(getOr404(req.params.id)) });
  };
  router.put('/:id', update(true));    // full replace
  router.patch('/:id', update(false)); // partial update

  // DELETE
  router.delete('/:id', (req, res) => {
    getOr404(req.params.id);
    db.prepare('DELETE FROM internships WHERE id = ?').run(req.params.id);
    res.status(204).end();
  });

  // BONUS: applications sub-resource (uses the applications table from the supplied schema)
  router.get('/:id/applications', (req, res) => {
    getOr404(req.params.id);
    const rows = db.prepare('SELECT * FROM applications WHERE internship_id = ? ORDER BY id').all(req.params.id);
    res.json({ success: true, data: rows, meta: { total: rows.length } });
  });

  router.post('/:id/applications', (req, res) => {
    const internship = getOr404(req.params.id);
    if (!internship.applications_open)
      throw new ApiError(409, 'APPLICATIONS_CLOSED', `Applications are closed for ${internship.id}`);
    const { errors, value } = validateApplication(req.body);
    if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', errors);
    try {
      const info = db
        .prepare('INSERT INTO applications (internship_id, applicant_name, applicant_email) VALUES (?, ?, ?)')
        .run(internship.id, value.applicant_name, value.applicant_email);
      res.status(201).json({ success: true, data: db.prepare('SELECT * FROM applications WHERE id = ?').get(info.lastInsertRowid) });
    } catch (e) {
      if (/constraint/i.test(String(e.message)))
        throw new ApiError(409, 'CONFLICT', 'This email has already applied to this internship');
      throw e;
    }
  });

  return router;
};
