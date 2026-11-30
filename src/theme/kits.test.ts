import { describe, it, expect } from 'vitest';
import { KITS, DEFAULT_KIT_ID, kitById, kitCss, remapColor, type Tokens } from './kits';

const lum = (hex: string) => {
    const c = (i: number) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * c(1) + 0.7152 * c(3) + 0.0722 * c(5);
};
const cr = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const KEYS: (keyof Tokens)[] = ['bg', 'surface', 'surface2', 'text', 'text2', 'border', 'primary', 'onPrimary', 'success', 'onSuccess',
    'danger', 'dangerText', 'warnText', 'focus', 'paneRing', 'alarm', 'overlay', 'adjustBg', 'adjustText', 'adjustBorder',
    'timeUpBg', 'timeUpText', 'warnTime'];

describe('темы оформления', () => {
    it('тема по умолчанию существует, id уникальны', () => {
        expect(kitById(DEFAULT_KIT_ID).id).toBe(DEFAULT_KIT_ID);
        expect(new Set(KITS.map((k) => k.id)).size).toBe(KITS.length);
    });

    for (const kit of KITS) {
        describe(kit.name, () => {
            it('6 разных цветов игроков', () => {
                expect(kit.players).toHaveLength(6);
                expect(new Set(kit.players.map((c) => c.toLowerCase())).size).toBe(6);
            });
            for (const scheme of ['light', 'dark'] as const) {
                const t = kit[scheme];
                it(`${scheme}: все токены на месте`, () => {
                    for (const k of KEYS) expect(t[k], k).toBeTruthy();
                });
                it(`${scheme}: контраст текста и кнопок`, () => {
                    expect(cr(t.text, t.bg)).toBeGreaterThanOrEqual(7);
                    expect(cr(t.text, t.surface)).toBeGreaterThanOrEqual(7);
                    expect(cr(t.text2, t.bg)).toBeGreaterThanOrEqual(4.5);
                    expect(cr(t.onPrimary, t.primary)).toBeGreaterThanOrEqual(4.5);
                    expect(cr(t.onSuccess, t.success)).toBeGreaterThanOrEqual(4.5);
                    expect(cr(t.adjustText, t.adjustBg)).toBeGreaterThanOrEqual(7);
                    expect(cr(t.timeUpText, t.timeUpBg)).toBeGreaterThanOrEqual(4.5);
                });
                it(`${scheme}: время последней минуты читается на всех цветах игроков`, () => {
                    for (const p of kit.players) expect(cr(t.warnTime, p), p).toBeGreaterThanOrEqual(3);
                });
            }
            it('текст на плашках игроков читается', () => {
                for (const p of kit.players) expect(Math.max(cr(p, '#111111'), cr(p, '#ffffff')), p).toBeGreaterThanOrEqual(4.5);
            });
        });
    }

    it('CSS темы: тёмные токены по умолчанию и светлые по теме телефона', () => {
        const css = kitCss(kitById(DEFAULT_KIT_ID));
        expect(css).toContain('--surface-2:');
        expect(css).toContain('--on-primary:');
        expect(css).toContain('@media (prefers-color-scheme: light)');
    });

    it('цвет игрока переходит в новую палитру по номеру, свой цвет не меняется', () => {
        expect(remapColor('#BBB', ['#aaa', '#bbb'], ['#111', '#222'])).toBe('#222');
        expect(remapColor('#123456', ['#aaa'], ['#111'])).toBe('#123456');
    });
});
