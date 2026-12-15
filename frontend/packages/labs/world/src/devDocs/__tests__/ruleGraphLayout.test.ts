import {describe, expect, it} from 'vitest';

import {STOCK_LISTING} from '../../rules/stock/listing';
import {allRequired, layoutRuleGraph} from '../ruleGraphLayout';

const REQUIRES = Object.fromEntries(
  Object.entries(STOCK_LISTING).map(([id, entry]) => [id, entry.requires]),
);

describe('the stock rules’ graph', () => {
  it('puts every rule to the right of everything it needs', () => {
    const {nodes} = layoutRuleGraph(REQUIRES);
    expect(nodes.size).toBe(Object.keys(REQUIRES).length);
    for (const [id, needs] of Object.entries(REQUIRES)) {
      for (const other of needs) {
        expect(nodes.get(other)!.column, `${other} → ${id}`).toBeLessThan(
          nodes.get(id)!.column,
        );
      }
    }
  });

  it('gives no two rules one place', () => {
    const {nodes} = layoutRuleGraph(REQUIRES);
    const places = [...nodes.values()].map(
      node => `${node.column},${node.row}`,
    );
    expect(new Set(places).size).toBe(places.length);
  });

  it('survives a cycle rather than looping', () => {
    const {nodes} = layoutRuleGraph({a: ['b'], b: ['a']});
    expect(nodes.size).toBe(2);
  });

  it('follows what a rule needs through what that needs', () => {
    expect(allRequired('a', {a: ['b'], b: ['c'], c: []})).toEqual(
      new Set(['b', 'c']),
    );
  });
});
