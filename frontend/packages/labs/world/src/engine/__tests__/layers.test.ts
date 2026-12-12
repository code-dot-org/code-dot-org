// Layers: which group an actor is drawn in, and in what order the groups draw.
//
// Slice one of specs/VIEWPORT.md. A world that names no layers has exactly one
// — the default — so every world today behaves as it did, and no code has to
// ask whether an actor has a layer at all. A layer's depth is carried here and
// drawn by the driver (runtime/driver/backdropPlacement).

import {describe, expect, it} from 'vitest';

import type {EffectDocument} from '../../effect/model/types';
import {DEFAULT_LAYER_ID, downTheView} from '../core/Layer';
import {VIEWPORT_HEIGHT, VIEWPORT_WIDTH} from '../core/viewport';
import {
  ActorBuilder,
  IntrinsicSizeProperty,
  PositionProperty,
  Vector,
  ViewportTrait,
  WorldBuilder,
} from '../index';
import type {World} from '../index';

import {
  AffectedByGravityTrait,
  GravityScaleProperty,
} from './fixtures/gravityRule';

const actor = (id: string) =>
  new ActorBuilder({id, name: id})
    .set(PositionProperty, new Vector(10, 10))
    .instantiate(id);

const world = () => new WorldBuilder({id: 'w', name: 'W'}).instantiate();

/** A Viewport placed on the screen, which has a camera of its own. */
const placeViewport = (built: World, id: string) =>
  built.addActor(
    new ActorBuilder({id, name: id}).useTraits([ViewportTrait]).instantiate(id),
  );

/** A slot nothing has touched: nothing drawn, where it was, stretched. */
const EMPTY_SLOT = {
  effects: [],
  offset: new Vector(0, 0),
  repeat: false,
};

/** A minimal parsed `.effect`, for the slots that carry effects. */
const RIPPLE: EffectDocument = {
  version: 1,
  name: 'Ripple',
  parameters: [],
  nodes: [],
  edges: [],
  functions: [],
};

/** Every actor's layer depth, by actor id, as the driver would read it. */
const depths = (built: World): Record<string, number> =>
  Object.fromEntries(
    built.renderSnapshot().map(state => [state.actor.id, state.layer]),
  );

describe('a world that names no layers', () => {
  it('still has one, and it is the default', () => {
    const built = world();

    expect(built.layers).toHaveLength(1);
    expect(built.layers[0].id).toBe(DEFAULT_LAYER_ID);
  });

  it('puts every actor in it', () => {
    const built = world();
    built.addActor(actor('a'));

    expect(built.actors.ofType('a')[0].layer).toBe(DEFAULT_LAYER_ID);
    expect(depths(built)).toEqual({a: 0});
  });

  it('gives that layer the neutral settings', () => {
    const [layer] = world().layers;

    expect(layer.depth).toBe(1);
  });
});

describe('a layer ordered by `view`', () => {
  const sized = (id: string, y: number, height: number) =>
    new ActorBuilder({id, name: id})
      .set(PositionProperty, new Vector(10, y))
      .set(IntrinsicSizeProperty, new Vector(8, height))
      .instantiate(id);
  const orders = (built: World): Record<string, number | undefined> =>
    Object.fromEntries(
      built.renderSnapshot().map(state => [state.actor.id, state.order]),
    );

  it('is `list` unless it says `view`', () => {
    const built = new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: DEFAULT_LAYER_ID})
      .defineLayer({id: 'trees', order: 'view'})
      .instantiate();
    expect(built.layers.map(layer => layer.order)).toEqual(['list', 'view']);
  });

  it('orders an actor by its foot, and only on that layer', () => {
    const built = new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: DEFAULT_LAYER_ID})
      .defineLayer({id: 'trees', order: 'view'})
      .instantiate();
    built.addActor(sized('hero', 50, 20));
    built.addActor(sized('tree', 40, 60), 'trees');
    built.addActor(sized('bush', 60, 10), 'trees');
    // The tree's middle is above the bush's and its foot below it.
    expect(orders(built)).toEqual({hero: undefined, tree: 70, bush: 65});
  });

  it('measures down the view of a turned camera', () => {
    // A camera whose top points along +x sees -x at the bottom.
    expect(downTheView({x: -30, y: 5}, 90)).toBeCloseTo(30);
    expect(downTheView({x: 4, y: 7}, 0)).toBe(7);
  });
});

describe('a world that names layers', () => {
  const built = () =>
    new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'sky', depth: 3})
      .defineLayer({id: DEFAULT_LAYER_ID})
      .defineLayer({id: 'fog'})
      .instantiate();

  it('keeps them in declaration order, which is depth', () => {
    expect(built().layers.map(layer => layer.id)).toEqual([
      'sky',
      DEFAULT_LAYER_ID,
      'fog',
    ]);
  });

  it('draws an actor at its layer’s depth', () => {
    const world = built();
    world.addActor(actor('cloud'), 'sky');
    world.addActor(actor('player'));
    world.addActor(actor('mist'), 'fog');

    expect(depths(world)).toEqual({cloud: 0, player: 1, mist: 2});
  });

  it('keeps each layer’s own settings', () => {
    const [sky, , fog] = built().layers;

    expect(sky.depth).toBe(3);
    expect(fog.depth).toBe(1);
  });

  it('puts an actor in the default layer when told nothing', () => {
    // Even though the default is declared second here, "no layer given" still
    // means it rather than "the first one".
    const world = built();
    world.addActor(actor('player'));

    expect(world.actors.ofType('player')[0].layer).toBe(DEFAULT_LAYER_ID);
    expect(depths(world)).toEqual({player: 1});
  });

  it('puts an actor in the default layer when told a layer that is gone', () => {
    // The id comes from a scene or a dropdown naming a layer. A layer deleted
    // while something still names it should leave the actors somewhere
    // visible rather than take the world down.
    const world = built();
    world.addActor(actor('orphan'), 'a-layer-that-was-deleted');

    expect(world.actors.ofType('orphan')[0].layer).toBe(DEFAULT_LAYER_ID);
  });

  it('adds the default layer at the back when it is not named', () => {
    const world = new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'fog'})
      .instantiate();

    expect(world.layers.map(layer => layer.id)).toEqual([
      DEFAULT_LAYER_ID,
      'fog',
    ]);
  });
});

describe('a layer’s background', () => {
  // What a 'backdrop' was. The world used to hold a flat stack of them at a
  // fixed negative depth; they belong to a layer, which is already the thing
  // with a place in the stack and a depth for a slot to inherit.
  const built = () =>
    new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'sky'})
      .defineLayer({id: DEFAULT_LAYER_ID})
      .instantiate();

  it('is empty on every layer until something says otherwise', () => {
    expect(built().backdropSnapshot()).toEqual([EMPTY_SLOT, EMPTY_SLOT]);
  });

  it('is reported in stack order, one per layer', () => {
    const world = built();
    world.setBackground('clouds.png', 'sky');
    world.setBackground('cave.png');

    expect(world.backdropSnapshot().map(slot => slot.sprite)).toEqual([
      'clouds.png',
      'cave.png',
    ]);
  });

  it('carries effects keyed by the LAYER, not by a stack index', () => {
    // An index would silently renumber every effect below a layer declared
    // above it, and each would come back attached to the wrong background.
    const world = built();
    world.addBackgroundEffect('effects/ripple', RIPPLE, undefined, 'sky');

    expect(world.snapshot().effectIds).toContain(
      '["backdrop:sky","effects/ripple"]',
    );
  });

  it('leaves the color to the world — there is one sky', () => {
    // A color on any layer but the bottom is behind the layer under it and can
    // never be seen, so it is not a per-layer thing at all (BACKGROUNDS.md).
    const world = built();
    world.setBackgroundColor('#88ccff');

    expect(world.snapshot().clearColor).toEqual(world.backdropColor());
    expect(world.backdropSnapshot()[0]).not.toHaveProperty('color');
  });
});

describe('a layer’s one image', () => {
  // A layer has a background and nothing in front of its actors: something in
  // front is a layer above, with a background of its own (specs/LAYERS_PLAN.md).
  it('has no foreground to set', () => {
    const world = new WorldBuilder({id: 'w', name: 'W'}).instantiate();
    expect('setForeground' in world).toBe(false);
    expect('foregroundSnapshot' in world).toBe(false);
    expect(world.layerSnapshot()[0]).not.toHaveProperty('foreground');
  });
});

describe('sliding a slot', () => {
  // Motion the author owns: a depth ties an image to the camera and to nothing
  // else, so a background on a still camera never moves however deep it is.
  const built = () =>
    new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'sky'})
      .defineLayer({id: DEFAULT_LAYER_ID})
      .instantiate();

  it('starts where it is, stretched', () => {
    const [slot] = built().backdropSnapshot();

    expect(slot.offset).toEqual(new Vector(0, 0));
    expect(slot.repeat).toBe(false);
  });

  it('moves the slot it is told, and no other', () => {
    const world = built();
    world.setBackgroundOffset(new Vector(12, -4), 'sky');

    expect(world.backdropSnapshot()[0].offset).toEqual(new Vector(12, -4));
    expect(world.backdropSnapshot()[1].offset).toEqual(new Vector(0, 0));
  });

  it('copies the vector rather than holding the caller’s', () => {
    // A step writing this every tick would otherwise share one Vector with the
    // world, and mutating it in place would move the sky with no call at all.
    const world = built();
    const drift = new Vector(1, 0);
    world.setBackgroundOffset(drift, 'sky');
    // Reaching past `readonly`, which is what a mutating step would do anyway.
    (drift as {x: number}).x = 99;

    expect(world.backdropSnapshot()[0].offset.x).toBe(1);
  });

  it('is a VALUE in the snapshot, beside what the slot draws', () => {
    // Written every tick by a drifting layer: structural would restart the game
    // sixty times a second.
    const world = built();
    world.setBackgroundOffset(new Vector(8, 0), 'sky');
    world.setBackgroundRepeat(true, 'sky');

    const [slot] = world.snapshot().backdrops;
    expect(slot).toMatchObject({
      layer: 'sky',
      offset: {x: 8, y: 0},
      repeat: true,
    });
    // And not in the structure, which is what decides reload versus patch.
    expect(world.snapshot().layers.join()).not.toContain('8');
  });
});

describe('an effect on a layer itself', () => {
  // The scope between a slot's and the world's: a slot effect filters one
  // image, a world effect filters the whole screen after everything is
  // composited, and this filters one layer's worth of it.
  const built = () =>
    new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'game'})
      .defineLayer({id: 'hud'})
      .instantiate();

  it('is carried by the layer, and by no other', () => {
    const world = built();
    world.addLayerEffect('effects/blur', RIPPLE, undefined, 'game');

    // By id, not by position: a world that names no `main` gets one prepended,
    // so the declared layers are not the first entries.
    const of = (id: string) =>
      world.layerSnapshot().find(layer => layer.id === id)!.effects;
    expect(of('game').map(effect => effect.path)).toEqual(['effects/blur']);
    expect(of('hud')).toEqual([]);
  });

  it('is retuned rather than stacked, like every other owner', () => {
    const world = built();
    world.addLayerEffect('effects/blur', RIPPLE, {amount: 1}, 'game');
    world.addLayerEffect('effects/blur', RIPPLE, {amount: 4}, 'game');

    const game = world.layerSnapshot().find(layer => layer.id === 'game')!;
    expect(game.effects).toHaveLength(1);
    expect(game.effects[0].values).toEqual({amount: 4});
  });

  it('travels under a key of its own, beside the slots’', () => {
    // Two carriers on one layer — the layer and its background — so filtering
    // the layer must not retune its sky.
    const world = built();
    world.addLayerEffect('effects/blur', RIPPLE, undefined, 'game');
    world.addBackgroundEffect('effects/blur', RIPPLE, undefined, 'game');

    const {effectIds} = world.snapshot();
    expect(effectIds).toContain('["layer:game","effects/blur"]');
    expect(effectIds).toContain('["backdrop:game","effects/blur"]');
  });

  it('stops when it is removed', () => {
    const world = built();
    world.addLayerEffect('effects/blur', RIPPLE, undefined, 'game');
    world.removeLayerEffect('effects/blur', 'game');

    expect(
      world.layerSnapshot().find(layer => layer.id === 'game')!.effects,
    ).toEqual([]);
  });
});

describe('leaving a layer', () => {
  it('is what removal means, along with leaving the world', () => {
    const built = world();
    const one = actor('a');
    built.addActor(one);

    built.removeActor(one);

    expect(one.layer).toBeUndefined();
    expect(one.world).toBeUndefined();
  });
});

describe('asking which actors are in a layer', () => {
  const built = () => {
    const world = new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'game'})
      .defineLayer({id: 'hud'})
      .instantiate();
    world.addActor(actor('player'), 'game');
    world.addActor(actor('coin'), 'game');
    world.addActor(actor('score'), 'hud');
    world.addActor(actor('stray'));
    return world;
  };

  it('gives every actor drawn in it', () => {
    expect(
      built()
        .actors.inLayer('game')
        .map(a => a.id),
    ).toEqual(['player', 'coin']);
  });

  it('does not reach the actors of another layer', () => {
    // The reason the filter exists: a rule that must not touch the HUD has no
    // other way to say so.
    expect(
      built()
        .actors.inLayer('hud')
        .map(a => a.id),
    ).toEqual(['score']);
  });

  it('finds the ones nothing placed deliberately, in the default', () => {
    expect(
      built()
        .actors.inLayer(DEFAULT_LAYER_ID)
        .map(a => a.id),
    ).toEqual(['stray']);
  });

  it('gives none for a layer that is not there', () => {
    // Rather than throwing: the id comes from generated code naming a block.
    expect(built().actors.inLayer('a-layer-that-was-deleted')).toEqual([]);
  });

  it('is a copy, so a loop that places actors terminates', () => {
    const world = built();
    const walked = world.actors.inLayer('game');
    world.addActor(actor('late'), 'game');

    expect(walked).toHaveLength(2);
  });
});

describe('the camera', () => {
  // A pose, and nothing else. It is not in `world.actors`, so no rule has to
  // learn to skip it and removing actors does not take it away.
  it('exists without being asked for, resting on the middle of the view', () => {
    // Not the origin. A camera's position is the point it shows at the MIDDLE
    // of the view — the same meaning an actor's position has, which it must
    // have, since they are the same `PositionProperty`. So a camera reporting
    // (0, 0) would be one showing the world origin in the middle of the screen,
    // half a viewport from where every scene is drawn.
    const built = world();

    expect([...built.cameras]).toHaveLength(1);
    expect(built.camera().id).toBe('main');
    expect(built.camera().position).toEqual(
      new Vector(VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2),
    );
  });

  it('moves where it is told', () => {
    const built = world();
    built.setCameraPosition(new Vector(64, -32));

    expect(built.camera().position).toEqual(new Vector(64, -32));
    expect(built.cameraSnapshot()[0].position).toEqual({x: 64, y: -32});
  });

  it('copies the vector rather than holding the caller’s', () => {
    // A follow step writes this every tick; sharing one Vector with the world
    // would let a later mutation move the view with no call at all.
    const built = world();
    const at = new Vector(10, 0);
    built.setCameraPosition(at);
    (at as {x: number}).x = 99;

    expect(built.camera().position.x).toBe(10);
  });

  it('is not an actor', () => {
    const built = world();
    const player = built.addActor(actor('player'));
    built.removeActor(player);

    // The actor went; the view did not.
    expect([...built.cameras]).toHaveLength(1);
    expect([...built.actors]).toHaveLength(0);
  });

  it('lets a world wire up a camera trait’s property after placing actors', () => {
    // The whole point of a camera holding traits, exercised the way a world
    // does it: set up a Viewport's camera, then tell it what to follow.
    //
    //   set actor to follow of ⟨camera of ⟨Game⟩⟩ to ⟨any ⟨Player⟩⟩
    const builder = new WorldBuilder({id: 'w', name: 'W'});
    const game = placeViewport(builder.getWorld(), 'game');
    builder.setViewportCamera(game, {traits: [AffectedByGravityTrait]});
    builder.getWorld().addActor(actor('player'));

    // Through the builder, which is what `world` is in a screen's module.
    builder.cameraOf(game)!.set(GravityScaleProperty, 7);

    expect(builder.getWorld().cameraOf(game)!.get(GravityScaleProperty)).toBe(
      7,
    );
  });

  it('does not stack a trait elected twice, so a reload cannot', () => {
    const built = world();
    const game = placeViewport(built, 'game');
    built.setViewportCamera(game, {traits: [AffectedByGravityTrait]});
    const once = built.cameraOf(game)!.traits().length;
    built.setViewportCamera(game, {traits: [AffectedByGravityTrait]});

    // The screen's camera and the Viewport's, and the trait once.
    expect([...built.cameras]).toHaveLength(2);
    expect(built.cameraOf(game)!.traits()).toHaveLength(once);
  });

  it('refuses to set up a camera for something that is not a Viewport', () => {
    const built = world();
    const player = built.addActor(actor('player'));
    expect(() => built.setViewportCamera(player, {})).toThrow(/not a Viewport/);
  });

  it('holds traits, which is what makes it something a rule can act on', () => {
    // The symmetry the whole design rests on: a rule's step walks the CAMERAS
    // that elected its trait exactly as gravity's step walks the ACTORS that
    // elected its own. Same trait machinery, different collection.
    const built = world();
    const follower = placeViewport(built, 'follower');
    const still = placeViewport(built, 'still');
    built.setViewportCamera(follower, {traits: [AffectedByGravityTrait]});

    expect(built.cameras.with(AffectedByGravityTrait)).toEqual([
      built.cameraOf(follower),
    ]);
    expect(built.cameraOf(still)!.has(AffectedByGravityTrait)).toBe(false);
  });

  it('answers the position property with its own pose', () => {
    // What makes `set position of ⟨camera⟩` work. The positional blocks emit
    // `subject.set(WorldLab.PositionProperty, …)`, and a camera answers with
    // its pose rather than a slot no trait gave it — "the actor foundation
    // minus appearance", as an implementation rather than a phrase.
    const built = world();
    const camera = built.camera();

    expect(camera.hasProperty(PositionProperty)).toBe(true);
    camera.set(PositionProperty, new Vector(64, -32));

    expect(camera.get(PositionProperty)).toEqual(new Vector(64, -32));
    // And it is the same pose the driver reads, not a second one beside it.
    expect(camera.position).toEqual(new Vector(64, -32));
  });

  it('copies a pose written through the property, like every other write', () => {
    const built = world();
    const at = new Vector(1, 0);
    built.camera().set(PositionProperty, at);
    (at as {x: number}).x = 99;

    expect(built.camera().position.x).toBe(1);
  });

  it('carries the properties its traits declare', () => {
    const built = world();
    const camera = built.setViewportCamera(placeViewport(built, 'follower'), {
      traits: [AffectedByGravityTrait],
    });

    // The slot exists because the trait brought it, and takes a value.
    expect(camera.hasProperty(GravityScaleProperty)).toBe(true);
    camera.set(GravityScaleProperty, 3);
    expect(camera.get(GravityScaleProperty)).toBe(3);
  });

  it('says which camera has no such property, not which actor', () => {
    // The shared store is told what to call its holder, so an error names a
    // camera rather than claiming an Actor is missing something.
    expect(() => world().camera().get(GravityScaleProperty)).toThrow(
      /Camera 'main'/,
    );
  });

  it('travels as structure AND as a value, which are different questions', () => {
    // Which cameras exist is a reload — a viewport is built to draw through
    // one. Where they look is a patch, written every tick by a follow step.
    const built = world();
    const before = built.snapshot();
    built.setCameraPosition(new Vector(5, 0));
    const after = built.snapshot();

    expect(after.cameras).toEqual(before.cameras);
    expect(after.cameraPositions).not.toEqual(before.cameraPositions);
  });
});

describe('the snapshot', () => {
  // Layers are structural: a layer cannot be spliced into a live scene graph,
  // and reordering two changes what draws on top of what. Both are reloads.
  const snapshotOf = (...ids: string[]) => {
    const builder = new WorldBuilder({id: 'w', name: 'W'});
    for (const id of ids) {
      builder.defineLayer({id});
    }
    return builder.instantiate().snapshot().layers;
  };

  it('reports the layers in stack order', () => {
    expect(snapshotOf('sky', DEFAULT_LAYER_ID)).toHaveLength(2);
    expect(snapshotOf('sky', DEFAULT_LAYER_ID)[0]).toContain('sky');
  });

  it('differs when two layers are reordered', () => {
    // Sorted ids would compare equal here, and the reload would be skipped.
    expect(snapshotOf('sky', 'hud')).not.toEqual(snapshotOf('hud', 'sky'));
  });

  it('does NOT differ when a layer’s motion changes', () => {
    // How a layer responds to the camera is read every frame and builds
    // nothing, so it is a value: turning it must patch the running game rather
    // than restart it. A rule may turn it every tick.
    const built = new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'sky'})
      .instantiate();
    const before = built.snapshot();
    built.setLayerDepth(3, 'sky');
    const after = built.snapshot();

    expect(after.layers).toEqual(before.layers);
    expect(after.layerMotion).not.toEqual(before.layerMotion);
  });

  it('keeps a depth that cannot be drawn at 1', () => {
    const built = new WorldBuilder({id: 'w', name: 'W'})
      .defineLayer({id: 'sky', depth: -2})
      .instantiate();
    expect(built.layer('sky')!.depth).toBe(1);
    built.setLayerDepth(0, 'sky');
    expect(built.layer('sky')!.depth).toBe(1);
  });
});

describe('declaring a layer after the world is built', () => {
  it('is refused, because declaration order is draw order', () => {
    const builder = new WorldBuilder({id: 'w', name: 'W'});
    builder.addActor(new ActorBuilder({id: 'a', name: 'a'}));

    expect(() => builder.defineLayer({id: 'late'})).toThrow(/defineLayer/);
  });
});
