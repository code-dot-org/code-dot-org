// A Portrait, end to end.
//
// A picture and a default of invisible. It starts that way on purpose: a
// portrait standing there before anybody has spoken makes its own entrance
// impossible to see, and that default is the whole of what this actor knows
// that a bare `set sprite` does not.
//
// It ships its entrance and its exit as animations, Enters and Leaves, and
// plays neither: the scene does, with `play animation`.

import {describe, expect, it} from 'vitest';

import type {ActorData} from '../actors/actorData';
import {importStockActor} from '../actors/importStockActor';
import {stockActorById} from '../actors/stock';
import {OpacityProperty, playAnimation} from '../engine';
import {EMPTY_APP_PROJECT} from '../fixtures/scenarios';
import {projectFiles} from '../runtime/projectFiles';

import {compileProject} from './support/compileProject';
import {levelScreen} from './support/levelScreen';

/** A world that places a Portrait, and nothing else. */
const WORLD = levelScreen({
  blocks: {
    blocks: [
      {
        type: 'world_on_screen_loads',
        x: 20,
        y: 20,
        next: {
          block: {
            type: 'world_add_actor',
            fields: {ACTOR: 'actors/portrait'},
          },
        },
      },
    ],
  },
});

/** The same world, playing the Portrait's entrance on it as it is added. */
const ENTERS = levelScreen({
  blocks: {
    blocks: [
      {
        type: 'world_on_screen_loads',
        x: 20,
        y: 20,
        next: {
          block: {
            type: 'world_add_actor',
            fields: {ACTOR: 'actors/portrait'},
            inputs: {
              DO: {
                block: {
                  type: 'world_play_animation',
                  fields: {ANIMATION: 'Enters'},
                  inputs: {ACTOR: {block: {type: 'world_this_actor'}}},
                },
              },
            },
          },
        },
      },
    ],
  },
});

const project = (screen = WORLD) => {
  const imported = importStockActor(
    EMPTY_APP_PROJECT,
    stockActorById('portrait')!,
  ).source;
  const world = Object.values(imported.files).find(
    file => file.name === 'main.screen',
  )!;
  return projectFiles({
    ...imported,
    files: {...imported.files, [world.id]: {...world, contents: screen}},
  });
};

describe('a Portrait', () => {
  it('brings its picture with it', () => {
    // A sprite it names and the project does not hold is a dropdown value with
    // no option behind it, and nothing anywhere reports that.
    const {source} = importStockActor(
      EMPTY_APP_PROJECT,
      stockActorById('portrait')!,
    );

    expect(Object.values(source.files).map(file => file.name)).toContain(
      'player.png',
    );
  });

  it('needs no rule at all', () => {
    // An animation is not a rule, and a picture is the foundation's. Anything in
    // `requires` here would be a rule imported for nothing.
    expect(stockActorById('portrait')!.requires).toEqual([]);
  });

  it('starts invisible, so its entrance can be seen', async () => {
    const {world} = await compileProject(project());
    const actor = [...world.actors][0];

    expect(actor.get(OpacityProperty)).toBe(0);
  });

  it('ships its entrance and its exit, and plays neither', () => {
    const data = JSON.parse(stockActorById('portrait')!.contents) as ActorData;
    expect(Object.keys(data.animations ?? {})).toEqual(['Enters', 'Leaves']);
    for (const timeline of Object.values(data.animations!)) {
      // A fade from however solid it is, which it then keeps.
      expect(timeline.ends).toBe('stay');
      expect(timeline.tracks.opacity[0].current).toBe(true);
    }
    expect(JSON.stringify(data.blocks)).not.toContain('world_play_animation');
  });

  it('enters when a screen plays its Enters, and leaves on its Leaves', async () => {
    const {world} = await compileProject(project(ENTERS));
    const actor = [...world.actors][0];
    expect(actor.get(OpacityProperty)).toBe(0);
    world.tick(0.25);
    expect(actor.get(OpacityProperty)).toBeGreaterThan(0);
    expect(actor.get(OpacityProperty)).toBeLessThan(1);
    world.tick(0.25);
    expect(actor.get(OpacityProperty)).toBe(1);

    playAnimation(actor, 'Leaves');
    world.tick(0.5);
    expect(actor.get(OpacityProperty)).toBe(0);
  });
});
