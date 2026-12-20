import { useRef, useState, useEffect } from 'react';
import './App.css';
import ActivePlayer from './components/ActivePlayer';
import MiniPlayer from './components/MiniPlayer';
import Settings, { type SetupResult } from './components/Settings';
import SettingsIcon from './components/SettingsIcon';
import type { Player } from './types';
import { playClick, smallPlayClick } from './utils/sound';
import { applyKit, kitById, loadKitId, remapColor, saveKitId } from './theme/kits';
import { t, defaultNameIndex, loadLangPref, setLangPref, lang, type LangPref } from './i18n';
import { loadState, saveState } from './utils/storage';
import { crossedAlert, loadVoice, saveVoice, speak, speakAlert, type VoiceChoice } from './utils/voice';
import { track, flushGame, gameStarted, gameRestored, turnPassed, playTick, setKitProperty } from './utils/analytics';

const defaultPlayers = (palette: string[]): Player[] => [
    { name: `${t('player')} 1`, time: 0, color: palette[0] },
    { name: `${t('player')} 2`, time: 0, color: palette[1] },
];

function App() {
    // Восстанавливаем сохранённую партию: игра стоит на паузе, настройки не открываются
    const [saved] = useState(loadState);
    const [kitId, setKitId] = useState(loadKitId);
    const [langPref, setLangPrefState] = useState<LangPref>(loadLangPref);
    const palette = kitById(kitId).players;
    const resumed = !!saved?.started;
    const [players, setPlayers] = useState<Player[]>(() => saved?.players ?? defaultPlayers(kitById(loadKitId()).players));
    const [activeIndex, setActiveIndex] = useState(saved?.activeIndex ?? 0);
    const [paused, setPaused] = useState(resumed);
    const [showSetup, setShowSetup] = useState(!resumed); // при первом запуске сразу открывается быстрая настройка
    const [started, setStarted] = useState(resumed);
    const [mode, setMode] = useState<'stopwatch' | 'timer'>(saved?.mode ?? 'stopwatch');
    const [startTime, setStartTime] = useState(saved?.startTime ?? 300);
    const [autoPass, setAutoPass] = useState(saved?.autoPass ?? false);
    const [voice, setVoice] = useState<VoiceChoice>(loadVoice);

    const running = !paused && !showSetup;

    // Аналитика: восстановленная партия
    useEffect(() => { if (resumed) gameRestored(); }, [resumed]);
    const n = players.length;
    const active = players[activeIndex] ?? players[0];
    const prev = players[(activeIndex - 1 + n) % n];
    const next = players[(activeIndex + 1) % n];

    // Ход времени: считаем по часам устройства, чтобы время не «плыло» при задержках
    useEffect(() => {
        if (!running) return;
        let last = Date.now();
        let acc = 0;
        const id = setInterval(() => {
            const now = Date.now();
            acc += now - last;
            last = now;
            const secs = Math.floor(acc / 1000);
            if (secs < 1) return;
            acc -= secs * 1000;
            playTick(secs);
            // Если время не изменилось (таймер уже на нуле), состояние не трогаем: иначе сбрасывается автопередача хода
            setPlayers((ps) => {
                const cur = ps[activeIndex];
                if (!cur || (mode === 'timer' && cur.time === 0)) return ps;
                return ps.map((p, i) =>
                    i !== activeIndex
                        ? p
                        : { ...p, time: mode === 'timer' ? Math.max(0, p.time - secs) : p.time + secs }
                );
            });
        }, 250);
        return () => clearInterval(id);
    }, [running, activeIndex, mode]);

    useEffect(() => {
        saveState({ players, activeIndex, mode, startTime, autoPass, started });
    }, [players, activeIndex, mode, startTime, autoPass, started]);

    // Сворачивание приложения ставит игру на паузу (звуки и вибрация в фоне не работают)
    useEffect(() => {
        const onHide = () => { if (document.hidden) { setPaused(true); flushGame(); } };
        document.addEventListener('visibilitychange', onHide);
        return () => document.removeEventListener('visibilitychange', onHide);
    }, []);

    // Экран не гаснет, пока идёт игра
    useEffect(() => {
        if (!running) return;
        let lock: { release: () => Promise<void> } | null = null;
        let cancelled = false;
        const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
        wl?.request('screen').then((l) => { if (cancelled) l.release().catch(() => {}); else lock = l; }).catch(() => {});
        return () => { cancelled = true; lock?.release().catch(() => {}); };
    }, [running]);

    // Звуки: «спешите» в последнюю минуту и сигнал окончания времени
    const hurryRef = useRef<HTMLAudioElement | null>(null);
    const hurryOn = useRef(false);
    const finishRef = useRef<HTMLAudioElement | null>(null);
    const finishPlayed = useRef(false);
    const activeTime = active?.time ?? 0;

    useEffect(() => {
        if (!hurryRef.current) {
            hurryRef.current = new Audio('sounds/hurry.mp3');
            hurryRef.current.loop = true;
        }
        const should = mode === 'timer' && running && activeTime <= 60 && activeTime > 0;
        if (should && !hurryOn.current) {
            hurryOn.current = true;
            hurryRef.current.currentTime = 0;
            hurryRef.current.play().catch(() => { hurryOn.current = false; });
        }
        if (!should && hurryOn.current) {
            hurryRef.current.pause();
            hurryRef.current.currentTime = 0;
            hurryOn.current = false;
        }
    }, [activeTime, running, mode]);

    useEffect(() => () => { hurryRef.current?.pause(); }, []);

    useEffect(() => {
        if (!finishRef.current) finishRef.current = new Audio('sounds/time-up.mp3');
        if (mode === 'timer' && running && activeTime === 0 && !finishPlayed.current) {
            finishPlayed.current = true;
            finishRef.current.currentTime = 0;
            finishRef.current.play().catch(() => {});
            track('time_up', { auto_pass: autoPass, players: n });
            try { navigator.vibrate?.([300, 100, 300]); } catch { /* вибрации нет */ }
        }
        if (activeTime > 0) finishPlayed.current = false;
    }, [activeTime, running, mode, autoPass, n]);

    // Голосовые предупреждения: за 5 минут, 2 минуты и 30 секунд до конца времени
    const prevTime = useRef<{ idx: number; time: number }>({ idx: activeIndex, time: activeTime });
    useEffect(() => {
        const p = prevTime.current;
        prevTime.current = { idx: activeIndex, time: activeTime };
        if (!(mode === 'timer' && running) || p.idx !== activeIndex) return;
        const a = crossedAlert(p.time, activeTime);
        if (a) speakAlert(a.key, voice);
    }, [activeTime, activeIndex, running, mode, voice]);

    const changeVoice = (v: VoiceChoice) => {
        setVoice(v);
        saveVoice(v);
        track('voice_change', { voice: v });
        if (v !== 'off') speak(t('voice5min'), v); // короткий пример выбранного голоса
    };

    // Новый ход — сигнал об окончании времени может сработать снова
    useEffect(() => { finishPlayed.current = false; }, [activeIndex]);

    // Автопередача хода, когда у игрока вышло время
    useEffect(() => {
        if (!(autoPass && mode === 'timer' && running && activeTime === 0)) return;
        const id = setTimeout(() => {
            const nextIdx = Array.from({ length: n - 1 }, (_, k) => (activeIndex + 1 + k) % n)
                .find((i) => players[i].time > 0);
            if (nextIdx !== undefined) { turnPassed('auto'); setActiveIndex(nextIdx); }
        }, 1500);
        return () => clearTimeout(id);
    }, [autoPass, mode, running, activeTime, activeIndex, n, players]);

    const [passes, setPasses] = useState(0);
    const pass = (method: 'tap') => {
        setPasses((n) => n + 1);
        playClick();
        turnPassed(method);
        setActiveIndex((i) => (i + 1) % n);
    };

    const startGame = (cfg: SetupResult) => {
        setMode(cfg.mode);
        setStartTime(cfg.startTime);
        setAutoPass(cfg.autoPass);
        setPlayers(cfg.players.map((p) => ({ ...p, time: cfg.mode === 'timer' ? cfg.startTime : 0 })));
        setActiveIndex(0);
        setPaused(false);
        setStarted(true);
        setShowSetup(false);
        gameStarted(cfg.mode, cfg.players.length, cfg.startTime, cfg.autoPass);
    };

    // Смена оформления: цвета игроков переходят на палитру новой темы по номеру
    const changeKit = (id: string) => {
        const from = kitById(kitId).players;
        const kit = applyKit(id);
        saveKitId(kit.id);
        setKitId(kit.id);
        setPlayers((ps) => ps.map((p) => ({ ...p, color: remapColor(p.color, from, kit.players) })));
        track('kit_change', { kit: kit.id, from: kitById(kitId).id });
        setKitProperty(kit.id);
    };

    // Смена языка: интерфейс перерисуется, имена по умолчанию («Игрок 2») переводятся
    const changeLang = (p: LangPref) => {
        const from = lang();
        setLangPref(p);
        setLangPrefState(p);
        setPlayers((ps) => ps.map((pl) => {
            const n = defaultNameIndex(pl.name);
            return n ? { ...pl, name: `${t('player')} ${n}` } : pl;
        }));
        track('language_change', { lang: lang(), from, pref: p });
    };

    const adjust = (delta: number) => {
        track('time_adjust', { delta, mode });
        setPlayers((ps) => ps.map((p, i) => (i === activeIndex ? { ...p, time: Math.max(0, p.time + delta) } : p)));
    };

    const reset = () => {
        track('timer_reset', { mode });
        setPlayers((ps) => ps.map((p, i) => (i === activeIndex ? { ...p, time: mode === 'timer' ? startTime : 0 } : p)));
    };

    return (
        <div className="app">
            <MiniPlayer position="prev" label={t('previous')} name={prev.name} time={prev.time} color={prev.color || palette[0]} />
            <ActivePlayer
                name={active.name}
                time={active.time}
                color={active.color || palette[0]}
                mode={mode}
                paused={paused}
                onPass={() => pass('tap')}
                showTapHint={passes === 0 && !paused}
                onReset={reset}
                onAdjust={adjust}
            />
            <MiniPlayer position="next" label={t('next')} name={next.name} time={next.time} color={next.color || palette[1]} />

            <div className="controls">
                <button
                    className="settings-button ctl"
                    aria-label={t('settings')}
                    onClick={() => { smallPlayClick(); track('setup_open', { started }); setShowSetup(true); }}
                >
                    <SettingsIcon />
                </button>
                <button className="pause-button ctl" onClick={() => { playClick(); track(paused ? 'resume' : 'pause', { mode }); setPaused((p) => !p); }}
                        aria-label={paused ? t('resume') : t('pause')}>
                    {paused ? `▶ ${t('resume')}` : `❚❚ ${t('pause')}`}
                </button>
            </div>

            {showSetup && (
                <div className="modal-overlay">
                    <Settings
                        players={players}
                        mode={mode}
                        startTime={startTime}
                        autoPass={autoPass}
                        canContinue={started}
                        kitId={kitId}
                        onKitChange={changeKit}
                        langPref={langPref}
                        onLangChange={changeLang}
                        voice={voice}
                        onVoiceChange={changeVoice}
                        onStart={startGame}
                        onClose={() => setShowSetup(false)}
                    />
                </div>
            )}
        </div>
    );
}

export default App;
