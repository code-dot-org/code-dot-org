import {describe, expect, it} from 'vitest';

import {STOCK_EFFECTS, flashEffect, pulseEffect, tintEffect} from '../../stock';
import {oneShotProblem, oneShotSeconds} from '../oneShot';

describe('a one-shot effect', () => {
  it('reads Effect Time and never Time', () => {
    expect(oneShotProblem(flashEffect)).toBeUndefined();
    expect(oneShotProblem(pulseEffect)).toMatch(/reads Time/);
    expect(oneShotProblem(tintEffect)).toMatch(/does not read Effect Time/);
  });

  it('names a number setting for its length, or says a number', () => {
    expect(
      oneShotProblem({
        ...flashEffect,
        oneShot: {seconds: {parameter: 'color'}},
      }),
    ).toMatch(/not a number setting/);
    expect(oneShotSeconds(flashEffect)).toBe(0.3);
    expect(oneShotSeconds(flashEffect, {seconds: 2})).toBe(2);
    expect(oneShotSeconds({...flashEffect, oneShot: {seconds: 0.5}})).toBe(0.5);
    expect(oneShotSeconds(tintEffect)).toBeUndefined();
  });

  it('is what every stock effect that says it is one can be', () => {
    const marked = STOCK_EFFECTS.filter(stock => stock.document.oneShot);
    expect(marked.length).toBeGreaterThan(0);
    for (const stock of marked) {
      expect(
        oneShotProblem(stock.document),
        stock.document.name,
      ).toBeUndefined();
    }
  });
});
