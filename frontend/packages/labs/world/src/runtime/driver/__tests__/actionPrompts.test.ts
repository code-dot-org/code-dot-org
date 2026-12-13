import {describe, expect, it} from 'vitest';

import {
  actionPromptTimer,
  PROMPT_DELAY,
  PROMPT_FADE,
  type PromptOffer,
} from '../actionPrompts';

const FRAME = 1 / 60;

/** Run `seconds` of frames with the same offers, returning the last answer. */
const run = (
  timer: ReturnType<typeof actionPromptTimer<string>>,
  offers: () => PromptOffer<string>[],
  seconds: number,
) => {
  let last = new Map<string, number>();
  for (let t = 0; t < Math.round(seconds / FRAME); t++) {
    last = timer.update(offers(), FRAME);
  }
  return last;
};

const standing = () => [{by: 'hero', on: 'pad', x: 100, y: 200}];

describe('a button prompt', () => {
  it('waits for its presser to stand still, then fades in', () => {
    const timer = actionPromptTimer<string>();
    expect(run(timer, standing, PROMPT_DELAY - 0.1).size).toBe(0);
    const appearing = run(timer, standing, 0.15);
    expect(appearing.get('pad')).toBeGreaterThan(0);
    expect(appearing.get('pad')).toBeLessThan(1);
    expect(run(timer, standing, PROMPT_FADE).get('pad')).toBe(1);
  });

  it('never appears over a pad walked across', () => {
    const timer = actionPromptTimer<string>();
    let x = 0;
    const walking = () => [{by: 'hero', on: 'pad', x: (x += 2), y: 200}];
    expect(run(timer, walking, PROMPT_DELAY * 2).size).toBe(0);
  });

  it('stays while its presser moves, once shown, and goes with the offer', () => {
    const timer = actionPromptTimer<string>();
    run(timer, standing, PROMPT_DELAY + PROMPT_FADE + 0.1);
    let x = 100;
    const shuffling = () => [{by: 'hero', on: 'pad', x: (x += 2), y: 200}];
    expect(run(timer, shuffling, 0.5).get('pad')).toBe(1);
    expect(timer.update([], FRAME).size).toBe(0);
    // …and waits again the next time.
    expect(run(timer, standing, 0.5).size).toBe(0);
  });
});
