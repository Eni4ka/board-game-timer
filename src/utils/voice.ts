import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { lang, t } from '../i18n';
import { isMuted } from './sound';

export type VoiceChoice = 'off' | 'female' | 'male';
const KEY = 'board-game-timer-voice';

/** Моменты предупреждения: сколько секунд осталось и какая фраза. */
export const VOICE_ALERTS = [
    { at: 300, key: 'voice5min' },
    { at: 120, key: 'voice2min' },
    { at: 30, key: 'voice30sec' },
] as const;

/** Языки и голоса, для которых в приложении есть записанная озвучка (public/sounds/voice/<язык>-<f|m>-<5|2|30>.mp3). */
const RECORDED = new Set(["de-f", "de-m", "en-f", "en-m", "es-f", "es-m", "fr-f", "fr-m", "it-f", "it-m", "pl-f", "pl-m", "pt-m", "ru-f", "ru-m", "tr-m", "uk-f", "uk-m", "zh-f"]);

export const loadVoice = (): VoiceChoice => {
    try { const v = localStorage.getItem(KEY); return v === 'male' || v === 'off' ? v : 'female'; } catch { return 'female'; }
};
export const saveVoice = (v: VoiceChoice) => { try { localStorage.setItem(KEY, v); } catch { /* нет хранилища */ } };

/** Какое из предупреждений нужно произнести, когда время игрока упало с `from` до `to` (если пересекли порог). */
export const crossedAlert = (from: number, to: number) =>
    VOICE_ALERTS.find((a) => from > a.at && to <= a.at && to > 0);

// У голосов Google TTS пол указан в имени: «en-us-x-sfg#female_1-local», «ru-ru-x-dfc#male_2-local»
const FEMALE_HINT = /female|woman|femme|mujer|frau|donna|kobiet|kadın|жен|女|여/i;
const MALE_HINT = /(^|[^a-z])male|(^|[^a-z])man([^a-z]|$)|homme|hombre|männ|uomo|mężczyzn|erkek|муж|男|남/i;

type V = { name: string; lang: string; localService?: boolean };

const pickIndex = (voices: V[], l: string, choice: 'female' | 'male') => {
    const norm = (v: V) => v.lang.toLowerCase().replace('_', '-');
    const same = voices.map((v, i) => ({ v, i })).filter(({ v }) => norm(v).startsWith(l));
    if (!same.length) return -1;
    const want = choice === 'female' ? FEMALE_HINT : MALE_HINT;
    const other = choice === 'female' ? MALE_HINT : FEMALE_HINT;
    const local = same.filter(({ v }) => v.localService !== false);
    const pool = local.length ? local : same;
    return (pool.find(({ v }) => want.test(v.name) && !other.test(v.name)) ?? pool.find(({ v }) => !other.test(v.name)) ?? pool[0]).i;
};

const PITCH = { female: 1.1, male: 0.8 } as const;
const RATE = 0.92;
const VOLUME = 0.7;

/** Спокойная озвучка: на телефоне через родной синтезатор речи Android, в браузере через speechSynthesis. */
export const speak = async (text: string, choice: VoiceChoice = loadVoice()) => {
    if (choice === 'off') return;
    const l = lang();
    try {
        if (Capacitor.isNativePlatform()) {
            const { voices } = await TextToSpeech.getSupportedVoices();
            const idx = pickIndex(voices, l, choice);
            await TextToSpeech.speak({
                text, lang: idx >= 0 ? voices[idx].lang : l, rate: RATE, pitch: PITCH[choice], volume: VOLUME,
                voice: idx >= 0 ? idx : undefined, queueStrategy: 0,
            });
            return;
        }
        const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
        if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
        const u = new SpeechSynthesisUtterance(text);
        const vs = synth.getVoices();
        const idx = pickIndex(vs, l, choice);
        u.lang = l;
        if (idx >= 0) { u.voice = vs[idx]; u.lang = vs[idx].lang; }
        u.rate = RATE; u.volume = VOLUME; u.pitch = PITCH[choice];
        synth.cancel();
        synth.speak(u);
    } catch (e) { console.warn('Голос не воспроизведён:', e); }
};

const FILE_ID = { voice5min: '5', voice2min: '2', voice30sec: '30' } as const;
let current: HTMLAudioElement | null = null;

/** Записанный голос из самого приложения; false, если для языка и тембра записи нет. */
const playRecorded = (key: keyof typeof FILE_ID, choice: 'female' | 'male') => {
    const tag = `${lang()}-${choice === 'female' ? 'f' : 'm'}`;
    if (!RECORDED.has(tag)) return false;
    current?.pause();
    const a = new Audio(`sounds/voice/${tag}-${FILE_ID[key]}.mp3`);
    a.volume = 0.8;
    current = a;
    a.play().catch((e) => console.warn('Голос не воспроизведён:', e));
    return true;
};

/** Предупреждение голосом: сначала запись, если её нет для языка и тембра, то синтезатор речи телефона. */
export const speakAlert = (key: keyof typeof FILE_ID, choice: VoiceChoice = loadVoice()) => {
    if (choice === 'off' || isMuted()) return;
    if (!playRecorded(key, choice)) void speak(t(key), choice);
};
