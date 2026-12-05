const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

function openDb(file = process.env.DB_FILE || path.join(__dirname, '..', 'data.sqlite')) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  return db;
}

function seed(db) {
  db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'seed.sql'), 'utf8'));
}

module.exports = { openDb, seed };
