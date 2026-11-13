// What a typed name in `the ⟨placement⟩` completes to.

import {describe, expect, it} from 'vitest';

import {completePlacement} from '../placementName';

const IDS = ['Scoreboard', 'HealthBar', 'Game', 'Health'];

describe('a typed placement name', () => {
  it('is kept when it is an id', () => {
    expect(completePlacement('Health', IDS)).toBe('Health');
  });

  it('takes the id it spells in other case', () => {
    expect(completePlacement('game', IDS)).toBe('Game');
  });

  it('completes to the first id it starts', () => {
    expect(completePlacement('he', IDS)).toBe('HealthBar');
    expect(completePlacement(' Sco ', IDS)).toBe('Scoreboard');
  });

  it('is kept as typed when it starts no id', () => {
    expect(completePlacement('Door', IDS)).toBe('Door');
    expect(completePlacement('', IDS)).toBe('');
  });
});
