// Отправляет ответ на отзыв в Google Play. Запуск: .github/workflows/reply-review.yml.
//   node reply-review.mjs <reviewId> <текст ответа>
import { API, call, token } from './play-api.mjs';

const [id, ...words] = process.argv.slice(2);
const text = words.join(' ').trim();
if (!id || !text) throw new Error('Нужны review_id и текст ответа');
if (text.length > 350) throw new Error(`Ответ длиннее 350 знаков (${text.length}) — Google его не примет`);
const t = await token();
const r = await call(t, `${API}/reviews/${encodeURIComponent(id)}:reply`, {
    method: 'POST', type: 'application/json', body: JSON.stringify({ replyText: text }),
});
console.log(`Ответ отправлен (${r.result?.lastEdited?.seconds ? new Date(+r.result.lastEdited.seconds * 1000).toISOString() : 'ok'})`);
