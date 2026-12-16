// A starter game's first scene (specs/STARTER_OPENING_PLAN.md).

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {cameraAt} from '../../actors/enhance/cameraAbilities';
import {unmetExpectations} from '../../blockly/expectations';
import {projectKindTraits} from '../../blockly/kindTraits';
import {PositionProperty} from '../../engine';
import {keyName} from '../../engine/core/keys';
import {WORLD_SCENARIOS} from '../../fixtures/scenarios';
import {GAME_KINDS} from '../../gameKind';
import {MAIN_SCREEN_PATH} from '../../mainWorld';
import {fileIdAt, projectFiles, refAt} from '../../runtime/projectFiles';
import {readGameKind} from '../screenProperties';
import {OPENING_HERO, withGameKind, withOpening} from '../starterOpening';
import {starterVerbsFor, withStarterVerb} from '../starterVerbs';

const EMPTY = WORLD_SCENARIOS.empty.source;
const SCENE = 'scenes/main.scene';

const contentsAt = (
  source: typeof EMPTY,
  path: string,
): Record<string, unknown> =>
  JSON.parse(source.files[fileIdAt(source, path)!].contents ?? '{}') as Record<
    string,
    unknown
  >;

const held = (source: typeof EMPTY) =>
  starterVerbsFor(source, OPENING_HERO)
    .filter(verb => verb.has)
    .map(verb => verb.id);

describe('a first scene', () => {
  it.each(GAME_KINDS)('for %s has a Hero among walls', kind => {
    const made = withOpening(EMPTY, kind, SCENE);
    const actors = contentsAt(made, SCENE).actors as Array<{id: string}>;
    expect(actors.filter(actor => actor.id === 'hero')).toHaveLength(1);
    expect(actors.length).toBeGreaterThan(10);
    expect(
      readGameKind(
        made.files[fileIdAt(made, `${MAIN_SCREEN_PATH}.screen`)!].contents!,
      ),
    ).toBe(kind);
  });

  it.each([
    ['top-down', 'top-down-controls'],
    ['side', 'platformer-controls'],
    ['turn-based', 'grid-controls'],
  ] as const)('for %s has the Hero move its way', (kind, id) => {
    expect(held(withOpening(EMPTY, kind, SCENE))).toContain(id);
  });

  it('from above keeps the Hero inside its walls', async () => {
    const {world} = await compileProject(
      projectFiles(withOpening(EMPTY, 'top-down', SCENE)),
    );
    const hero = [...world.actors].find(actor => actor.id === 'hero')!;
    for (let frame = 0; frame < 400; frame++) {
      world.setInput([keyName('left arrow')]);
      world.tick(1 / 60);
    }
    expect(hero.get(PositionProperty).x).toBeGreaterThan(16);
  });

  it('for a side scroller has gravity, and none from above', () => {
    const traits = (kind: 'side' | 'top-down') =>
      (
        projectKindTraits(projectFiles(withOpening(EMPTY, kind, SCENE)))[
          OPENING_HERO.path
        ] ?? []
      ).join(' ');
    expect(traits('side')).toContain('Gravity#');
    expect(traits('top-down')).not.toContain('Gravity#AffectedByGravity');
  });

  it('waits on nothing until the Hero is given something to wait on', () => {
    const made = withOpening(EMPTY, 'top-down', SCENE);
    expect(unmetExpectations(projectFiles(made))).toEqual([]);
    const collecting = withStarterVerb(made, OPENING_HERO, 'collects');
    expect(
      unmetExpectations(projectFiles(collecting)).map(one => one.expectsName),
    ).toEqual(['Can Be Collected']);
  });

  it('skipped says so and makes nothing', () => {
    const skipped = withGameKind(EMPTY, 'any');
    expect(Object.keys(skipped.files)).toEqual(Object.keys(EMPTY.files));
    expect(
      readGameKind(
        skipped.files[fileIdAt(skipped, `${MAIN_SCREEN_PATH}.screen`)!]
          .contents!,
      ),
    ).toBe('any');
  });
});

describe('the camera of a game the opening makes', () => {
  it.each(GAME_KINDS)(
    'follows the hero, inside the scene, in a %s game',
    kind => {
      const made = withOpening(EMPTY, kind, SCENE);
      const camera = {
        kind: 'camera' as const,
        path: MAIN_SCREEN_PATH,
        name: 'Camera',
      };
      const follows = starterVerbsFor(made, camera).find(
        verb => verb.id === 'camera-follows',
      );

      expect(follows?.has).toBe(true);
      expect(
        starterVerbsFor(made, camera).find(
          verb => verb.id === 'camera-confined',
        )?.has,
      ).toBe(true);
      expect(cameraAt(made, camera)?.values).toContainEqual(
        expect.objectContaining({value: refAt(made, OPENING_HERO.path)}),
      );
    },
  );
});
