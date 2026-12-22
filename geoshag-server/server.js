import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { ask, aiEnabled, KID_RULES, TEACHER_RULES } from './ai.js';
import { generateLesson, normalize } from './lessons.js';
import { registerLive } from './live.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DEVICE_KEY = process.env.DEVICE_KEY || 'dev-device-key';
const TEACHER_KEY = process.env.TEACHER_KEY || 'teacher';
if (!process.env.DEVICE_KEY || !process.env.TEACHER_KEY) {
  console.warn('Внимание: DEVICE_KEY / TEACHER_KEY не заданы — используются учебные значения. На сервере обязательно задайте свои.');
}

const db = await openDb();
const app = express();
app.use('/api/teacher/lessons/generate', express.json({ limit: '15mb' })); // lesson plan files come as base64
app.use(express.json({ limit: '200kb' }));
app.use('/models', express.static(path.join(here, 'public/models'), { maxAge: '1h' }));
app.use(express.static(path.join(here, 'public')));
app.use('/vendor/three', express.static(path.join(here, 'node_modules/three'), { maxAge: '30d' })); // 3D works without outside CDNs

/* ---------- live state ---------- */
const live = new Map();           // device -> { ibis: [], t, bpm, contact, battery, seen }
const clients = new Set();        // teacher SSE streams

function broadcast(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}

const clean = (s, max = 120) => String(s ?? '').trim().slice(0, max);
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

// Every lesson event (game, live quiz, teacher marks) goes through here
async function addEvent({ t = Date.now(), student, topic = '', event, detail = '', mode = '' }) {
  const row = { t, student, topic, event, detail, mode };
  await db.query('INSERT INTO events (t, student, topic, event, detail, mode) VALUES ($1, $2, $3, $4, $5, $6)',
    [row.t, row.student, row.topic, row.event, row.detail, row.mode]);
  broadcast('event', row);
  return row;
}

async function activeAssignments() {
  const { rows } = await db.query('SELECT device, student, started_at FROM assignments WHERE ended_at IS NULL ORDER BY device');
  return rows;
}

/* ---------- bracelets ---------- */
// Body: { device, now, beats: [{ t, ibi }], contact, battery }
// t and now are the bracelet's own clock (millis since boot is fine): the server shifts them onto its clock.
app.post('/api/hr', async (req, res) => {
  if (req.get('x-device-key') !== DEVICE_KEY) return res.status(401).json({ error: 'bad device key' });
  const device = clean(req.body.device, 16);
  const beats = Array.isArray(req.body.beats) ? req.body.beats.slice(0, 200) : [];
  const deviceNow = Number(req.body.now);
  if (!device || !Number.isFinite(deviceNow)) return res.status(400).json({ error: 'device and now are required' });

  const offset = Date.now() - deviceNow;
  const good = beats
    .map(b => ({ t: Math.round(Number(b.t) + offset), ibi: Math.round(Number(b.ibi)) }))
    .filter(b => Number.isFinite(b.t) && b.ibi >= 300 && b.ibi <= 2000);

  if (good.length) {
    const params = [], values = good.map((b, i) => { params.push(device, b.t, b.ibi); return `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`; });
    await db.query(`INSERT INTO beats (device, t, ibi) VALUES ${values.join(', ')}`, params);
  }

  const st = live.get(device) || { ibis: [] };
  st.ibis = [...st.ibis, ...good.map(b => b.ibi)].slice(-8);
  st.bpm = st.ibis.length ? Math.round(60000 / median(st.ibis)) : null;
  st.t = good.length ? good[good.length - 1].t : st.t;
  st.contact = req.body.contact !== false;
  st.battery = Number.isFinite(Number(req.body.battery)) ? Number(req.body.battery) : null;
  st.seen = Date.now();
  live.set(device, st);
  broadcast('hr', { device, bpm: st.bpm, t: st.t, contact: st.contact, battery: st.battery, beats: good.length });
  res.json({ ok: true, stored: good.length });
});

/* ---------- lesson events from the game ---------- */
app.post('/api/events', async (req, res) => {
  const student = clean(req.body.student, 24);
  const event = clean(req.body.event, 60);
  if (!student || !event) return res.status(400).json({ error: 'student and event are required' });
  // age = how long the event waited in the game's offline outbox; the server clock stays the only clock
  const age = Math.min(Math.max(Number(req.body.age) || 0, 0), 3600000);
  const row = await addEvent({ t: Date.now() - age, student, topic: clean(req.body.topic), event, detail: clean(req.body.detail, 200), mode: clean(req.body.mode, 20) });
  res.json({ ok: true, t: row.t });
});

/* ---------- AI helper for the game ---------- */
const aiHits = new Map();
function aiAllowed(ip) {
  const now = Date.now(), list = (aiHits.get(ip) || []).filter(t => now - t < 60000);
  if (list.length >= 30) return false;
  list.push(now); aiHits.set(ip, list); return true;
}
app.get('/api/ai/status', (req, res) => res.json({ enabled: aiEnabled() }));
app.post('/api/ai', async (req, res) => {
  if (!aiAllowed(req.ip)) return res.status(429).json({ error: 'rate_limited' });
  const prompt = clean(req.body.prompt, 4000);
  if (!prompt) return res.status(400).json({ error: 'prompt is required' });
  const out = await ask(KID_RULES, prompt);
  res.status(out.error ? (out.error === 'no_key' ? 503 : 502) : 200).json(out);
});

/* ---------- the child's own pulse for the 3D heart: only while the teacher allows it, only the current number ---------- */
let sharePulse = false;
app.get('/api/pulse', async (req, res) => {
  if (!sharePulse) return res.json({ off: true });
  const student = clean(req.query.student, 24), a = student && (await activeAssignments()).find(x => x.student === student), s = a && live.get(a.device);
  res.json({ bpm: s && s.contact && Date.now() - s.seen < 10000 ? s.bpm : null });
});

/* ---------- teacher ---------- */
function teacher(req, res, next) {
  if ((req.get('x-teacher-key') || req.query.key) !== TEACHER_KEY) return res.status(401).json({ error: 'bad teacher key' });
  next();
}

app.get('/api/teacher/live', teacher, async (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  clients.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { clearInterval(ping); clients.delete(res); });
});

app.get('/api/teacher/state', teacher, async (req, res) => {
  const assignments = await activeAssignments();
  const devices = [...live.entries()].map(([device, s]) => ({ device, bpm: s.bpm, t: s.t, contact: s.contact, battery: s.battery, seen: s.seen }));
  const { rows: events } = await db.query('SELECT t, student, topic, event, detail, mode FROM events ORDER BY t DESC LIMIT 100');
  res.json({ now: Date.now(), assignments, devices, events, ai: aiEnabled(), sharePulse });
});

app.post('/api/teacher/share-pulse', teacher, (req, res) => { sharePulse = !!req.body.on; res.json({ ok: true, sharePulse }); });

app.post('/api/teacher/assign', teacher, async (req, res) => {
  const device = clean(req.body.device, 16), student = clean(req.body.student, 24), now = Date.now();
  if (!device || !student) return res.status(400).json({ error: 'device and student are required' });
  await db.query('UPDATE assignments SET ended_at = $1 WHERE ended_at IS NULL AND (device = $2 OR student = $3)', [now, device, student]);
  await db.query('INSERT INTO assignments (device, student, started_at) VALUES ($1, $2, $3)', [device, student, now]);
  broadcast('assign', { assignments: await activeAssignments() });
  res.json({ ok: true });
});

app.post('/api/teacher/unassign', teacher, async (req, res) => {
  await db.query('UPDATE assignments SET ended_at = $1 WHERE ended_at IS NULL AND device = $2', [Date.now(), clean(req.body.device, 16)]);
  broadcast('assign', { assignments: await activeAssignments() });
  res.json({ ok: true });
});

// Marks the same event (e.g. the start and end of the rest measurement) for every assigned student
app.post('/api/teacher/mark', teacher, async (req, res) => {
  const event = clean(req.body.event, 60), t = Date.now();
  if (!event) return res.status(400).json({ error: 'event is required' });
  for (const a of await activeAssignments()) await addEvent({ t, student: a.student, event, detail: 'отметка учителя' });
  res.json({ ok: true });
});

/* ---------- lessons made by the teacher ---------- */
app.get('/api/lessons', async (req, res) => {
  const { rows } = await db.query('SELECT id, data FROM lessons ORDER BY id DESC');
  res.json(rows.map(r => ({ id: `custom-${r.id}`, dbId: r.id, ...JSON.parse(r.data) })));
});

app.post('/api/teacher/lessons/generate', teacher, async (req, res) => {
  const prompt = clean(req.body.prompt, 2000), file = req.body.file;
  if (!prompt && !(file && file.data)) return res.status(400).json({ error: 'Напишите тему урока или загрузите план' });
  const out = await generateLesson(prompt, file);
  res.status(out.error ? (out.error === 'no_key' ? 503 : out.error === 'bad_file' ? 400 : 502) : 200).json(out);
});

app.post('/api/teacher/lessons', teacher, async (req, res) => {
  const lesson = normalize(req.body.lesson || {});
  if (!lesson.cards.length || !lesson.quiz.length) return res.status(400).json({ error: 'В уроке должны быть карточки и вопросы' });
  const { rows } = await db.query('INSERT INTO lessons (data, created_at) VALUES ($1, $2) RETURNING id', [JSON.stringify(lesson), Date.now()]);
  res.json({ ok: true, id: rows[0].id });
});

app.delete('/api/teacher/lessons/:id', teacher, async (req, res) => {
  await db.query('DELETE FROM lessons WHERE id = $1', [Number(req.params.id)]);
  res.json({ ok: true });
});

registerLive(app, teacher, addEvent);

app.get('/api/teacher/students', teacher, async (req, res) => {
  const { rows } = await db.query('SELECT DISTINCT student FROM assignments UNION SELECT DISTINCT student FROM events');
  res.json(rows.map(r => r.student).sort());
});

// Raw beats and events of one student in a time range; the page does the maths
async function studentData(student, from, to) {
  const { rows: asg } = await db.query(
    'SELECT device, started_at, ended_at FROM assignments WHERE student = $1 AND started_at <= $2 AND (ended_at IS NULL OR ended_at >= $3)',
    [student, to, from]);
  let beats = [];
  for (const a of asg) {
    const lo = Math.max(from, a.started_at), hi = Math.min(to, a.ended_at ?? Date.now());
    const { rows } = await db.query('SELECT t, ibi FROM beats WHERE device = $1 AND t >= $2 AND t <= $3 ORDER BY t', [a.device, lo, hi]);
    beats = beats.concat(rows);
  }
  beats.sort((x, y) => x.t - y.t);
  const { rows: events } = await db.query(
    'SELECT t, topic, event, detail, mode FROM events WHERE student = $1 AND t >= $2 AND t <= $3 ORDER BY t', [student, from, to]);
  return { student, devices: asg.map(a => a.device), beats, events };
}

app.get('/api/teacher/analysis', teacher, async (req, res) => {
  const from = Number(req.query.from) || 0, to = Number(req.query.to) || Date.now();
  const students = req.query.student ? [clean(req.query.student, 24)]
    : (await db.query('SELECT DISTINCT student FROM events WHERE t >= $1 AND t <= $2', [from, to])).rows.map(r => r.student);
  const out = [];
  for (const s of students) out.push(await studentData(s, from, to));
  res.json(out);
});

// Full backup as CSV (the free database is deleted after 30 days, so download it regularly)
const csvCell = v => /[",\n;]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
app.get('/api/teacher/export.csv', teacher, async (req, res) => {
  const what = req.query.what === 'beats' ? 'beats' : req.query.what === 'assignments' ? 'assignments' : 'events';
  const sql = {
    events: 'SELECT t, student, topic, event, detail, mode FROM events ORDER BY t',
    beats: 'SELECT b.device, b.t, b.ibi FROM beats b ORDER BY b.device, b.t',
    assignments: 'SELECT device, student, started_at, ended_at FROM assignments ORDER BY started_at'
  }[what];
  const { rows } = await db.query(sql);
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const iso = t => t ? new Date(Number(t)).toISOString() : '';
  const lines = [[...cols, ...cols.filter(c => ['t', 'started_at', 'ended_at'].includes(c)).map(c => `${c}_iso`)].join(',')];
  for (const r of rows) lines.push([...cols.map(c => csvCell(r[c])), ...cols.filter(c => ['t', 'started_at', 'ended_at'].includes(c)).map(c => iso(r[c]))].join(','));
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="bioshag-${what}.csv"` });
  res.send('﻿' + lines.join('\n'));
});

app.post('/api/teacher/ai-summary', teacher, async (req, res) => {
  const facts = clean(JSON.stringify(req.body.facts ?? {}), 6000);
  const out = await ask(TEACHER_RULES, `Данные урока (JSON):\n${facts}\n\nКоротко опиши, что видно: когда пульс рос, на какие события ребёнок реагировал сильнее, и что можно попробовать учителю.`);
  res.status(out.error ? (out.error === 'no_key' ? 503 : 502) : 200).json(out);
});

app.listen(PORT, () => {
  console.log(`БиоШаг: http://localhost:${PORT}  ·  панель учителя: http://localhost:${PORT}/teacher.html`);
  console.log(`ИИ: ${aiEnabled() ? 'включён' : 'выключен (нет ANTHROPIC_API_KEY) — игра покажет готовые объяснения'}`);
});
