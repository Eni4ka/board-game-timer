// Выпуск в рабочую версию (production) Google Play и управление поэтапным выпуском.
// Запуск: .github/workflows/release-production.yml. Ключ — секрет PLAY_SERVICE_ACCOUNT_JSON.
//   node release.mjs release <aab> <versionCode> <versionName> <percent>  — загрузить сборку и выпустить
//   node release.mjs rollout <percent>                                     — изменить долю (100 = всем)
//   node release.mjs halt | resume                                          — остановить / продолжить
import { readFileSync, readdirSync } from 'node:fs';
import { API, UPLOAD, call, withEdit } from './play-api.mjs';

const [action, ...args] = process.argv.slice(2);
const notes = () => readdirSync('store/release-notes').filter((f) => f.endsWith('.txt'))
    .map((f) => ({ language: f.replace('.txt', ''), text: readFileSync(`store/release-notes/${f}`, 'utf8').trim().slice(0, 500) }));
const fraction = (p) => {
    const n = Number(p);
    if (!(n > 0 && n <= 100)) throw new Error(`Доля пользователей должна быть от 1 до 100, получено: ${p}`);
    return n;
};
const describe = (r) => `${r.name ?? '—'} [${(r.versionCodes ?? []).join(',')}] ${r.status}${r.userFraction ? ` ${Math.round(r.userFraction * 100)}%` : ''}`;

await withEdit(async (t, id) => {
    const track = await call(t, `${API}/edits/${id}/tracks/production`).catch(() => ({ track: 'production', releases: [] }));
    const releases = track.releases ?? [];
    const live = releases.find((r) => ['inProgress', 'halted'].includes(r.status));
    let next;

    if (action === 'release') {
        const [aab, code, name, pct] = args;
        const p = fraction(pct);
        console.log(`Загружаю сборку ${name} (${code})…`);
        const b = await call(t, `${UPLOAD}/edits/${id}/bundles?uploadType=media`, { method: 'POST', body: readFileSync(aab), type: 'application/octet-stream' });
        if (String(b.versionCode) !== String(code)) throw new Error(`Google вернул versionCode ${b.versionCode}, ожидался ${code}`);
        const first = !releases.some((r) => r.status === 'completed');
        // Поэтапный выпуск Google разрешает только для обновлений: первая версия выходит сразу всем
        const staged = p < 100 && !first;
        if (p < 100 && first) console.log('Это первый выпуск в продакшн: Google не разрешает поэтапный выпуск для первой версии, выпускаю на 100%.');
        const rel = { name, versionCodes: [String(code)], status: staged ? 'inProgress' : 'completed', releaseNotes: notes() };
        if (staged) rel.userFraction = p / 100;
        next = [rel];
    } else if (action === 'rollout') {
        if (!live) throw new Error('Нет поэтапного выпуска, который можно расширить');
        const p = fraction(args[0]);
        next = [p >= 100 ? { ...live, status: 'completed', userFraction: undefined } : { ...live, status: 'inProgress', userFraction: p / 100 }];
    } else if (action === 'halt' || action === 'resume') {
        if (!live) throw new Error('Нет поэтапного выпуска');
        next = [{ ...live, status: action === 'halt' ? 'halted' : 'inProgress' }];
    } else {
        throw new Error(`Неизвестное действие: ${action}`);
    }

    console.log(`Было: ${releases.map(describe).join(' | ') || 'пусто'}`);
    const res = await call(t, `${API}/edits/${id}/tracks/production`, {
        method: 'PUT', type: 'application/json', body: JSON.stringify({ track: 'production', releases: next }),
    });
    console.log(`Стало: ${(res.releases ?? []).map(describe).join(' | ')}`);
});
console.log('Изменения отправлены в Google Play. Новые версии проходят проверку Google: обычно от нескольких часов до 1–3 дней.');
