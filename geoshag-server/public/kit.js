// Shared pieces of ГеоШаг for the class game screens.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const store = {
  get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

const ICONS = {
  book: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M24 12c-5-4-12-4-18-2v28c6-2 13-2 18 2 5-4 12-4 18-2V10c-6-2-13-2-18 2z"/><path d="M24 12v28"/></svg>',
  globe: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="24" cy="24" r="18"/><ellipse cx="24" cy="24" rx="8" ry="18"/><path d="M6 24h36M9 15h30M9 33h30"/></svg>',
  pin: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M24 43s-13-12.5-13-23a13 13 0 0 1 26 0c0 10.5-13 23-13 23z"/><circle cx="24" cy="20" r="5"/></svg>',
  compass: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><circle cx="24" cy="24" r="19"/><path d="M24 9l5 15h-10z" fill="currentColor"/><path d="M24 39l5-15h-10z"/></svg>',
  cloud: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="17" cy="16" r="6"/><path d="M17 4v3M5 16h3M8.5 7.5l2 2M25.5 7.5l-2 2"/><path d="M14 38h22a7 7 0 0 0 0-14 10 10 0 0 0-19-2 8 8 0 0 0-3 16z"/></svg>',
  mountain: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M3 40l14-24 8 13 6-9 14 20z"/><path d="M13 23l4-7 4 7"/></svg>'
};
const SHAPES = [
  '<svg viewBox="0 0 24 24"><path d="M12 3l9 17H3z" fill="#17171F"/></svg>',
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#17171F"/></svg>',
  '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2" fill="#17171F"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M12 2l10 10-10 10L2 12z" fill="#17171F"/></svg>'
];
const LOGO = '<span>Г</span><span>е</span><span>о</span><span>Ш</span><span>а</span><span>г</span>';
const star = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8z" fill="${on ? 'var(--sun)' : 'var(--paper)'}" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/></svg>`;

function mascot(mood = 'happy') {
  const mouth = {
    happy: '<path d="M37 63q13 12 26 0" fill="none"/>',
    wow: '<ellipse cx="50" cy="66" rx="7" ry="8" fill="var(--ink)"/>',
    think: '<path d="M42 66h14" fill="none"/>',
    oops: '<path d="M37 68q6.5-7 13 0t13 0" fill="none"/>'
  }[mood];
  const dy = mood === 'think' ? -3 : 0, dx = mood === 'think' ? 2 : 0;
  return `<svg class="mascot" viewBox="0 0 100 104" aria-hidden="true">
    <ellipse cx="50" cy="99" rx="26" ry="4" fill="var(--ink)" opacity=".18"/>
    <circle cx="50" cy="52" r="42" fill="var(--sky)" stroke="var(--ink)" stroke-width="4"/>
    <path d="M14 42q6-16 22-15q8 6 1 13q-9 2-7 12q-8 3-16-10z" fill="var(--mint)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>
    <path d="M68 20q14 5 18 20q-9 4-13-3q-7-4-5-17z" fill="var(--mint)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>
    <path d="M58 82q9-7 17 0q-6 9-17 0z" fill="var(--mint)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="27" cy="62" r="5.5" fill="var(--pink)"/><circle cx="73" cy="62" r="5.5" fill="var(--pink)"/>
    <ellipse cx="38" cy="47" rx="8" ry="9.5" fill="var(--paper)" stroke="var(--ink)" stroke-width="3"/>
    <ellipse cx="62" cy="47" rx="8" ry="9.5" fill="var(--paper)" stroke="var(--ink)" stroke-width="3"/>
    <circle cx="${39 + dx}" cy="${48 + dy}" r="4" fill="var(--ink)"/><circle cx="${63 + dx}" cy="${48 + dy}" r="4" fill="var(--ink)"/>
    <g stroke="var(--ink)" stroke-width="4" stroke-linecap="round">${mouth}</g>
  </svg>`;
}

function guide(text, mood = 'happy', who = 'Глобусик') {
  return `<div class="guide"><div class="m">${mascot(mood)}</div>
    <div class="bubble" aria-live="polite"><span class="who">${esc(who)}</span><span class="txt">${esc(text)}</span></div></div>`;
}

function confetti() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
