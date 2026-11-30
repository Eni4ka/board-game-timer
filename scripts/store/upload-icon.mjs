// Загружает иконку 512×512 на страницу приложения в Google Play (все языки описания).
// Запуск: .github/workflows/store-listing.yml. Ключ — секрет PLAY_SERVICE_ACCOUNT_JSON.
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const PACKAGE = 'com.eni4ka.boardgametimer';
const FILE = process.argv[2] || 'store/icon-512.png';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}`;
const UPLOAD = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE}`;

async function token() {
    const key = JSON.parse(process.env.PLAY_SERVICE_ACCOUNT_JSON || '{}');
    if (!key.private_key) throw new Error('PLAY_SERVICE_ACCOUNT_JSON не задан');
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
        iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    })}`;
    const sig = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url');
    const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
    });
    if (!r.ok) throw new Error(`token → ${r.status}: ${await r.text()}`);
    return (await r.json()).access_token;
}

async function call(t, url, { method = 'GET', body, type } = {}) {
    const headers = { Authorization: `Bearer ${t}` };
    if (type) headers['Content-Type'] = type;
    const r = await fetch(url, { method, headers, body });
    const text = await r.text();
    if (!r.ok) throw new Error(`${method} ${url.replace(API, '').replace(UPLOAD, '')} → ${r.status}: ${text.slice(0, 600)}`);
    return text ? JSON.parse(text) : {};
}

const png = readFileSync(FILE);
const t = await token();
const edit = await call(t, `${API}/edits`, { method: 'POST' });
try {
    const { listings = [] } = await call(t, `${API}/edits/${edit.id}/listings`);
    if (!listings.length) throw new Error('В Play Console нет ни одного описания приложения');
    for (const { language } of listings) {
        await call(t, `${API}/edits/${edit.id}/listings/${language}/icon`, { method: 'DELETE' });
        const r = await call(t, `${UPLOAD}/edits/${edit.id}/listings/${language}/icon?uploadType=media`, { method: 'POST', body: png, type: 'image/png' });
        console.log(`${language}: иконка загружена (${r.image?.sha256?.slice(0, 12) ?? 'ok'})`);
    }
    await call(t, `${API}/edits/${edit.id}:commit`, { method: 'POST' });
    console.log('Изменения отправлены в Google Play. Обычно они появляются в магазине после проверки, от нескольких часов до пары дней.');
} catch (e) {
    await fetch(`${API}/edits/${edit.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${t}` } }).catch(() => {});
    throw e;
}
