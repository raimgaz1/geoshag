import zlib from 'node:zlib';
import { askJSON } from './ai.js';

export const ICON_NAMES = ['globe', 'pin', 'compass', 'cloud', 'mountain', 'book'];

const LESSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Короткое название темы, 2–5 слов' },
    icon: { type: 'string', enum: ICON_NAMES },
    cards: {
      type: 'array',
      description: '3–5 карточек урока по порядку',
      items: {
        type: 'object',
        properties: {
          h: { type: 'string', description: 'Заголовок карточки, 2–5 слов' },
          t: { type: 'string', description: 'Объяснение: 1–3 коротких простых предложения' },
          s: { type: 'string', description: 'То же совсем просто: 1–2 предложения до 10 слов' }
        },
        required: ['h', 't', 's'],
        additionalProperties: false
      }
    },
    quiz: {
      type: 'array',
      description: 'Ровно 5 вопросов по карточкам',
      items: {
        type: 'object',
        properties: {
          q: { type: 'string', description: 'Вопрос, одно короткое предложение' },
          correct: { type: 'string', description: 'Правильный ответ, 1–4 слова' },
          wrong1: { type: 'string', description: 'Правдоподобный неверный ответ' },
          wrong2: { type: 'string', description: 'Ещё один правдоподобный неверный ответ' },
          h: { type: 'string', description: 'Подсказка, которая не называет ответ' }
        },
        required: ['q', 'correct', 'wrong1', 'wrong2', 'h'],
        additionalProperties: false
      }
    }
  },
  required: ['title', 'icon', 'cards', 'quiz'],
  additionalProperties: false
};

const SYSTEM =
  'Ты — методист инклюзивного класса. Ты превращаешь тему или план урока учителя в короткий урок для детей с особыми ' +
  'образовательными потребностями (ЗПР, РАС, СДВГ, трудности чтения). Пиши по-русски. Простые слова, короткие предложения, ' +
  'одна мысль на карточку, конкретные примеры из жизни ребёнка в Казахстане. Все факты должны быть верными — если не уверен, ' +
  'не пиши этот факт. Вопросы проверяют только то, что есть в карточках; неверные варианты правдоподобны, но однозначно неверны; ' +
  'варианты ответов не длиннее 4 слов. Иконка: globe — материки, мир; pin — карта, страна, город; compass — ориентирование; ' +
  'cloud — погода, природа неба; mountain — рельеф, природа; book — всё остальное.';

// Text of a .docx without dependencies: find word/document.xml in the zip and strip the tags.
function docxText(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (name === 'word/document.xml') {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(start, start + size);
      const xml = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8');
      return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
        .replace(/\n{3,}/g, '\n\n').trim();
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('word/document.xml not found');
}

// prompt: the teacher's one line; file: { name, data (base64) } — .pdf, .docx or .txt
export async function generateLesson(prompt, file) {
  const blocks = [];
  if (file && file.data) {
    const buf = Buffer.from(file.data, 'base64');
    const name = String(file.name || '').toLowerCase();
    if (name.endsWith('.pdf')) {
      blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.data } });
    } else if (name.endsWith('.docx')) {
      let text;
      try { text = docxText(buf); } catch (e) { return { error: 'bad_file' }; }
      blocks.push({ type: 'text', text: `План урока учителя:\n\n${text.slice(0, 60000)}` });
    } else {
      blocks.push({ type: 'text', text: `План урока учителя:\n\n${buf.toString('utf8').slice(0, 60000)}` });
    }
  }
  blocks.push({ type: 'text', text: `${prompt ? `Запрос учителя: ${prompt}\n\n` : ''}Составь урок: 3–5 карточек и ровно 5 вопросов.` });

  const out = await askJSON(SYSTEM, blocks, LESSON_SCHEMA);
  if (out.error) return out;
  return { lesson: normalize(out.data) };
}

// The game's lesson shape: options with the correct one first (the game shuffles them)
export function normalize(d) {
  const clip = (s, n) => String(s ?? '').trim().slice(0, n);
  return {
    title: clip(d.title, 80) || 'Новый урок',
    icon: ICON_NAMES.includes(d.icon) ? d.icon : 'book',
    cards: (d.cards || []).slice(0, 8).map(c => ({ h: clip(c.h, 80), t: clip(c.t, 600), s: clip(c.s, 300) })).filter(c => c.h && c.t),
    quiz: (d.quiz || []).slice(0, 10).map(x => ({
      q: clip(x.q, 200),
      o: x.o ? x.o.slice(0, 3).map(o => clip(o, 60)) : [clip(x.correct, 60), clip(x.wrong1, 60), clip(x.wrong2, 60)],
      h: clip(x.h, 200)
    })).filter(x => x.q && x.o.every(Boolean))
  };
}
