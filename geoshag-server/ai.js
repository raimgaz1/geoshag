import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';

export const KID_RULES =
  'Ты — Клетик, весёлая клетка и добрый помощник учителя биологии. Ты говоришь с ребёнком 9–12 лет с особыми образовательными потребностями. ' +
  'Пиши по-русски очень простыми короткими предложениями, не длиннее 10 слов каждое, всего не больше 3 предложений. ' +
  'Без сложных терминов, без списков, без markdown и без смайликов. Будь доброжелательным, никогда не ругай. ' +
  'Говори только о теме урока. Не спрашивай и не повторяй личные данные.';

export const TEACHER_RULES =
  'Ты помогаешь учителю инклюзивного класса понять данные эксперимента: пульс ребёнка на уроке и события урока. ' +
  'Пиши по-русски, коротко и по делу: 4–6 предложений. Опирайся только на переданные числа. ' +
  'Не ставь диагнозов и не делай медицинских выводов: пульс показывает возбуждение и напряжение, а не болезнь. ' +
  'Если данных мало, так и скажи.';

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

export const aiEnabled = () => client !== null;

function failure(error) {
  if (error instanceof Anthropic.RateLimitError) return { error: 'rate_limited' };
  if (error instanceof Anthropic.AuthenticationError) return { error: 'bad_key' };
  if (error instanceof Anthropic.BadRequestError) { console.error('Claude 400:', error.message); return { error: 'bad_request' }; }
  if (error instanceof Anthropic.APIError) { console.error(`Claude ${error.status}:`, error.message); return { error: 'upstream' }; }
  console.error('Claude:', error);
  return { error: 'upstream' };
}

// One request with the refusal fallback on. content: a string or content blocks.
async function create(system, content, extra = {}) {
  return client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages: [{ role: 'user', content }],
    ...extra
  });
}

const textOf = response => response.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();

// One short answer. Returns { text } or { error } with a code the page can show.
export async function ask(system, prompt) {
  if (!client) return { error: 'no_key' };
  try {
    const response = await create(system, prompt, { max_tokens: 4000, output_config: { effort: 'low' } });
    if (response.stop_reason === 'refusal') return { error: 'refused' };
    const text = textOf(response);
    return text ? { text } : { error: 'empty' };
  } catch (error) {
    return failure(error);
  }
}

// JSON that matches `schema` (structured outputs). Returns { data } or { error }.
export async function askJSON(system, content, schema) {
  if (!client) return { error: 'no_key' };
  try {
    const response = await create(system, content, { output_config: { effort: 'medium', format: { type: 'json_schema', schema } } });
    if (response.stop_reason === 'refusal') return { error: 'refused' };
    if (response.stop_reason === 'max_tokens') return { error: 'too_long' };
    return { data: JSON.parse(textOf(response)) };
  } catch (error) {
    if (error instanceof SyntaxError) return { error: 'bad_json' };
    return failure(error);
  }
}
