import { describe, it, expect, beforeEach, vi } from 'vitest';
import { type Sink, setAnalyticsSink, track, gameStarted, turnPassed, playTick, flushGame, _resetAnalytics } from './analytics';

describe('аналитика', () => {
  let sink: ReturnType<typeof vi.fn<Sink>>;
  beforeEach(() => { _resetAnalytics(); localStorage.clear(); sink = vi.fn<Sink>(); setAnalyticsSink(sink); });

  it('каждое событие помечено версией, средой и платформой', () => {
    track('pause');
    expect(sink).toHaveBeenCalledWith('pause', expect.objectContaining({ app_version: 'dev', build_env: 'production', platform: 'web' }));
  });
  it('без подключённого Firebase события никуда не уходят и не падают', () => {
    setAnalyticsSink(null);
    expect(() => track('pause')).not.toThrow();
  });
  it('ошибка отправки не ломает игру', () => {
    setAnalyticsSink(() => { throw new Error('offline'); });
    expect(() => track('pause')).not.toThrow();
  });
  it('итог партии: ходы и время, отрезок отправляется один раз', () => {
    gameStarted('timer', 3, 300, false);
    turnPassed('tap'); turnPassed('button'); playTick(42);
    flushGame(); flushGame();
    const summaries = sink.mock.calls.filter(([n]) => n === 'game_summary');
    expect(summaries).toHaveLength(1);
    expect(summaries[0][1]).toMatchObject({ mode: 'timer', players: 3, turns: 2, play_seconds: 42 });
  });
  it('новая партия закрывает итог предыдущей и получает новый id', () => {
    gameStarted('stopwatch', 2, 0, false);
    turnPassed('tap');
    gameStarted('timer', 4, 60, true);
    const names = sink.mock.calls.map(([n]) => n);
    expect(names).toEqual(['game_start', 'turn_pass', 'game_summary', 'game_start']);
    const [first, , , second] = sink.mock.calls.map(([, p]) => p.game_id);
    expect(first).not.toBe(second);
  });
});
