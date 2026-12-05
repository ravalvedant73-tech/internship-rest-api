const { openDb, seed } = require('./db');
const { createApp } = require('./app');

const db = openDb();
// Auto-seed only when the table is empty (first run)
if (db.prepare('SELECT COUNT(*) AS n FROM internships').get().n === 0) seed(db);

const PORT = process.env.PORT || 3000;
createApp(db).listen(PORT, () => console.log(`Internship API running on http://localhost:${PORT}`));
