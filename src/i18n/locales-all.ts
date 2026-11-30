import type { Dict } from './locales/ru';
import ru from './locales/ru';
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

/** Все словари — для тестов полноты переводов. */
export const ALL: Record<string, Partial<Dict>> = { ru, en, es, pt, de, fr, it, pl, tr, uk, ja, ko, zh };
