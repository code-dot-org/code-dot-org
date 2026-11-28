// `play a tween on ⟨…⟩`, end to end: real files, real generator, real ticks.
// A movement with a name is an actor's animation
// (specs/ANIMATION_EDITOR_PLAN.md, step 5; `portraitPlays.test`).

import {describe, expect, it} from 'vitest';

import {actorDocument} from '../actors/actorDocument';
import {OpacityProperty, PositionProperty} from '../engine';
import {projectFiles} from '../runtime/projectFiles';

import {compileProject} from './support/compileProject';
import {levelScreen} from './support/levelScreen';

const number = (n: number) => ({
  block: {type: 'math_number', fields: {NUM: n}},
});
const me = {block: {type: 'world_this_actor'}};

/** A Player, which holds nothing: each tween is written where it is played. */
const player = () => actorDocument({name: 'Player'});

/** `play a tween on ⟨who⟩` to the destinations given, steadily. */
const tweenOn = (who: object, seconds: number, destinations: object) => ({
  type: 'world_play_tween_here',
  fields: {CURVE: 'linear'},
  inputs: {ACTOR: who, SECONDS: number(seconds), DO: {block: destinations}},
});

const fadeOut = (who: object, seconds = 1) =>
  tweenOn(who, seconds, {
    type: 'world_set_Appearance_OpacityProperty',
    inputs: {ACTOR: me, VALUE: number(0)},
  });

/** Fades in and moves to (100, 0), at once. */
const enter = (who: object) =>
  tweenOn(who, 1, {
    type: 'world_set_Appearance_OpacityProperty',
    inputs: {ACTOR: me, VALUE: number(1)},
    next: {
      block: {
        type: 'world_set_position',
        inputs: {ACTOR: me, X: number(100), Y: number(0)},
      },
    },
  });

/** A world that places a Player and starts the Player's fade on it. */
const world = (seconds?: number) =>
  levelScreen({
    blocks: {
      blocks: [
        {
          type: 'world_on_screen_loads',
          x: 20,
          y: 20,
          next: {
            block: {
              type: 'world_add_actor',
              fields: {ACTOR: 'actors/player'},
              inputs: {
                DO: {
                  block: fadeOut(me, seconds),
                },
              },
            },
          },
        },
      ],
    },
  });

const project = (seconds?: number) =>
  projectFiles({
    files: {
      p: {
        id: 'p',
        name: 'player.actor',
        language: 'actor',
        contents: player(),
        folderId: 'actors',
      },
      w: {
        id: 'w',
        name: 'main.screen',
        language: 'screen',
        contents: world(seconds),
        folderId: 'screens',
      },
    },
    folders: {
      actors: {id: 'actors', name: 'actors', parentId: '0'},
      screens: {id: 'screens', name: 'screens', parentId: '0'},
    },
    openFiles: [],
  } as never);

/** The same world, but the play block is handed `any ⟨Player⟩` — several. */
const broadcastWorld = levelScreen({
  blocks: {
    blocks: [
      {
        type: 'world_on_screen_loads',
        x: 20,
        y: 20,
        next: {
          block: {
            type: 'world_add_actor',
            fields: {ACTOR: 'actors/player'},
            next: {
              block: {
                type: 'world_add_actor',
                fields: {ACTOR: 'actors/player'},
                next: {
                  block: fadeOut({
                    block: {
                      type: 'world_actor_kind',
                      fields: {ACTOR: 'actors/player'},
                    },
                  }),
                },
              },
            },
          },
        },
      },
    ],
  },
});

const broadcast = () =>
  projectFiles({
    files: {
      p: {
        id: 'p',
        name: 'player.actor',
        language: 'actor',
        contents: player(),
        folderId: 'actors',
      },
      w: {
        id: 'w',
        name: 'main.screen',
        language: 'screen',
        contents: broadcastWorld,
        folderId: 'screens',
      },
    },
    folders: {
      actors: {id: 'actors', name: 'actors', parentId: '0'},
      screens: {id: 'screens', name: 'screens', parentId: '0'},
    },
    openFiles: [],
  } as never);

// An actor socket may hold SEVERAL — `any ⟨Player⟩` is every one of them — and
// every other block that takes one broadcasts over the lot. A tween that
// started on the first and left the rest would be the odd one out, and the
// failure would be quiet: two of three coins fading is a bug you notice late.
describe('a tween played on several actors at once', () => {
  it('starts on every one of them', async () => {
    const {world: built} = await compileProject(broadcast());
    const actors = [...built.actors];

    expect(actors).toHaveLength(2);
    for (const actor of actors) {
      expect(actor.tweens()).toHaveLength(1);
    }
  });

  it('moves them all, not just the first', async () => {
    const {world: built} = await compileProject(broadcast());

    built.tick(0.5);

    for (const actor of [...built.actors]) {
      expect(actor.get(OpacityProperty)).toBeCloseTo(0.5, 6);
    }
  });
});

describe('a tween played from the Main Screen', () => {
  it('compiles', async () => {
    await expect(compileProject(project())).resolves.toBeDefined();
  });

  it('moves the property while the game runs', async () => {
    const {world: built} = await compileProject(project());
    const actor = [...built.actors][0];

    expect(actor.get(OpacityProperty)).toBe(1);

    built.tick(0.25);

    expect(actor.get(OpacityProperty)).toBeCloseTo(0.75, 6);
  });

  it('arrives exactly, and stops', async () => {
    const {world: built} = await compileProject(project());
    const actor = [...built.actors][0];

    for (let frame = 0; frame < 90; frame++) {
      built.tick(1 / 60);
    }

    // Landed on the end rather than sailing past it, and no longer running —
    // a tween that never finished would go on writing every frame.
    expect(actor.get(OpacityProperty)).toBe(0);
    expect(actor.tweens()).toHaveLength(0);
  });

  it('takes as long as it was told to', async () => {
    // The duration is read from the block, not assumed: a tween that ignored
    // it would pass every test above.
    const {world: built} = await compileProject(project(2));
    const actor = [...built.actors][0];

    built.tick(1);

    expect(actor.get(OpacityProperty)).toBeCloseTo(0.5, 6);
  });
});

// TWO properties in one tween. A character entering a scene moves and fades
// at once, and one tween is one `finishes` to wait for.
const enterWorld = levelScreen({
  blocks: {
    blocks: [
      {
        type: 'world_on_screen_loads',
        x: 20,
        y: 20,
        next: {
          block: {
            type: 'world_add_actor',
            fields: {ACTOR: 'actors/player'},
            inputs: {
              DO: {
                block: {
                  type: 'world_set_Appearance_OpacityProperty',
                  inputs: {
                    ACTOR: {block: {type: 'world_this_actor'}},
                    VALUE: {block: {type: 'math_number', fields: {NUM: 0}}},
                  },
                  next: {
                    block: enter(me),
                  },
                },
              },
            },
          },
        },
      },
    ],
  },
});

const entering = () =>
  projectFiles({
    files: {
      p: {
        id: 'p',
        name: 'player.actor',
        language: 'actor',
        contents: player(),
        folderId: 'actors',
      },
      w: {
        id: 'w',
        name: 'main.screen',
        language: 'screen',
        contents: enterWorld,
        folderId: 'screens',
      },
    },
    folders: {
      actors: {id: 'actors', name: 'actors', parentId: '0'},
      screens: {id: 'screens', name: 'screens', parentId: '0'},
    },
    openFiles: [],
  } as never);

describe('a tween of two properties at once', () => {
  it('moves and fades on one clock', async () => {
    const {world: built} = await compileProject(entering());
    const actor = [...built.actors][0];

    // Set to invisible as it was placed, so the fade has somewhere to come
    // from — a destination is a fact about where to go, and `from` is read
    // when the tween is played.
    expect(actor.get(OpacityProperty)).toBe(0);

    built.tick(0.5);

    expect(actor.get(OpacityProperty)).toBeCloseTo(0.5, 6);
    expect(actor.get(PositionProperty).x).toBeCloseTo(50, 6);
  });

  it('is one tween, so it lands once', async () => {
    const {world: built} = await compileProject(entering());
    const actor = [...built.actors][0];

    built.tick(1);

    expect(actor.get(OpacityProperty)).toBe(1);
    expect(actor.get(PositionProperty).x).toBe(100);
    expect(actor.tweens()).toHaveLength(0);
  });
});

// Written out in full, with `this actor` in its mouth.
const inlineWorld = levelScreen({
  blocks: {
    blocks: [
      {
        type: 'world_on_screen_loads',
        x: 20,
        y: 20,
        next: {
          block: {
            type: 'world_add_actor',
            fields: {ACTOR: 'actors/player'},
            inputs: {
              DO: {
                block: {
                  type: 'world_play_tween_here',
                  fields: {CURVE: 'linear'},
                  inputs: {
                    ACTOR: {block: {type: 'world_this_actor'}},
                    SECONDS: {block: {type: 'math_number', fields: {NUM: 1}}},
                    DO: {
                      block: {
                        // `this actor` here is the actor being tweened.
                        type: 'world_set_Appearance_OpacityProperty',
                        inputs: {
                          ACTOR: {block: {type: 'world_this_actor'}},
                          VALUE: {
                            block: {type: 'math_number', fields: {NUM: 0}},
                          },
                        },
                        next: {
                          block: {
                            type: 'world_set_position',
                            inputs: {
                              ACTOR: {block: {type: 'world_this_actor'}},
                              X: {
                                block: {
                                  type: 'math_number',
                                  fields: {NUM: 40},
                                },
                              },
                              Y: {
                                block: {type: 'math_number', fields: {NUM: 0}},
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
  },
});

const inline = () =>
  projectFiles({
    files: {
      p: {
        id: 'p',
        name: 'player.actor',
        language: 'actor',
        contents: player(),
        folderId: 'actors',
      },
      w: {
        id: 'w',
        name: 'main.screen',
        language: 'screen',
        contents: inlineWorld,
        folderId: 'screens',
      },
    },
    folders: {
      actors: {id: 'actors', name: 'actors', parentId: '0'},
      screens: {id: 'screens', name: 'screens', parentId: '0'},
    },
    openFiles: [],
  } as never);

describe('a tween with no name', () => {
  it('compiles', async () => {
    await expect(compileProject(inline())).resolves.toBeDefined();
  });

  it('moves what its mouth names', async () => {
    const {world: built} = await compileProject(inline());
    const actor = [...built.actors][0];

    built.tick(0.5);

    expect(actor.get(OpacityProperty)).toBeCloseTo(0.5, 6);
    expect(actor.get(PositionProperty).x).toBeCloseTo(20, 6);
  });

  it('reads `this actor` as the actor being tweened', async () => {
    // Not the enclosing handler's actor.
    const {world: built} = await compileProject(inline());
    const actor = [...built.actors][0];

    built.tick(1);

    expect(actor.get(OpacityProperty)).toBe(0);
    expect(actor.get(PositionProperty).x).toBe(40);
    expect(actor.tweens()).toHaveLength(0);
  });
});
