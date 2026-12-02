// Выпуск в рабочую версию (production) Google Play и управление поэтапным выпуском.
// Запуск: .github/workflows/release-production.yml. Ключ — секрет PLAY_SERVICE_ACCOUNT_JSON.
//   node release.mjs release <aab> <versionCode> <versionName> <percent>  — загрузить сборку и выпустить
//   node release.mjs rollout <percent>                                     — изменить долю (100 = всем)
//   node release.mjs halt | resume                                          — остановить / продолжить
//   node release.mjs closed                                                 — последняя сборка внутреннего теста → закрытый тест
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
    if (action === 'closed') {
        // Закрытый тест (alpha): та же сборка, что во внутреннем тесте — с тестовой рекламой,
        // чтобы тестировщики не кликали по боевой рекламе. Тестировщики и страны — в Play Console.
        const internal = await call(t, `${API}/edits/${id}/tracks/internal`);
        const rel = (internal.releases ?? []).find((r) => r.status === 'completed') ?? internal.releases?.[0];
        if (!rel?.versionCodes?.length) throw new Error('Во внутреннем тесте нет сборки');
        const code = rel.versionCodes.map(Number).sort((a, b) => b - a)[0];
        // Пока приложение ни разу не публиковалось («черновик» в Google Play), API принимает только черновики выпусков:
        // такой выпуск запускается в Play Console кнопкой «Отправить на проверку» / «Начать развёртывание».
        const prod = await call(t, `${API}/edits/${id}/tracks/production`).catch(() => ({}));
        const published = (prod.releases ?? []).some((r) => r.status === 'completed' || r.status === 'inProgress');
        const status = published ? 'completed' : 'draft';
        const res = await call(t, `${API}/edits/${id}/tracks/alpha`, {
            method: 'PUT', type: 'application/json',
            body: JSON.stringify({ track: 'alpha', releases: [{ name: `1.0 (${code}) closed test`, versionCodes: [String(code)], status, releaseNotes: notes() }] }),
        });
        console.log(`Закрытый тест: ${(res.releases ?? []).map(describe).join(' | ')}`);
        if (status === 'draft') console.log('Создан черновик: запустите его в Play Console → «Тестирование» → «Закрытое тестирование».');
        return;
    }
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
console.log('Изменения сохранены в Google Play. Если они не ушли на проверку автоматически — Play Console → «Обзор публикации» → «Отправить на проверку».');
