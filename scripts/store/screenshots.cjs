// Скриншоты и баннер для страницы Google Play на всех языках.
// Запуск: npm run build && node scripts/store/screenshots.cjs dist store/graphics
// Результат: store/graphics/<язык Play>/phone-1..4.jpg (1080×1920) и feature.jpg (1024×500).
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const [, , DIST = 'dist', OUT = 'store/graphics'] = process.argv;
const PLAY_TO_APP = { 'en-US': 'en', 'ru-RU': 'ru', 'es-ES': 'es', 'es-419': 'es', 'pt-BR': 'pt', 'de-DE': 'de', 'fr-FR': 'fr',
  'it-IT': 'it', 'pl-PL': 'pl', 'tr-TR': 'tr', uk: 'uk', 'ja-JP': 'ja', 'ko-KR': 'ko', 'zh-CN': 'zh' };
const CAPTIONS = {
  en: ['Tap the screen to pass the turn', 'See the last minute from across the table', 'Names, colors and time in seconds', '4 themes, light and dark'],
  ru: ['Коснитесь экрана — ход передан', 'Последнюю минуту видно издалека', 'Имена, цвета и время за секунды', '4 оформления, светлое и тёмное'],
  es: ['Toca la pantalla para pasar el turno', 'El último minuto, visible desde lejos', 'Nombres, colores y tiempo en segundos', '4 temas, claro y oscuro'],
  pt: ['Toque na tela para passar a vez', 'O último minuto visível de longe', 'Nomes, cores e tempo em segundos', '4 temas, claro e escuro'],
  de: ['Tippen, um den Zug weiterzugeben', 'Die letzte Minute sieht jeder', 'Namen, Farben und Zeit in Sekunden', '4 Designs, hell und dunkel'],
  fr: ['Touchez l’écran pour passer le tour', 'La dernière minute, visible de loin', 'Noms, couleurs et temps en quelques secondes', '4 thèmes, clair et sombre'],
  it: ['Tocca lo schermo per passare il turno', 'L’ultimo minuto si vede da lontano', 'Nomi, colori e tempo in pochi secondi', '4 temi, chiaro e scuro'],
  pl: ['Dotknij ekranu, by oddać turę', 'Ostatnią minutę widać z daleka', 'Imiona, kolory i czas w kilka sekund', '4 motywy, jasny i ciemny'],
  tr: ['Sırayı geçmek için ekrana dokun', 'Son dakika uzaktan bile görünür', 'İsimler, renkler ve süre saniyeler içinde', '4 tema, açık ve koyu'],
  uk: ['Торкніться екрана — хід передано', 'Останню хвилину видно здалеку', 'Імена, кольори й час за секунди', '4 оформлення, світле й темне'],
  ja: ['画面タップで手番交代', '残り1分が遠くからでもわかる', '名前・色・時間をすぐ設定', '4つのテーマ、ライト＆ダーク'],
  ko: ['화면을 탭하면 차례 넘기기', '마지막 1분, 멀리서도 한눈에', '이름·색상·시간을 몇 초 만에', '4가지 테마, 라이트와 다크'],
  zh: ['点击屏幕即可传递回合', '最后一分钟，远处也看得清', '名字、颜色、时间，几秒设好', '4 种主题，浅色与深色'],
};
const NAMES = {
  en: ['Emma', 'Liam', 'Olivia', 'Noah'], ru: ['Аня', 'Борис', 'Вика', 'Гоша'], es: ['Lucía', 'Mateo', 'Sofía', 'Hugo'],
  pt: ['Ana', 'Pedro', 'Júlia', 'Lucas'], de: ['Lena', 'Jonas', 'Mia', 'Paul'], fr: ['Léa', 'Hugo', 'Chloé', 'Louis'],
  it: ['Giulia', 'Marco', 'Sara', 'Luca'], pl: ['Zosia', 'Kuba', 'Ola', 'Antek'], tr: ['Elif', 'Can', 'Zeynep', 'Emre'],
  uk: ['Оля', 'Тарас', 'Ірина', 'Богдан'], ja: ['はると', 'ゆい', 'そうた', 'あおい'], ko: ['민준', '서연', '지우', '하준'],
  zh: ['小明', '小红', '小刚', '小美'],
};
const CJK = new Set(['ja', 'ko', 'zh']);
const kits = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/theme/kits.json'), 'utf8')).themes;
const kit = (id) => kits.find((k) => k.id === id);
const listing = (play) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../store/listings/${play}.json`), 'utf8'));
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '../../store/icon-512.png')).toString('base64');

// Экраны: тема, светлая/тёмная, состояние игры
const SCREENS = [
  { kit: 'classic', scheme: 'light', state: (n, p) => game(n, p, [298, 300, 300], 'timer'), resume: true },
  { kit: 'neon', scheme: 'dark', state: (n, p) => game(n, p, [41, 212, 187], 'timer'), resume: true },
  { kit: 'warm-evening', scheme: 'light', state: null },
  { kit: 'dungeon', scheme: 'dark', state: (n, p) => game(n, p, [757, 421, 990, 603], 'stopwatch'), resume: true },
];
function game(names, pal, times, mode) {
  return JSON.stringify({ players: times.map((t, i) => ({ name: names[i], time: t, color: pal[i] })), activeIndex: 0, mode,
    startTime: 300, autoPass: false, started: true });
}

function serve(dir) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
  const srv = http.createServer((req, res) => {
    const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

(async () => {
  const srv = await serve(DIST);
  const URL = `http://127.0.0.1:${srv.address().port}/`;
  const b = await chromium.launch();
  for (const [play, lang] of Object.entries(PLAY_TO_APP)) {
    const dir = path.join(OUT, play);
    fs.mkdirSync(dir, { recursive: true });
    for (const [i, s] of SCREENS.entries()) {
      // 1) Снимок приложения: телефон 412×846 (Pixel 7), ×2
      const c = await b.newContext({ viewport: { width: 412, height: 846 }, deviceScaleFactor: 2, colorScheme: s.scheme, locale: lang, isMobile: true, hasTouch: true });
      const p = await c.newPage();
      await p.goto(URL);
      const k = kit(s.kit);
      await p.evaluate(([kitId, l, st]) => {
        localStorage.clear();
        localStorage.setItem('board-game-timer-kit', kitId);
        localStorage.setItem('board-game-timer-lang', l);
        if (st) localStorage.setItem('board-game-timer-state-v1', st);
      }, [s.kit, lang, s.state ? s.state(NAMES[lang], k.players) : null]);
      await p.reload();
      await p.waitForTimeout(300);
      if (s.resume) { await p.locator('.pause-button').click(); await p.waitForTimeout(1100); }
      if (!s.state) {
        // экран настройки: имена игроков, режим «Таймер»
        for (let j = 0; j < 2; j++) await p.getByLabel(new RegExp(`\\s${j + 1}$`)).first().fill(NAMES[lang][j]);
        await p.locator('.type-card').nth(1).click();
        await p.evaluate(() => document.querySelector('.setup').scrollTo(0, 0));
        await p.waitForTimeout(200);
      }
      const shot = (await p.screenshot()).toString('base64');
      await c.close();

      // 2) Кадр 1080×1920: подпись сверху, экран телефона ниже
      const t = k[s.scheme];
      const f = await b.newPage({ viewport: { width: 1080, height: 1920 } });
      await f.setContent(`<html><body style="margin:0;width:1080px;height:1920px;overflow:hidden;
        background:linear-gradient(160deg, ${k.players[0]} 0%, ${t.bg} 55%);font-family:system-ui,'Noto Sans','WenQuanYi Zen Hei',sans-serif">
        <div style="height:400px;display:flex;align-items:center;justify-content:center;padding:0 80px;box-sizing:border-box;
          text-align:center;font-size:${CJK.has(lang) ? 60 : 76}px;line-height:1.15;word-break:keep-all;line-break:strict;font-weight:800;color:${s.scheme === 'dark' ? '#fff' : '#111827'}">${CAPTIONS[lang][i]}</div>
        <div style="margin:0 auto;width:740px;height:1520px;border-radius:64px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.35);
          border:14px solid #111;box-sizing:border-box;background:#111">
          <img src="data:image/png;base64,${shot}" style="width:100%;display:block"></div></body></html>`);
      await f.screenshot({ path: path.join(dir, `phone-${i + 1}.jpg`), type: 'jpeg', quality: 88 });
      await f.close();
    }
    // 3) Баннер 1024×500: иконка и название
    const l = listing(play);
    const f = await b.newPage({ viewport: { width: 1024, height: 500 } });
    await f.setContent(`<html><body style="margin:0;width:1024px;height:500px;overflow:hidden;display:flex;align-items:center;gap:56px;
      padding:0 72px;box-sizing:border-box;background:linear-gradient(135deg,#34436B,#1E2740);font-family:system-ui,'Noto Sans','WenQuanYi Zen Hei',sans-serif;color:#fff">
      <img src="${icon}" style="width:260px;height:260px;border-radius:56px;flex:0 0 auto">
      <div><div style="font-size:${CJK.has(lang) ? 46 : 58}px;font-weight:900;line-height:1.15;word-break:keep-all">${l.title.replace(/\s*[-·:]\s*/, '<br>')}</div>
      <div style="display:flex;gap:14px;margin-top:28px">${kit('classic').players.map((c) => `<i style="width:40px;height:40px;border-radius:50%;background:${c}"></i>`).join('')}</div></div></body></html>`);
    await f.screenshot({ path: path.join(dir, 'feature.jpg'), type: 'jpeg', quality: 90 });
    await f.close();
    console.log(play, 'ok');
  }
  await b.close();
  srv.close();
})();
