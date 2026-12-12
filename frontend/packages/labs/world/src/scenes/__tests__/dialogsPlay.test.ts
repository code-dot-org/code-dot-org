// The stock confirm, PLAYED.
//
// A Panel and some Buttons, so what is worth pinning is not that it draws —
// it is what it SAYS and what it covers. A confirm that could be clicked past
// would be a picture of a dialog (specs/UI_ACTORS.md,
// specs/SCREEN_STACK_PLAN.md).

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {importStockActor} from '../../actors/importStockActor';
import {stockActorById} from '../../actors/stock';
import type {Actor, World} from '../../engine';
import {referByIds} from '../../files/referByIds';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {importStockScene} from '../importStockScene';
import {stockSceneById} from '../stock';

/**
 * A button of the project's own on the Main Screen, and the dialog shown over
 * it as the screen loads (specs/SCREEN_STACK_PLAN.md).
 */
const SCREEN = (id: string) => ({
  actors: [
    {
      type: 'actors/button',
      id: 'Button',
      properties: {positional: {position: {x: 160, y: 160}}},
    },
  ],
  blocks: {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'world_on_screen_loads',
          next: {
            block: {
              type: 'world_show_screen',
              fields: {SCREEN: `screens/${id}`},
            },
          },
        },
      ],
    },
  },
});

const play = async (id: string) => {
  let source = EMPTY_APP_PROJECT;
  for (const actor of ['label', 'panel', 'button']) {
    source = importStockActor(source, stockActorById(actor)!).source;
  }
  // THE SCREEN IS WRITTEN FIRST, and the scene imported over it. A scene raises
  // the game's events and declares none, so it is the import that declares
  // ⟨yes⟩ in the Main Screen's data (`scenes/declareEvents`) — and a test that
  // replaced the screen afterwards would throw that away and leave the
  // dialog's `emit` naming a block nothing defines.
  const main = Object.values(source.files).find(
    file => file.name === 'main.screen',
  )!;
  source = {
    ...source,
    files: {
      ...source.files,
      [main.id]: {
        ...main,
        contents: JSON.stringify({
          ...JSON.parse(main.contents),
          ...SCREEN(id),
        }),
      },
    },
  };
  source = importStockScene(source, stockSceneById(id)!).source;
  const files = projectFiles(referByIds(source));
  const {world, modules} = await compileProject(files);
  world.tick(1 / 60);

  const named = (of: string) => [...world.actors].find(one => one.id === of);
  const at = (actor: Actor) => {
    const state = world.renderSnapshot().find(entry => entry.actor === actor)!;
    return {x: state.x, y: state.y};
  };
  return {
    world,
    files,
    modules,
    named,
    tap: (actor: Actor) => {
      const point = at(actor);
      world.setPointer(point, ['left']);
      world.tick(1 / 60);
      world.setPointer(point, []);
      world.tick(1 / 60);
    },
    /**
     * Count what one of the game's events says, by listening for it there.
     *
     * On the Main Screen's module and not the scene's: the scene raises it by name
     * and the declaration the export comes from is the screen's
     * (specs/SCENE_EVENTS_PLAN.md).
     */
    counting: (event: string) => {
      const said: unknown[] = [];
      world.on(
        modules['screens/main'][event] as never,
        ((_w: World, value: unknown) => said.push(value)) as never,
      );
      return said;
    },
  };
};

describe('the confirm dialog', () => {
  it('covers what it is asking about', async () => {
    const {world, files, named} = await play('confirm');
    // The project's own button is behind it and must not be reachable, or the
    // thing being confirmed could be done again while the question is up.
    const behind = [...world.actors].find(
      one =>
        one.type === refFor(files, 'actors/button') &&
        one.id !== 'Yes' &&
        one.id !== 'No',
    )!;
    expect(world.canReach(behind)).toBe(false);
    expect(world.canReach(named('Yes')!)).toBe(true);
  });

  it('says yes, and takes itself away', async () => {
    const {named, tap, counting} = await play('confirm');
    const said = counting('YesEvent');
    tap(named('Yes')!);
    expect(said).toHaveLength(1);
    expect(named('Ask')).toBeFalsy();
  });

  it('says no, and takes itself away too', async () => {
    const {named, tap, counting} = await play('confirm');
    const said = counting('NoEvent');
    tap(named('No')!);
    expect(said).toHaveLength(1);
    expect(named('Ask')).toBeFalsy();
  });
});
