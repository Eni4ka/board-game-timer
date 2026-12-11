// Прогон 50 персон по настоящей сборке (vite preview). Запуск: node scripts/qa/run.cjs [url] [outDir]
const { chromium } = require('playwright');
const fs = require('fs');
const { personas } = require('./personas.cjs');

const URL = process.argv[2] || 'http://127.0.0.1:4173/';
const OUT = process.argv[3] || '/tmp/qa';
fs.mkdirSync(OUT, { recursive: true });
const LANGS = ['en', 'es', 'pt', 'ru', 'de', 'fr', 'it', 'pl', 'tr', 'uk', 'ja', 'ko', 'zh'];
const LOCALE = { ru: 'ru-RU', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', pl: 'pl-PL', tr: 'tr-TR', uk: 'uk-UA', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN' };
const FONT = { 23: 1.3, 36: 2.0 };

const findings = [];
const passes = [];
const note = (p, scenario, sev, msg) => findings.push({ id: p.id, who: p.name, device: p.deviceName, scenario, sev, msg });
const ok = (p, scenario, msg) => passes.push({ id: p.id, scenario, msg });

async function layoutIssues(page, p, scenario, where) {
  const res = await page.evaluate(() => {
    const out = [];
    const vw = innerWidth, vh = innerHeight;
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const sel = (e) => (e.getAttribute('aria-label') || e.className || e.tagName).toString().slice(0, 40) + ':' + (e.textContent || '').trim().slice(0, 20);
    const inSetup = !!document.querySelector('.setup');
    const root = inSetup ? document.querySelector('.setup') : document.body;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`горизонтальная прокрутка страницы: ${document.documentElement.scrollWidth}>${vw}`);
    root.querySelectorAll('button,input,select,.pane,.pane-time,.pane-name,.mini-time,.mini-name').forEach((e) => {
      if (!vis(e)) return;
      const r = e.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) out.push(`выходит за экран по горизонтали: ${sel(e)} (${Math.round(r.left)}..${Math.round(r.right)} из ${vw})`);
      if (!inSetup && (r.bottom > vh + 1 || r.top < -1)) out.push(`выходит за экран по вертикали: ${sel(e)} (${Math.round(r.top)}..${Math.round(r.bottom)} из ${vh})`);
    });
    if (!inSetup) {
      const act = document.querySelector('.pane-active');
      if (act) {
        const ar = act.getBoundingClientRect();
        act.querySelectorAll('.adjust-btn,.pane-time,.pane-name').forEach((e) => {
          const r = e.getBoundingClientRect();
          if (r.right > ar.right + 1 || r.left < ar.left - 1 || r.bottom > ar.bottom + 1 || r.top < ar.top - 1) out.push(`выходит за активное окно: ${sel(e)}`);
        });
        if (act.scrollHeight > act.clientHeight + 2) out.push(`содержимое активного окна не помещается (scrollHeight ${act.scrollHeight} > ${act.clientHeight})`);
        const btns = [...act.querySelectorAll('.adjust-btn')].map((b) => b.getBoundingClientRect());
        for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
          const a = btns[i], b = btns[j];
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push('кнопки коррекции перекрывают друг друга');
        }
        const row = act.querySelector('.adjust-row'), tm = act.querySelector('.pane-time');
        if (row && tm) { const a = row.getBoundingClientRect(), b = tm.getBoundingClientRect(); if (a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push('ряд коррекции наезжает на время'); }
      }
      const panes = [...document.querySelectorAll('.pane')].map((e) => e.getBoundingClientRect());
      for (let i = 0; i < panes.length; i++) for (let j = i + 1; j < panes.length; j++) {
        const a = panes[i], b = panes[j];
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push('окна игроков перекрываются');
      }
      const ctl = document.querySelector('.controls')?.getBoundingClientRect();
      const nxt = document.querySelector('.pane-next')?.getBoundingClientRect();
      if (ctl && nxt && ctl.top < nxt.bottom - 1 && nxt.top < ctl.bottom - 1 && ctl.left < nxt.right && nxt.left < ctl.right) out.push('панель управления наезжает на окно игрока');
    }
    // тап-цели
    root.querySelectorAll('button,[role=button],select').forEach((e) => {
      if (!vis(e)) return;
      const r = e.getBoundingClientRect();
      if (r.width < 32 || r.height < 32) out.push(`мелкая цель касания ${Math.round(r.width)}×${Math.round(r.height)}: ${sel(e)}`);
    });
    document.querySelectorAll('.pane-mini').forEach((pn) => { const pr = pn.getBoundingClientRect(); pn.querySelectorAll('span').forEach((e) => { const r = e.getBoundingClientRect(); if (r.right > pr.right + 1 || r.left < pr.left - 1) out.push('текст выходит за мини-окно: ' + e.textContent.slice(0, 12)); }); });
    document.querySelectorAll('.adjust-btn').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) out.push('подпись кнопки не помещается: ' + e.textContent); });
    // обрезанный текст
    root.querySelectorAll('.pane-time,.pane-name,.type-card b,.type-card span,.kit-card,.ctl,.primary,.setup h3,.pane-status,.hint,.check span,.chips button').forEach((e) => {
      if (!vis(e)) return;
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible') out.push(`текст обрезан: ${sel(e)}`);
    });
    return [...new Set(out)];
  });
  res.forEach((m) => note(p, scenario, /обрезан|выходит|перекры|наезж|не помещ|прокрутка/.test(m) ? 'P1' : 'P3', `${where}: ${m}`));
}

const shot = async (page, p, name) => { try { await page.screenshot({ path: `${OUT}/${String(p.id).padStart(2, '0')}-${name}.png` }); } catch {} };

async function open(browser, p, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: p.device.w, height: p.device.h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    colorScheme: p.theme, locale: LOCALE[p.lang], reducedMotion: p.id === 40 ? 'reduce' : 'no-preference', ...opts,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::|google|firebase|admob|Content Security/i.test(m.text())) errors.push('console: ' + m.text()); });
  await page.clock.install({ time: new Date('2026-12-11T12:00:00Z') });
  await page.addInitScript((k) => { localStorage.setItem('board-game-timer-kit', k); }, p.kit);
  await page.goto(URL);
  await page.waitForSelector('.setup');
  if (FONT[p.id]) await page.evaluate((f) => { document.documentElement.style.fontSize = 16 * f + 'px'; }, FONT[p.id]);
  return { ctx, page, errors };
}

const setTimer = async (page, mins, secs, auto) => {
  await page.locator('.type-card').nth(1).click();
  const inp = page.locator('.time-input');
  for (const [i, v] of [[0, mins], [1, secs]]) { await inp.nth(i).fill(''); await inp.nth(i).fill(String(v)); } await inp.nth(1).blur();
  if (auto) await page.locator('.check input').check();
};
const start = (page) => page.locator('.setup .primary').click();
const activeName = (page) => page.locator('.pane-active .pane-name').innerText();
const activeTime = (page) => page.locator('.pane-active .pane-time').innerText();
const passTurn = (page) => page.locator('.pane-active .pane-name').click({ position: { x: 4, y: 4 } });

const S = {
  async quick(p, page) {
    await layoutIssues(page, p, 'quick', 'экран настройки'); await shot(page, p, 'setup');
    await start(page);
    await page.clock.runFor(1000);
    await layoutIssues(page, p, 'quick', 'игра'); await shot(page, p, 'game');
    const n0 = await activeName(page);
    await passTurn(page); const n1 = await activeName(page);
    if (n0 === n1) note(p, 'quick', 'P0', 'тап по окну не передал ход');
    // время считается у активного и стоит у остальных
    await page.clock.runFor(3000);
    const t = await activeTime(page);
    if (!/^0:0[2-4]$/.test(t)) note(p, 'quick', 'P1', `секундомер показывает ${t} вместо ~0:03`);
    // настройки открываются и ставят паузу, «закрыть» возвращает
    await page.locator('.settings-button').click();
    await page.clock.runFor(5000);
    await page.locator('.setup-actions button').nth(1).click();
    const t2 = await activeTime(page);
    if (t2 !== t) note(p, 'quick', 'P1', `время ушло, пока были открыты настройки: ${t} → ${t2}`);
    ok(p, 'quick', 'запуск, передача хода, счёт времени, настройки');
  },
  async timerEnd(p, page) {
    await setTimer(page, 0, 10, false); await start(page);
    await page.clock.runFor(9000); await layoutIssues(page, p, 'timerEnd', 'последние секунды');
    const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.pane-active')).animationName);
    if (p.id === 40 && anim !== 'none') note(p, 'timerEnd', 'P2', `при «убрать анимацию» красная рамка всё равно мигает (${anim})`);
    await page.clock.runFor(2500);
    const up = await page.locator('.pane-active.time-up').count();
    if (!up) { note(p, 'timerEnd', 'P0', 'по окончании времени нет состояния «время вышло»'); return; }
    const st = (await page.locator('.pane-status').innerText()).trim();
    if (!st) note(p, 'timerEnd', 'P1', 'нет надписи «время вышло»');
    await layoutIssues(page, p, 'timerEnd', 'время вышло'); await shot(page, p, 'timeup');
    const c = await page.evaluate(() => { const e = document.querySelector('.pane-active'); const s = getComputedStyle(e); return [s.backgroundColor, s.color]; });
    const L = (s) => { const [r, g, b] = s.match(/\d+/g).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (Math.max(L(c[0]), L(c[1])) + 0.05) / (Math.min(L(c[0]), L(c[1])) + 0.05);
    if (ratio < 4.5) note(p, 'timerEnd', 'P2', `низкий контраст на экране «время вышло»: ${ratio.toFixed(1)}`);
    await passTurn(page); // ход можно передать вручную
    ok(p, 'timerEnd', 'доведён до 0:00, сигнал и состояние «время вышло»');
  },
  async autoPass(p, page) {
    await setTimer(page, 0, 10, true); await start(page);
    const n0 = await activeName(page);
    await page.clock.runFor(13000);
    const n1 = await activeName(page);
    if (n0 === n1) note(p, 'autoPass', 'P1', 'автопередача хода не сработала после 0:00');
    else ok(p, 'autoPass', 'автопередача срабатывает');
  },
  async longGame(p, page) {
    await start(page);
    await page.clock.fastForward(3 * 3600 * 1000 + 61000);
    await page.clock.runFor(1000);
    const t = await activeTime(page);
    if (!/^3:0[12]:\d\d$/.test(t)) note(p, 'longGame', 'P1', `после ~3 ч показывает ${t}`);
    await layoutIssues(page, p, 'longGame', '3 часа на таймере'); await shot(page, p, 'long');
    await page.locator('.pause-button').click();
    await page.clock.runFor(60000);
    if ((await activeTime(page)) !== t) note(p, 'longGame', 'P1', 'время идёт на паузе');
    ok(p, 'longGame', 'длинная партия, пауза');
  },
  async resume(p, page) {
    await setTimer(page, 5, 0, false); await start(page);
    await page.clock.runFor(7000);
    const t = await activeTime(page), n = await activeName(page);
    await page.reload(); await page.waitForTimeout(300);
    if (await page.locator('.setup').count()) { note(p, 'resume', 'P1', 'после перезапуска партия не восстановилась'); return; }
    const t2 = await activeTime(page), n2 = await activeName(page);
    if (t !== t2 || n !== n2) note(p, 'resume', 'P1', `после перезапуска состояние отличается: ${n} ${t} → ${n2} ${t2}`);
    if (!(await page.locator('.pane-active.paused').count())) note(p, 'resume', 'P2', 'после перезапуска партия не на паузе');
    await shot(page, p, 'resumed');
    await page.locator('.pause-button').click(); await page.clock.runFor(2000);
    if ((await activeTime(page)) === t2) note(p, 'resume', 'P1', 'после «Продолжить» время не идёт');
    else ok(p, 'resume', 'партия переживает перезапуск, продолжается');
  },
  async edgeInput(p, page) {
    const names = page.locator('.setup-name input');
    await names.nth(0).fill('');
    await names.nth(1).fill('😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀👨‍👩‍👧‍👦');
    const len = await names.nth(1).inputValue();
    if ([...new Intl.Segmenter().segment(len)].length > 15) note(p, 'edgeInput', 'P2', 'имя длиннее 15 символов');
    await page.locator('.type-card').nth(1).click();
    const inp = page.locator('.time-input');
    await inp.nth(0).fill(''); await inp.nth(0).fill('99999'); await inp.nth(1).fill(''); await inp.nth(1).fill('99'); await inp.nth(1).blur();
    const m = await inp.nth(0).inputValue(), s = await inp.nth(1).inputValue();
    if (+m > 600 || +s > 59) note(p, 'edgeInput', 'P1', `лимиты минут/секунд не работают: ${m}:${s}`);
    await inp.nth(0).fill(''); await inp.nth(1).fill(''); await inp.nth(1).blur();
    const m2 = await inp.nth(0).inputValue(), s2 = await inp.nth(1).inputValue();
    if (+m2 * 60 + +s2 < 10) note(p, 'edgeInput', 'P3', `пустое время превращается в ${m2}:${s2} без объяснения`);
    await inp.nth(0).fill('-5'); await inp.nth(0).blur();
    await page.locator('.setup-row').filter({ hasText: /./ }).first();
    await layoutIssues(page, p, 'edgeInput', 'настройка с крайними значениями'); await shot(page, p, 'edge');
    await start(page);
    const nm = await activeName(page);
    if (!nm.trim()) note(p, 'edgeInput', 'P1', 'пустое имя осталось пустым');
    await layoutIssues(page, p, 'edgeInput', 'игра с длинными именами/эмодзи');
    ok(p, 'edgeInput', 'крайние значения в полях');
  },
  async adjust(p, page) {
    await setTimer(page, 3, 0, false); await start(page);
    const row = page.locator('.adjust-btn');
    const name0 = await activeName(page);
    for (let i = 0; i < 4; i++) await row.nth(0).click(); // −1:00 ×4
    if ((await activeTime(page)) !== '0:00') note(p, 'adjust', 'P2', `после −4 мин от 3:00 показывает ${await activeTime(page)}`);
    if ((await activeName(page)) !== name0) note(p, 'adjust', 'P1', 'кнопка коррекции передала ход');
    await row.nth(3).click(); await row.nth(2).click();
    if ((await activeTime(page)) !== '1:10') note(p, 'adjust', 'P2', `+1:00 и +0:10 дали ${await activeTime(page)}`);
    await row.nth(4).click();
    if ((await activeTime(page)) === '3:00') note(p, 'adjust', 'P1', 'сброс сработал с первого нажатия, без подтверждения');
    await row.nth(4).click();
    if ((await activeTime(page)) !== '3:00') note(p, 'adjust', 'P1', `сброс после подтверждения: ${await activeTime(page)}`);
    // промах мимо кнопки внутри полосы коррекции не должен передавать ход
    const box = await page.locator('.adjust-row').boundingBox();
    await page.touchscreen.tap(box.x + 2, box.y + box.height / 2);
    if ((await activeName(page)) !== name0) note(p, 'adjust', 'P1', 'касание в полосе коррекции передало ход');
    ok(p, 'adjust', 'коррекция и сброс');
  },
  async rapid(p, page) {
    await start(page);
    const n = await page.locator('.pane-active').count();
    for (let i = 0; i < 40; i++) { await passTurn(page); await page.clock.runFor(30); }
    const cnt = (await page.evaluate(() => 0));
    if (n !== 1) note(p, 'rapid', 'P0', 'нет активного окна');
    // 40 тапов при 2 игроках → снова первый
    const players = await page.evaluate(() => JSON.parse(localStorage.getItem('board-game-timer-state-v1') || '{}').players?.length);
    const idx = await page.evaluate(() => JSON.parse(localStorage.getItem('board-game-timer-state-v1') || '{}').activeIndex);
    if (players && idx !== 40 % players) note(p, 'rapid', 'P1', `после 40 быстрых тапов активен ${idx}, ожидался ${40 % players}`);
    await layoutIssues(page, p, 'rapid', 'после быстрых тапов');
    ok(p, 'rapid', '40 быстрых тапов');
  },
  async background(p, page) {
    await setTimer(page, 5, 0, false); await start(page); await page.clock.runFor(3000);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    const paused = await page.locator('.pane-active.paused').count();
    if (!paused) note(p, 'background', 'P1', 'при сворачивании игра не ставится на паузу');
    const t = await activeTime(page); await page.clock.runFor(30000);
    if ((await activeTime(page)) !== t) note(p, 'background', 'P1', 'время идёт в фоне');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    if (!(await page.locator('.pane-active.paused').count())) note(p, 'background', 'P2', 'после возврата игра сама пошла без команды');
    // паузу/настройки в произвольном порядке
    for (let i = 0; i < 5; i++) { await page.locator('.pause-button').click(); }
    await page.locator('.settings-button').click(); await page.locator('.pause-button').count();
    await page.locator('.setup-actions button').nth(1).click();
    ok(p, 'background', 'сворачивание, пауза, настройки');
  },
  async kits(p, page) {
    const kits = page.locator('.kit-card'); const n = await kits.count();
    for (let i = 0; i < n; i++) {
      await kits.nth(i).click();
      const bad = await page.evaluate(() => {
        const L = (s) => { const [r, g, b] = s.match(/\d+/g).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const out = [];
        document.querySelectorAll('.setup button,.setup h3,.setup .hint,.setup p,.setup label').forEach((e) => {
          const s = getComputedStyle(e); let bg = s.backgroundColor, el = e;
          while ((/rgba\(.*, 0\)|transparent/.test(bg)) && el.parentElement) { el = el.parentElement; bg = getComputedStyle(el).backgroundColor; }
          if (!e.textContent.trim() || e.classList.contains('swatch')) return;
          const r = (Math.max(L(s.color), L(bg)) + 0.05) / (Math.min(L(s.color), L(bg)) + 0.05);
          if (r < 3) out.push(`${e.textContent.trim().slice(0, 18)} ${r.toFixed(1)}`);
        });
        return out;
      });
      if (bad.length) note(p, 'kits', 'P2', `тема #${i}: низкий контраст в настройке (${bad.slice(0, 3).join('; ')})`);
    }
    await start(page); await page.clock.runFor(500); await shot(page, p, 'kit-game');
    ok(p, 'kits', 'переключение 4 тем');
  },
  async langs(p, page) {
    for (const l of LANGS) {
      await page.locator('#lang-select').selectOption(l);
      await layoutIssues(page, p, 'langs', `язык ${l}, настройка`);
    }
    for (const l of ['de', 'tr', 'ru', 'ja', 'fr']) {
      await page.locator('#lang-select').selectOption(l);
      await page.locator('.type-card').nth(1).click();
      await start(page);
      await layoutIssues(page, p, 'langs', `язык ${l}, игра`);
      await page.locator('.settings-button').click();
    }
    const raw = await page.evaluate(() => /[a-z]+[A-Z][a-zA-Z]+/.test(document.body.innerText) ? document.body.innerText.match(/\b[a-z]+[A-Z][a-zA-Z]+\b/g) : null);
    if (raw) note(p, 'langs', 'P2', `возможны непереведённые ключи: ${raw.slice(0, 3)}`);
    ok(p, 'langs', '13 языков');
  },
  async sixPlayers(p, page) {
    const add = page.locator('.setup-row button').first();
    for (let i = 0; i < 6; i++) if (await add.isEnabled()) await add.click();
    if (await add.isEnabled()) note(p, 'sixPlayers', 'P1', 'можно добавить больше 6 игроков');
    const names = page.locator('.setup-name input');
    for (let i = 0; i < 6; i++) await names.nth(i).fill(`Игрок-герой №${i + 1}🎲`.slice(0, 15));
    await layoutIssues(page, p, 'sixPlayers', 'настройка на 6 игроков');
    const warns = await page.locator('.hint.warn').count();
    await page.locator('.type-card').nth(1).click();
    await start(page); await page.clock.runFor(500);
    for (let i = 0; i < 7; i++) await passTurn(page);
    await layoutIssues(page, p, 'sixPlayers', 'игра на 6'); await shot(page, p, 'six');
    ok(p, 'sixPlayers', `6 игроков (предупреждений о дублях: ${warns})`);
  },
  async reorder(p, page) {
    const names = page.locator('.setup-name input');
    await names.nth(0).fill('Аа'); await names.nth(1).fill('Бб');
    await page.locator('.row-actions button').nth(1).click(); // ▼ первого
    const first = await names.nth(0).inputValue();
    if (first !== 'Бб') note(p, 'reorder', 'P1', 'кнопки порядка не меняют порядок игроков');
    await start(page);
    if ((await activeName(page)) !== 'Бб') note(p, 'reorder', 'P1', 'после перестановки ходит не первый в списке');
    ok(p, 'reorder', 'порядок игроков');
  },
  async a11y(p, page) {
    const bad = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('button,select,input').forEach((e) => {
        const name = e.getAttribute('aria-label') || e.textContent.trim() || (e.id && document.querySelector(`label[for=${e.id}]`)?.textContent) || e.closest('label')?.textContent.trim();
        if (!name) out.push(e.outerHTML.slice(0, 60));
      });
      if (!document.documentElement.lang) out.push('нет html lang');
      if (!document.querySelector('meta[name=theme-color]')) out.push('нет meta theme-color');
      if (!document.querySelector('meta[name=viewport]')) out.push('нет viewport');
      return out;
    });
    bad.forEach((b) => note(p, 'a11y', 'P2', `нет доступного названия/метаданных: ${b}`));
    await start(page);
    const role = await page.evaluate(() => [document.querySelector('.pane-active')?.getAttribute('role'), document.querySelector('.pane-status')?.getAttribute('aria-live')]);
    if (role[0] !== 'button') note(p, 'a11y', 'P2', 'активное окно не объявлено кнопкой');
    // клавиатура: Enter на окне передаёт ход
    const n0 = await activeName(page);
    await page.locator('.pane-active').focus(); await page.keyboard.press('Enter');
    if ((await activeName(page)) === n0) note(p, 'a11y', 'P2', 'Enter на активном окне не передаёт ход');
    ok(p, 'a11y', 'доступные названия, роли, клавиатура');
  },
};

(async () => {
  const browser = await chromium.launch();
  for (const p of personas) {
    for (const sc of p.scenarios) {
      const { ctx, page, errors } = await open(browser, p);
      try { await S[sc](p, page); }
      catch (e) { note(p, sc, 'P0', 'сценарий упал: ' + e.message.split('\n')[0]); await shot(page, p, 'fail-' + sc); }
      errors.forEach((e) => note(p, sc, 'P1', e));
      await ctx.close();
    }
    process.stdout.write(`#${p.id} ${p.name} ✓\n`);
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/findings.json`, JSON.stringify({ findings, passes }, null, 1));
  const uniq = new Map();
  findings.forEach((f) => { const k = f.sev + '|' + f.msg.replace(/\d+/g, '#'); (uniq.get(k) ?? uniq.set(k, []).get(k)).push(f); });
  console.log(`\nНаходок: ${findings.length}, уникальных: ${uniq.size}, сценариев пройдено: ${passes.length}`);
  [...uniq.entries()].sort().forEach(([k, v]) => console.log(`${v[0].sev} ×${v.length} [${[...new Set(v.map((x) => x.id))].slice(0, 8).join(',')}] ${v[0].scenario}: ${v[0].msg}`));
})();
