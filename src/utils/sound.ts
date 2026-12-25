const MUTE_KEY = 'board-game-timer-muted';
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } })();
/** Общий выключатель звука на экране таймера: клики, голос и сигнал окончания. */
export const isMuted = () => muted;
export const setMuted = (v: boolean) => {
    muted = v;
    try { if (v) localStorage.setItem(MUTE_KEY, '1'); else localStorage.removeItem(MUTE_KEY); } catch { /* нет хранилища */ }
    if (v && typeof window !== 'undefined') window.speechSynthesis?.cancel();
};

const clickSound = new Audio('sounds/click.wav');
const smallClickSound = new Audio('sounds/small-click.wav');

export const playClick = () => {
    if (muted) return;
    // Позволяет воспроизвести заново даже при быстром нажатии
    clickSound.currentTime = 0;
    clickSound.play().catch((e) => {
        // Иногда браузер может блокировать звук без взаимодействия
        console.warn('Звук не воспроизведён:', e);
    });
};

export const smallPlayClick = () => {
    if (muted) return;
    // Позволяет воспроизвести заново даже при быстром нажатии
    smallClickSound.currentTime = 0;
    smallClickSound.play().catch((e) => {
        // Иногда браузер может блокировать звук без взаимодействия
        console.warn('Звук не воспроизведён:', e);
    });
};
