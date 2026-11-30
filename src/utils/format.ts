export function formatTime(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    const mm = h > 0 ? m.toString().padStart(2, '0') : m.toString();
    return (h > 0 ? `${h}:` : '') + `${mm}:${s.toString().padStart(2, '0')}`;
}

const luminance = (hex: string) => {
    const c = (i: number) => {
        const v = parseInt(hex.substr(i, 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * c(1) + 0.7152 * c(3) + 0.0722 * c(5);
};
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Чёрный или белый текст — тот, что контрастнее на этом фоне (#rrggbb). */
export function textOn(hex: string): string {
    const bg = luminance(hex);
    return contrast(bg, luminance('#111111')) >= contrast(bg, 1) ? '#111111' : '#ffffff';
}

import { kitById } from '../theme/kits';

/** Цвета игроков темы по умолчанию. Палитра выбранной темы — kitById(id).players. */
export const PALETTE = kitById(null).players;
