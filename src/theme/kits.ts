import data from './kits.json';

/** Токены одной темы. Каждый превращается в CSS-переменную: surface2 → --surface-2, onPrimary → --on-primary. */
export type Tokens = {
    bg: string; surface: string; surface2: string; text: string; text2: string; border: string;
    primary: string; onPrimary: string; success: string; onSuccess: string;
    danger: string; dangerText: string; warnText: string; focus: string; paneRing: string; alarm: string; overlay: string;
    adjustBg: string; adjustText: string; adjustBorder: string; timeUpBg: string; timeUpText: string; warnTime: string;
};
export type Kit = {
    id: string; name: string; description: string; personas: string[];
    players: string[]; light: Tokens; dark: Tokens;
};

export const KIT_NAME: string = data.kitName;
export const KITS: Kit[] = data.themes as Kit[];
export const DEFAULT_KIT_ID: string = KITS.some((k) => k.id === data.default) ? data.default : KITS[0].id;

export const kitById = (id: string | null | undefined): Kit => KITS.find((k) => k.id === id) ?? KITS.find((k) => k.id === DEFAULT_KIT_ID)!;

const KEY = 'board-game-timer-kit';
export const loadKitId = (): string => {
    try { return kitById(localStorage.getItem(KEY)).id; } catch { return DEFAULT_KIT_ID; }
};
export const saveKitId = (id: string) => { try { localStorage.setItem(KEY, id); } catch { /* нет хранилища */ } };

const cssVar = (k: string) => `--${k.replace(/([A-Z])/g, '-$1').replace(/(\d+)/g, '-$1').toLowerCase()}`;
const block = (t: Tokens) => Object.entries(t).map(([k, v]) => `${cssVar(k)}: ${v};`).join(' ');

/** CSS темы: тёмные токены по умолчанию, светлые — если телефон в светлой теме. */
export const kitCss = (kit: Kit) =>
    `:root { ${block(kit.dark)} }\n@media (prefers-color-scheme: light) { :root { ${block(kit.light)} } }`;

/** Применяет тему ко всему приложению: CSS-переменные, атрибут data-kit, цвет системной панели. */
export function applyKit(id: string): Kit {
    const kit = kitById(id);
    if (typeof document === 'undefined') return kit;
    let style = document.getElementById('kit-style') as HTMLStyleElement | null;
    if (!style) {
        style = document.createElement('style');
        style.id = 'kit-style';
        document.head.appendChild(style);
    }
    style.textContent = kitCss(kit);
    document.documentElement.dataset.kit = kit.id;
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
        m.content = m.media.includes('light') ? kit.light.bg : kit.dark.bg;
    });
    return kit;
}

/** Переносит цвет игрока из старой палитры в новую по номеру; свой цвет оставляет как есть. */
export function remapColor(color: string | undefined, from: string[], to: string[]): string | undefined {
    if (!color) return color;
    const i = from.findIndex((c) => c.toLowerCase() === color.toLowerCase());
    return i >= 0 && to[i] ? to[i] : color;
}
