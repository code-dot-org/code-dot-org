// Collector, the project written for the starter mode: nothing in it does
// anything, and the card's verbs are enough to make it a game.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {purposeOf} from '../../actors/actorPurpose';
import {editScreen} from '../../actors/enhance/screenPatch';
import {
  facingOf,
  PositionProperty,
  ScaleProperty,
  sizeOfLook,
  turnOf,
} from '../../engine';
import {keyName} from '../../engine/core/keys';
import {filePath, projectFiles, refAt} from '../../runtime/projectFiles';
import {starterVerbsFor, withStarterVerb} from '../../sceneEditor/starterVerbs';
import {COLLECTOR_SOURCE} from '../collector';

const target = (stem: string, name: string) => ({
  kind: 'actor' as const,
  path: `actors/${stem}`,
  name,
});
const HERO = target('hero', 'Hero');
const BAT = target('bat', 'Bat');
const GAME = {kind: 'game' as const, path: 'screens/main', name: 'Game'};

/**
 * The actors the palette lists: those for a game. The Viewport and the Label
 * it acts like are the lab's, for an interface, and are left out.
 */
const actors = Object.entries(COLLECTOR_SOURCE.files).filter(
  ([id, file]) =>
    (filePath(COLLECTOR_SOURCE, id) ?? '').endsWith('.actor') &&
    purposeOf(file.contents) === 'game',
);

describe('Collector', () => {
  it('holds four actors for the stage, none with code or a verb', () => {
    expect(actors.map(([, file]) => file.name).sort()).toEqual([
      'bat.actor',
      'gem.actor',
      'hero.actor',
      'wall.actor',
    ]);
    for (const [, file] of actors) {
      const roots =
        JSON.parse(file.contents ?? '{}').blocks?.blocks?.blocks ?? [];
      expect(roots, file.name).toEqual([]);
    }
    for (const one of [HERO, BAT]) {
      const verbs = starterVerbsFor(COLLECTOR_SOURCE, one);
      expect(
        verbs.filter(verb => verb.has),
        one.name,
      ).toEqual([]);
      expect(verbs.length, one.name).toBeGreaterThan(5);
    }
  });

  it('lets a Hero that walks and jumps jump from the wall it lands on', async () => {
    const source = withStarterVerb(
      COLLECTOR_SOURCE,
      HERO,
      'platformer-controls',
    );
    const {world} = await compileProject(projectFiles(source));
    const hero = [...world.actors].find(actor => actor.id === 'hero')!;
    const play = (frames: number, keys: string[] = []) => {
      for (let frame = 0; frame < frames; frame++) {
        world.setInput(keys.map(keyName));
        world.tick(1 / 60);
      }
    };
    play(180);
    const floor = hero.get(PositionProperty).y;
    play(1, [' ']);
    let highest = floor;
    for (let frame = 0; frame < 60; frame++) {
      play(1);
      highest = Math.min(highest, hero.get(PositionProperty).y);
    }
    expect(highest).toBeLessThan(floor - 8);
  }, 60000);

  it('sets how high the Hero jumps by a worded block in the game’s code', async () => {
    let source = withStarterVerb(COLLECTOR_SOURCE, HERO, 'platformer-controls');
    source = editScreen(source, GAME, held => ({
      ...held,
      blocks: {
        blocks: {
          languageVersion: 0,
          blocks: [
            {
              type: 'world_on_Space_CreatedEvent',
              fields: {SUBJECT: refAt(source, 'actors/hero')},
              next: {
                block: {
                  type: 'world_set_Jumping_JumpStrengthProperty',
                  inputs: {
                    ACTOR: {block: {type: 'world_subject_actor'}},
                    VALUE: {
                      block: {
                        type: 'world_words_Jumping_JumpStrengthProperty',
                        fields: {WORD: '6'},
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      },
    }));
    const {world, modules} = await compileProject(projectFiles(source));
    world.tick(1 / 60);
    const jumping = modules['rules/jump'] as unknown as {
      JumpStrengthProperty: never;
    };
    const hero = [...world.actors].find(actor => actor.id === 'hero')!;
    expect(hero.get(jumping.JumpStrengthProperty)).toBe(6);
  }, 60000);

  it('runs a stack each time a scene loads, the first included', async () => {
    const source = withStarterVerb(COLLECTOR_SOURCE, GAME, 'scoreboard');
    const stacked = editScreen(source, GAME, held => ({
      ...held,
      blocks: {
        blocks: {
          languageVersion: 0,
          blocks: [
            {
              type: 'world_on_a_scene_loads',
              next: {
                block: {
                  type: 'world_do_Scoring_AddToTheScoreAction',
                  inputs: {
                    VALUE: {block: {type: 'math_number', fields: {NUM: 10}}},
                  },
                },
              },
            },
          ],
        },
      },
    }));
    const {world, modules} = await compileProject(projectFiles(stacked));
    const scoring = modules['rules/score'] as unknown as {
      ScoreProperty: never;
    };
    world.tick(1 / 60);
    expect(world.get(scoring.ScoreProperty)).toBe(10);
    world.reloadWorldScene();
    world.tick(1 / 60);
    expect(world.get(scoring.ScoreProperty)).toBe(20);
  }, 60000);

  it('scores by a stack in the game’s code, and not without one', async () => {
    let source = withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects');
    source = withStarterVerb(source, target('gem', 'Gem'), 'can-be-collected');
    // "Has a score" is what brings the score, and its blocks.
    source = withStarterVerb(source, GAME, 'scoreboard');
    const play = async (stacked: boolean) => {
      const {world, modules} = await compileProject(
        projectFiles(
          stacked
            ? editScreen(source, GAME, held => ({
                ...held,
                blocks: {
                  blocks: {
                    languageVersion: 0,
                    blocks: [
                      {
                        type: 'world_on_Collection_IsCollectedByEvent',
                        fields: {SUBJECT: refAt(source, 'actors/gem')},
                        next: {
                          block: {
                            type: 'world_do_Scoring_AddToTheScoreAction',
                            inputs: {
                              VALUE: {
                                block: {
                                  type: 'math_number',
                                  fields: {NUM: 10},
                                },
                              },
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              }))
            : source,
        ),
      );
      const named = (id: string) =>
        [...world.actors].find(actor => actor.id === id)!;
      named('gem1').set(PositionProperty, named('hero').get(PositionProperty));
      for (let frame = 0; frame < 5; frame++) {
        world.tick(1 / 60);
      }
      const scoring = modules['rules/score'] as unknown as {
        ScoreProperty: never;
      };
      return world.get(scoring.ScoreProperty);
    };
    expect(await play(false)).toBe(0);
    expect(await play(true)).toBe(10);
  }, 60000);

  it('changes how the Hero looks by a stack in the game’s code', async () => {
    let source = withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects');
    source = withStarterVerb(source, target('gem', 'Gem'), 'can-be-collected');
    const subject = {ACTOR: {block: {type: 'world_subject_actor'}}};
    const then = (type: string, more: object = {}) => ({
      type,
      inputs: subject,
      ...more,
    });
    source = editScreen(source, GAME, held => ({
      ...held,
      blocks: {
        blocks: {
          languageVersion: 0,
          blocks: [
            {
              type: 'world_on_Collection_CollectsEvent',
              fields: {SUBJECT: refAt(source, 'actors/hero')},
              next: {
                block: then('world_make_size', {
                  fields: {SIZE: 'large'},
                  next: {
                    block: then('world_grow', {
                      next: {
                        block: then('world_turn_toward', {
                          fields: {WAY: 'up'},
                          next: {
                            block: then('world_face', {fields: {WAY: 'left'}}),
                          },
                        }),
                      },
                    }),
                  },
                }),
              },
            },
          ],
        },
      },
    }));
    const {world} = await compileProject(projectFiles(source));
    const named = (id: string) =>
      [...world.actors].find(actor => actor.id === id)!;
    named('gem1').set(PositionProperty, named('hero').get(PositionProperty));
    for (let frame = 0; frame < 5; frame++) {
      world.tick(1 / 60);
    }

    const hero = named('hero');
    expect(sizeOfLook(hero)).toBe('large');
    expect(turnOf(hero)).toBe('up');
    expect(facingOf(hero)).toBe('left');
    expect(Math.abs(hero.local(ScaleProperty).x)).toBeCloseTo(2.5);
  }, 60000);

  it('starts the level over by a stack that reloads the scene', async () => {
    let source = withStarterVerb(COLLECTOR_SOURCE, HERO, 'collects');
    source = withStarterVerb(source, target('gem', 'Gem'), 'can-be-collected');
    source = editScreen(source, GAME, held => ({
      ...held,
      blocks: {
        blocks: {
          languageVersion: 0,
          blocks: [
            {
              type: 'world_on_Collection_IsCollectedByEvent',
              fields: {SUBJECT: refAt(source, 'actors/gem')},
              next: {block: {type: 'world_reload_scene'}},
            },
          ],
        },
      },
    }));
    const {world} = await compileProject(projectFiles(source));
    const named = (id: string) =>
      [...world.actors].find(actor => actor.id === id)!;
    const home = named('gem1').get(PositionProperty);
    const was = {x: home.x, y: home.y};
    named('gem1').set(PositionProperty, named('hero').get(PositionProperty));
    for (let frame = 0; frame < 5; frame++) {
      world.tick(1 / 60);
    }

    // An id is not used twice in a run, so the new Gem is `gem1#2`.
    const gems = [...world.actors].filter(actor => actor.id.startsWith('gem'));
    expect(gems.map(gem => gem.id)).toEqual(['gem1#2', 'gem2#2', 'gem3#2']);
    expect(gems[0].get(PositionProperty)).toMatchObject(was);
  }, 60000);

  it('stands still as it is given', async () => {
    const {world} = await compileProject(projectFiles(COLLECTOR_SOURCE));
    const places = () =>
      [...world.actors].map(actor => ({...actor.get(PositionProperty)}));
    const before = places();
    for (let frame = 0; frame < 30; frame++) {
      world.tick(1 / 60);
    }
    expect(places()).toEqual(before);
  }, 60000);

  it('becomes a game by the card’s verbs alone', async () => {
    let source = COLLECTOR_SOURCE;
    source = withStarterVerb(source, HERO, 'top-down-controls');
    source = withStarterVerb(source, HERO, 'collects');
    source = withStarterVerb(source, HERO, 'health');
    source = withStarterVerb(source, target('gem', 'Gem'), 'can-be-collected');
    source = withStarterVerb(source, BAT, 'chases', 'actors/hero');
    source = withStarterVerb(source, BAT, 'deals-damage');
    expect(
      starterVerbsFor(source, BAT)
        .filter(verb => verb.has)
        .map(verb => verb.id),
    ).toEqual(['chases', 'deals-damage']);

    const {world} = await compileProject(projectFiles(source));
    const bat = [...world.actors].find(actor => actor.id === 'bat')!;
    const hero = [...world.actors].find(actor => actor.id === 'hero')!;
    const apart = () => {
      const a = bat.get(PositionProperty);
      const b = hero.get(PositionProperty);
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const was = apart();
    for (let frame = 0; frame < 30; frame++) {
      world.tick(1 / 60);
    }
    // The Bat has come after the Hero.
    expect(apart()).toBeLessThan(was);
  }, 60000);
});
