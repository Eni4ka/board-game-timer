import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, fireEvent, cleanup, within } from '@testing-library/react';
import App from './App';
import { t } from './i18n';
import { type Sink, setAnalyticsSink, _resetAnalytics } from './utils/analytics';

const tick = (s: number) => act(() => { vi.advanceTimersByTime(s * 1000); });
const q = (sel: string) => document.querySelector(sel) as HTMLElement;
const activeTime = () => q('.pane-active .pane-time').textContent;
const activeName = () => q('.pane-active .pane-name').textContent;
const miniText = (pos: 'prev' | 'next') => q(`.pane-${pos}`).textContent!;

const startDefault = () => fireEvent.click(screen.getByText(/Начать игру/));
const openSetup = () => fireEvent.click(q('.settings-button'));
function startTimer(min: number) {
  fireEvent.click(screen.getByText('Таймер').closest('button')!);
  fireEvent.change(screen.getByLabelText('мин'), { target: { value: String(min) } });
  startDefault();
}

beforeEach(() => { vi.useFakeTimers(); render(<App />); });
afterEach(() => { vi.useRealTimers(); });

describe('быстрая настройка при запуске', () => {
  it('меню открыто, время не идёт, пока не нажали «Начать игру»', () => {
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    tick(5);
    startDefault();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(activeTime()).toBe('0:00');
  });
  it('в меню есть описания типов и параметры', () => {
    expect(screen.getByText(/Считает вверх/)).toBeInTheDocument();
    expect(screen.getByText(/Шахматные часы/)).toBeInTheDocument();
    expect(screen.getByText(/параметров нет/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Таймер').closest('button')!);
    expect(screen.getByLabelText('мин')).toBeInTheDocument();
  });
  it('имя и цвет игрока меняются', () => {
    fireEvent.change(screen.getByLabelText('Имя 1'), { target: { value: 'Вася' } });
    fireEvent.change(screen.getByLabelText('Цвет 1'), { target: { value: '#ff0000' } });
    startDefault();
    expect(activeName()).toBe('Вася');
    expect(q('.pane-active').style.backgroundColor).toBe('rgb(255, 0, 0)');
  });
  it('число игроков от 2 до 6', () => {
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByText(/Добавить игрока/));
    expect(screen.getAllByLabelText(/^Имя /)).toHaveLength(6);
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByLabelText('Убрать игрока 1'));
    expect(screen.getAllByLabelText(/^Имя /)).toHaveLength(2);
  });
});

describe('три окна', () => {
  beforeEach(() => {
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByText(/Добавить игрока/));
    startDefault(); // Игрок 1, 2, 3, 4
  });
  it('в центре текущий, сверху предыдущий, снизу следующий', () => {
    expect(activeName()).toBe('Игрок 1');
    expect(miniText('prev')).toContain('Игрок 4');
    expect(miniText('next')).toContain('Игрок 2');
  });
  it('после передачи хода окна сдвигаются, активный остаётся в центре', () => {
    fireEvent.click(q('.pane-active'));
    expect(activeName()).toBe('Игрок 2');
    expect(miniText('prev')).toContain('Игрок 1');
    expect(miniText('next')).toContain('Игрок 3');
  });
  it('во всех мини-окнах только имя и время (без кнопок)', () => {
    expect(q('.pane-prev').querySelectorAll('button')).toHaveLength(0);
    expect(q('.pane-next').querySelectorAll('button')).toHaveLength(0);
  });
});

describe('секундомер и правила хода', () => {
  beforeEach(startDefault);
  it('идёт время только у активного', () => {
    tick(5);
    expect(activeTime()).toBe('0:05');
    expect(miniText('next')).toContain('0:00');
  });
  it('тап по центру переключает игрока по кругу, кнопки «Передать ход» нет', () => {
    expect(screen.queryByText('Передать ход')).toBeNull();
    tick(2);
    fireEvent.click(q('.pane-active'));
    tick(3);
    expect(activeName()).toBe('Игрок 2');
    expect(activeTime()).toBe('0:03');
    fireEvent.click(q('.pane-active'));
    expect(activeName()).toBe('Игрок 1');
    expect(activeTime()).toBe('0:02');
  });
  it('пауза останавливает время', () => {
    fireEvent.click(q('.pause-button'));
    tick(5);
    expect(activeTime()).toBe('0:00');
    fireEvent.click(q('.pause-button'));
    tick(2);
    expect(activeTime()).toBe('0:02');
  });
  it('часы формата ч:мм:сс', () => {
    tick(3600 + 62);
    expect(activeTime()).toBe('1:01:02');
  });
  it('корректировка ±10 с / ±1 мин и сброс (с подтверждением), не ниже нуля', () => {
    const b = (label: string) => screen.getByText(label);
    fireEvent.click(b('+1:00')); expect(activeTime()).toBe('1:00');
    fireEvent.click(b('+0:10')); expect(activeTime()).toBe('1:10');
    fireEvent.click(b('−0:10')); expect(activeTime()).toBe('1:00');
    fireEvent.click(b('−1:00')); fireEvent.click(b('−1:00')); expect(activeTime()).toBe('0:00');
    tick(10);
    fireEvent.click(q('.reset-btn'));
    expect(activeTime()).toBe('0:10'); // первое нажатие только просит подтверждения
    fireEvent.click(q('.reset-btn'));
    expect(activeTime()).toBe('0:00');
  });
});

describe('режим таймера', () => {
  it('обратный отсчёт и остановка на нуле', () => {
    startTimer(1);
    expect(activeTime()).toBe('1:00');
    tick(10);
    expect(activeTime()).toBe('0:50');
    tick(100);
    expect(activeTime()).toBe('0:00');
  });
  it('последняя минута подсвечивается', () => {
    startTimer(2);
    expect(q('.pane-active')).not.toHaveClass('warning');
    tick(61);
    expect(q('.pane-active')).toHaveClass('warning');
  });
  it('сброс возвращает стартовое время', () => {
    startTimer(3);
    tick(30);
    fireEvent.click(q('.reset-btn'));
    fireEvent.click(q('.reset-btn'));
    expect(activeTime()).toBe('3:00');
  });
});

describe('повторное открытие настроек', () => {
  it('«Продолжить текущую» не сбрасывает игру, время на паузе пока меню открыто', () => {
    startDefault();
    tick(4);
    openSetup();
    tick(10);
    fireEvent.click(screen.getByText(/Продолжить текущую/));
    expect(activeTime()).toBe('0:04');
  });
  it('«Начать игру» заново обнуляет время', () => {
    startDefault();
    tick(4);
    openSetup();
    startDefault();
    expect(activeTime()).toBe('0:00');
  });
});

describe('валидация и новые возможности', () => {
  const setTimer = (m: string, sec = '0') => {
    fireEvent.click(screen.getByText('Таймер').closest('button')!);
    fireEvent.change(screen.getByLabelText('мин'), { target: { value: m } });
    fireEvent.change(screen.getByLabelText('сек'), { target: { value: sec } });
    fireEvent.blur(screen.getByLabelText('сек'));
  };
  it('пустое имя заменяется на «Игрок N», пробелы обрезаются', () => {
    fireEvent.change(screen.getByLabelText('Имя 1'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Имя 2'), { target: { value: ' Аня ' } });
    startDefault();
    expect(activeName()).toBe('Игрок 1');
    expect(miniText('next')).toContain('Аня');
  });
  it('дубликаты имён получают номер, при вводе есть предупреждение', () => {
    fireEvent.change(screen.getByLabelText('Имя 1'), { target: { value: 'Ян' } });
    fireEvent.change(screen.getByLabelText('Имя 2'), { target: { value: 'ян' } });
    expect(screen.getAllByText(/Такое имя уже есть/)).toHaveLength(2);
    startDefault();
    expect(miniText('next')).toContain('ян 2');
  });
  it('имя обрезается до 15 символов, эмодзи считаются как один символ', () => {
    fireEvent.change(screen.getByLabelText('Имя 1'), { target: { value: '👨‍👩‍👧'.repeat(20) } });
    expect(screen.getByText('15/15')).toBeInTheDocument();
  });
  it('время вне диапазона приводится к 0:10 … 600:00', () => {
    setTimer('0', '0'); expect(screen.getByLabelText('мин')).toHaveValue(0); expect(screen.getByLabelText('сек')).toHaveValue(10);
    setTimer('99999', '0'); expect(screen.getByLabelText('мин')).toHaveValue(600);
    setTimer('1', '99'); expect(screen.getByLabelText('мин')).toHaveValue(1); expect(screen.getByLabelText('сек')).toHaveValue(59);
  });
  it('можно задать секунды', () => {
    setTimer('0', '30');
    startDefault();
    expect(activeTime()).toBe('0:30');
  });
  it('можно убрать и переставить игроков', () => {
    fireEvent.change(screen.getByLabelText('Имя 1'), { target: { value: 'А' } });
    fireEvent.change(screen.getByLabelText('Имя 2'), { target: { value: 'Б' } });
    fireEvent.click(screen.getByText(/Добавить игрока/));
    fireEvent.click(screen.getByLabelText('Ниже 1'));
    startDefault();
    expect(activeName()).toBe('Б');
  });
  it('по окончании времени — надпись «Время вышло!» и красная рамка', () => {
    startTimer(1);
    tick(61);
    expect(screen.getByText('Время вышло!')).toBeInTheDocument();
  });
  it('автопередача срабатывает и при обычном ходе времени (перерисовка каждые 250 мс)', () => {
    fireEvent.click(screen.getByText('Таймер').closest('button')!);
    fireEvent.change(screen.getByLabelText('мин'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('сек'), { target: { value: '10' } });
    fireEvent.click(screen.getByLabelText(/Передавать ход автоматически/));
    startDefault();
    for (let i = 0; i < 52; i++) act(() => { vi.advanceTimersByTime(250); });
    expect(activeName()).toBe('Игрок 2');
  });
  it('автопередача хода при окончании времени', () => {
    fireEvent.click(screen.getByText('Таймер').closest('button')!);
    fireEvent.change(screen.getByLabelText('мин'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('сек'), { target: { value: '10' } });
    fireEvent.click(screen.getByLabelText(/Передавать ход автоматически/));
    startDefault();
    tick(10);
    tick(2);
    expect(activeName()).toBe('Игрок 2');
  });
  it('настройки и партия восстанавливаются после перезапуска (на паузе)', () => {
    startDefault();
    tick(7);
    document.body.innerHTML = '';
    render(<App />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(activeTime()).toBe('0:07');
    expect(screen.getByText(/Пауза/)).toBeInTheDocument();
  });
  it('сворачивание приложения ставит игру на паузу', () => {
    startDefault();
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    tick(5);
    expect(activeTime()).toBe('0:00');
  });
});

describe('о сборке', () => {
  it('в обычной сборке блока «О сборке» нет', () => {
    expect(screen.queryByText('О сборке')).toBeNull();
  });
});

describe('подсказка про касание', () => {
  it('видна до первой передачи хода и исчезает после', () => {
    startDefault();
    expect(screen.getByText(/Коснитесь экрана/)).toBeInTheDocument();
    fireEvent.click(q('.pane-active'));
    expect(screen.queryByText(/Коснитесь экрана/)).toBeNull();
  });
});

describe('аналитика в игре', () => {
  it('начало партии и передача хода отправляют события', () => {
    const sink = vi.fn<Sink>();
    setAnalyticsSink(sink);
    startDefault();
    fireEvent.click(q('.pane-active'));
    fireEvent.click(q('.pane-active'));
    const names = sink.mock.calls.map(([n]) => n);
    expect(names).toContain('game_start');
    expect(sink.mock.calls.filter(([n]) => n === 'turn_pass').map(([, p]) => p.method)).toEqual(['tap', 'tap']);
    _resetAnalytics();
  });
});

describe('оформление', () => {
  it('в настройке можно выбрать тему, выбор сохраняется', () => {
    const cards = within(screen.getByRole('radiogroup', { name: t('appearance') })).getAllByRole('radio');
    expect(cards.length).toBeGreaterThanOrEqual(1);
    const last = cards[cards.length - 1];
    fireEvent.click(last);
    expect(last).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('board-game-timer-kit')).toBeTruthy();
  });
});

describe('язык', () => {
  it('переключается в настройке, имена по умолчанию переводятся, выбор запоминается', async () => {
    const { setLangPref } = await import('./i18n');
    fireEvent.change(screen.getByLabelText('Язык'), { target: { value: 'en' } });
    expect(screen.getByText(/Start game/)).toBeInTheDocument();
    expect(screen.getByLabelText('Name 1')).toHaveValue('Player 1');
    expect(localStorage.getItem('board-game-timer-lang')).toBe('en');
    setLangPref('auto');
  });
});

describe('сохранение настройки без запуска игры', () => {
  it('изменения в быстрой настройке переживают перезапуск приложения', () => {
    fireEvent.change(screen.getByLabelText('Имя 1'), { target: { value: 'Петя' } });
    fireEvent.click(screen.getByText('Таймер').closest('button')!);
    cleanup();
    render(<App />);
    expect(screen.getByLabelText('Имя 1')).toHaveValue('Петя');
    expect(screen.getByText('Таймер').closest('button')).toHaveClass('selected');
  });
});

describe('голосовые предупреждения', () => {
  it('порог срабатывает только при пересечении сверху вниз', async () => {
    const { crossedAlert } = await import('./utils/voice');
    expect(crossedAlert(301, 300)?.at).toBe(300);
    expect(crossedAlert(121, 120)?.at).toBe(120);
    expect(crossedAlert(31, 30)?.at).toBe(30);
    expect(crossedAlert(300, 299)).toBeUndefined();
    expect(crossedAlert(10, 0)).toBeUndefined();
    expect(crossedAlert(20, 25)).toBeUndefined();
  });

  it('выбор голоса сохраняется', () => {
    fireEvent.click(screen.getByRole('radio', { name: t('voiceMale') }));
    expect(localStorage.getItem('board-game-timer-voice')).toBe('male');
  });
});
