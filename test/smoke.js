// Zero-dependency smoke test: node test/smoke.js
const assert = require('assert');
const { openDb, seed } = require('../src/db');
const { createApp } = require('../src/app');

const db = openDb(':memory:');
seed(db);
const server = createApp(db).listen(0, async () => {
  const base = `http://localhost:${server.address().port}/api/internships`;
  const call = async (path, method = 'GET', body) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, json: r.status === 204 ? null : await r.json() };
  };
  try {
    let r = await call('?limit=2&page=2');
    assert.equal(r.status, 200); assert.equal(r.json.data.length, 2); assert.equal(r.json.meta.total, 4);
    r = await call('?applications_open=false'); assert.equal(r.json.data[0].id, 'INT-004');
    r = await call('/INT-001'); assert.equal(r.json.data.applications_open, true);
    r = await call('/NOPE'); assert.equal(r.status, 404); assert.equal(r.json.error.code, 'NOT_FOUND');
    r = await call('', 'POST', { title: '' }); assert.equal(r.status, 400); assert.ok(r.json.error.details.length >= 3);
    r = await call('', 'POST', { title: 'Backend Internship', domain: 'Node.js', mode: 'remote', duration_weeks: 8 });
    assert.equal(r.status, 201); assert.equal(r.json.data.id, 'INT-005'); assert.equal(r.json.data.mode, 'Remote');
    r = await call('/INT-005', 'PATCH', { duration_weeks: 10 }); assert.equal(r.json.data.duration_weeks, 10);
    r = await call('/INT-005', 'PUT', { title: 'x' }); assert.equal(r.status, 400);
    r = await call('/INT-005/applications', 'POST', { applicant_name: 'A', applicant_email: 'a@b.co' }); assert.equal(r.status, 201);
    r = await call('/INT-005/applications', 'POST', { applicant_name: 'A', applicant_email: 'a@b.co' }); assert.equal(r.status, 409);
    r = await call('/INT-004/applications', 'POST', { applicant_name: 'A', applicant_email: 'a@b.co' }); assert.equal(r.status, 409);
    r = await call('/INT-005', 'DELETE'); assert.equal(r.status, 204);
    r = await call('/INT-005'); assert.equal(r.status, 404);
    r = await call('?page=0'); assert.equal(r.status, 400);
    console.log('All smoke tests passed');
  } catch (e) { console.error('FAILED:', e.message); process.exitCode = 1; }
  server.close();
});
