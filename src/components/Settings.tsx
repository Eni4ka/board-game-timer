import { useEffect, useRef, useState } from 'react';
import { t, defaultNameIndex, LANGUAGES, type LangPref } from '../i18n';
import { KITS, kitById, remapColor } from '../theme/kits';

const KIT_KEYS = { classic: 'kitClassic', 'warm-evening': 'kitWarmEvening', neon: 'kitNeon', dungeon: 'kitDungeon' } as const;
const kitLabel = (id: string, fallback: string) => (id in KIT_KEYS ? t(KIT_KEYS[id as keyof typeof KIT_KEYS]) : fallback);
import { clampName, nameLength, NAME_MAX } from '../utils/names';
import { MAX_PLAYERS, MIN_SECONDS, MAX_SECONDS, loadDraft, saveDraft, clearDraft } from '../utils/storage';
import { BUILD, showBuildInfo, formatBuildDate } from '../utils/build';
import type { Player } from '../types';
import type { VoiceChoice } from '../utils/voice';

export type SetupResult = { players: Player[]; mode: 'stopwatch' | 'timer'; startTime: number; autoPass: boolean };

type Props = {
    players: Player[];
    mode: 'stopwatch' | 'timer';
    startTime: number;
    autoPass: boolean;
    canContinue: boolean;
    kitId: string;
    onKitChange: (id: string) => void;
    langPref: LangPref;
    onLangChange: (p: LangPref) => void;
    voice: VoiceChoice;
    onVoiceChange: (v: VoiceChoice) => void;
    onStart: (cfg: SetupResult) => void;
    onClose: () => void;
};

type Row = Player & { id: number };

const QUICK_MINUTES = [1, 3, 5, 10, 15, 30];

const digits = (s: string) => s.replace(/\D/g, '').slice(0, 3);
const clampSeconds = (total: number) => Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, total));

const Settings = ({ players, mode, startTime, autoPass, canContinue, kitId, onKitChange, langPref, onLangChange, voice, onVoiceChange, onStart, onClose }: Props) => {
    const PALETTE = kitById(kitId).players;
    const [draft] = useState(loadDraft);
    const [list, setList] = useState<Row[]>((draft?.players ?? players).map((p, i) => ({ ...p, id: i })));
    const nextId = useRef((draft?.players ?? players).length);
    const [m, setM] = useState(draft?.mode ?? mode);
    const [mins, setMins] = useState(draft?.mins ?? String(Math.floor(startTime / 60)));
    const [secs, setSecs] = useState(draft?.secs ?? String(startTime % 60));
    const [auto, setAuto] = useState(draft?.autoPass ?? autoPass);

    // Всё, что меняют в настройке, сразу сохраняется
    useEffect(() => {
        saveDraft({ players: list.map(({ name, time, color }) => ({ name, time, color })), mode: m, mins, secs, autoPass: auto });
    }, [list, m, mins, secs, auto]);

    // Смена темы прямо в настройке: цвета в списке игроков тоже переходят на новую палитру
    const prevPalette = useRef(PALETTE);
    useEffect(() => {
        const from = prevPalette.current;
        if (from === PALETTE) return;
        prevPalette.current = PALETTE;
        setList((prev) => prev.map((p) => ({ ...p, color: remapColor(p.color, from, PALETTE) })));
    }, [PALETTE]);

    // Смена языка: имена по умолчанию в списке тоже переводятся
    const changeLang = (p: LangPref) => {
        onLangChange(p);
        setList((prev) => prev.map((pl) => {
            const n = defaultNameIndex(pl.name);
            return n ? { ...pl, name: `${t('player')} ${n}` } : pl;
        }));
    };

    const total = () => clampSeconds((parseInt(mins, 10) || 0) * 60 + Math.min(59, parseInt(secs, 10) || 0));
    const normalize = () => {
        const tot = total();
        setMins(String(Math.floor(tot / 60)));
        setSecs(String(tot % 60));
    };
    const setTotal = (tot: number) => { setMins(String(Math.floor(tot / 60))); setSecs(String(tot % 60)); };

    const patch = (i: number, p: Partial<Player>) =>
        setList((prev) => prev.map((x, idx) => (idx === i ? { ...x, ...p } : x)));

    const add = () => {
        if (list.length >= MAX_PLAYERS) return;
        const n = list.length;
        // выбираем первый свободный цвет палитры
        const used = new Set(list.map((p) => p.color));
        const color = PALETTE.find((c) => !used.has(c)) ?? PALETTE[n % PALETTE.length];
        setList([...list, { id: nextId.current++, name: `${t('player')} ${n + 1}`, time: 0, color }]);
    };
    const removeAt = (i: number) => { if (list.length > 2) setList(list.filter((_, idx) => idx !== i)); };
    const move = (i: number, d: -1 | 1) => {
        const j = i + d;
        if (j < 0 || j >= list.length) return;
        const copy = [...list];
        [copy[i], copy[j]] = [copy[j], copy[i]];
        setList(copy);
    };

    const nameKey = (s: string) => s.trim().toLowerCase();
    const nameCounts = new Map<string, number>();
    list.forEach((p) => nameCounts.set(nameKey(p.name), (nameCounts.get(nameKey(p.name)) ?? 0) + 1));
    const colorCounts = new Map<string, number>();
    list.forEach((p) => colorCounts.set(p.color ?? '', (colorCounts.get(p.color ?? '') ?? 0) + 1));

    const start = () => {
        // пустые имена → «Игрок N», дубликаты → добавляем номер
        const seen = new Map<string, number>();
        const result: Player[] = list.map((p, i) => {
            let name = p.name.trim() || `${t('player')} ${i + 1}`;
            const k = nameKey(name);
            const c = (seen.get(k) ?? 0) + 1;
            seen.set(k, c);
            if (c > 1) name = `${name} ${c}`;
            return { name, time: 0, color: p.color };
        });
        clearDraft();
        onStart({ players: result, mode: m, startTime: total(), autoPass: auto });
    };

    const curTotal = total();

    return (
        <div className="setup" role="dialog" aria-label={t('setupTitle')}>
            <h2>{t('setupTitle')}</h2>

            <section>
                <h3>{t('players')} ({list.length})</h3>
                {list.map((p, i) => {
                    const nameDup = p.name.trim() !== '' && (nameCounts.get(nameKey(p.name)) ?? 0) > 1;
                    const colorDup = (colorCounts.get(p.color ?? '') ?? 0) > 1;
                    return (
                        <div key={p.id} className="setup-player">
                            <div className="setup-name">
                                <input
                                    type="text"
                                    aria-label={`${t('name')} ${i + 1}`}
                                    value={p.name}
                                    placeholder={`${t('player')} ${i + 1}`}
                                    onChange={(e) => patch(i, { name: clampName(e.target.value) })}
                                />
                                <span className="counter">{nameLength(p.name)}/{NAME_MAX}</span>
                            </div>
                            <div className="row-actions">
                                <button aria-label={`${t('moveUp')} ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)}>▲</button>
                                <button aria-label={`${t('moveDown')} ${i + 1}`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>▼</button>
                                <button className="danger-icon" aria-label={`${t('removeNamed')} ${i + 1}`} disabled={list.length <= 2} onClick={() => removeAt(i)}>✕</button>
                            </div>
                            <div className="swatches">
                                {PALETTE.map((c) => {
                                    const on = (p.color || PALETTE[0]).toLowerCase() === c.toLowerCase();
                                    return (
                                        <button key={c} className={`swatch ${on ? 'on' : ''}`} style={{ background: c }}
                                                aria-label={c} aria-pressed={on} onClick={() => patch(i, { color: c })}>
                                            {on ? '✓' : ''}
                                        </button>
                                    );
                                })}
                                <label className="swatch swatch-custom" title={t('customColor')}>
                                    <span aria-hidden="true">…</span>
                                    <input
                                        type="color"
                                        aria-label={`${t('color')} ${i + 1}`}
                                        value={p.color || PALETTE[0]}
                                        onChange={(e) => patch(i, { color: e.target.value })}
                                    />
                                </label>
                            </div>
                            {(nameDup || colorDup) && (
                                <div className="hint warn" role="note">
                                    {nameDup && t('nameTaken')}{nameDup && colorDup && ' · '}{colorDup && t('colorTaken')}
                                </div>
                            )}
                        </div>
                    );
                })}
                <div className="setup-row">
                    <button onClick={add} disabled={list.length >= MAX_PLAYERS}>＋ {t('addPlayer')}</button>
                </div>
            </section>

            <section>
                <h3>{t('type')}</h3>
                <button className={`type-card ${m === 'stopwatch' ? 'selected' : ''}`} onClick={() => setM('stopwatch')}>
                    <b>{t('stopwatch')}</b><span>{t('stopwatchDesc')}</span>
                </button>
                <button className={`type-card ${m === 'timer' ? 'selected' : ''}`} onClick={() => setM('timer')}>
                    <b>{t('timer')}</b><span>{t('timerDesc')}</span>
                </button>
            </section>

            <section>
                <h3>{t('params')}</h3>
                {m === 'timer' ? (
                    <>
                        <div className="field-label">{t('minutes')}</div>
                        <div className="setup-row time-row">
                            <input
                                type="number"
                                inputMode="numeric"
                                className="time-input"
                                aria-label={t('minutesShort')}
                                min={0}
                                max={600}
                                value={mins}
                                onChange={(e) => setMins(digits(e.target.value))}
                                onFocus={(e) => e.target.select()}
                                onBlur={normalize}
                            />
                            <span>{t('minutesShort')}</span>
                            <input
                                type="number"
                                inputMode="numeric"
                                className="time-input"
                                aria-label={t('seconds')}
                                min={0}
                                max={59}
                                value={secs}
                                onChange={(e) => setSecs(digits(e.target.value))}
                                onFocus={(e) => e.target.select()}
                                onBlur={normalize}
                            />
                            <span>{t('seconds')}</span>
                        </div>
                        <div className="hint">{t('rangeHint')}</div>
                        <div className="setup-row chips">
                            {QUICK_MINUTES.map((q) => (
                                <button key={q} className={curTotal === q * 60 ? 'selected' : ''} onClick={() => setTotal(q * 60)}>{q}</button>
                            ))}
                        </div>
                        <label className="check">
                            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
                            <span>{t('autoPass')}</span>
                        </label>
                    </>
                ) : (
                    <p>{t('noParams')}</p>
                )}
            </section>

            <section>
                <h3>{t('appearance')}</h3>
                <div className="kits" role="radiogroup" aria-label={t('appearance')}>
                    {KITS.map((k) => (
                        <button
                            key={k.id}
                            role="radio"
                            aria-checked={k.id === kitId}
                            className={`kit-card ${k.id === kitId ? 'selected' : ''}`}
                            onClick={() => onKitChange(k.id)}
                        >
                            {kitLabel(k.id, k.name)}
                        </button>
                    ))}
                </div>
            </section>

            <section>
                <h3><label htmlFor="lang-select">{t('language')}</label></h3>
                <select
                    id="lang-select"
                    className="lang-select"
                    value={langPref}
                    onChange={(e) => changeLang(e.target.value as LangPref)}
                >
                    <option value="auto">{t('languageAuto')}</option>
                    {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
                </select>
            </section>

            <section>
                <h3>{t('voiceTitle')}</h3>
                <div className="kits" role="radiogroup" aria-label={t('voiceTitle')}>
                    {(['female', 'male', 'off'] as const).map((v) => (
                        <button key={v} role="radio" aria-checked={voice === v}
                                className={`kit-card ${voice === v ? 'selected' : ''}`} onClick={() => onVoiceChange(v)}>
                            {t(v === 'female' ? 'voiceFemale' : v === 'male' ? 'voiceMale' : 'voiceOff')}
                        </button>
                    ))}
                </div>
            </section>

            <div className="setup-actions">
                <button className="primary" onClick={start}>▶ {t('start')}</button>
                {canContinue && <button onClick={() => { clearDraft(); onClose(); }}>{t('close')}</button>}
            </div>

            {showBuildInfo() && (
                <section className="build-info" aria-label={t('buildInfo')}>
                    <h3>{t('buildInfo')}</h3>
                    <dl>
                        <dt>{t('buildVersion')}</dt><dd>{BUILD.version}</dd>
                        <dt>{t('buildEnv')}</dt><dd>{t('buildEnvInternal')}</dd>
                        <dt>{t('buildDate')}</dt><dd>{formatBuildDate(BUILD.date)}</dd>
                    </dl>
                </section>
            )}
        </div>
    );
};

export default Settings;
