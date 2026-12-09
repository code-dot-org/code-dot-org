// A kind's animations, played as timelines (specs/ANIMATION_PLAN.md, step 2).

import {describe, expect, it} from 'vitest';

import type {Timeline} from '../core/keyframes';
import {
  ActorBuilder,
  AnimationEndedEvent,
  AnimationProperty,
  AnimationRule,
  AppearanceTrait,
  DrawnOffsetProperty,
  DrawnScaleProperty,
  DrawnTurnProperty,
  FrameChangedEvent,
  FrameProperty,
  OpacityProperty,
  PositionProperty,
  RotationProperty,
  ScaleProperty,
  SpriteCellOriginProperty,
  SpriteCellSizeProperty,
  SpriteProperty,
  Vector,
  WorldBuilder,
  playAnimation,
  resetAnimation,
  stopAnimation,
  poseAnimation,
} from '../index';

/** A coin's spin: three cells, a tenth of a second each, and its closing key. */
const SPIN: Timeline = {
  loop: true,
  tracks: {
    sprite: [0, 1, 2, 2].map((cell, at) => ({
      at: at / 10,
      value: {
        sprite: 'coin.png',
        cell: {x: cell * 16, y: 0, width: 16, height: 16},
      },
    })),
  },
};

/** A bob that runs once: up four pixels and back, and a turn. */
const HOP: Timeline = {
  tracks: {
    drawnOffset: [
      {at: 0, value: {x: 0, y: 0}},
      {at: 0.2, value: {x: 0, y: -4}},
      {at: 0.4, value: {x: 0, y: 0}},
    ],
    drawnTurn: [
      {at: 0, value: 0},
      {at: 0.4, value: 90},
    ],
  },
};

/** A glow that comes on part way, and a fade. */
const GLOW: Timeline = {
  tracks: {
    'effect:effects/glow': [
      {at: 0.1, value: true},
      {at: 0.3, value: false},
    ],
    opacity: [
      {at: 0, value: 1},
      {at: 0.3, value: 0.4},
    ],
  },
};

const GLOW_DOCUMENT = {name: 'Glow', parameters: [], nodes: []} as never;

function coinWorld(playing: string) {
  const builder = new WorldBuilder({id: 'w', name: 'W'}).useRules([
    AnimationRule,
  ]);
  const world = builder.getWorld();
  const actor = builder.addActor(
    new ActorBuilder({id: 'coin', name: 'Coin'})
      .useTraits([AppearanceTrait])
      .set(PositionProperty, new Vector(50, 50))
      .useAnimations(
        {
          Spin: SPIN,
          Hop: HOP,
          Glow: GLOW,
          Turned: {...HOP, ends: 'stay'},
          Dim: {
            tracks: {
              opacity: [
                {at: 0, value: 0.2},
                {at: 1, value: 0.2},
              ],
            },
          },
          Brighten: {
            tracks: {
              'effect:effects/glow#strength': [
                {at: 0, value: 20},
                {at: 0.2, value: 100},
              ],
            },
          },
          Swell: {
            tracks: {
              'trait:positional.scale': [
                {at: 0, value: {x: 1, y: 1}},
                {at: 0.2, value: {x: 2, y: 2}},
              ],
              'trait:positional.rotation': [
                {at: 0, value: 0},
                {at: 0.2, value: 90},
              ],
            },
          },
          Nothing: {
            tracks: {
              'trait:health.amount': [
                {at: 0, value: 1},
                {at: 0.2, value: 0},
              ],
            },
          },
          Fade: {
            ends: 'stay',
            tracks: {
              opacity: [
                {at: 0, value: 1},
                {at: 0.2, value: 0},
              ],
            },
          },
          Pulse: {
            loop: true,
            tracks: {
              opacity: [
                {at: 0, value: 1},
                {at: 0.2, value: 0.5},
              ],
            },
          },
          Still: {
            ends: 'stay',
            tracks: {sprite: [{at: 0, value: 'still.png'}]},
          },
          FadeOut: {
            ends: 'stay',
            tracks: {
              opacity: [
                {at: 0, value: 1, current: true, ease: 'ease-in'},
                {at: 0.2, value: 0},
              ],
            },
          },
          Blink: {
            tracks: {
              opacity: [
                {at: 0, value: 1, current: true, ease: 'hold'},
                {at: 0.2, value: 0},
                {at: 0.4, value: 0},
              ],
            },
          },
          Flash: {
            tracks: {
              sprite: [
                {at: 0, value: 'flash.png'},
                {at: 0.2, value: 'flash.png'},
              ],
            },
          },
        },
        {'effects/glow': {document: GLOW_DOCUMENT}},
      )
      .set(AnimationProperty, playing),
  );
  return {world, actor};
}

describe('a kind’s timeline animation', () => {
  it('is drawn from its first picture before the first step, and its own after', () => {
    const {world, actor} = coinWorld('Spin');
    const before = world.renderSnapshot().find(state => state.actor === actor);
    expect(before?.frame).toMatchObject({
      sprite: 'coin.png',
      cell: {x: 0, y: 0, width: 16, height: 16},
    });
    world.tick(0.05);
    expect(actor.get(SpriteProperty)).toBe('coin.png');
    const drawn = world.renderSnapshot().find(state => state.actor === actor);
    expect(drawn?.frame?.sprite).toBe('coin.png');
  });

  it('holds each picture until the next, and says when the picture changes', () => {
    const {world, actor} = coinWorld('Spin');
    const frames: unknown[] = [];
    actor.on(FrameChangedEvent, (_world, _actor, frame) => frames.push(frame));
    world.tick(0.05);
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(0, 0));
    expect(actor.get(SpriteCellSizeProperty)).toEqual(new Vector(16, 16));
    world.tick(0.1);
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(16, 0));
    expect(actor.get(FrameProperty)).toBe(1);
    expect(frames).toEqual([1]);
  });

  it('loops at its last key, and does not end', () => {
    const {world, actor} = coinWorld('Spin');
    let ends = 0;
    actor.on(AnimationEndedEvent, () => ends++);
    // 0.35 seconds is 0.05 into the second time round.
    for (let i = 0; i < 7; i++) {
      world.tick(0.05);
    }
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(0, 0));
    expect(ends).toBe(0);
  });

  it('moves and turns the picture, not the actor, and ends once', () => {
    const {world, actor} = coinWorld('Hop');
    const ends: unknown[] = [];
    actor.on(AnimationEndedEvent, (_world, _actor, name) => ends.push(name));
    world.tick(0.1);
    expect(actor.get(DrawnOffsetProperty).y).toBeCloseTo(-2);
    expect(actor.get(DrawnTurnProperty)).toBeCloseTo(22.5);
    expect(actor.get(PositionProperty)).toEqual(new Vector(50, 50));
    // The driver is told where the picture is against the actor.
    const state = world.renderSnapshot().find(one => one.actor === actor);
    expect(state?.drawn).toMatchObject({x: 0, scale: 1});
    expect(state?.drawn?.y).toBeCloseTo(-2);
    expect(state?.x).toBe(50);
    for (let i = 0; i < 10; i++) {
      world.tick(0.1);
    }
    // A moment: what it moved goes back when it ends, and it says its name.
    expect(actor.get(DrawnOffsetProperty)).toEqual(new Vector(0, 0));
    expect(actor.get(DrawnTurnProperty)).toBe(0);
    expect(ends).toEqual(['Hop']);
  });

  it('holds its last key when it says it stays, as the look', () => {
    const {world, actor} = coinWorld('Turned');
    for (let i = 0; i < 10; i++) {
      world.tick(0.1);
    }
    expect(actor.get(DrawnTurnProperty)).toBe(90);
    expect(actor.get(AnimationProperty)).toBe('Turned');
  });

  it('plays again from the start when it is played again', () => {
    const {world, actor} = coinWorld('Hop');
    for (let i = 0; i < 6; i++) {
      world.tick(0.1);
    }
    playAnimation(actor, 'Hop');
    world.tick(0.1);
    expect(actor.get(DrawnTurnProperty)).toBeCloseTo(22.5);
  });

  it('switches an effect on and off, and fades', () => {
    const {world, actor} = coinWorld('Glow');
    world.tick(0.05);
    // Before the effect's first key the actor keeps what it had: none.
    expect(actor.effects()).toEqual([]);
    world.tick(0.1);
    expect(actor.effects().map(effect => effect.path)).toEqual([
      'effects/glow',
    ]);
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.5);
    // …and at its end the effect is off and the fade is put back.
    world.tick(0.1);
    expect(actor.effects()).toEqual([]);
    expect(actor.get(OpacityProperty)).toBe(1);
  });
});

describe('a look, played while another is playing', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 5.
  const spinning = () => {
    const made = coinWorld('Spin');
    made.world.tick(0.05);
    return made;
  };

  it('takes over only what it moves: a fade that stays leaves the spin', () => {
    const {world, actor} = spinning();
    const frames: unknown[] = [];
    actor.on(FrameChangedEvent, (_world, _actor, frame) => frames.push(frame));
    playAnimation(actor, 'Fade');
    world.tick(0.1);
    expect(actor.get(AnimationProperty)).toBe('Fade');
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.5);
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(16, 0));
    expect(frames).toEqual([1]);
    // The fade has ended and holds; the spin goes round again.
    world.tick(0.1);
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBe(0);
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(0, 0));
    expect(actor.get(FrameProperty)).toBe(0);
  });

  it('stops the one before it where it moves everything that one did', () => {
    const {world, actor} = spinning();
    playAnimation(actor, 'Still');
    world.tick(0.1);
    world.tick(0.1);
    expect(actor.get(SpriteProperty)).toBe('still.png');
  });

  it('keeps one look to a property through several', () => {
    const {world, actor} = spinning();
    playAnimation(actor, 'Pulse');
    world.tick(0.1);
    // Fade takes the opacity from Pulse; the spin is still under both.
    playAnimation(actor, 'Fade');
    world.tick(0.1);
    world.tick(0.1);
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBe(0);
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBe(0);
    expect(actor.get(SpriteCellOriginProperty)).not.toEqual(new Vector(16, 0));
  });

  it('starts over the one under it when that is played again', () => {
    const {world, actor} = spinning();
    playAnimation(actor, 'Fade');
    world.tick(0.1);
    playAnimation(actor, 'Spin');
    world.tick(0.05);
    expect(actor.get(AnimationProperty)).toBe('Spin');
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(0, 0));
    // The fade, not ended, goes on under it.
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBe(0);
  });

  it('is stopped whole by `set sprite`', () => {
    const {world, actor} = spinning();
    playAnimation(actor, 'Fade');
    world.tick(0.05);
    actor.set(SpriteProperty, 'gem.png');
    actor.set(AnimationProperty, '');
    world.tick(0.3);
    expect(actor.get(SpriteProperty)).toBe('gem.png');
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.75);
  });
});

describe('the drawn offset, scale and turn', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 11.
  it('are a block’s to set as they are an animation’s', () => {
    const {world, actor} = coinWorld('');
    for (const property of [
      DrawnOffsetProperty,
      DrawnScaleProperty,
      DrawnTurnProperty,
    ]) {
      expect(property.readonly).toBe(false);
    }
    actor.set(DrawnScaleProperty, 1.5);
    actor.set(DrawnTurnProperty, 90);
    world.tick(0.05);
    const state = world.renderSnapshot().find(one => one.actor === actor);
    expect(state?.drawn).toMatchObject({scale: 1.5, turn: 90});
  });
});

describe('a key', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 5.
  it('starts from wherever the property is, and eases to the next', () => {
    const {world, actor} = coinWorld('Spin');
    actor.set(OpacityProperty, 0.8);
    world.tick(0.05);
    playAnimation(actor, 'FadeOut');
    world.tick(0.1);
    // Half way on a cubic ease in: an eighth of the way from 0.8 to 0.
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.7);
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBe(0);
  });

  it('starts a moment from wherever it is, holds, and goes back there', () => {
    const {world, actor} = coinWorld('Spin');
    actor.set(OpacityProperty, 0.6);
    world.tick(0.05);
    playAnimation(actor, 'Blink');
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBe(0.6);
    world.tick(0.15);
    expect(actor.get(OpacityProperty)).toBe(0);
    world.tick(0.2);
    expect(actor.get(OpacityProperty)).toBe(0.6);
  });
});

describe('a moment, played over the look', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 1.
  const playing = () => {
    const made = coinWorld('Spin');
    made.world.tick(0.05);
    return made;
  };

  it('leaves the look playing under it', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Hop');
    world.tick(0.1);
    // The spin went on to its second picture while the hop lifted it.
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(16, 0));
    expect(actor.get(DrawnOffsetProperty).y).toBeCloseTo(-2);
    // The look is still the one it was.
    expect(actor.get(AnimationProperty)).toBe('Spin');
  });

  it('puts back what it moved when it ends, and says which ended', () => {
    const {world, actor} = playing();
    actor.set(OpacityProperty, 0.5);
    const ends: unknown[] = [];
    actor.on(AnimationEndedEvent, (_world, _actor, name) => ends.push(name));
    playAnimation(actor, 'Glow');
    world.tick(0.15);
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.7);
    expect(actor.effects()).toHaveLength(1);
    world.tick(0.2);
    // What the actor had, not what a drawing starts with.
    expect(actor.get(OpacityProperty)).toBe(0.5);
    expect(actor.effects()).toEqual([]);
    expect(ends).toEqual(['Glow']);
  });

  it('starts over when it is played again', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Hop');
    world.tick(0.3);
    playAnimation(actor, 'Hop');
    world.tick(0.1);
    expect(actor.get(DrawnTurnProperty)).toBeCloseTo(22.5);
  });

  it('plays beside another, the later one winning what both move', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Glow');
    world.tick(0.05);
    playAnimation(actor, 'Dim');
    world.tick(0.05);
    expect(actor.get(OpacityProperty)).toBe(0.2);
    // Glow ends first; Dim is still moving the opacity, so it is not put back.
    world.tick(0.3);
    expect(actor.get(OpacityProperty)).toBe(0.2);
    // …until Dim ends too.
    world.tick(1);
    expect(actor.get(OpacityProperty)).toBe(1);
  });

  it('does not put the old picture back after `set sprite` stopped the look', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Flash');
    world.tick(0.05);
    expect(actor.get(SpriteProperty)).toBe('flash.png');
    // What `set sprite` writes.
    actor.set(SpriteProperty, 'gem.png');
    actor.set(AnimationProperty, '');
    world.tick(0.3);
    expect(actor.get(SpriteProperty)).toBe('gem.png');
  });

  it('puts back the picture `set sprite` gave while it moved the picture', () => {
    // An actor with a still picture and no look: nothing stops, so only the
    // picture can say that `set sprite` ran.
    const {world, actor} = coinWorld('');
    actor.set(SpriteProperty, 'coin.png');
    playAnimation(actor, 'Flash');
    world.tick(0.05);
    expect(actor.get(SpriteProperty)).toBe('flash.png');
    actor.set(SpriteProperty, 'gem.png');
    world.tick(0.05);
    // Still flashing…
    expect(actor.get(SpriteProperty)).toBe('flash.png');
    world.tick(0.3);
    // …and then the picture it was last given, not the one it had.
    expect(actor.get(SpriteProperty)).toBe('gem.png');
  });

  it('puts back any value a `set` gave while it moved that property', () => {
    const {world, actor} = playing();
    actor.set(OpacityProperty, 0.5);
    playAnimation(actor, 'Glow');
    world.tick(0.15);
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.7);
    actor.set(OpacityProperty, 0.25);
    world.tick(0.05);
    // Still glowing…
    expect(actor.get(OpacityProperty)).not.toBe(0.25);
    world.tick(0.3);
    // …and then what it was last given, not what it had.
    expect(actor.get(OpacityProperty)).toBe(0.25);
  });

  it('is nobody else’s: a kind without one of that name plays nothing', () => {
    const builder = new WorldBuilder({id: 'w', name: 'W'}).useRules([
      AnimationRule,
    ]);
    const world = builder.getWorld();
    builder.addActor(
      new ActorBuilder({id: 'coin', name: 'Coin'})
        .useTraits([AppearanceTrait])
        .useAnimations({Spin: SPIN}),
    );
    const other = builder.addActor(
      new ActorBuilder({id: 'gem', name: 'Gem'})
        .useTraits([AppearanceTrait])
        .set(PositionProperty, new Vector(0, 0))
        .set(AnimationProperty, 'Spin'),
    );
    world.tick(0.05);
    const state = world.renderSnapshot().find(one => one.actor === other);
    expect(state?.frame).toBeUndefined();
    expect(state?.drawn).toBeUndefined();
  });

  it('is inherited by a kind that acts like it, unless it has its own', () => {
    const coin = new ActorBuilder({id: 'coin', name: 'Coin'}).useAnimations({
      Spin: SPIN,
      Hop: HOP,
    });
    const gold = new ActorBuilder({id: 'gold', name: 'Gold'})
      .useAnimations({Hop: GLOW})
      .actsLike(coin);
    expect(Object.keys(gold.ownAnimations).sort()).toEqual(['Hop', 'Spin']);
    expect(gold.ownAnimations.Hop).toBe(GLOW);
  });

  it('turns a knob of an effect the actor wears, and puts back what it had', () => {
    const {world, actor} = playing();
    actor.addEffect('effects/glow', GLOW_DOCUMENT, {strength: 20});
    playAnimation(actor, 'Brighten');
    world.tick(0.1);
    const strength = () =>
      (actor.effects()[0].values as Record<string, unknown>).strength;
    expect(strength()).toBeCloseTo(60);
    world.tick(0.2);
    expect(strength()).toBe(20);
  });

  it('leaves the knob as the effect sets it where the actor had said nothing', () => {
    const {world, actor} = playing();
    actor.addEffect('effects/glow', GLOW_DOCUMENT);
    playAnimation(actor, 'Brighten');
    world.tick(0.1);
    world.tick(0.2);
    expect(actor.effects()[0].values ?? {}).toEqual({});
  });

  it('moves a trait’s property, a vector among them, and puts it back', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Swell');
    world.tick(0.1);
    expect(actor.get(ScaleProperty).x).toBeCloseTo(1.5);
    expect(actor.get(RotationProperty)).toBeCloseTo(45);
    world.tick(0.2);
    expect(actor.get(ScaleProperty)).toEqual(new Vector(1, 1));
    expect(actor.get(RotationProperty)).toBe(0);
  });

  it('leaves alone a property the actor has not got', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Nothing');
    expect(() => world.tick(0.1)).not.toThrow();
    world.tick(0.2);
    expect(actor.get(OpacityProperty)).toBe(1);
  });
});

describe('an animation, stopped', () => {
  const playing = () => {
    const made = coinWorld('Spin');
    made.world.tick(0.05);
    return made;
  };

  it('puts back what a moment moved, at once, and says nothing ended', () => {
    const {world, actor} = playing();
    actor.set(OpacityProperty, 0.5);
    const ends: unknown[] = [];
    actor.on(AnimationEndedEvent, (_world, _actor, name) => ends.push(name));
    playAnimation(actor, 'Glow');
    world.tick(0.15);
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.7);
    stopAnimation(actor, 'Glow');
    world.tick(0.01);
    expect(actor.get(OpacityProperty)).toBe(0.5);
    expect(actor.effects()).toEqual([]);
    expect(ends).toEqual([]);
    // The look went on under it, and goes on.
    expect(actor.get(AnimationProperty)).toBe('Spin');
  });

  it('leaves another moment playing, with what that one moves', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Hop');
    playAnimation(actor, 'Glow');
    world.tick(0.1);
    stopAnimation(actor, 'Glow');
    world.tick(0.01);
    expect(actor.get(OpacityProperty)).toBe(1);
    expect(actor.get(DrawnOffsetProperty).y).not.toBe(0);
  });

  it('stops a look where it is, and leaves the actor as drawn', () => {
    const {world, actor} = playing();
    world.tick(0.1);
    const drawn = actor.get(SpriteCellOriginProperty);
    stopAnimation(actor, 'Spin');
    world.tick(0.5);
    expect(actor.get(AnimationProperty)).toBe('');
    expect(actor.get(SpriteCellOriginProperty)).toEqual(drawn);
  });

  it('is taken in the order asked: a play after a stop plays', () => {
    const {world, actor} = playing();
    stopAnimation(actor, 'Glow');
    playAnimation(actor, 'Glow');
    world.tick(0.15);
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.7);
  });

  it('does nothing for one that is not playing', () => {
    const {world, actor} = playing();
    stopAnimation(actor, 'Hop');
    world.tick(0.1);
    expect(actor.get(AnimationProperty)).toBe('Spin');
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(16, 0));
  });
});

describe('an animation, reset', () => {
  const playing = () => {
    const made = coinWorld('Spin');
    made.world.tick(0.05);
    return made;
  };

  it('takes off a look still playing, and puts back what it found', () => {
    const {world, actor} = playing();
    actor.set(OpacityProperty, 0.8);
    playAnimation(actor, 'Fade');
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBeCloseTo(0.5);
    resetAnimation(actor, 'Fade');
    world.tick(0.01);
    expect(actor.get(OpacityProperty)).toBe(0.8);
    // The look under it is the look again, and goes on.
    expect(actor.get(AnimationProperty)).toBe('Spin');
    const drawn = actor.get(SpriteCellOriginProperty);
    world.tick(0.1);
    expect(actor.get(SpriteCellOriginProperty)).not.toEqual(drawn);
  });

  it('puts back what a look that ended and stayed had changed', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Fade');
    world.tick(0.3);
    expect(actor.get(OpacityProperty)).toBe(0);
    // Another look since, so Fade is no longer playing anywhere.
    playAnimation(actor, 'Still');
    world.tick(0.1);
    resetAnimation(actor, 'Fade');
    world.tick(0.01);
    expect(actor.get(OpacityProperty)).toBe(1);
    expect(actor.get(AnimationProperty)).toBe('Still');
  });

  it('leaves a property another animation is moving to that one', () => {
    const {world, actor} = playing();
    actor.set(OpacityProperty, 0.2);
    playAnimation(actor, 'Fade');
    world.tick(0.1);
    playAnimation(actor, 'Pulse');
    world.tick(0.05);
    resetAnimation(actor, 'Fade');
    world.tick(0.01);
    // Pulse runs from 1 to 0.5: not the 0.2 that Fade found.
    expect(actor.get(OpacityProperty)).toBeGreaterThanOrEqual(0.5);
    expect(actor.get(AnimationProperty)).toBe('Pulse');
  });

  it('puts back what one over the look moved, as a stop does', () => {
    const {world, actor} = playing();
    actor.set(OpacityProperty, 0.5);
    playAnimation(actor, 'Glow');
    world.tick(0.15);
    resetAnimation(actor, 'Glow');
    world.tick(0.01);
    expect(actor.get(OpacityProperty)).toBe(0.5);
    expect(actor.effects()).toEqual([]);
  });

  it('goes back to where the animation last started, when played twice', () => {
    const {world, actor} = playing();
    playAnimation(actor, 'Fade');
    world.tick(0.3);
    actor.set(OpacityProperty, 0.6);
    playAnimation(actor, 'Fade');
    world.tick(0.1);
    resetAnimation(actor, 'Fade');
    world.tick(0.01);
    expect(actor.get(OpacityProperty)).toBe(0.6);
  });

  it('does nothing for one that never played', () => {
    const {world, actor} = playing();
    resetAnimation(actor, 'Fade');
    world.tick(0.1);
    expect(actor.get(OpacityProperty)).toBe(1);
    expect(actor.get(AnimationProperty)).toBe('Spin');
  });
});

describe('an actor posed at a moment of an animation', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 6.
  it('is as the animation has it then, over Main, with no step run', () => {
    const builder = new WorldBuilder({id: 'w', name: 'W'}).useRules([
      AnimationRule,
    ]);
    const world = builder.getWorld();
    const actor = builder.addActor(
      new ActorBuilder({id: 'coin', name: 'Coin'})
        .useTraits([AppearanceTrait])
        .useAnimations({Main: SPIN, Hop: HOP})
        .set(AnimationProperty, 'Main'),
    );
    poseAnimation(world, actor, 'Hop', 0.1);
    expect(actor.get(DrawnOffsetProperty).y).toBeCloseTo(-2);
    expect(actor.get(DrawnTurnProperty)).toBeCloseTo(22.5);
    // Main's second picture, which the hop does not move.
    expect(actor.get(SpriteCellOriginProperty)).toEqual(new Vector(16, 0));
    const [drawn] = world.renderSnapshot();
    expect(drawn.drawn).toMatchObject({y: -2, turn: 22.5});
  });
});
