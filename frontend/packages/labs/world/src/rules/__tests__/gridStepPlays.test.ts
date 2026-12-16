// A grid step on a played game: the picture glides, the box jumps on arrival.

import {describe, expect, it, vi} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {editActor} from '../../actors/enhance/actorPatch';
import {PositionProperty, type Actor, type World} from '../../engine';
import {keyName} from '../../engine/core/keys';
import {DrawnOffsetProperty} from '../../engine/rules/animation';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {
  settingSetter,
  withStarterVerb,
  withStarterVerbSet,
} from '../../sceneEditor/starterVerbs';

const HERO = {kind: 'actor' as const, path: 'actors/hero', name: 'Hero'};
const GEM = {kind: 'actor' as const, path: 'actors/gem', name: 'Gem'};
const WALL = {kind: 'actor' as const, path: 'actors/wall', name: 'Wall'};
const TILE = 32;

type Given = readonly [typeof HERO, string, string?];

const COLLECTING: readonly Given[] = [
  [HERO, 'grid-controls'],
  [HERO, 'collects'],
  [GEM, 'can-be-collected'],
];

const MAIN = 'screens/main.screen';

const started = async (
  given: readonly Given[] = COLLECTING,
  blocks?: (files: Record<string, string>) => unknown[],
  prepare: (
    source: typeof COLLECTOR_SOURCE,
  ) => typeof COLLECTOR_SOURCE = source => source,
) => {
  const bare = projectFiles(
    prepare(
      given.reduce<typeof COLLECTOR_SOURCE>(
        (now, [who, verb, answer]) => withStarterVerb(now, who, verb, answer),
        COLLECTOR_SOURCE,
      ),
    ),
  );
  const files = blocks
    ? {
        ...bare,
        [MAIN]: JSON.stringify({
          ...JSON.parse(bare[MAIN]),
          blocks: {blocks: {languageVersion: 0, blocks: blocks(bare)}},
        }),
      }
    : bare;
  const {world} = await compileProject(files);
  world.tick(1 / 60);
  const of = (path: string) => {
    const ref = refFor(files, path);
    return [...world.actors].filter(one => one.type === ref);
  };
  const hero = of('actors/hero')[0];
  const gems = () => of('actors/gem');
  const walls = of('actors/wall');
  for (const wall of walls) {
    wall.set(PositionProperty, {x: -900, y: -900} as never);
  }
  return {world, hero, gems, walls, wallsNow: () => of('actors/wall')};
};

const frame = (world: World, keys: string[] = []) => {
  world.setInput(keys.map(keyName));
  world.tick(1 / 60);
};

const put = (who: Actor, x: number, y: number) =>
  who.set(PositionProperty, {x, y} as never);

describe('a grid step', () => {
  it('keeps the actor on its square while the picture crosses', async () => {
    const {world, hero, gems} = await started();
    for (const gem of gems()) {
      put(gem, -900, 900);
    }
    put(hero, 320, 320);
    frame(world, ['up arrow']);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      frame(world);
      expect(hero.get(PositionProperty).y).toBe(320);
      seen.push(hero.get(DrawnOffsetProperty).y);
    }
    expect(seen.every(y => y < 0 && y > -TILE)).toBe(true);
    expect([...seen].sort((a, b) => b - a)).toEqual(seen);
    for (let i = 0; i < 12; i++) {
      frame(world);
    }
    expect(hero.get(PositionProperty).y).toBe(320 - TILE);
    expect(hero.get(DrawnOffsetProperty).y).toBe(0);
  });

  it('touches nothing two squares on, and the next square on arrival', async () => {
    const {world, hero, gems} = await started();
    const [gem, ...rest] = gems();
    for (const other of rest) {
      put(other, -900, 900);
    }
    put(hero, 320, 320);
    put(gem, 320, 320 - 2 * TILE);
    const count = gems().length;
    frame(world, ['up arrow']);
    for (let i = 0; i < 20; i++) {
      frame(world);
    }
    expect(hero.get(PositionProperty).y).toBe(320 - TILE);
    expect(gems().length).toBe(count);

    frame(world, ['up arrow']);
    for (let i = 0; i < 4; i++) {
      frame(world);
      expect(gems().length).toBe(count);
    }
    for (let i = 0; i < 16; i++) {
      frame(world);
    }
    expect(gems().length).toBe(count - 1);
  });
});

/** A number an actor holds, by the name its rule gave it. */
const numberOf = (who: Actor, name: string): number => {
  for (const trait of who.traits()) {
    for (const property of Object.values(trait.properties)) {
      if (property.name === name) {
        return who.get(property) as number;
      }
    }
  }
  throw new Error(`no ${name}`);
};

const run = (world: World, frames: number) => {
  for (let i = 0; i < frames; i++) {
    frame(world);
  }
};

describe('a slide', () => {
  it('carries on to the square before a wall, as one step', async () => {
    const {world, hero, gems, walls} = await started([
      [HERO, 'grid-controls'],
      [HERO, 'grid-slides'],
      [WALL, 'is-solid'],
    ]);
    for (const gem of gems()) {
      put(gem, -900, 900);
    }
    put(hero, 320, 320);
    put(walls[0], 320 + 5 * TILE, 320);
    frame(world, ['right arrow']);
    run(world, 20);
    expect(hero.get(PositionProperty).x).toBeGreaterThan(320 + TILE);
    run(world, 60);
    expect(hero.get(PositionProperty).x).toBe(320 + 4 * TILE);
    expect(hero.get(DrawnOffsetProperty).x).toBe(0);
  });
});

describe('a strike', () => {
  it('hurts what is bumped, and leaves the striker where it was', async () => {
    const {world, hero, gems} = await started([
      [HERO, 'grid-controls'],
      [HERO, 'grid-strikes'],
      [GEM, 'is-solid'],
      [GEM, 'health'],
    ]);
    const [gem, ...rest] = gems();
    for (const other of rest) {
      put(other, -900, 900);
    }
    put(hero, 320, 320);
    put(gem, 320 + TILE, 320);
    const before = numberOf(gem, 'health');
    frame(world, ['right arrow']);
    run(world, 20);
    expect(hero.get(PositionProperty).x).toBe(320);
    expect(numberOf(gem, 'health')).toBe(before - 1);
  });
});

describe('stepping away', () => {
  it('goes a square further off each turn', async () => {
    const {world, hero, gems} = await started([
      [HERO, 'grid-controls'],
      [GEM, 'steps-away', 'actors/hero'],
    ]);
    const [gem, ...rest] = gems();
    for (const other of rest) {
      put(other, -900, 900);
    }
    put(hero, 320, 320);
    put(gem, 320 + 2 * TILE, 320);
    frame(world, ['left arrow']);
    run(world, 40);
    expect(hero.get(PositionProperty).x).toBe(320 - TILE);
    expect(gem.get(PositionProperty).x).toBe(320 + 3 * TILE);
  });
});

describe('the edge of the scene', () => {
  it('refuses a step to what stays inside, and lets the rest out', async () => {
    const inside = await started([
      [HERO, 'grid-controls'],
      [HERO, 'stays-inside'],
    ]);
    put(inside.hero, TILE / 2, 320);
    frame(inside.world, ['left arrow']);
    run(inside.world, 20);
    expect(inside.hero.get(PositionProperty).x).toBe(TILE / 2);
    expect(inside.hero.get(DrawnOffsetProperty).x).toBe(0);

    const free = await started([[HERO, 'grid-controls']]);
    put(free.hero, TILE / 2, 320);
    frame(free.world, ['left arrow']);
    run(free.world, 20);
    expect(free.hero.get(PositionProperty).x).toBe(-TILE / 2);
  });

  it('stops a slide on the last square inside', async () => {
    const {world, hero, gems} = await started([
      [HERO, 'grid-controls'],
      [HERO, 'grid-slides'],
      [HERO, 'stays-inside'],
    ]);
    for (const gem of gems()) {
      put(gem, -900, 900);
    }
    put(hero, TILE / 2, 400);
    const width = (
      world as unknown as {sceneBounds(): {x: number}}
    ).sceneBounds().x;
    frame(world, ['right arrow']);
    run(world, 600);
    const rest = hero.get(PositionProperty).x;
    expect(rest).toBeGreaterThan(width - TILE);
    expect(rest).toBeLessThanOrEqual(width);
    expect(hero.get(DrawnOffsetProperty).x).toBe(0);
    run(world, 30);
    expect(hero.get(PositionProperty).x).toBe(rest);
  });
});

describe('a square that lets one kind through', () => {
  const given: readonly Given[] = [
    [HERO, 'grid-controls'],
    [GEM, 'can-be-pushed'],
    [WALL, 'lets-through', 'actors/gem'],
  ];

  it('takes a pushed crate, and refuses the one pushing', async () => {
    const {world, hero, gems, walls} = await started(given);
    const [gem, ...rest] = gems();
    for (const other of rest) {
      put(other, -900, 900);
    }
    put(hero, 320, 320);
    put(gem, 320 + TILE, 320);
    put(walls[0], 320 + 2 * TILE, 320);
    frame(world, ['right arrow']);
    run(world, 20);
    expect(gem.get(PositionProperty).x).toBe(320 + 2 * TILE);
    expect(hero.get(PositionProperty).x).toBe(320 + TILE);

    frame(world, ['right arrow']);
    run(world, 20);
    expect(hero.get(PositionProperty).x).toBe(320 + TILE);
    expect(gem.get(PositionProperty).x).toBe(320 + 2 * TILE);
  });

  it('takes any of the kind, the named one gone or not', async () => {
    const {world, hero, gems, walls} = await started(given);
    const [first, second, ...rest] = gems();
    for (const other of [first, ...rest]) {
      put(other, -900, 900);
    }
    put(hero, 320, 320);
    put(second, 320 + TILE, 320);
    put(walls[0], 320 + 2 * TILE, 320);
    frame(world, ['right arrow']);
    run(world, 20);
    expect(second.get(PositionProperty).x).toBe(320 + 2 * TILE);
    expect(hero.get(PositionProperty).x).toBe(320 + TILE);
  });

  it('refuses a step straight onto it', async () => {
    const {world, hero, gems, walls} = await started(given);
    for (const gem of gems()) {
      put(gem, -900, 900);
    }
    put(hero, 320, 320);
    put(walls[0], 320 + TILE, 320);
    frame(world, ['right arrow']);
    run(world, 20);
    expect(hero.get(PositionProperty).x).toBe(320);
  });

  it('says what entered it', async () => {
    const {world, hero, gems, walls, wallsNow} = await started(given, now => [
      {
        type: 'world_on_Grid_IsEnteredByEvent',
        fields: {SUBJECT: refFor(now, 'actors/wall')},
        next: {
          block: {
            type: 'world_remove_actor',
            inputs: {ACTOR: {block: {type: 'world_subject_actor'}}},
          },
        },
      },
    ]);
    const [gem, ...rest] = gems();
    for (const other of rest) {
      put(other, -900, 900);
    }
    const count = wallsNow().length;
    put(hero, 320, 320);
    put(gem, 320 + TILE, 320);
    put(walls[0], 320 + 2 * TILE, 320);
    frame(world, ['right arrow']);
    run(world, 6);
    expect(wallsNow().length).toBe(count);
    run(world, 20);
    expect(wallsNow().length).toBe(count - 1);
  });
});

/** A yes or no an actor holds, by the name its rule gave it. */
const flagOf = (who: Actor, name: string): boolean =>
  numberOf(who, name) as unknown as boolean;

describe('a goal square', () => {
  const given: readonly Given[] = [
    [HERO, 'grid-controls'],
    [GEM, 'can-be-pushed'],
    [WALL, 'goal-square', 'actors/gem'],
  ];

  it('is covered by any of its kind, on arrival, and says when all are', async () => {
    const said: string[] = [];
    const spoke = vi
      .spyOn(console, 'log')
      .mockImplementation(line => said.push(String(line)));
    const {world, hero, gems, walls} = await started(
      given,
      () => [
        {
          type: 'world_on_Grid_AllGoalsAreCoveredEvent',
          next: {
            block: {
              type: 'world_print',
              inputs: {
                VALUE: {shadow: {type: 'text', fields: {TEXT: 'Solved!'}}},
              },
            },
          },
        },
      ],
      // The fixture's Wall is a solid floor; a goal is walked onto.
      source =>
        editActor(source, WALL, data => ({
          ...data,
          traits: (data.traits ?? []).filter(one => one !== 'Solid#SolidTrait'),
        })),
    );
    const [first, second, ...rest] = gems();
    for (const other of [first, ...rest]) {
      put(other, -900, 900);
    }
    const [near, far, ...others] = walls;
    for (const other of others) {
      world.removeActor(other);
    }
    put(hero, 320, 320);
    put(second, 320 + TILE, 320);
    put(near, 320 + 2 * TILE, 320);
    put(far, 320, 320 + 4 * TILE);
    run(world, 2);
    expect(flagOf(near, 'covered')).toBe(false);

    frame(world, ['right arrow']);
    run(world, 4);
    expect(flagOf(near, 'covered')).toBe(false);
    run(world, 20);
    expect(hero.get(PositionProperty).x).toBe(320 + TILE);
    expect(flagOf(near, 'covered')).toBe(true);
    expect(said).not.toContain('Solved!');

    put(first, 320, 320 + 4 * TILE);
    run(world, 2);
    expect(flagOf(far, 'covered')).toBe(true);
    expect(said).toContain('Solved!');

    put(first, -900, 900);
    run(world, 2);
    expect(flagOf(far, 'covered')).toBe(false);
    spoke.mockRestore();
  });
});

describe('a mover set to every third turn', () => {
  it('steps on the third turn only', async () => {
    const setter = settingSetter({
      label: '',
      rule: 'Turns',
      property: 'turns per move',
    });
    const {world, hero, gems} = await started(
      [
        [HERO, 'grid-controls'],
        [GEM, 'steps-toward', 'actors/hero'],
      ],
      undefined,
      source => withStarterVerbSet(source, GEM, setter, 3),
    );
    const [gem, ...rest] = gems();
    for (const other of rest) {
      world.removeActor(other);
    }
    put(hero, 320, 320);
    put(gem, 320 + 6 * TILE, 320);
    const gemX = () => gem.get(PositionProperty).x;
    for (const expected of [6, 6, 5]) {
      frame(world, ['left arrow']);
      run(world, 40);
      expect(gemX()).toBe(320 + expected * TILE);
    }
  });
});

describe('creating an actor', () => {
  it('makes a new one in the middle of the scene, and moves it by its chip', async () => {
    const created = 'created-1';
    const {world, hero, gems} = await started(
      [[HERO, 'grid-controls']],
      files => [
        {
          type: 'world_on_Turns_ATurnPassesEvent',
          next: {
            block: {
              type: 'world_create_actor',
              fields: {ACTOR: refFor(files, 'actors/gem'), CREATED: created},
              inputs: {
                DO: {
                  block: {
                    type: 'world_move_to_place',
                    inputs: {
                      ACTOR: {
                        block: {
                          type: 'variables_get_Actor',
                          fields: {VAR: {id: created}},
                        },
                      },
                      PLACE: {
                        block: {
                          type: 'world_place_from',
                          fields: {UNIT: 'tiles', WAY: 'right'},
                          inputs: {
                            AMOUNT: {
                              block: {type: 'math_number', fields: {NUM: 1}},
                            },
                            PLACE: {
                              block: {
                                type: 'world_location_of',
                                inputs: {
                                  ACTOR: {
                                    block: {
                                      type: 'variables_get_Actor',
                                      fields: {VAR: {id: created}},
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      ],
    );
    const before = gems().length;
    put(hero, 320, 320);
    frame(world, ['left arrow']);
    run(world, 40);
    const made = gems().filter(one => !one.id.startsWith('gem'));
    expect(gems().length).toBe(before + 1);
    const middle = world.sceneBounds().scale(0.5);
    expect(made.map(one => one.get(PositionProperty).x)).toEqual([
      middle.x + TILE,
    ]);
    expect(made[0].get(PositionProperty).y).toBe(middle.y);
  });
});

describe('a solid square', () => {
  it('refuses the step, and is bumped by the one refused', async () => {
    const said: string[] = [];
    const spoke = vi
      .spyOn(console, 'log')
      .mockImplementation(line => said.push(String(line)));
    const {world, hero, gems, walls} = await started(
      [[HERO, 'grid-controls']],
      now => [
        {
          type: 'world_on_Solid_IsBumpedByEvent',
          fields: {SUBJECT: refFor(now, 'actors/wall')},
          next: {
            block: {
              type: 'world_print',
              inputs: {
                VALUE: {shadow: {type: 'text', fields: {TEXT: 'Bumped!'}}},
              },
            },
          },
        },
      ],
    );
    for (const gem of gems()) {
      put(gem, -900, 900);
    }
    put(hero, 320, 320);
    put(walls[0], 320 + TILE, 320);
    frame(world, ['right arrow']);
    run(world, 20);
    expect(hero.get(PositionProperty).x).toBe(320);
    expect(said.filter(line => line === 'Bumped!')).toHaveLength(1);
    spoke.mockRestore();
  });
});
