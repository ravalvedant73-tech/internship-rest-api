# Internship REST API

**EdVyro · Full Stack Development · Task 2 – REST API and Persistent Data**

A Node.js + Express REST API for internship records, persisted in **SQLite** (Node's built-in `node:sqlite`, no native packages to install), with input validation, pagination, filtering, sorting and consistent error responses.

## Quick start

Requires **Node.js 22.13 or newer**.

```bash
npm install
npm start          # http://localhost:3000  (auto-creates data.sqlite and seeds 4 records on first run)
npm test           # smoke tests (in-memory DB, no server needed)
```

Optional: `npm run seed` re-inserts the seed records (safe to run repeatedly), `PORT=4000 npm start` changes the port.

## Data model

Based on the supplied `internship-board-sample.sql` (see `db/schema.sql`, `db/seed.sql`).

| Field | Type | Rules |
|---|---|---|
| `id` | string | Primary key, auto-generated as `INT-005`, `INT-006`... (or supplied on create) |
| `title` | string | required, 1–120 chars |
| `domain` | string | required, 1–80 chars |
| `mode` | string | required: `Remote`, `Hybrid`, `Onsite` (case-insensitive input) |
| `duration_weeks` | integer | required, 1–52 |
| `applications_open` | boolean | optional, default `true` (stored as 0/1 in SQLite) |

Bonus: `applications` table (`/api/internships/:id/applications`) from the supplied schema.

## Response format

Success:
```json
{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 10, "total": 4, "total_pages": 1 } }
```
(`meta` only on list endpoints.)

Error:
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed",
  "details": [ { "field": "mode", "message": "mode must be one of: Remote, Hybrid, Onsite" } ] } }
```

## Endpoints

| Method | Path | Description | Success | Errors |
|---|---|---|---|---|
| GET | `/health` | Health check | 200 | |
| GET | `/api/internships` | List (pagination, filter, sort) | 200 | 400 |
| GET | `/api/internships/:id` | Detail | 200 | 404 |
| POST | `/api/internships` | Create | 201 + `Location` header | 400, 409 |
| PUT | `/api/internships/:id` | Full replace | 200 | 400, 404 |
| PATCH | `/api/internships/:id` | Partial update | 200 | 400, 404 |
| DELETE | `/api/internships/:id` | Delete | 204 | 404 |
| GET | `/api/internships/:id/applications` | List applications | 200 | 404 |
| POST | `/api/internships/:id/applications` | Apply | 201 | 400, 404, 409 |

**List query params:** `page` (default 1), `limit` (default 10, max 100), `domain`, `mode`, `applications_open=true|false`, `q` (title search), `sort` (`id|title|domain|mode|duration_weeks`), `order` (`asc|desc`).

**Status codes used:** 200, 201, 204, 400 (validation / bad JSON / bad query), 404 (unknown id or route), 409 (duplicate id, duplicate application, applications closed), 413, 500.

## curl examples

> On Windows use **Git Bash**, or in PowerShell call `curl.exe` (not `curl`) and escape quotes, or just import `api-requests.http` in VS Code (REST Client extension).

```bash
# List (page 1, 2 per page)
curl "http://localhost:3000/api/internships?page=1&limit=2"

# Filter + sort
curl "http://localhost:3000/api/internships?mode=Remote&applications_open=true&sort=duration_weeks&order=desc"

# Detail
curl http://localhost:3000/api/internships/INT-001

# Create
curl -X POST http://localhost:3000/api/internships \
  -H "Content-Type: application/json" \
  -d '{"title":"Backend API Internship","domain":"Node.js","mode":"Remote","duration_weeks":8}'

# Partial update
curl -X PATCH http://localhost:3000/api/internships/INT-005 \
  -H "Content-Type: application/json" -d '{"duration_weeks":10,"applications_open":false}'

# Full replace
curl -X PUT http://localhost:3000/api/internships/INT-005 \
  -H "Content-Type: application/json" \
  -d '{"title":"Backend API Internship","domain":"Node.js","mode":"Hybrid","duration_weeks":12,"applications_open":true}'

# Delete
curl -i -X DELETE http://localhost:3000/api/internships/INT-005

# Validation error (400)
curl -X POST http://localhost:3000/api/internships -H "Content-Type: application/json" -d '{"title":""}'

# Not found (404)
curl http://localhost:3000/api/internships/INT-999

# Apply to an internship
curl -X POST http://localhost:3000/api/internships/INT-001/applications \
  -H "Content-Type: application/json" -d '{"applicant_name":"Vedant Raval","applicant_email":"vedant@example.com"}'
```

## Project structure

```
db/schema.sql, db/seed.sql   schema + seed data
src/server.js                entry point
src/app.js                   Express app, 404 + central error handler
src/routes/internships.js    all endpoints
src/validate.js              input validation
src/db.js                    SQLite connection helper
test/smoke.js                automated checks
```

## Design notes

- **Persistence:** SQLite file `data.sqlite` – data survives server restarts.
- **SQL injection safe:** all queries use prepared statements; sort column is whitelisted.
- **Validation:** strict types (e.g. `duration_weeks` must be an integer, `applications_open` a boolean); all errors returned together in `details`.
- **PUT vs PATCH:** PUT requires all fields, PATCH validates only provided fields.
