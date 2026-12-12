// The imported Health Bar, PLAYED, with nothing telling it anything.
//
// The bar has no code: what fills it is the code of the actor it shows, or a
// screen's (specs/ACTOR_SUBJECT_PLAN.md). Placed alone it runs without
// throwing and stays full. That a wired bar empties is the enhancement's
// test, which hurts and heals the actor a bar is about.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {levelScreen} from '../../__tests__/support/levelScreen';
import {IntrinsicSizeProperty} from '../../engine/rules/spatial';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {projectFiles} from '../../runtime/projectFiles';
import {importStockActor} from '../importStockActor';
import {stockActorById} from '../stock';

const healthBar = stockActorById('healthBar')!;

/** `add actor ⟨actors/healthBar⟩`, placed and told nothing else. */
const placeBar = {
  type: 'world_add_actor',
  fields: {ACTOR: 'actors/healthBar'},
  inputs: {
    DO: {
      block: {
        type: 'world_set_position',
        inputs: {
          ACTOR: {block: {type: 'world_this_actor'}},
          X: {block: {type: 'math_number', fields: {NUM: 40}}},
          Y: {block: {type: 'math_number', fields: {NUM: 20}}},
        },
      },
    },
  },
};

/** The empty scenario with a bar imported and placed. */
const unwired = () => {
  const source = importStockActor(EMPTY_APP_PROJECT, healthBar).source;
  const world = Object.values(source.files).find(
    file => file.name === 'main.screen',
  )!;
  return {
    ...source,
    files: {
      ...source.files,
      [world.id]: {
        ...world,
        contents: levelScreen({
          blocks: {
            blocks: [
              {
                type: 'world_on_screen_loads',
                x: 20,
                y: 20,
                next: {block: placeBar},
              },
            ],
          },
        }),
      },
    },
  };
};

describe('a Health Bar placed alone', () => {
  it('brings the bar it IS', async () => {
    // The fraction it fills to and the two colors it fills with are the
    // Progress Bar's own `define property` rows, and they come across because
    // this bar acts like one (`actors/stock/index`).
    const {modules} = await compileProject(projectFiles(unwired()));

    expect(modules['actors/progressBar']).toBeDefined();
  });

  it('runs, and stays as it was drawn', async () => {
    const {world, modules} = await compileProject(projectFiles(unwired()));
    const fraction = modules['actors/progressBar'].FractionProperty;

    expect(() => {
      for (let frame = 0; frame < 30; frame++) {
        world.tick(1 / 60);
      }
    }).not.toThrow();

    const bar = [...world.actors][0];
    expect(bar).toBeDefined();
    // FULL: `fraction` defaults to 1, and nothing has told it otherwise.
    expect(bar.get(fraction as never) as unknown as number).toBe(1);
  });

  it('is a Progress Bar’s size, having inherited its picture', async () => {
    // A declared picture IS the actor's size — the click box, the collision
    // box and "Stays in the Scene" all read `intrinsic size` (`World.place`,
    // specs/DRAWING.md) — so this is the observable end of an inherited
    // drawing. 64 by 8 is the Progress Bar's canvas, and a Health Bar that
    // inherited nothing would have no size at all.
    const {world} = await compileProject(projectFiles(unwired()));
    const bar = [...world.actors][0];

    expect(bar.get(IntrinsicSizeProperty)).toEqual(
      expect.objectContaining({x: 64, y: 8}),
    );
  });

  it('draws without throwing before anything has ticked', async () => {
    // The thumbnail path: `renderSnapshot` runs the drawing on a world nobody
    // has stepped. The drawing only reads `fraction`.
    const {world} = await compileProject(projectFiles(unwired()));

    expect(() => world.renderSnapshot()).not.toThrow();
  });
});
