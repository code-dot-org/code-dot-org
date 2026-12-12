// The Viewport's blocks and what a world does for them
// (specs/VIEWPORT_PLAN.md): `scene ⟨…⟩` as a value, `load scene ⟨…⟩ into ⟨…⟩`,
// `unload ⟨…⟩`, every project scene registered on the world, and a placed
// Viewport showing the scene its property names.

import {render} from '@testing-library/react';
import {createRef} from 'react';
import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {actorDocument} from '../../actors/actorDocument';
import {grayscaleEffect} from '../../effect/stock/grayscale';
import {ViewportTrait} from '../../engine';
import BlocklyGenerator, {
  type BlocklyGeneratorHandle,
} from '../BlocklyGenerator';
import {DOMAIN_BLOCKS} from '../domainBlocks';
import {refreshProjectDropdowns} from '../projectDropdowns';

const emit = (
  type: string,
  fields: Record<string, string> = {},
  values: Record<string, string> = {},
  many = false,
): string => {
  const definition = DOMAIN_BLOCKS.find(block => block.type === type)!;
  const out = definition.generator.javascript(
    {
      getFieldValue: (name: string) => fields[name] ?? '',
      getInputTargetBlock: (name: string) =>
        name === 'ACTOR' && many ? {type: 'world_actor_kind'} : null,
    } as never,
    {
      valueToCode: (_block: unknown, name: string) => values[name] ?? '',
    } as never,
    {} as never,
  );
  return Array.isArray(out) ? out[0] : (out ?? '');
};

describe('the blocks', () => {
  it('loads the scene its socket names into the World', () => {
    const scene = emit('world_scene_name', {SCENE: 'scenes/level1'});
    expect(emit('world_load_scene', {}, {SCENE: scene})).toBe(
      'world.loadWorldScene("scenes/level1");\n',
    );
    // A project with no scenes yet loads nothing rather than an empty path.
    expect(
      emit('world_load_scene', {}, {SCENE: emit('world_scene_name')}),
    ).toBe('');
  });
});

const LEVEL = JSON.stringify({
  type: 'scene',
  size: {width: 20, height: 10},
  tile: {width: 32, height: 32},
  actors: [
    {
      type: 'actors/coin',
      id: 'a',
      properties: {positional: {position: {x: 48, y: 48}}},
    },
    {
      type: 'actors/coin',
      id: 'b',
      properties: {positional: {position: {x: 320, y: 160}}},
    },
  ],
});
const COIN = actorDocument({name: 'Coin'});
/** A kind that Shows a Scene; its size is the placement's to say. */
const WINDOW = actorDocument({
  name: 'Window',
  traits: ['Viewport#ViewportTrait'],
});
/** A Main Screen with a Viewport on it, and a World that starts with the level. */
const SCREEN = JSON.stringify({
  type: 'scene',
  name: 'Main',
  size: {width: 10, height: 10},
  tile: {width: 32, height: 32},
  worldScene: 'scenes/level1',
  actors: [
    {
      type: 'actors/window',
      id: 'Game',
      properties: {
        positional: {
          position: {x: 160, y: 160},
          intrinsicSize: {x: 100, y: 80},
        },
      },
    },
  ],
});
const FILES = {
  'screens/main.screen': SCREEN,
  'actors/coin.actor': COIN,
  'actors/window.actor': WINDOW,
  'scenes/level1.scene': LEVEL,
};

describe('the Main Screen’s module', () => {
  it('registers every scene the project holds by id and name, importing none without code', async () => {
    refreshProjectDropdowns(FILES, [], {}, []);
    const ref = createRef<BlocklyGeneratorHandle>();
    render(<BlocklyGenerator ref={ref} />);
    await new Promise(resolve => setTimeout(resolve, 50));
    const js = ref.current!.generate(SCREEN, 'screens/main.screen');

    expect(js).not.toContain('from "scenes/level1"');
    expect(js).toContain('world.define("actors/coin", ActorsCoin);');
    // …by its key and the name it is found by (`World.sceneKeyFor`).
    expect(js).toContain('world.nameScene("scenes/level1", "Level1");');
    // …and loads the World's scene before it places the screen, so a camera
    // the screen aims finds what the level holds (specs/ONE_WORLD_PLAN.md).
    expect(
      js.indexOf('world.loadWorldScene("scenes/level1");'),
    ).toBeGreaterThan(js.indexOf('world.nameScene("scenes/level1"'));
    expect(js.indexOf('world.loadWorldScene("scenes/level1");')).toBeLessThan(
      js.indexOf('world.loadScreen(world.lentScreen('),
    );
    // Before the screen is loaded, so a Viewport on it finds its scene.
    expect(js.indexOf('world.nameScene(')).toBeLessThan(
      js.indexOf('world.loadScreen(world.lentScreen('),
    );
  });
});

describe('a placed Viewport', () => {
  it('shows the scene the World starts with', async () => {
    const {world} = await compileProject(FILES);
    const window = [...world.actors].find(actor => actor.id === 'Game')!;
    expect(window.has(ViewportTrait)).toBe(true);
    // The level is in the world as soon as the module has run, with no tick:
    // the World's scene is loaded before the screen is placed.
    expect([...world.actors]).toHaveLength(3);

    world.tick(0);

    const ids = [...world.actors].map(actor => actor.id);
    expect(ids).toEqual(['a', 'b', 'Game']);
    const space = world.viewportSpaceOf(window)!;
    expect(
      [...world.actors]
        .filter(actor => actor !== window)
        .every(actor => actor.space === space.mirrorOf),
    ).toBe(true);
    expect(space.bounds).toEqual({x: 640, y: 320});
    // The middle of the window it is seen through. A scene no longer says what to
    // follow — a Viewport's camera elects `Follows`, as the world's always has
    // (specs/SPACE_CAMERAS_PLAN.md).
    expect(space.camera!.position).toEqual({x: 50, y: 40});
    expect(world.spaceSnapshot()[1]).toMatchObject({
      owner: 'Game',
      mirrors: 'world',
      view: {x: 100, y: 80},
    });
  });
});

describe('the World’s layers', () => {
  // Stated once, on the Main Screen; a level says only what each looks like
  // while it is loaded (specs/WORLD_LAYERS_PLAN.md).
  const layered = {
    ...FILES,
    'screens/main.screen': JSON.stringify({
      ...JSON.parse(SCREEN),
      worldLayers: [
        {id: 'hills', name: 'Hills', depth: 2.5},
        {id: 'main', order: 'view'},
      ],
    }),
    'effects/grayscale.effect': JSON.stringify(grayscaleEffect),
    'scenes/level1.scene': JSON.stringify({
      ...JSON.parse(LEVEL),
      layers: [
        {
          id: 'hills',
          background: {sprite: 'hills.png'},
          effects: [{effect: 'effects/grayscale', on: true}],
        },
      ],
      actors: [
        {
          type: 'actors/coin',
          id: 'far',
          layer: 'hills',
          properties: {positional: {position: {x: 48, y: 48}}},
        },
      ],
    }),
  };

  it('are declared before the World’s scene is loaded, which draws them', async () => {
    refreshProjectDropdowns(layered, [], {}, []);
    const ref = createRef<BlocklyGeneratorHandle>();
    render(<BlocklyGenerator ref={ref} />);
    await new Promise(resolve => setTimeout(resolve, 50));
    const js = ref.current!.generate(
      layered['screens/main.screen'],
      'screens/main.screen',
    );
    expect(js).toContain(
      'world.defineLayer({"id":"hills","name":"Hills","depth":2.5});',
    );
    expect(js).toContain('world.defineLayer({"id":"main","order":"view"});');
    expect(js.indexOf('world.defineLayer(')).toBeLessThan(
      js.indexOf('world.loadWorldScene('),
    );

    const {world} = await compileProject(layered);
    const far = [...world.actors].find(actor => actor.id === 'far')!;
    expect(far.layer).toBe('hills');
    expect(
      world.layers.map(layer => [
        layer.id,
        layer.depth,
        layer.background.sprite,
      ]),
    ).toEqual([
      ['hills', 2.5, 'hills.png'],
      ['main', 1, undefined],
    ]);
    // …and the scene's effect on the layer, on that layer alone.
    expect(
      world.layers.map(layer => layer.effects.map(effect => effect.path)),
    ).toEqual([['effects/grayscale'], []]);
  });
});
