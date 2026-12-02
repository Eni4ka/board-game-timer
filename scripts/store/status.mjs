// Только чтение: что сейчас в Google Play — контакты, страница по языкам, графика, треки, тестировщики.
import { API, call, token } from './play-api.mjs';

const t = await token();
const edit = await call(t, `${API}/edits`, { method: 'POST' });
const ok = (b) => (b ? '✅' : '❌');
try {
    const d = await call(t, `${API}/edits/${edit.id}/details`);
    console.log(`Контакты: язык по умолчанию ${d.defaultLanguage}; почта ${ok(d.contactEmail)}; сайт ${d.contactWebsite || '—'}`);

    const { listings = [] } = await call(t, `${API}/edits/${edit.id}/listings`);
    console.log(`Страница: ${listings.length} языков`);
    for (const l of listings) {
        const img = async (type) => ((await call(t, `${API}/edits/${edit.id}/listings/${l.language}/${type}`)).images ?? []).length;
        const [icon, feature, shots] = [await img('icon'), await img('featureGraphic'), await img('phoneScreenshots')];
        const textOk = l.title && l.title.length <= 30 && l.shortDescription && l.shortDescription.length <= 80 && l.fullDescription;
        console.log(`  ${l.language.padEnd(6)} текст ${ok(textOk)} иконка ${ok(icon)} баннер ${ok(feature)} скриншоты ${shots >= 2 ? '✅' : '❌'} (${shots})`);
    }

    const { tracks = [] } = await call(t, `${API}/edits/${edit.id}/tracks`);
    for (const tr of tracks) {
        const rel = (tr.releases ?? []).map((r) => `${r.name ?? '—'} [${(r.versionCodes ?? []).join(',')}] ${r.status}${r.userFraction ? ` ${r.userFraction * 100}%` : ''}${r.releaseNotes ? `, заметки: ${r.releaseNotes.length} яз.` : ''}`);
        console.log(`Трек ${tr.track}: ${rel.length ? rel.join(' | ') : 'пусто'}`);
    }
    for (const track of ['alpha']) {
        const tst = await call(t, `${API}/edits/${edit.id}/testers/${track}`).catch((e) => ({ error: e.message }));
        if (tst.error) console.log(`Тестировщики ${track}: не удалось прочитать`);
        else console.log(`Тестировщики ${track}: групп Google — ${(tst.googleGroups ?? []).length}${(tst.googleGroups ?? []).length ? ` (${tst.googleGroups.join(', ')})` : ''}. Списки адресов через API не видны.`);
    }
    const { bundles = [] } = await call(t, `${API}/edits/${edit.id}/bundles`);
    console.log(`Загруженные сборки: ${bundles.map((b) => b.versionCode).sort((a, b) => a - b).slice(-5).join(', ')} (последние 5)`);
} finally {
    await fetch(`${API}/edits/${edit.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${t}` } }).catch(() => {});
}
