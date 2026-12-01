// Контакты разработчика на странице Google Play: почта и сайт.
//   node contact.mjs <email> [website]
import { API, call, withEdit } from './play-api.mjs';

const [email, website] = process.argv.slice(2);
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) throw new Error('Нужен адрес почты');
await withEdit(async (t, id) => {
    const body = { contactEmail: email };
    if (website) body.contactWebsite = website;
    const r = await call(t, `${API}/edits/${id}/details?updateMask=${Object.keys(body).join(',')}`, {
        method: 'PATCH', type: 'application/json', body: JSON.stringify(body),
    });
    console.log(`Почта: ${r.contactEmail ? 'указана' : '—'}; сайт: ${r.contactWebsite || '—'}`);
});
