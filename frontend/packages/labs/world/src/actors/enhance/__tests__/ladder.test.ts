// Ladders: the stock Ladder, Is a ladder, and climbing offered once there is
// something to climb.

import {describe, expect, it} from 'vitest';

import {COLLECTOR_SOURCE} from '../../../fixtures/collector';
import {fileIdAt} from '../../../runtime/projectFiles';
import {
  starterVerbsFor,
  withStarterVerb,
} from '../../../sceneEditor/starterVerbs';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {actorAt} from '../actorPatch';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const WALL = {kind: 'actor' as const, path: 'actors/wall', name: 'Wall'};
const CLIMBABLE = 'Climbing#CanBeClimbedTrait';

const ids = (source: typeof COLLECTOR_SOURCE, target: typeof HERO) =>
  starterVerbsFor(source, target).map(verb => verb.id);

describe('ladders', () => {
  it('come from the library, climbable and with a top to stand on', () => {
    const {source} = importStockActor(
      COLLECTOR_SOURCE,
      stockActorById('ladder')!,
    );
    const ladder = actorAt(source, {
      kind: 'actor',
      path: 'actors/ladder',
      name: 'Ladder',
    });
    expect(ladder?.traits).toEqual([CLIMBABLE, 'Gravity#ActsAsGroundTrait']);
    expect(fileIdAt(source, 'sprites/ladder.png')).toBeDefined();
  });

  it('make climbing an ability once there is one to climb', () => {
    expect(ids(COLLECTOR_SOURCE, HERO)).toContain('is-a-ladder');
    expect(ids(COLLECTOR_SOURCE, HERO)).not.toContain('climbs-with-arrows');
    const laddered = withStarterVerb(COLLECTOR_SOURCE, WALL, 'is-a-ladder');
    expect(actorAt(laddered, WALL)?.traits).toContain(CLIMBABLE);
    expect(ids(laddered, HERO)).toContain('climbs-with-arrows');
    const climber = withStarterVerb(laddered, HERO, 'climbs-with-arrows');
    expect(
      starterVerbsFor(climber, HERO).find(
        verb => verb.id === 'climbs-with-arrows',
      )?.has,
    ).toBe(true);
  });
});
