// How big a scene is, and what it reads as when it does not say.
//
// A scene used to be exactly the viewport — ten tiles each way, because that was
// the only size anything had. It carries its own now, which makes two things
// worth pinning: an old `.scene` still opens at the size it was written for, and
// a number that came out of a text field cannot make a grid the canvas will
// hang on.

import {describe, expect, it} from 'vitest';

import {TILE_SIZE, VIEWPORT_TILES} from '../../runtime/viewport';
import {
  layerShade,
  FRONT_LAYER_ALPHA,
  BACK_LAYER_STEP,
  BACK_LAYER_FLOOR,
  addWorldLayer,
  clampTiles,
  drawOrder,
  drawStanding,
  type DrawMove,
  extentOf,
  hasScript,
  layerName,
  layerPageName,
  layerOfPlacement,
  sceneLayerOf,
  sceneUsesLayer,
  sceneWithoutLayer,
  moveWorldLayer,
  removeWorldLayer,
  withLayerEffects,
  withWorldLayer,
  worldLayersOf,
  type WorldLayerDoc,
  withPlacementLayer,
  withPlacementDrawn,
  withBackground,
  withScreenBackground,
  renamePlacementReferences,
  withPlacementPicked,
  withoutPlacement,
  MAX_SCENE_TILES,
  MIN_SCENE_TILES,
  parseScene,
  chosenActors,
  linksFrom,
  withPicked,
  placementChoices,
  composeTransforms,
  isCarriedBy,
  parentIdOf,
  toLocalPosition,
  withParent,
  worldTransformOf,
  type SceneDoc,
  type Placement,
  type Transform,
  withEventHandler,
} from '../sceneModel';

const doc = (scene: Partial<SceneDoc>): string =>
  JSON.stringify({type: 'scene', ...scene});

describe('parseScene', () => {
  it('reads the size a scene states', () => {
    const scene = parseScene(doc({size: {width: 20, height: 12}, actors: []}));

    expect(scene.size).toEqual({width: 20, height: 12});
  });

  it('gives a scene that says nothing the size every scene used to be', () => {
    // The compatibility case, and the one that matters most: every `.scene`
    // written before this field existed has to open unchanged.
    const scene = parseScene(doc({actors: []}));

    expect(scene.size).toEqual({
      width: VIEWPORT_TILES,
      height: VIEWPORT_TILES,
    });
  });

  it('gives an empty or unparseable document that size too', () => {
    expect(parseScene('').size.width).toBe(VIEWPORT_TILES);
    expect(parseScene('{oh no').size.height).toBe(VIEWPORT_TILES);
  });

  it('does not take a size the canvas could not draw', () => {
    // A hand-edited file, or a pasted number. `NaN` tiles is a grid loop that
    // never terminates, and 100000 is one that takes the tab with it.
    expect(parseScene(doc({size: {width: 0, height: -4}})).size).toEqual({
      width: MIN_SCENE_TILES,
      height: MIN_SCENE_TILES,
    });
    expect(parseScene(doc({size: {width: 1e6, height: 1e6}})).size).toEqual({
      width: MAX_SCENE_TILES,
      height: MAX_SCENE_TILES,
    });
    expect(
      parseScene('{"type":"scene","size":{"width":"wide","height":8}}').size,
    ).toEqual({width: VIEWPORT_TILES, height: 8});
  });

  it('keeps the size through a round trip', () => {
    // What the editor does on every commit: stringify, and parse back when the
    // file is reopened.
    const scene = parseScene(doc({size: {width: 3, height: 25}, actors: []}));

    expect(parseScene(JSON.stringify(scene)).size).toEqual({
      width: 3,
      height: 25,
    });
  });
});

describe('clampTiles', () => {
  it('is undefined for what is not a number yet', () => {
    // An emptied field mid-edit. Distinct from a bad number, because the caller
    // leaves the scene alone rather than resizing it to 1.
    expect(clampTiles('')).toBeUndefined();
    expect(clampTiles('   ')).toBeUndefined();
    expect(clampTiles('abc')).toBeUndefined();
  });

  it('is a whole number in range', () => {
    expect(clampTiles('12')).toBe(12);
    expect(clampTiles(7.9)).toBe(7);
    expect(clampTiles(0)).toBe(MIN_SCENE_TILES);
    expect(clampTiles(MAX_SCENE_TILES + 1)).toBe(MAX_SCENE_TILES);
  });
});

describe('extentOf', () => {
  it('is the tile count times the tile size, in world pixels', () => {
    // What the camera fits and the canvas draws the border at.
    const scene = parseScene(doc({size: {width: 20, height: 12}}));

    expect(extentOf(scene)).toEqual({
      w: 20 * TILE_SIZE,
      h: 12 * TILE_SIZE,
    });
  });

  it('is the viewport for a scene that never said otherwise', () => {
    expect(extentOf(parseScene(''))).toEqual({
      w: VIEWPORT_TILES * TILE_SIZE,
      h: VIEWPORT_TILES * TILE_SIZE,
    });
  });
});

describe('placementChoices', () => {
  // What an actor-typed property may be pointed at. A scene is JSON and JSON
  // holds no actors, so a placement stores another placement's ID and
  // `WorldBuilder.loadScene` resolves it once every entry exists.

  const at = (id?: string) => ({type: 'actors/coin', id}) as Placement;

  it('offers the other placements', () => {
    expect(
      placementChoices([at('Meter'), at('Hero'), at('Coin1')], 'Meter'),
    ).toEqual([
      {value: 'Hero', text: 'Hero'},
      {value: 'Coin1', text: 'Coin1'},
    ]);
  });

  it('never offers the placement itself', () => {
    // A health bar showing its own health, a rider attached to where it
    // already is: things a learner could pick and nothing comes of.
    expect(placementChoices([at('Meter')], 'Meter')).toEqual([]);
  });

  it('leaves out an anonymous placement, which has no name to store', () => {
    expect(placementChoices([at(), at('Hero')], 'Meter')).toEqual([
      {value: 'Hero', text: 'Hero'},
    ]);
  });

  it('offers everything when nothing is selected', () => {
    expect(placementChoices([at('Hero')], undefined)).toEqual([
      {value: 'Hero', text: 'Hero'},
    ]);
  });
});

describe('picking an actor for a reference', () => {
  // The one decision in a pick, and the only place the difference between the
  // two shapes lives: a set is added to, a single reference is replaced.

  it('replaces the one a single reference names', () => {
    expect(withPicked('Old', 'New', false)).toBe('New');
  });

  it('adds to a set rather than replacing it', () => {
    // The whole reason a set needs its own answer: picking twice on a single
    // reference means changing your mind, and on a set it means two goals.
    expect(withPicked(['One'], 'Two', true)).toEqual(['One', 'Two']);
  });

  it('starts a set from nothing', () => {
    expect(withPicked(undefined, 'One', true)).toEqual(['One']);
  });

  it('does not add the same actor twice', () => {
    // A set holds a thing or it does not. Twice over would draw two outlines
    // on one actor and offer two Removes that do different things.
    expect(withPicked(['One', 'Two'], 'One', true)).toEqual(['One', 'Two']);
  });
});

describe('chosenActors', () => {
  it('reads the list a set names', () => {
    const walker = {
      type: 'actors/walker',
      id: 'W',
      properties: {path: {goingTo: ['One']}},
    } as unknown as Placement;

    expect(chosenActors(walker, 'path', 'goingTo')).toEqual(['One']);
  });

  it('is empty for a property nothing has set', () => {
    const walker = {type: 'actors/walker', id: 'W'} as Placement;

    expect(chosenActors(walker, 'path', 'goingTo')).toEqual([]);
  });
});

describe('linksFrom', () => {
  // What the canvas draws a line for. A reference is otherwise invisible — the
  // value is a name in a panel and the actor it names may be scrolled off the
  // canvas — so this is the rule behind the line, kept out of the drawing so
  // it can be checked.

  const schema = [
    {
      props: [
        {ownerId: 'bar', propId: 'subject', name: 'subject', type: 'actor'},
        {ownerId: 'bar', propId: 'label', name: 'label', type: 'string'},
      ],
    },
  ];
  const meter = {
    type: 'actors/bar',
    id: 'Meter',
    properties: {bar: {subject: 'Hero', label: 'Hero'}},
  } as Placement;
  const hero = {type: 'actors/player', id: 'Hero'} as Placement;

  it('finds the actor a reference names, and what it is called', () => {
    expect(linksFrom(meter, schema, [meter, hero])).toEqual([
      {name: 'subject', targetId: 'Hero'},
    ]);
  });

  it('draws a line to every actor a SET names, in order', () => {
    // Drawing all of them is what makes such a property readable at all:
    // "going to" holding three names says nothing in a panel until the three
    // are outlined on the canvas.
    const walkerSchema = [
      {
        props: [
          {
            ownerId: 'path',
            propId: 'goingTo',
            name: 'going to',
            type: 'actors',
          },
        ],
      },
    ];
    const walker = {
      type: 'actors/walker',
      id: 'Walker',
      properties: {path: {goingTo: ['Two', 'One']}},
    } as unknown as Placement;
    const one = {type: 'actors/flag', id: 'One'} as Placement;
    const two = {type: 'actors/flag', id: 'Two'} as Placement;

    expect(linksFrom(walker, walkerSchema, [walker, one, two])).toEqual([
      {name: 'going to', targetId: 'Two'},
      {name: 'going to', targetId: 'One'},
    ]);
  });

  it('leaves out a name in a set with nothing on the canvas to point at', () => {
    const walkerSchema = [
      {
        props: [
          {
            ownerId: 'path',
            propId: 'goingTo',
            name: 'going to',
            type: 'actors',
          },
        ],
      },
    ];
    const walker = {
      type: 'actors/walker',
      id: 'Walker',
      properties: {path: {goingTo: ['Gone', 'One']}},
    } as unknown as Placement;
    const one = {type: 'actors/flag', id: 'One'} as Placement;

    expect(linksFrom(walker, walkerSchema, [walker, one])).toEqual([
      {name: 'going to', targetId: 'One'},
    ]);
  });

  it('ignores a string property that merely holds the same word', () => {
    // The SCHEMA is what says a property is a reference, because the scene
    // cannot: the value is a string either way, and `"Hero"` is a name to
    // resolve or a word to display depending on a type the scene does not
    // record. `label` holds "Hero" here too, and draws no line.
    const links = linksFrom(meter, schema, [meter, hero]);

    expect(links).toHaveLength(1);
  });

  it('draws nothing for a reference to a placement that is gone', () => {
    // The scene keeps the value — a placement may name one since deleted, and
    // `loadScene` leaves such a property unset rather than failing — but there
    // is nothing on the canvas to point at.
    expect(linksFrom(meter, schema, [meter])).toEqual([]);
  });

  it('draws nothing for a reference that was never set', () => {
    const blank = {type: 'actors/bar', id: 'Meter'} as Placement;

    expect(linksFrom(blank, schema, [blank, hero])).toEqual([]);
  });

  it('finds every reference an actor holds, not just the first', () => {
    // A Health Bar over a player is `subject` AND `attached to`, and two
    // identical lines would say there were two of something without saying
    // which — which is what the labels are for.
    const both = [
      {
        props: [
          {ownerId: 'bar', propId: 'subject', name: 'subject', type: 'actor'},
          {
            ownerId: 'att',
            propId: 'attached_to',
            name: 'attached to',
            type: 'actor',
          },
        ],
      },
    ];
    const rider = {
      type: 'actors/bar',
      id: 'Meter',
      properties: {bar: {subject: 'Hero'}, att: {attached_to: 'Hero'}},
    } as Placement;

    expect(linksFrom(rider, both, [rider, hero]).map(l => l.name)).toEqual([
      'subject',
      'attached to',
    ]);
  });
});

describe('linksFrom, for a parent', () => {
  it('draws no line to the parent, which the child’s place already shows', () => {
    const schema = [
      {
        props: [
          {
            ownerId: 'positional',
            propId: 'parent',
            name: 'parent',
            type: 'actor',
          },
          {ownerId: 'bar', propId: 'subject', name: 'subject', type: 'actor'},
        ],
      },
    ];
    const dialog: Placement = {
      type: 'actors/panel',
      id: 'Dialog',
      properties: {},
    };
    const ok: Placement = {
      type: 'actors/button',
      id: 'OK',
      properties: {positional: {parent: 'Dialog'}, bar: {subject: 'Dialog'}},
    };
    expect(linksFrom(ok, schema, [dialog, ok])).toEqual([
      {name: 'subject', targetId: 'Dialog'},
    ]);
  });
});

describe('a placement carried by another (parenting)', () => {
  const at = (
    id: string,
    x: number,
    y: number,
    more: Record<string, unknown> = {},
  ): Placement => ({
    type: 'actors/thing',
    id,
    properties: {positional: {position: {x, y}, ...more}},
  });
  const round = (t: Transform) => ({
    x: Math.round(t.pos.x),
    y: Math.round(t.pos.y),
    rotation: Math.round(t.rotation),
    scale: {
      x: Math.round(t.scale.x * 100) / 100,
      y: Math.round(t.scale.y * 100) / 100,
    },
  });

  it('reads the parent id, and nothing for an empty one', () => {
    expect(parentIdOf(at('a', 0, 0, {parent: 'Dialog'}))).toBe('Dialog');
    expect(parentIdOf(at('a', 0, 0, {parent: ''}))).toBeUndefined();
    expect(parentIdOf(at('a', 0, 0))).toBeUndefined();
  });

  it('is drawn at its parent plus its stored, local place', () => {
    const dialog = at('Dialog', 100, 100);
    const ok = at('OK', 60, 30, {parent: 'Dialog'});
    const actors = [dialog, ok];
    expect(round(worldTransformOf(ok, actors))).toMatchObject({x: 160, y: 130});
    // Move the parent: the child's stored values did not change, its place did.
    const moved = [at('Dialog', 200, 100), ok];
    expect(round(worldTransformOf(ok, moved))).toMatchObject({x: 260, y: 130});
  });

  it('turns and grows with a turned, scaled parent', () => {
    const tank = at('Tank', 100, 100, {rotation: 90, scale: {x: 2, y: 2}});
    const turret = at('Turret', 0, -24, {parent: 'Tank'});
    const world = worldTransformOf(turret, [tank, turret]);
    expect(round(world)).toEqual({
      x: 148,
      y: 100,
      rotation: 90,
      scale: {x: 2, y: 2},
    });
  });

  it('composes through a chain, and stops at a parent the scene lacks', () => {
    const a = at('a', 10, 10);
    const b = at('b', 5, 0, {parent: 'a'});
    const c = at('c', 0, 5, {parent: 'b'});
    expect(round(worldTransformOf(c, [a, b, c]))).toMatchObject({x: 15, y: 15});
    const orphan = at('o', 7, 7, {parent: 'gone'});
    expect(round(worldTransformOf(orphan, [orphan]))).toMatchObject({
      x: 7,
      y: 7,
    });
  });

  it('ends a cycle where it is rather than nowhere', () => {
    const a = at('a', 1, 1, {parent: 'b'});
    const b = at('b', 2, 2, {parent: 'a'});
    expect(() => worldTransformOf(a, [a, b])).not.toThrow();
    expect(isCarriedBy(a, b, [a, b])).toBe(true);
  });

  it('undoes its own composition', () => {
    const parent: Transform = {
      pos: {x: 100, y: 100},
      scale: {x: 2, y: 0.5},
      rotation: 30,
      skew: 0,
    };
    const local: Transform = {
      pos: {x: 12, y: -7},
      scale: {x: 1, y: 1},
      rotation: 0,
      skew: 0,
    };
    const back = toLocalPosition(composeTransforms(parent, local).pos, parent);
    expect(back.x).toBeCloseTo(12);
    expect(back.y).toBeCloseTo(-7);
  });

  it('keeps a placement where it is when it is given a parent', () => {
    const dialog = at('Dialog', 100, 100, {rotation: 90});
    const ok = at('OK', 160, 130);
    const carried = withParent(ok, 'Dialog', [dialog, ok]);
    expect(parentIdOf(carried)).toBe('Dialog');
    const world = worldTransformOf(carried, [dialog, carried]);
    expect(round(world)).toMatchObject({x: 160, y: 130, rotation: 0});
    // …and where it is when the parent is taken away again.
    const freed = withParent(carried, undefined, [dialog, carried]);
    expect(parentIdOf(freed)).toBeUndefined();
    expect(round(worldTransformOf(freed, [dialog, freed]))).toMatchObject({
      x: 160,
      y: 130,
    });
  });

  it('writes no rotation or scale for a child of a plain parent', () => {
    const dialog = at('Dialog', 100, 100);
    const ok = withParent(at('OK', 160, 130), 'Dialog', [dialog]);
    expect(ok.properties?.positional).toEqual({
      position: {x: 60, y: 30},
      parent: 'Dialog',
    });
  });

  it('refuses a cycle and changes nothing', () => {
    const a = at('a', 0, 0);
    const b = at('b', 0, 0, {parent: 'a'});
    expect(withParent(a, 'b', [a, b])).toBe(a);
    expect(withParent(a, 'a', [a, b])).toBe(a);
  });
});

describe('a placement’s workspace', () => {
  /** `the ⟨name⟩`, as a workspace holds it inside some other block. */
  const naming = (name: string) => ({
    blocks: {
      blocks: [
        {
          type: 'world_remove_actor',
          inputs: {
            ACTOR: {block: {type: 'world_placement', fields: {NAME: name}}},
          },
        },
      ],
    },
  });

  it('is kept through parseScene, on the placement and the scene', () => {
    const scene = parseScene(
      JSON.stringify({
        type: 'scene',
        actors: [{type: 'actors/button', id: 'Quit', blocks: naming('Pause')}],
        blocks: {blocks: {blocks: [{type: 'world_rule_event'}]}},
      }),
    );
    expect(scene.actors[0].blocks).toEqual(naming('Pause'));
    expect(scene.blocks).toEqual({
      blocks: {blocks: [{type: 'world_rule_event'}]},
    });
  });

  it('is a script only when it holds a block', () => {
    expect(hasScript(undefined)).toBe(false);
    expect(hasScript({blocks: {blocks: []}})).toBe(false);
    expect(hasScript(naming('Pause'))).toBe(true);
  });

  it('follows a rename of the placement it names, wherever it sits', () => {
    const scene: SceneDoc = {
      type: 'scene',
      size: {width: 10, height: 10},
      tile: {width: 32, height: 32},
      actors: [
        {type: 'actors/panel', id: 'Pause'},
        {type: 'actors/button', id: 'Quit', blocks: naming('Pause')},
        {type: 'actors/button', id: 'Other', blocks: naming('Quit')},
      ],
      blocks: naming('Pause'),
    };

    const renamed = renamePlacementReferences(scene, 'Pause', 'Menu');

    expect(renamed.actors[1].blocks).toEqual(naming('Menu'));
    expect(renamed.blocks).toEqual(naming('Menu'));
    // A block naming something else is left as it was, and so is an actor
    // with no workspace.
    expect(renamed.actors[2].blocks).toEqual(naming('Quit'));
    expect(renamed.actors[0]).toBe(scene.actors[0]);
    expect(scene.actors[1].blocks).toEqual(naming('Pause'));
  });

  it('names what was picked on the stage, in the one block asked for', () => {
    const picking = (id: string, name: string) => ({
      blocks: {
        blocks: [{type: 'world_placement', id, fields: {NAME: name}}],
      },
    });
    const scene: SceneDoc = {
      type: 'scene',
      size: {width: 10, height: 10},
      tile: {width: 32, height: 32},
      actors: [{type: 'actors/button', id: 'Quit', blocks: picking('b1', '')}],
      blocks: picking('b2', ''),
    };

    const picked = withPlacementPicked(scene, 'b1', 'Pause');

    expect(picked.actors[0].blocks).toEqual(picking('b1', 'Pause'));
    expect(picked.blocks).toEqual(picking('b2', ''));
  });
});

describe('the World’s layers', () => {
  const base = (): SceneDoc => ({
    type: 'scene',
    size: {width: 10, height: 10},
    tile: {width: 32, height: 32},
    actors: [
      {type: 'actors/coin', id: 'a'},
      {type: 'actors/coin', id: 'b', layer: 'layer1'},
      {type: 'actors/coin', id: 'c'},
    ],
  });
  const WORLD: WorldLayerDoc[] = [{id: 'layer1', name: 'Sky'}, {id: 'main'}];

  it('always have the default, at the back unless the World places it', () => {
    expect(worldLayersOf(undefined).map(l => l.id)).toEqual(['main']);
    expect(worldLayersOf([{id: 'layer1'}]).map(l => l.id)).toEqual([
      'main',
      'layer1',
    ]);
    expect(worldLayersOf(WORLD).map(l => l.id)).toEqual(['layer1', 'main']);
  });

  it('gain, in front, a layer a scene uses that the World does not state', () => {
    const brought = {
      ...base(),
      actors: [{type: 'actors/coin', id: 'd', layer: 'fog'}],
      layers: [{id: 'rain', background: {sprite: 'rain.png'}}],
    };
    expect(worldLayersOf(WORLD, [base(), brought]).map(l => l.id)).toEqual([
      'layer1',
      'main',
      'fog',
      'rain',
    ]);
  });

  it('name a layer as a page once, whatever it is called', () => {
    expect(layerPageName({id: 'layer1', name: 'Sky'})).toBe('Sky layer');
    expect(layerPageName({id: 'layer2', name: 'Layer 2'})).toBe('Layer 2');
  });

  it('name a layer by its name, and the default when it has none', () => {
    expect(layerName({id: 'layer1', name: 'Sky'})).toBe('Sky');
    expect(layerName({id: 'main'})).toBe('Main');
    expect(layerName({id: 'layer2'})).toBe('layer2');
  });

  it('add one in front, under the lowest id free', () => {
    const {layers, id} = addWorldLayer(WORLD);
    expect(id).toBe('layer2');
    expect(layers.map(l => l.id)).toEqual(['layer1', 'main', 'layer2']);
    expect(layers.at(-1)!.name).toBe('Layer 2');
  });

  it('adds one under a name no layer has', () => {
    const {id, layers} = addWorldLayer([
      {id: 'main'},
      {id: 'layer1', name: 'Layer 2'},
    ]);
    expect(id).toBe('layer3');
    expect(layers.at(-1)!.name).toBe('Layer 3');
  });

  it('remove one, and never the default', () => {
    expect(removeWorldLayer(WORLD, 'layer1').map(l => l.id)).toEqual(['main']);
    expect(removeWorldLayer(WORLD, 'main')).toEqual(WORLD);
  });

  it('move one nearer the front or the back, and stop at the ends', () => {
    expect(moveWorldLayer(WORLD, 'layer1', 1).map(l => l.id)).toEqual([
      'main',
      'layer1',
    ]);
    expect(moveWorldLayer(WORLD, 'layer1', -1)).toEqual(WORLD);
  });

  it('change a name or a depth, and drop what says nothing', () => {
    const far = withWorldLayer(WORLD, 'layer1', {depth: 3});
    expect(far[0].depth).toBe(3);
    const near = withWorldLayer(far, 'layer1', {depth: 1});
    expect(near[0]).not.toHaveProperty('depth');
    expect(withWorldLayer(WORLD, 'layer1', {name: ' '})[0]).toEqual({
      id: 'layer1',
    });
  });

  it('keep an order of `view`, and say `list` by saying nothing', () => {
    const sorted = withWorldLayer(WORLD, 'layer1', {order: 'view'});
    expect(sorted[0].order).toBe('view');
    expect(withWorldLayer(sorted, 'layer1', {order: undefined})[0]).toEqual({
      id: 'layer1',
      name: 'Sky',
    });
  });

  it('draw a `view` layer’s placements from the top of the scene down', () => {
    const at = (id: string, y: number) => ({
      type: 'actors/coin',
      id,
      properties: {positional: {position: {x: 0, y}}},
    });
    const doc = {...base(), actors: [at('low', 90), at('high', 10)]};
    const ids = (layers: WorldLayerDoc[]) =>
      drawOrder(doc, layers).map(actor => actor.id);
    expect(ids([{id: 'main'}])).toEqual(['low', 'high']);
    expect(ids([{id: 'main', order: 'view'}])).toEqual(['high', 'low']);
  });

  it('draw by the World’s order, then as the document lists them', () => {
    expect(drawOrder(base(), WORLD).map(actor => actor.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
  });

  it('shade those in front faded, and those behind darker the further back', () => {
    const five = [
      {id: 'far'},
      {id: 'sky'},
      {id: 'hills'},
      {id: 'main'},
      {id: 'mist'},
    ];
    const shade = (id: string) => layerShade(five, 'main', id);
    expect(shade('main')).toEqual({alpha: 1, brightness: 1});
    expect(shade('mist')).toEqual({alpha: FRONT_LAYER_ALPHA, brightness: 1});
    expect(shade('hills')).toEqual({alpha: 1, brightness: BACK_LAYER_STEP});
    expect(shade('sky').brightness).toBeCloseTo(BACK_LAYER_STEP ** 2);
    expect(shade('far')).toEqual({alpha: 1, brightness: BACK_LAYER_FLOOR});
    expect(layerShade(five, 'gone', 'far')).toEqual({alpha: 1, brightness: 1});
  });
});

describe('what a scene says about a layer', () => {
  const base = (): SceneDoc => ({
    type: 'scene',
    size: {width: 10, height: 10},
    tile: {width: 32, height: 32},
    actors: [
      {type: 'actors/coin', id: 'a'},
      {type: 'actors/coin', id: 'b', layer: 'layer1'},
    ],
  });
  const tint = {effect: 'effects/tint', on: true};

  it('is nothing until something is said', () => {
    expect(sceneLayerOf(base(), 'layer1')).toEqual({id: 'layer1'});
    expect(parseScene(JSON.stringify(base())).layers).toBeUndefined();
  });

  it('keeps a background, and drops one with nothing left to say', () => {
    const drawn = withBackground(base(), 'layer1', {sprite: 'sky.png'});
    expect(drawn.layers).toEqual([
      {id: 'layer1', background: {sprite: 'sky.png'}},
    ]);
    expect(parseScene(JSON.stringify(drawn)).layers).toEqual(drawn.layers);
    const cleared = withBackground(drawn, 'layer1', {sprite: ''});
    expect(cleared).not.toHaveProperty('layers');
  });

  it('keeps effects beside the background, and none is said by nothing', () => {
    const drawn = withBackground(base(), 'main', {sprite: 'sky.png'});
    const tinted = withLayerEffects(drawn, 'main', [tint]);
    expect(sceneLayerOf(tinted, 'main')).toEqual({
      id: 'main',
      background: {sprite: 'sky.png'},
      effects: [tint],
    });
    expect(sceneLayerOf(withLayerEffects(tinted, 'main', []), 'main')).toEqual({
      id: 'main',
      background: {sprite: 'sky.png'},
    });
  });

  it('is dropped with the layer, what was on it falling back to the default', () => {
    const drawn = withBackground(base(), 'layer1', {sprite: 'sky.png'});
    expect(sceneUsesLayer(drawn, 'layer1')).toBe(true);
    const gone = sceneWithoutLayer(drawn, 'layer1');
    expect(gone).not.toHaveProperty('layers');
    expect(gone.actors[1]).toEqual({type: 'actors/coin', id: 'b'});
    expect(sceneUsesLayer(gone, 'layer1')).toBe(false);
    // …and a scene that never used it is the same scene.
    const untouched = base();
    expect(sceneWithoutLayer(untouched, 'other')).toBe(untouched);
  });

  it('gives a screen one background of its own, and no layers', () => {
    // A screen is flat (specs/ONE_WORLD_PLAN.md).
    const screen = base();
    const drawn = withScreenBackground(screen, {sprite: 'title.png'});
    expect(drawn.background).toEqual({sprite: 'title.png'});
    expect(drawn.layers).toBeUndefined();
    const tiled = withScreenBackground(drawn, {repeat: true});
    expect(tiled.background).toEqual({sprite: 'title.png', repeat: true});
    const cleared = withScreenBackground(drawn, {sprite: ''});
    expect('background' in cleared).toBe(false);
  });

  it('puts a placement on a layer, the default by saying nothing', () => {
    expect(withPlacementLayer(base().actors[0], 'layer1').layer).toBe('layer1');
    expect('layer' in withPlacementLayer(base().actors[1], 'main')).toBe(false);
    expect(layerOfPlacement(base().actors[0])).toBe('main');
  });
});

describe('what a scene says about a camera', () => {
  // NOTHING, AND THAT IS THE CLAIM. A scene is data: it says where things are and
  // nothing about how the view onto it behaves. `camera.follows` was a per-scene
  // field, so a hundred-level game was a hundred places to say "follow the
  // player" — the same argument that took a scene's own events off it
  // (specs/SPACE_CAMERAS_PLAN.md, specs/SCENE_EVENTS_PLAN.md).
  //
  // A Viewport decides instead, and the world is the main Viewport: its camera
  // elects `Follows` as the world's always has.

  it('drops a camera a file still carries, rather than keeping it', () => {
    // A project saved while the field existed is not an error to refuse; it is a
    // file with a key nothing reads. The parse leaves it behind.
    const held = parseScene(
      doc({
        actors: [{id: 'Hero', type: 'actors/hero'}],
        camera: {follows: 'Hero'},
      } as Parameters<typeof doc>[0]),
    );
    expect(held).not.toHaveProperty('camera');
  });

  it('takes a placement out without asking what any camera followed', () => {
    const held = parseScene(
      doc({
        actors: [
          {id: 'Hero', type: 'actors/hero'},
          {id: 'Coin', type: 'actors/coin'},
        ],
      }),
    );
    expect(withoutPlacement(held, 'Hero').actors.map(one => one.id)).toEqual([
      'Coin',
    ]);
  });
});

describe('withEventHandler', () => {
  it('adds the hat above whatever the placement’s code already holds', () => {
    const actor = {
      type: 'actors/coin',
      id: 'a',
      blocks: {blocks: {blocks: [{type: 'hat', x: 20, y: 300}]}},
    } as never;
    const added = withEventHandler(actor, 'world_on_Space_CreatedEvent');
    const blocks = added.blocks!.blocks!.blocks!;
    expect(blocks.map(block => block.type)).toEqual([
      'world_on_Space_CreatedEvent',
      'hat',
    ]);
    expect(blocks[0].y).toBeLessThan(300);
  });

  it('gives a placement with no code its first section', () => {
    const added = withEventHandler(
      {type: 'actors/coin', id: 'a'} as never,
      'world_on_Space_CreatedEvent',
    );
    expect(added.blocks!.blocks!.blocks).toHaveLength(1);
  });
});

describe('withPlacementDrawn', () => {
  const placed = (id: string, layer?: string): Placement => ({
    type: 'actors/coin',
    id,
    ...(layer ? {layer} : {}),
  });
  /** a b c d on the default layer, with x on another between them. */
  const scene: SceneDoc = {
    ...parseScene(doc({actors: []})),
    actors: [
      placed('a'),
      placed('b'),
      placed('x', 'sky'),
      placed('c'),
      placed('d'),
    ],
  };
  const order = (next: SceneDoc) => next.actors.map(actor => actor.id).join('');
  const moved = (
    id: string,
    move: DrawMove,
    overlaps?: (a: Placement, b: Placement) => boolean,
  ) => order(withPlacementDrawn(scene, id, move, overlaps));

  it('brings to the front and sends to the back of its own layer', () => {
    expect(moved('b', 'front')).toBe('axcdb');
    expect(moved('c', 'back')).toBe('cabxd');
    // The sky's one placement is the whole of its layer.
    expect(withPlacementDrawn(scene, 'x', 'front')).toBe(scene);
  });

  it('steps one past its neighbor when everything overlaps', () => {
    expect(moved('a', 'forward')).toBe('baxcd');
    // Past c, the next on its layer, not past the sky's x.
    expect(moved('b', 'forward')).toBe('axcbd');
    expect(moved('d', 'backward')).toBe('abxdc');
  });

  it('steps past the nearest one it overlaps, not one it does not', () => {
    const touches = (_: Placement, other: Placement) => other.id === 'd';
    expect(moved('a', 'forward', touches)).toBe('bxcda');
    const none = () => false;
    expect(moved('b', 'forward', none)).toBe('axcdb');
    expect(moved('c', 'backward', none)).toBe('cabxd');
  });

  it('is the same scene where there is nowhere to go, or no such placement', () => {
    expect(withPlacementDrawn(scene, 'd', 'forward')).toBe(scene);
    expect(withPlacementDrawn(scene, 'a', 'back')).toBe(scene);
    expect(withPlacementDrawn(scene, 'nobody', 'front')).toBe(scene);
  });

  it('says how many on its layer are behind it and in front', () => {
    expect(drawStanding(scene, 'b')).toEqual({below: 1, above: 2});
    expect(drawStanding(scene, 'x')).toEqual({below: 0, above: 0});
    expect(drawStanding(scene, 'nobody')).toBeUndefined();
  });

  it('counts only those it overlaps', () => {
    const touches = (_: Placement, other: Placement) => other.id !== 'c';
    expect(drawStanding(scene, 'b', touches)).toEqual({below: 1, above: 1});
    expect(drawStanding(scene, 'b', () => false)).toEqual({below: 0, above: 0});
  });
});
