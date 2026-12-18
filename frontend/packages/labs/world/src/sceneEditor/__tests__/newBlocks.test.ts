import {beforeAll, beforeEach, describe, expect, it} from 'vitest';

import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {loadStock} from '../../rules/stock/contents';
import {projectFiles} from '../../runtime/projectFiles';
import {
  markSeen,
  newBlocksShown,
  offeredBlocks,
  seenIn,
  setNewBlocksShown,
} from '../newBlocks';
import {withStarterVerb} from '../starterVerbs';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};

beforeAll(() => loadStock(['collect', 'collisions']));
beforeEach(() => window.localStorage.clear());

describe('the blocks a game offers', () => {
  it('grows by what an ability brings, each in its drawer', () => {
    const before = offeredBlocks(projectFiles(COLLECTOR_SOURCE as never));
    const after = offeredBlocks(
      projectFiles(
        withStarterVerb(COLLECTOR_SOURCE as never, HERO, 'collects'),
      ),
    );
    const fresh = [...after.values()].filter(one => !before.has(one.type));

    const collects = fresh.find(
      one => one.type === 'world_on_Collection_CollectsEvent',
    );
    expect(collects).toMatchObject({drawer: 'When', rule: 'Collection'});
    expect(fresh.every(one => one.drawer && one.icon)).toBe(true);
  });
});

describe('what the browser remembers', () => {
  it('knows nothing of a game until told, then what it was shown', () => {
    expect(seenIn('game')).toBeUndefined();
    markSeen('game', ['a']);
    markSeen('game', ['b']);
    expect([...seenIn('game')!]).toEqual(['a', 'b']);
    expect(seenIn('other')).toBeUndefined();
  });

  it('keeps the learner’s choice not to be shown new blocks', () => {
    expect(newBlocksShown()).toBe(true);
    setNewBlocksShown(false);
    expect(newBlocksShown()).toBe(false);
    setNewBlocksShown(true);
    expect(newBlocksShown()).toBe(true);
  });
});
