import { lang, t } from '../i18n';

export type VoiceChoice = 'off' | 'female' | 'male';
const KEY = 'board-game-timer-voice';

/** Моменты предупреждения: сколько секунд осталось и какая фраза. */
export const VOICE_ALERTS = [
    { at: 300, key: 'voice5min' },
    { at: 120, key: 'voice2min' },
    { at: 30, key: 'voice30sec' },
] as const;

export const loadVoice = (): VoiceChoice => {
    try { const v = localStorage.getItem(KEY); return v === 'male' || v === 'off' ? v : 'female'; } catch { return 'female'; }
};
export const saveVoice = (v: VoiceChoice) => { try { localStorage.setItem(KEY, v); } catch { /* нет хранилища */ } };

/** Какое из предупреждений нужно произнести, когда время игрока упало с `from` до `to` (если пересекли порог). */
export const crossedAlert = (from: number, to: number) =>
    VOICE_ALERTS.find((a) => from > a.at && to <= a.at && to > 0);

const FEMALE_HINT = /female|woman|femme|mujer|frau|donna|kobiet|kadın|жен|女|여/i;
const MALE_HINT = /\bmale\b|\bman\b|homme|hombre|männ|uomo|mężczyzn|erkek|муж|男|남/i;
// Типичные кодовые имена мужских голосов Google TTS на Android (en-us-x-iom и др.) в расчёт не берём: они не документированы.

const pickVoice = (voices: SpeechSynthesisVoice[], l: string, choice: 'female' | 'male') => {
    const same = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(l));
    const pool = same.length ? same : voices;
    const want = choice === 'female' ? FEMALE_HINT : MALE_HINT;
    const other = choice === 'female' ? MALE_HINT : FEMALE_HINT;
    return pool.find((v) => want.test(v.name) && !other.test(v.name)) ?? pool.find((v) => v.localService && !other.test(v.name)) ?? pool[0];
};

/** Спокойная озвучка встроенным синтезатором речи: тихо, без спешки. Женский и мужской тембр различаются высотой тона. */
export const speak = (text: string, choice: VoiceChoice = loadVoice()) => {
    if (choice === 'off') return;
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
        const l = lang();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = l;
        const v = pickVoice(synth.getVoices(), l, choice);
        if (v) { u.voice = v; u.lang = v.lang; }
        u.rate = 0.92;
        u.volume = 0.7;
        u.pitch = choice === 'female' ? 1.1 : 0.75;
        synth.cancel();
        synth.speak(u);
    } catch { /* синтезатора нет */ }
};

export const speakAlert = (key: (typeof VOICE_ALERTS)[number]['key'], choice: VoiceChoice = loadVoice()) => speak(t(key), choice);
