// "Игра в классе": a Kahoot-style live quiz. The teacher's big screen hosts a room with a PIN,
// children join from tablets with their code, everybody sees the same question at the same time.
// Rooms live in memory: a restart ends running games, the answers are already in the events table.

import { normalize } from './lessons.js';

const MODE = 'игра в классе';
const rooms = new Map();

const shuffle = n => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clean = (s, max) => String(s ?? '').trim().slice(0, max);

function newPin() {
  let pin;
  do pin = String(Math.floor(100000 + Math.random() * 900000)); while (rooms.has(pin));
  return pin;
}

export function registerLive(app, teacher, addEvent) {
  setInterval(() => { for (const [pin, r] of rooms) if (Date.now() - r.created > 6 * 3600000) rooms.delete(pin); }, 600000);

  const item = r => r.lesson.quiz[r.q];
  const options = r => r.order[r.q].map(i => item(r).o[i]);
  const correctShown = r => r.order[r.q].indexOf(0);
  const players = r => [...r.players.values()];

  function hostView(r) {
    const v = { pin: r.pin, state: r.state, q: r.q, total: r.lesson.quiz.length, title: r.lesson.title, icon: r.lesson.icon, model: r.lesson.model,
      timer: r.timer, ranking: r.ranking, now: Date.now(), qStart: r.qStart,
      players: players(r).map(p => ({ code: p.code, score: p.score, stars: p.stars, answered: !!p.answers[r.q] })),
      classStars: players(r).reduce((s, p) => s + p.stars, 0) };
    if (r.q >= 0 && r.q < v.total) {
      v.question = { q: item(r).q, o: options(r), h: item(r).h };
      v.answered = players(r).filter(p => p.answers[r.q]).length;
      if (r.state !== 'question') {
        v.correct = correctShown(r); v.look = item(r).look;
        v.dist = v.question.o.map((_, i) => players(r).filter(p => p.answers[r.q] && p.answers[r.q].shown === i).length);
      }
    }
    return v;
  }

  function playerView(r, code) {
    const p = r.players.get(code);
    const v = { state: r.state, q: r.q, total: r.lesson.quiz.length, title: r.lesson.title, icon: r.lesson.icon, timer: r.timer, now: Date.now(), qStart: r.qStart,
      score: p ? p.score : 0, stars: p ? p.stars : 0, ranking: r.ranking, classStars: players(r).reduce((s, x) => s + x.stars, 0) };
    if (r.q >= 0 && r.q < v.total) {
      v.question = { q: item(r).q, o: options(r) };
      const a = p && p.answers[r.q];
      v.answered = a ? a.shown : null;
      if (r.state === 'reveal' || r.state === 'end') v.result = { correct: !!(a && a.correct), gained: a ? a.gained : 0, right: item(r).o[0], hint: item(r).h, none: !a };
    }
    if (r.ranking && p) v.rank = players(r).sort((a, b) => b.score - a.score).findIndex(x => x.code === code) + 1;
    return v;
  }

  function push(r) {
    const send = (res, data) => res.write(`event: state\ndata: ${JSON.stringify(data)}\n\n`);
    for (const res of r.hosts) send(res, hostView(r));
    for (const [code, set] of r.subs) for (const res of set) send(res, playerView(r, code));
  }

  const log = (r, code, event, detail) => addEvent({ student: code, topic: r.lesson.title, event, detail, mode: MODE });

  async function reveal(r) {
    if (r.state !== 'question') return;
    clearTimeout(r.timeout);
    r.state = 'reveal';
    for (const p of players(r)) if (!p.answers[r.q]) await log(r, p.code, 'нет ответа', `вопрос ${r.q + 1}`);
    push(r);
  }

  async function next(r) {
    if (r.state === 'question') return reveal(r);
    if (r.state === 'end') return;
    if (r.q + 1 >= r.lesson.quiz.length) {
      r.state = 'end';
      for (const p of players(r)) await log(r, p.code, 'конец проверки', `звёзд ${p.stars} из ${r.lesson.quiz.length}`);
      return push(r);
    }
    r.q++;
    r.order[r.q] = shuffle(item(r).o.length);
    r.state = 'question';
    r.qStart = Date.now();
    if (r.timer) r.timeout = setTimeout(() => reveal(r), r.timer * 1000 + 500);
    for (const p of players(r)) await log(r, p.code, 'вопрос', `${r.q + 1}. ${item(r).q}`);
    push(r);
  }

  const room = (req, res) => {
    const r = rooms.get(String(req.params.pin));
    if (!r) res.status(404).json({ error: 'Игра с таким PIN не найдена' });
    return r;
  };

  app.post('/api/teacher/live', teacher, (req, res) => {
    const lesson = normalize(req.body.lesson || {});
    if (!lesson.quiz.length) return res.status(400).json({ error: 'В уроке нет вопросов' });
    const timer = [0, 20, 30, 60].includes(Number(req.body.timer)) ? Number(req.body.timer) : 0;
    const r = { pin: newPin(), lesson, timer, ranking: !!req.body.ranking, state: 'lobby', q: -1, order: [], qStart: 0,
      players: new Map(), hosts: new Set(), subs: new Map(), created: Date.now(), timeout: null };
    rooms.set(r.pin, r);
    res.json({ pin: r.pin });
  });

  app.post('/api/teacher/live/:pin/next', teacher, async (req, res) => { const r = room(req, res); if (!r) return; await next(r); res.json({ ok: true }); });
  app.post('/api/teacher/live/:pin/end', teacher, async (req, res) => {
    const r = room(req, res); if (!r) return;
    clearTimeout(r.timeout); r.q = r.lesson.quiz.length - 1; r.state = 'reveal'; await next(r); res.json({ ok: true });
  });
  app.get('/api/teacher/live/:pin/stream', teacher, (req, res) => stream(req, res, 'host'));

  app.post('/api/live/:pin/join', async (req, res) => {
    const r = room(req, res); if (!r) return;
    const code = clean(req.body.code, 24);
    if (!code) return res.status(400).json({ error: 'Введите свой код' });
    if (r.state === 'end') return res.status(409).json({ error: 'Эта игра уже закончилась' });
    if (!r.players.has(code)) {
      r.players.set(code, { code, score: 0, stars: 0, answers: [] });
      await log(r, code, 'начало темы', `PIN ${r.pin}`);
    }
    push(r);
    res.json({ ok: true, title: r.lesson.title });
  });

  app.post('/api/live/:pin/answer', async (req, res) => {
    const r = room(req, res); if (!r) return;
    const p = r.players.get(clean(req.body.code, 24)), shown = Number(req.body.choice);
    if (!p) return res.status(403).json({ error: 'Сначала войдите в игру' });
    if (r.state !== 'question' || p.answers[r.q] || !(shown >= 0 && shown < options(r).length)) return res.json({ ok: false });
    const ms = Date.now() - r.qStart, correct = r.order[r.q][shown] === 0;
    // no timer: every right answer is worth the same, so nobody is pushed to hurry
    const gained = !correct ? 0 : r.timer ? Math.round(500 + 500 * Math.max(0, 1 - ms / (r.timer * 1000))) : 1000;
    p.answers[r.q] = { shown, correct, gained, ms };
    p.score += gained; if (correct) p.stars++;
    await log(r, p.code, correct ? 'верно' : 'ошибка', `вопрос ${r.q + 1}: «${options(r)[shown]}»`);
    push(r);
    // the delayed reveal belongs to this question only: the teacher may already have moved on
    const q = r.q;
    if (players(r).every(x => x.answers[q])) setTimeout(() => { if (r.q === q) reveal(r); }, 1200);
    res.json({ ok: true });
  });

  app.get('/api/live/:pin/stream', (req, res) => stream(req, res, 'player'));

  function stream(req, res, role) {
    const r = room(req, res); if (!r) return;
    const code = clean(req.query.code, 24);
    if (role === 'player' && !r.players.has(code)) return res.status(403).json({ error: 'Сначала войдите в игру' });
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.flushHeaders();
    if (role === 'host') r.hosts.add(res);
    else { if (!r.subs.has(code)) r.subs.set(code, new Set()); r.subs.get(code).add(res); }
    res.write(`event: state\ndata: ${JSON.stringify(role === 'host' ? hostView(r) : playerView(r, code))}\n\n`);
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => { clearInterval(ping); r.hosts.delete(res); r.subs.get(code)?.delete(res); });
  }
}
