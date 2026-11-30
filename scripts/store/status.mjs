// Только чтение: что сейчас в Google Play — треки и версии, языки страницы, контакты.
import { API, call, token } from './play-api.mjs';

const t = await token();
const edit = await call(t, `${API}/edits`, { method: 'POST' });
try {
    const details = await call(t, `${API}/edits/${edit.id}/details`);
    console.log(`Язык по умолчанию: ${details.defaultLanguage}; почта: ${details.contactEmail ? 'указана' : 'НЕ указана'}; сайт: ${details.contactWebsite || '—'}`);
    const { listings = [] } = await call(t, `${API}/edits/${edit.id}/listings`);
    console.log(`Языки страницы (${listings.length}): ${listings.map((l) => l.language).join(', ')}`);
    const { tracks = [] } = await call(t, `${API}/edits/${edit.id}/tracks`);
    for (const tr of tracks) {
        const rel = (tr.releases ?? []).map((r) => `${r.name ?? '—'} [${(r.versionCodes ?? []).join(',')}] ${r.status}${r.userFraction ? ` ${r.userFraction * 100}%` : ''}`);
        console.log(`Трек ${tr.track}: ${rel.length ? rel.join(' | ') : 'пусто'}`);
    }
} finally {
    await fetch(`${API}/edits/${edit.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${t}` } }).catch(() => {});
}
