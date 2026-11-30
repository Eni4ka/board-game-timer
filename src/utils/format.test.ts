import { describe, it, expect } from 'vitest';
import { textOn, PALETTE } from './format';

describe('цвет текста на плашке игрока', () => {
  it('на всех цветах палитры — тёмный текст (контраст выше, чем у белого)', () => {
    for (const c of PALETTE) expect(textOn(c)).toBe('#111111');
  });
  it('на тёмном фоне — белый текст', () => {
    expect(textOn('#1a237e')).toBe('#ffffff');
    expect(textOn('#000000')).toBe('#ffffff');
  });
});
