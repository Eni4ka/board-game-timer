import ru, { type Dict } from './locales/ru';
import en from './locales/en';
import es from './locales/es';
import pt from './locales/pt';
import de from './locales/de';
import fr from './locales/fr';
import it from './locales/it';
import pl from './locales/pl';
import tr from './locales/tr';
import uk from './locales/uk';
import ja from './locales/ja';
import ko from './locales/ko';
import zh from './locales/zh';

/** Языки в настройках — названия на самих языках, в порядке распространённости среди пользователей Android. */
export const LANGUAGES = [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Español' },
    { code: 'pt', name: 'Português' },
    { code: 'ru', name: 'Русский' },
    { code: 'de', name: 'Deutsch' },
    { code: 'fr', name: 'Français' },
    { code: 'it', name: 'Italiano' },
    { code: 'pl', name: 'Polski' },
    { code: 'tr', name: 'Türkçe' },
    { code: 'uk', name: 'Українська' },
    { code: 'ja', name: '日本語' },
    { code: 'ko', name: '한국어' },
    { code: 'zh', name: '中文（简体）' },
] as const;
export type LangCode = (typeof LANGUAGES)[number]['code'];
export type LangPref = LangCode | 'auto';

const DICTS: Record<LangCode, Partial<Dict>> = { en, es, pt, ru, de, fr, it, pl, tr, uk, ja, ko, zh };
const KEY = 'board-game-timer-lang';

const isLang = (s: string): s is LangCode => s in DICTS;

/** Язык телефона, если он есть среди переводов, иначе английский. */
export const systemLang = (): LangCode => {
    const n = (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase().slice(0, 2);
    return isLang(n) ? n : 'en';
};

export const loadLangPref = (): LangPref => {
    try { const v = localStorage.getItem(KEY); return v && isLang(v) ? v : 'auto'; } catch { return 'auto'; }
};

const resolve = (p: LangPref): LangCode => (p === 'auto' ? systemLang() : p);
let current: LangCode = resolve(loadLangPref());

/** Текущий язык интерфейса. */
export const lang = (): LangCode => current;

/** Сохраняет выбор и переключает язык; вызывающий компонент перерисовывается сам. */
export function setLangPref(p: LangPref) {
    try { if (p === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch { /* нет хранилища */ }
    current = resolve(p);
    applyDocumentLang();
}

export function applyDocumentLang() {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = current;
    document.title = t('appTitle');
}

export const t = (key: keyof Dict): string => DICTS[current][key] ?? en[key];

/** Имя по умолчанию («Игрок 2») на всех языках — чтобы переименовать при смене языка. */
export const defaultNameIndex = (name: string): number | null => {
    for (const d of Object.values(DICTS)) {
        const p = d.player ?? en.player;
        const m = name.match(new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (\\d+)$`));
        if (m) return +m[1];
    }
    return null;
};
