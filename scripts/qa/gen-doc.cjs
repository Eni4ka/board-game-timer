// Генерирует docs/personas-50.md из scripts/qa/personas.cjs
const { personas } = require('./personas.cjs');
const fs = require('fs');
const segs = [...new Set(personas.map((p) => p.segment))];
let md = `# 50 персон для проверки «Игрового таймера»

Карточки покрывают целевую аудиторию (семьи, компании друзей, стратеги, турниры, ролевики), людей с особенностями
доступности, пользователей разных языков и устройств и «крайние случаи». Каждая карточка запускается автоматически
на настоящей сборке приложения (Chromium, размеры экрана и тема телефона как у персоны): \`npm run build && npx vite preview\`,
затем \`node scripts/qa/run.cjs\`. Пять базовых типажей описаны в [personas.md](personas.md).

Сценарии: quick — запуск, передача хода, пауза, настройки; timerEnd — доведение таймера до нуля; autoPass — автопередача хода;
longGame — партия на 3 часа; resume — перезапуск приложения; edgeInput — пустые/длинные имена, крайние значения времени;
adjust — коррекция времени и сброс; rapid — 40 быстрых тапов; background — сворачивание, пауза, настройки в любом порядке;
kits — 4 темы оформления; langs — 13 языков; sixPlayers — 6 игроков; reorder — порядок игроков; a11y — названия кнопок, роли, клавиатура.
`;
for (const s of segs) {
  md += `\n## ${s}\n`;
  for (const p of personas.filter((x) => x.segment === s)) {
    md += `\n### ${p.id}. ${p.name}, ${p.age} — ${p.role}\n- **Игры:** ${p.games}\n- **Устройство:** ${p.device.w}×${p.device.h}, тема ${p.theme === 'dark' ? 'тёмная' : 'светлая'}, язык ${p.lang}, оформление «${p.kit}»\n- **Что нужно:** ${p.goal}\n- **Проверяем:** ${p.scenarios.join(', ')}\n`;
  }
}
fs.writeFileSync(process.argv[2] || 'docs/personas-50.md', md);
