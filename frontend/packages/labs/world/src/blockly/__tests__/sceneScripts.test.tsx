// A `.scene` file as a generated module (specs/SCENE_FIRST.md, "What it compiles
// to"; specs/SCENE_SCRIPTS_PLAN.md).
//
// The file is JSON with a workspace on each placement and one for the scene.
// What comes out is the arrangement as data and a script that registers each
// placement's hats on the actor the load placed under that id.
//
// NOTHING IS EXPORTED. A scene used to export a `define event` per row in its
// own workspace; events are the WORLD's now, a scene declares which of them it
// RAISES, and raising one names it (specs/SCENE_EVENTS_PLAN.md).

import {render} from '@testing-library/react';
import {createRef} from 'react';
import {describe, expect, it} from 'vitest';

import {assembleSceneModule} from '../assembleActorModule';
import BlocklyGenerator, {
  type BlocklyGeneratorHandle,
} from '../BlocklyGenerator';
import {DOMAIN_BLOCKS} from '../domainBlocks';
import {NONE_VALUE, setCurrentPlacements} from '../moduleOptions';
import {projectOwnMetas} from '../projectModules';

/** A workspace holding `tops` as its top blocks. */
const workspace = (...tops: object[]) => ({blocks: {blocks: tops}});

/** `define scene ⟨Menu⟩` — the root a scene's workspace opens with. */
const defineScene = (name: string) => ({
  type: 'world_scene',
  fields: {NAME: name},
});

/** The project's one world, declaring the event the menu raises. */
/** The Main Screen, which declares the game's `quit`. */
const SCREEN = JSON.stringify({
  type: 'scene',
  name: 'Main',
  actors: [],
  events: [{name: 'quit'}],
});

/**
 * `when this actor leaves the scene` → `then…` — a built-in actor hat, so the
 * generator needs no project rules to know it. A Button's click is the same
 * shape with a rule behind it (`pauseMenuPlays.test`).
 */
const whenClicked = (...then: object[]) => ({
  type: 'world_on_Space_LeftSceneEvent',
  next: {
    block: then.reduceRight((next, block) => ({...block, next: {block: next}})),
  },
});

const MENU = JSON.stringify({
  type: 'scene',
  size: {width: 10, height: 10},
  actors: [
    {type: 'actors/panel', id: 'Pause'},
    {
      type: 'actors/button',
      id: 'Resume',
      blocks: workspace(
        whenClicked(
          {type: 'world_resume_game'},
          {type: 'world_unload_this_scene'},
        ),
      ),
    },
    {
      type: 'actors/button',
      id: 'Quit',
      blocks: workspace(
        whenClicked({type: 'world_emit_ScreensMain_QuitEvent'}),
        // …and a neighbour named as a value, plugged into `remove actor`.
        whenClicked({
          type: 'world_remove_actor',
          inputs: {
            ACTOR: {block: {type: 'world_placement', fields: {NAME: 'Pause'}}},
          },
        }),
      ),
    },
  ],
  blocks: workspace(defineScene('Menu'), {type: 'world_on_scene_unloads'}),
});

/**
 * Generate one scene, through the generator the runtime uses, with the WORLD's
 * events in the palette as the runtime would have them — a scene's `emit` names
 * one the world declared, so the screen has to be in the project.
 */
const generate = async (
  contents: string,
  path = 'scenes/menu.scene',
): Promise<string> => {
  const ref = createRef<BlocklyGeneratorHandle>();
  const files = {[path]: contents, 'screens/main.screen': SCREEN};
  render(
    <BlocklyGenerator
      ref={ref}
      ownProperties={projectOwnMetas(files)}
      blocklyFiles={files}
    />,
  );
  await new Promise(resolve => setTimeout(resolve, 50));
  return ref.current!.generate(contents, path);
};

describe('a scene’s root', () => {
  it('declares nothing the project can import, which a scene used to', () => {
    expect(projectOwnMetas({'scenes/menu.scene': MENU})).toHaveLength(0);
  });
});

describe('the module a scene compiles to', () => {
  it('exports the arrangement without its workspaces', async () => {
    const js = await generate(MENU);
    const data = JSON.parse(js.match(/^const sceneData = (.*);$/m)![1]) as {
      actors: Array<Record<string, unknown>>;
      blocks?: unknown;
    };

    expect(data).toMatchObject({type: 'scene', size: {width: 10, height: 10}});
    expect(data.blocks).toBeUndefined();
    expect(data.actors.map(actor => actor.id)).toEqual([
      'Pause',
      'Resume',
      'Quit',
    ]);
    expect(data.actors.every(actor => !('blocks' in actor))).toBe(true);
    expect(js).toContain('export default sceneData;');
  });

  it('registers each placement’s hats on the actor placed under its id', async () => {
    const js = await generate(MENU);
    const script = js.slice(js.indexOf('sceneData.script'));

    expect(script).toContain('sceneData.script = (world, placed, scene) => {');
    expect(script).toContain('const actor = placed["Resume"];');
    expect(script).toContain('const actor = placed["Quit"];');
    // The panel says nothing, so it has no block of its own.
    expect(script).not.toContain('placed["Pause"];');
    // An actor file's own generators, unchanged: the hat on `actor`, the
    // world's blocks, and the scene's.
    expect(script).toContain('actor.on(');
    expect(script).toContain('world.resume();');
    expect(script).toContain('scene.unload();');
  });

  it('raises the game’s event BY NAME, and names a neighbour', async () => {
    const js = await generate(MENU);
    // By name and not by import: the game LOADS the scene, so a scene importing
    // the Main Screen's module would be a cycle (specs/SCENE_EVENTS_PLAN.md).
    expect(js).toContain('world.emitNamed("quit");');
    expect(js).not.toContain("from 'screens/main'");
    expect(js).not.toContain('export const QuitEvent');
    // One actor or none, so the statement runs over what is there.
    expect(js).toContain('WorldLab.each((placed["Pause"] ?? []), subject => {');
  });

  it('imports the engine when its code names it', async () => {
    // `when this actor leaves the scene` is the engine's own event, so the hat
    // says `WorldLab.LeftSceneEvent`; a scene has no `define actor` to have
    // brought the import in.
    const js = await generate(MENU);
    expect(js).toContain('WorldLab.');
    expect(js).toContain("import * as WorldLab from 'world-lab';");
    // …and a scene that names nothing of it imports nothing.
    const quiet = await generate(
      JSON.stringify({type: 'scene', actors: [{type: 'actors/coin', id: 'c'}]}),
    );
    expect(quiet).not.toContain('world-lab');
  });

  it('puts the scene’s own hats in the script', async () => {
    const js = await generate(MENU);
    expect(js).toContain('scene.onUnload((world) => {');
  });

  it('has no script when nothing in the scene says anything', async () => {
    const js = await generate(
      JSON.stringify({type: 'scene', actors: [{type: 'actors/coin', id: 'c'}]}),
    );
    expect(js).not.toContain('sceneData.script');
    expect(js).toContain('export default sceneData;');
  });
});

describe('assembleSceneModule', () => {
  it('orders data, script, export — and a root that says nothing adds nothing', () => {
    const js = assembleSceneModule(
      {type: 'scene', actors: []},
      [
        {type: 'world_scene', code: ''},
        {type: 'world_on_scene_starts', code: '(() => {\n})();\n'},
      ],
      [{id: 'a', blocks: [{type: 'x', code: 'actor.on();\n'}]}],
    );
    expect(js).toBe(
      'const sceneData = {"type":"scene","actors":[]};\n' +
        'sceneData.script = (world, placed, scene) => {\n' +
        '(() => {\n})();\n' +
        '{\n  const actor = placed["a"];\nactor.on();\n}\n' +
        '};\n' +
        'export default sceneData;\n',
    );
  });
});

describe('the ⟨placement⟩', () => {
  const emit = (name: string, sceneModule?: string): string => {
    const definition = DOMAIN_BLOCKS.find(b => b.type === 'world_placement')!;
    const [code] = definition.generator.javascript(
      {getFieldValue: () => name} as never,
      {__sceneModule: sceneModule} as never,
      {} as never,
    ) as [string, number];
    return code;
  };

  it('is the actor the load placed under that id', () => {
    setCurrentPlacements(['Door']);
    expect(emit('Door', 'scenes/main')).toBe('(placed["Door"] ?? [])');
  });

  it('is looked up on the Main Screen from the game’s code', () => {
    setCurrentPlacements(['HealthBar']);
    expect(emit('HealthBar')).toBe('world.mainScreenPlacement("HealthBar")');
  });

  it('is nobody when the scene has nothing to name', () => {
    expect(emit(NONE_VALUE)).toBe('[]');
  });
});
