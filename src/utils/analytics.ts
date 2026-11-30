import { Capacitor } from '@capacitor/core';
import { BUILD } from './build';
import { loadKitId } from '../theme/kits';

/**
 * Слой аналитики. В Android-приложении события уходят в Firebase (initAnalytics),
 * в веб-версии и тестах — никуда (в режиме разработки печатаются в консоль).
 * Список событий и целевые показатели: docs/metrics.md.
 */
export type Params = Record<string, string | number | boolean>;
export type Sink = (name: string, params: Params) => void;

let sink: Sink | null = null;
export const setAnalyticsSink = (s: Sink | null) => { sink = s; };

/** Подключает Firebase Analytics. Только в Android-приложении; веб-версия ничего не отправляет. */
export async function initAnalytics() {
    if (!Capacitor.isNativePlatform()) return;
    try {
        const { FirebaseAnalytics } = await import('@capacitor-firebase/analytics');
        await FirebaseAnalytics.setUserProperty({ key: 'build_env', value: BUILD.env || 'production' });
        await FirebaseAnalytics.setUserProperty({ key: 'app_version', value: BUILD.version });
        await FirebaseAnalytics.setUserProperty({ key: 'ui_kit', value: loadKitId() });
        setAnalyticsSink((name, params) => { FirebaseAnalytics.logEvent({ name, params }).catch(() => {}); });
    } catch (e) {
        console.warn('Аналитика не подключилась:', e);
    }
}

const launchedAt = Date.now();

const platform = () => { try { return Capacitor.getPlatform(); } catch { return 'web'; } };

export function track(name: string, params: Params = {}) {
    const p: Params = { ...params, app_version: BUILD.version, build_env: BUILD.env || 'production', platform: platform() };
    if (import.meta.env.DEV && import.meta.env.MODE !== 'test') console.debug('[analytics]', name, p);
    try { sink?.(name, p); } catch { /* аналитика не должна ломать игру */ }
}

/** Выбранная тема оформления — свойство пользователя, чтобы сравнивать поведение по типажам. */
export function setKitProperty(kit: string) {
    if (!Capacitor.isNativePlatform()) return;
    import('@capacitor-firebase/analytics')
        .then(({ FirebaseAnalytics }) => FirebaseAnalytics.setUserProperty({ key: 'ui_kit', value: kit }))
        .catch(() => {});
}

// --- Партия: id сохраняется, чтобы восстановленная игра считалась той же партией ---
const GAME_KEY = 'board-game-timer-analytics-game';
type Game = { id: string; mode: string; players: number };

const loadGame = (): Game | null => {
    try { const g = JSON.parse(localStorage.getItem(GAME_KEY) ?? 'null'); return g && typeof g.id === 'string' ? g : null; } catch { return null; }
};
const saveGame = (g: Game) => { try { localStorage.setItem(GAME_KEY, JSON.stringify(g)); } catch { /* нет хранилища */ } };
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

let game: Game | null = loadGame();
let turns = 0;
let seconds = 0;

/**
 * game_summary отправляется отрезками: при сворачивании приложения и при начале новой партии.
 * Итог партии = сумма отрезков с одним game_id.
 */
export function flushGame() {
    if (game && (turns > 0 || seconds > 0)) {
        track('game_summary', { game_id: game.id, mode: game.mode, players: game.players, turns, play_seconds: seconds });
    }
    turns = 0;
    seconds = 0;
}

export function gameStarted(mode: string, players: number, startTime: number, autoPass: boolean) {
    flushGame();
    game = { id: newId(), mode, players };
    saveGame(game);
    track('game_start', {
        game_id: game.id, mode, players, start_time: startTime, auto_pass: autoPass,
        seconds_since_launch: Math.round((Date.now() - launchedAt) / 1000),
    });
}

export function gameRestored() {
    if (game) track('game_restored', { game_id: game.id, mode: game.mode, players: game.players });
}

export function turnPassed(method: 'tap' | 'button' | 'auto') {
    turns++;
    track('turn_pass', { method, game_id: game?.id ?? '' });
}

export function playTick(secs: number) { seconds += secs; }

/** Только для тестов */
export function _resetAnalytics() { game = null; turns = 0; seconds = 0; sink = null; }
