// Shared pieces of БиоШаг: the game, the class game screens and the teacher panel.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const store = {
  get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

// Темы с 3D-моделью показываются картинкой модели, остальные — рисованной иконкой
const MODEL_ICONS = ['tulip', 'lungs', 'heart', 'eye', 'cell'];
const line = d => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  book: line('<path d="M24 12c-5-4-12-4-18-2v28c6-2 13-2 18 2 5-4 12-4 18-2V10c-6-2-13-2-18 2z"/><path d="M24 12v28"/>'),
  leaf: line('<path d="M9 39C7 20 18 8 40 8c1 22-10 33-27 31"/><path d="M9 43c4-12 11-19 20-24"/>'),
  paw: line('<path d="M24 24c-6 0-11 6-11 11 0 4 4 5 7 4 3-1 5-1 8 0 3 1 7 0 7-4 0-5-5-11-11-11z"/><ellipse cx="11" cy="21" rx="3.5" ry="5"/><ellipse cx="19" cy="12" rx="3.5" ry="5"/><ellipse cx="29" cy="12" rx="3.5" ry="5"/><ellipse cx="37" cy="21" rx="3.5" ry="5"/>'),
  bug: line('<ellipse cx="24" cy="28" rx="10" ry="13"/><path d="M24 15v26M17 12a7 7 0 0 1 14 0M14 24H6M14 31H7l-2 5M34 24h8M34 31h7l2 5M18 8l-4-4M30 8l4-4"/>'),
  dna: line('<path d="M15 4c0 14 18 16 18 40M33 4c0 14-18 16-18 40"/><path d="M17 10h14M17 38h14M20 17h8M20 31h8"/>'),
  ...Object.fromEntries(MODEL_ICONS.map(k => [k, `<img src="/bio/poster/${k}.webp" alt="" width="96" height="96">`]))
};
const SHAPES = [
  '<svg viewBox="0 0 24 24"><path d="M12 3l9 17H3z" fill="#17171F"/></svg>',
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#17171F"/></svg>',
  '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2" fill="#17171F"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M12 2l10 10-10 10L2 12z" fill="#17171F"/></svg>'
];
const LOGO = '<span>Б</span><span>и</span><span>о</span><span>Ш</span><span>а</span><span>г</span>';
const star = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8z" fill="${on ? 'var(--sun)' : 'var(--paper)'}" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/></svg>`;

// Клетик — весёлая клетка: внутри видно ядро и митохондрию
function mascot(mood = 'happy') {
  const mouth = {
    happy: '<path d="M38 56q12 11 24 0" fill="none"/>',
    wow: '<ellipse cx="50" cy="59" rx="6.5" ry="7.5" fill="var(--ink)"/>',
    think: '<path d="M43 59h13" fill="none"/>',
    oops: '<path d="M39 61q5.5-6 11 0t11 0" fill="none"/>'
  }[mood];
  const dy = mood === 'think' ? -3 : 0, dx = mood === 'think' ? 2 : 0;
  return `<svg class="mascot" viewBox="0 0 100 104" aria-hidden="true">
    <ellipse cx="50" cy="99" rx="27" ry="4" fill="var(--ink)" opacity=".18"/>
    <g fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"><path d="M36 16Q31 8 25 7M62 15q4-8 11-9"/></g>
    <circle cx="24" cy="7" r="4.500" fill="var(--coral)" stroke="var(--ink)" stroke-width="3"/><circle cx="74" cy="6" r="4.500" fill="var(--coral)" stroke="var(--ink)" stroke-width="3"/>
    <path d="M50 13c23-3 42 13 42 37 0 25-15 45-42 45S8 76 8 50c0-22 19-34 42-37z" fill="var(--mint)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M18 44c2-12 10-19 20-22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/>
    <circle cx="67" cy="78" r="10" fill="var(--violet)" stroke="var(--ink)" stroke-width="3"/><circle cx="69" cy="76" r="3.500" fill="var(--pink)"/>
    <g transform="rotate(-18 34 79)"><rect x="22" y="73" width="23" height="12" rx="6" fill="var(--coral)" stroke="var(--ink)" stroke-width="3"/><path d="M27 79l3-2 3 4 3-4 3 3" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>
    <circle cx="25" cy="56" r="5" fill="var(--pink)"/><circle cx="75" cy="56" r="5" fill="var(--pink)"/>
    <ellipse cx="38" cy="41" rx="8.500" ry="10" fill="var(--paper)" stroke="var(--ink)" stroke-width="3"/><ellipse cx="62" cy="41" rx="8.500" ry="10" fill="var(--paper)" stroke="var(--ink)" stroke-width="3"/>
    <circle cx="${39 + dx}" cy="${42 + dy}" r="4.500" fill="var(--ink)"/><circle cx="${63 + dx}" cy="${42 + dy}" r="4.500" fill="var(--ink)"/>
    <g stroke="var(--ink)" stroke-width="4" stroke-linecap="round">${mouth}</g>
  </svg>`.replaceAll('.500', '.5');
}

function guide(text, mood = 'happy', who = 'Клетик') {
  return `<div class="guide"><div class="m">${mascot(mood)}</div>
    <div class="bubble" aria-live="polite"><span class="who">${esc(who)}</span><span class="txt">${esc(text)}</span></div></div>`;
}

function confetti() {
  if (document.documentElement.classList.contains('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const colors = ['var(--sun)', 'var(--pink)', 'var(--sky)', 'var(--mint)', 'var(--lilac)', 'var(--coral)'];
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 40; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`; p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 200}px`); p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    p.style.animationDelay = `${Math.random() * 0.3}s`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2200);
}

function speak(text) {
  try { const s = window.speechSynthesis; if (!s) return; s.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; u.rate = 0.9; s.speak(u); } catch (e) {}
}

// Server-sent state with automatic reconnect; returns a function that closes it
function follow(url, onState, onConn) {
  let es, closed = false;
  const open = () => {
    es = new EventSource(url);
    es.addEventListener('state', e => onState(JSON.parse(e.data)));
    es.onopen = () => onConn && onConn(true);
    es.onerror = () => { onConn && onConn(false); if (es.readyState === 2 && !closed) setTimeout(open, 2000); };
  };
  open();
  return () => { closed = true; es.close(); };
}
