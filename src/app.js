const express = require('express');
const { ApiError } = require('./errors');
const internshipsRouter = require('./routes/internships');

function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (req, res) =>
    res.json({ success: true, data: { name: 'Internship API', docs: 'See README.md', health: '/health', internships: '/api/internships' } })
  );
  app.get('/health', (req, res) => res.json({ success: true, data: { status: 'ok' } }));

  app.use('/api/internships', internshipsRouter(db));

  // 404
  app.use((req, res, next) => next(new ApiError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`)));

  // Central error handler -> consistent error shape
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') err = new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON');
    if (err.type === 'entity.too.large') err = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body too large');
    if (!(err instanceof ApiError)) {
      console.error(err);
      err = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on the server');
    }
    res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
    });
  });

  return app;
}

module.exports = { createApp };
