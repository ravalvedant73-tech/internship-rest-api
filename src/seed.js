const { openDb, seed } = require('./db');
const db = openDb();
seed(db);
console.log('Seeded internships:', db.prepare('SELECT COUNT(*) AS n FROM internships').get().n);
