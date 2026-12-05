const MODES = ['Remote', 'Hybrid', 'Onsite'];

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * Validate an internship payload.
 * full=true  -> POST/PUT: every field required (applications_open optional, defaults to true)
 * full=false -> PATCH: only validate the fields that are present
 * Returns { errors: [{field, message}], value: cleanObject }
 */
function validateInternship(body, { full }) {
  const errors = [];
  const value = {};
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  if (!b) return { errors: [{ field: 'body', message: 'Request body must be a JSON object' }], value };

  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);

  if (full || has('title')) {
    if (!isStr(b.title)) errors.push({ field: 'title', message: 'title is required and must be a non-empty string' });
    else if (b.title.trim().length > 120) errors.push({ field: 'title', message: 'title must be at most 120 characters' });
    else value.title = b.title.trim();
  }
  if (full || has('domain')) {
    if (!isStr(b.domain)) errors.push({ field: 'domain', message: 'domain is required and must be a non-empty string' });
    else if (b.domain.trim().length > 80) errors.push({ field: 'domain', message: 'domain must be at most 80 characters' });
    else value.domain = b.domain.trim();
  }
  if (full || has('mode')) {
    if (!isStr(b.mode) || !MODES.map((m) => m.toLowerCase()).includes(b.mode.trim().toLowerCase()))
      errors.push({ field: 'mode', message: `mode must be one of: ${MODES.join(', ')}` });
    else value.mode = MODES.find((m) => m.toLowerCase() === b.mode.trim().toLowerCase());
  }
  if (full || has('duration_weeks')) {
    if (!Number.isInteger(b.duration_weeks) || b.duration_weeks < 1 || b.duration_weeks > 52)
      errors.push({ field: 'duration_weeks', message: 'duration_weeks must be an integer between 1 and 52' });
    else value.duration_weeks = b.duration_weeks;
  }
  if (has('applications_open')) {
    if (typeof b.applications_open !== 'boolean')
      errors.push({ field: 'applications_open', message: 'applications_open must be true or false' });
    else value.applications_open = b.applications_open ? 1 : 0;
  } else if (full) {
    value.applications_open = 1;
  }

  if (!full && Object.keys(value).length === 0 && errors.length === 0)
    errors.push({ field: 'body', message: 'Provide at least one field to update' });

  return { errors, value };
}

function validateApplication(body) {
  const errors = [];
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  if (!isStr(b.applicant_name)) errors.push({ field: 'applicant_name', message: 'applicant_name is required' });
  if (!isStr(b.applicant_email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.applicant_email.trim()))
    errors.push({ field: 'applicant_email', message: 'applicant_email must be a valid email address' });
  return {
    errors,
    value: errors.length ? {} : { applicant_name: b.applicant_name.trim(), applicant_email: b.applicant_email.trim().toLowerCase() },
  };
}

module.exports = { validateInternship, validateApplication, MODES };
