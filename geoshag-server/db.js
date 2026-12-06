import pg from 'pg';

// BIGINT (ms timestamps) comes back as a string by default
pg.types.setTypeParser(20, Number);

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS assignments (
     id SERIAL PRIMARY KEY,
     device TEXT NOT NULL,
     student TEXT NOT NULL,
     started_at BIGINT NOT NULL,
     ended_at BIGINT
   )`,
  `CREATE TABLE IF NOT EXISTS beats (
     device TEXT NOT NULL,
     t BIGINT NOT NULL,
     ibi INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS beats_device_t ON beats (device, t)`,
  `CREATE TABLE IF NOT EXISTS events (
     id SERIAL PRIMARY KEY,
     t BIGINT NOT NULL,
     student TEXT NOT NULL,
     topic TEXT,
     event TEXT NOT NULL,
     detail TEXT,
     mode TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS events_student_t ON events (student, t)`,
  `CREATE TABLE IF NOT EXISTS lessons (
     id SERIAL PRIMARY KEY,
     data TEXT NOT NULL,
     created_at BIGINT NOT NULL
   )`
];

export async function openDb() {
  let pool;
  if (process.env.DATABASE_URL) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSL === '1' ? { rejectUnauthorized: false } : false
    });
    console.log('База данных: PostgreSQL');
  } else {
    const { newDb } = await import('pg-mem');
    const { Pool } = newDb().adapters.createPg();
    pool = new Pool();
    console.warn('База данных: временная, в памяти (DATABASE_URL не задан). Данные пропадут после перезапуска.');
  }
  for (const sql of SCHEMA) await pool.query(sql);
  return pool;
}
