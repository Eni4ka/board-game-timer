import { describe, it, expect, afterEach } from 'vitest';
import ru from './locales/ru';
import { LANGUAGES, t, setLangPref, lang, loadLangPref, defaultNameIndex } from './index';
import * as locales from './locales-all';

const INTERNAL = ['buildInfo', 'buildVersion', 'buildEnv', 'buildEnvInternal', 'buildDate'];

describe('переводы', () => {
    afterEach(() => setLangPref('auto'));

    it('во всех языках есть все строки интерфейса', () => {
        for (const { code } of LANGUAGES) {
            const d = locales.ALL[code];
            for (const k of Object.keys(ru)) if (!INTERNAL.includes(k)) expect(d[k as keyof typeof ru], `${code}.${k}`).toBeTruthy();
        }
    });
    it('выбор языка переключает тексты и сохраняется', () => {
        setLangPref('de');
        expect(lang()).toBe('de');
        expect(t('start')).toBe('Spiel starten');
        expect(loadLangPref()).toBe('de');
        setLangPref('auto');
        expect(loadLangPref()).toBe('auto');
        expect(lang()).toBe('ru'); // в тестах язык телефона — русский
    });
    it('имя по умолчанию узнаётся на любом языке', () => {
        expect(defaultNameIndex('Игрок 3')).toBe(3);
        expect(defaultNameIndex('Spieler 2')).toBe(2);
        expect(defaultNameIndex('Вася')).toBeNull();
    });
});
