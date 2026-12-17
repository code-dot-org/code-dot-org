import {describe, expect, it} from 'vitest';

import {placeOf} from '../ExplainBlockButton';

const at = (right: number, edge: number) => ({
  type: 'world_on_Teleport_SendsEvent',
  left: 0,
  top: 100,
  right,
  within: {left: 0, top: 0, right: edge},
});

describe('the button beside a selected block', () => {
  it('says itself in words where there is room beside the block', () => {
    expect(placeOf(at(300, 800))).toBe('words');
  });

  it('is only the book where the workspace has room for no more', () => {
    expect(placeOf(at(300, 400))).toBe('book');
  });

  it('goes above a block that reaches the edge', () => {
    expect(placeOf(at(390, 400))).toBe('above');
  });
});
