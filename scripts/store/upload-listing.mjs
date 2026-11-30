// Загружает страницу приложения в Google Play на всех языках:
// тексты из store/listings/<язык>.json, скриншоты и баннер из store/graphics/<язык>/, иконку store/icon-512.png.
// Запуск: .github/workflows/store-listing.yml (what = listing). Ключ — секрет PLAY_SERVICE_ACCOUNT_JSON.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { API, UPLOAD, call, withEdit } from './play-api.mjs';

const ONLY = (process.argv[2] || '').split(',').filter(Boolean);
const langs = readdirSync('store/listings').filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', ''))
    .filter((l) => !ONLY.length || ONLY.includes(l));
const icon = readFileSync('store/icon-512.png');

async function replaceImages(t, id, lang, type, files, mime) {
    await call(t, `${API}/edits/${id}/listings/${lang}/${type}`, { method: 'DELETE' });
    for (const f of files) {
        await call(t, `${UPLOAD}/edits/${id}/listings/${lang}/${type}?uploadType=media`, { method: 'POST', body: readFileSync(f), type: mime });
    }
}

await withEdit(async (t, id) => {
    const details = await call(t, `${API}/edits/${id}/details`);
    console.log(`Язык по умолчанию: ${details.defaultLanguage}`);
    for (const lang of langs) {
        const l = JSON.parse(readFileSync(`store/listings/${lang}.json`, 'utf8'));
        await call(t, `${API}/edits/${id}/listings/${lang}`, {
            method: 'PUT', type: 'application/json',
            body: JSON.stringify({ language: lang, title: l.title, shortDescription: l.shortDescription, fullDescription: l.fullDescription }),
        });
        const dir = `store/graphics/${lang}`;
        if (existsSync(dir)) {
            const shots = readdirSync(dir).filter((f) => /^phone-\d+\.jpg$/.test(f)).sort().map((f) => `${dir}/${f}`);
            await replaceImages(t, id, lang, 'phoneScreenshots', shots, 'image/jpeg');
            if (existsSync(`${dir}/feature.jpg`)) await replaceImages(t, id, lang, 'featureGraphic', [`${dir}/feature.jpg`], 'image/jpeg');
        }
        await call(t, `${API}/edits/${id}/listings/${lang}/icon`, { method: 'DELETE' });
        await call(t, `${UPLOAD}/edits/${id}/listings/${lang}/icon?uploadType=media`, { method: 'POST', body: icon, type: 'image/png' });
        console.log(`${lang}: «${l.title}» — текст, скриншоты, баннер и иконка загружены`);
    }
});
console.log('Готово: изменения отправлены в Google Play и появятся в магазине после проверки.');
