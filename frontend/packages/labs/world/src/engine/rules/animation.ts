// The Animation rule ("Has Appearance") — governs how an Actor looks
// (INTERFACE.md §Animations; specs/ANIMATION_PLAN.md). Every actor that is
// drawn has the appearance trait, with a still `sprite` or a named
// `animation` playing: one of its KIND's own, a timeline of keyframes
// (`core/keyframes`). Each tick, in `animate`, the rule advances it and sets
// what each of its tracks says — the picture, where the picture is drawn
// against the actor, how solid, which effects — and emits `AnimationEnded`
// when one that does not loop finishes. That one is the actor's LOOK; an
// animation that neither loops nor stays is a MOMENT, played over the look
// and put back when it ends (specs/ANIMATION_EDITOR_PLAN.md, step 1). `World.renderSnapshot` reads the result; the driver
// draws it. The engine owns timing and events — not Phaser.
//
// Deterministic (a pure function of accumulated `delta` and the timeline), so
// it is snapshot-visible and unit-tested without a browser, like every other
// rule.

import {RuleBuilder} from '../builders/RuleBuilder';
import type {Actor} from '../core/Actor';
import {all, type ActorValue} from '../core/actorValue';
import type {Cell} from '../core/animationTypes';
import {
  parseTrack,
  timeIn,
  tracksFromCurrent,
  valueAt,
  type Timeline,
} from '../core/keyframes';
import {APPEARANCE} from '../core/spatialKeys';
import type {Pen} from '../core/drawing';
import type {AppliedEffectSpec, Property} from '../core/types';
import {Vector} from '../core/Vector';
import {fitToTile} from '../core/viewport';
import type {World} from '../core/World';

import {IntrinsicSizeProperty, PositionalTrait, SpatialRule} from './spatial';

const rule = new RuleBuilder({
  id: APPEARANCE.rule,
  name: 'Appearance',
  ability: 'Has Appearance',
});
rule.requires([SpatialRule]);

export const AppearanceTrait = rule.addTrait({
  id: APPEARANCE.trait,
  name: 'Has Appearance',
  description: 'Is drawn with a sprite, and can play its animations.',
});
// Drawing needs a place to draw.
AppearanceTrait.requires([PositionalTrait]);

/** A static sprite to draw (empty = none); an `animation` takes precedence. */
export const SpriteProperty = AppearanceTrait.addProperty(
  APPEARANCE.sprite,
  'string',
  '',
  {name: 'sprite'},
);

/**
 * How solid this actor is drawn: 1 is opaque, 0 is invisible.
 *
 * FOUNDATION, not a trait. It sits beside `scale` and `rotation` in the same
 * sense — a thing that can be drawn can be drawn faintly, and asking an actor
 * to elect "Can Fade" before it may be half-visible would be electing a fact
 * rather than an ability. It is on APPEARANCE rather than the positional
 * foundation because it is about drawing, which is exactly the line a Camera
 * falls on the other side of.
 *
 * FADING IS NOT HERE. This is the value; moving it over time is a tween's
 * business, and several rules already hand-roll that arithmetic
 * (`cameraEase`'s note on why a per-frame fraction is frame-rate dependent is
 * the clearest statement of it).
 */
export const OpacityProperty = AppearanceTrait.addProperty(
  APPEARANCE.opacity,
  'number',
  1,
  {name: 'opacity', unit: 'percent'},
);

/**
 * Which cell of a spritesheet {@link SpriteProperty} draws.
 *
 * Two vectors rather than one rectangle, because a rectangle is not a property
 * type and these are: where the cell starts, and how big it is. A size of
 * (0, 0) — the default — means the whole image, which is what a picture is.
 *
 * The rectangle, never a grid: the engine has no idea what a spritesheet is
 * (INTERFACE.md §Animations). The editor knows the `.sheet` and resolves a
 * chosen cell to these numbers when it generates the code, exactly as an
 * animation frame carries the rectangle it draws.
 *
 * `readonly` keeps them out of the world-authoring tools' property lists: they
 * are half of `set sprite`, not a field to fill in on their own.
 */
export const SpriteCellOriginProperty = AppearanceTrait.addProperty(
  APPEARANCE.spriteCellOrigin,
  'vector',
  new Vector(0, 0),
  {readonly: true},
);
export const SpriteCellSizeProperty = AppearanceTrait.addProperty(
  APPEARANCE.spriteCellSize,
  'vector',
  new Vector(0, 0),
  {readonly: true},
);

/**
 * Where the picture is drawn, against the actor's own position — an offset
 * in world pixels, which an animation moves (a bob, a shake) while the rule
 * that moves the actor goes on moving it (specs/ANIMATION_PLAN.md).
 *
 * A block may set it too. A moment that moves it puts back what it found
 * when it began, so a value set while the moment plays is lost.
 */
export const DrawnOffsetProperty = AppearanceTrait.addProperty(
  APPEARANCE.drawnOffset,
  'point',
  new Vector(0, 0),
  {name: 'drawn offset'},
);

/** …how much bigger the picture is drawn than the actor's own scale says. */
export const DrawnScaleProperty = AppearanceTrait.addProperty(
  APPEARANCE.drawnScale,
  'number',
  1,
  {name: 'drawn scale', unit: 'percent'},
);

/** …and how far it is turned past the actor's own turn, in degrees. */
export const DrawnTurnProperty = AppearanceTrait.addProperty(
  APPEARANCE.drawnTurn,
  'number',
  0,
  {name: 'drawn turn'},
);

/** The animation to play — an id known to the world (empty = none). */
export const AnimationProperty = AppearanceTrait.addProperty(
  APPEARANCE.animation,
  'string',
  '',
  {name: 'animation'},
);

// Per-actor runtime state, written by the step. Internal to the rule, but stored
// as properties so they live in the actor's one state store (and snapshots).
// `readonly` marks them step-owned: not learner inputs, so world-authoring tools
// (the scene editor) skip them.
export const FrameProperty = AppearanceTrait.addProperty(
  APPEARANCE.frame,
  'number',
  0,
  {readonly: true},
);
const ElapsedProperty = AppearanceTrait.addProperty(
  APPEARANCE.elapsed,
  'number',
  0,
  {readonly: true},
);
const DoneProperty = AppearanceTrait.addProperty(
  APPEARANCE.done,
  'boolean',
  false,
  {readonly: true},
);
// The animation currently playing, to detect when the selection changes.
const PlayingProperty = AppearanceTrait.addProperty(
  APPEARANCE.playing,
  'string',
  '',
  {readonly: true},
);
// The animations `playAnimation` asked for since the last step, one to a
// line in the order asked, consumed by the step. Asked for rather than
// written to `AnimationProperty`, for two reasons: a replay of the SAME look
// must restart it, which a selection that did not change cannot say; and a
// moment must not take the place of the look it plays over.
const AskedProperty = AppearanceTrait.addProperty(
  APPEARANCE.restart,
  'string',
  '',
  {readonly: true},
);

/**
 * What is playing over the look and what goes back when it ends, as JSON;
 * empty when nothing is (specs/ANIMATION_EDITOR_PLAN.md, step 1).
 */
const OverProperty = AppearanceTrait.addProperty(
  APPEARANCE.over,
  'string',
  '',
  {
    readonly: true,
  },
);

/**
 * The looks still playing under the newest one, oldest first, as JSON;
 * empty when there are none. A look takes over only the properties it has
 * tracks for, so the one before it goes on moving the rest
 * (specs/ANIMATION_EDITOR_PLAN.md, step 5).
 */
const UnderProperty = AppearanceTrait.addProperty(
  APPEARANCE.under,
  'string',
  '',
  {readonly: true},
);

/**
 * What each property was when the newest look started, for those of its
 * tracks whose first key is the property as it is; JSON, or empty.
 */
const FromProperty = AppearanceTrait.addProperty(
  APPEARANCE.from,
  'string',
  '',
  {readonly: true},
);

/**
 * What each property a look moves was when the look last started, by the
 * look's name, as JSON; empty when none is kept. Kept after the look ends or
 * is taken over, since `reset animation` may come then. Not for Main, which
 * an actor is made playing.
 */
const BeganProperty = AppearanceTrait.addProperty(
  APPEARANCE.began,
  'string',
  '',
  {readonly: true},
);

/** What a timeline's `current` first keys stand for on this actor, now. */
type Starts = Record<string, unknown>;

function startsOf(
  world: World,
  actor: Actor,
  timeline: Timeline | undefined,
): Starts | undefined {
  const properties = timeline ? tracksFromCurrent(timeline) : [];
  if (!properties.length) {
    return undefined;
  }
  const starts: Starts = {};
  for (const property of properties) {
    starts[property] = readTrack(world, actor, property);
  }
  return starts;
}

/**
 * Emitted once when an animation that does not loop reaches its end,
 * carrying its name: a look holding its last key, or a moment going back.
 */
export const AnimationEndedEvent = rule.addEvent('animationEnded', {
  name: 'animation ends',
});

/**
 * Emitted each time an animation advances to a new frame, carrying that frame's
 * index as the event detail — so a handler can react to a specific frame (a
 * footstep, a hit frame). The learner reads the detail via the event value.
 */
export const FrameChangedEvent = rule.addEvent('frameChanged', {
  name: 'animation frame changes',
});

/**
 * Set the actor's `IntrinsicSizeProperty` from the picture it is drawing.
 *
 * FITTED TO A TILE ON THE WAY IN, which is the whole of how that change is
 * made (specs/ACTOR_SIZE.md). The property holds world units rather than the
 * picture's own pixels, so every reader of it — the collision box, "Stays in
 * the Scene", `outsideSceneAt` — is right without being touched, and cannot drift
 * from what is drawn. The drawing side applies the same factor to the texture
 * (`World.renderSnapshot`).
 *
 * Two answers, and neither needs an animation. A cell says its own size, so a
 * spritesheet frame is measured for free. A whole image does not, so the world
 * is asked — the project measures every image it holds and states them all
 * (`World.imageSize`).
 *
 * Before this, only the spritesheet path below published anything, and its own
 * comment said the engine could not know a single image's pixel size. That was
 * true and is not any more, and it mattered more than it sounds: intrinsic size
 * is what `collision size of` falls back to, so EVERY actor drawing one picture
 * collided as a 32 by 32 square whatever shape it really was.
 */
function publishPictureSize(world: World, actor: Actor): void {
  const cell = actor.get(SpriteCellSizeProperty);
  if (cell.x > 0 && cell.y > 0) {
    const fit = fitToTile(cell.x, cell.y);
    actor.set(IntrinsicSizeProperty, new Vector(cell.x * fit, cell.y * fit));
    return;
  }
  const sprite = actor.get(SpriteProperty);
  const measured = sprite ? world.imageSize(sprite) : undefined;
  if (measured) {
    const fit = fitToTile(measured.width, measured.height);
    actor.set(
      IntrinsicSizeProperty,
      new Vector(measured.width * fit, measured.height * fit),
    );
  }
}

/**
 * Set the actor's `IntrinsicSizeProperty` to the largest cell its animation
 * draws — a stable box, so it does not pulse as the pictures change.
 *
 * Runs after {@link publishPictureSize} and overrides it for an animated
 * actor, which is the right way round: that one reports the cell being drawn
 * NOW. A key naming a whole picture contributes nothing; the engine knows a
 * whole picture's size only by asking, which `publishPictureSize` does.
 */
function publishAnimationSize(actor: Actor, timeline: Timeline): void {
  let width = 0;
  let height = 0;
  for (const key of timeline.tracks.sprite ?? []) {
    const cell = (key.value as {cell?: Cell} | undefined)?.cell;
    if (cell) {
      width = Math.max(width, cell.width);
      height = Math.max(height, cell.height);
    }
  }
  if (width > 0 && height > 0) {
    // The LARGEST cell decides the fit, so a smaller picture draws smaller
    // rather than every one swelling to fill a tile — which is the same
    // reason the largest cell is what the box is measured from.
    const fit = fitToTile(width, height);
    actor.set(IntrinsicSizeProperty, new Vector(width * fit, height * fit));
  }
}

/** The animation an actor is made playing, which is its look whatever it says. */
const MAIN = 'Main';

/**
 * Whether an animation plays over the look and goes back, rather than
 * becoming the look (specs/ANIMATION_EDITOR_PLAN.md, step 1).
 */
export const isMoment = (name: string, timeline: Timeline): boolean =>
  name !== MAIN && !timeline.loop && timeline.ends !== 'stay';

/** What is playing over an actor's look, as `OverProperty` holds it. */
interface Over {
  /** Each moment playing, in the order played, and where it is in seconds. */
  moments: Array<{name: string; t: number; from?: Starts}>;
  /** What each property a moment moves was before the first one moved it. */
  rest: Record<string, unknown>;
  /** What the moments last left each property they move at. */
  drew?: Record<string, unknown>;
}

const readOver = (actor: Actor): Over => {
  const held = actor.get(OverProperty);
  return held ? (JSON.parse(held) as Over) : {moments: [], rest: {}};
};

const writeOver = (actor: Actor, over: Over): void => {
  actor.set(OverProperty, over.moments.length ? JSON.stringify(over) : '');
};

/** Start a moment over the look, keeping what its tracks are about to move. */
function startMoment(
  world: World,
  actor: Actor,
  name: string,
  timeline: Timeline,
): void {
  const over = readOver(actor);
  for (const property of Object.keys(timeline.tracks)) {
    if (!(property in over.rest)) {
      over.rest[property] = readTrack(world, actor, property);
    }
  }
  over.moments = [
    ...over.moments.filter(moment => moment.name !== name),
    {name, t: 0, from: startsOf(world, actor, timeline)},
  ];
  writeOver(actor, over);
}

/**
 * Advance the moments playing over an actor, and put back what the ended
 * ones moved and no other is moving. Those still playing are returned, to
 * be applied after the look has set its own tracks.
 */
function advanceMoments(
  world: World,
  actor: Actor,
  delta: number,
): Array<{timeline: Timeline; t: number; from?: Starts}> {
  if (!actor.get(OverProperty)) {
    return [];
  }
  const over = readOver(actor);
  const playing: Array<{
    name: string;
    timeline: Timeline;
    t: number;
    from?: Starts;
  }> = [];
  const ended: Array<{name: string; timeline?: Timeline}> = [];
  for (const moment of over.moments) {
    const timeline = world.timelineOf(actor, moment.name);
    const at = timeline ? timeIn(timeline, moment.t + delta) : undefined;
    if (timeline && at && !at.ended) {
      playing.push({name: moment.name, timeline, t: at.t, from: moment.from});
    } else {
      ended.push({name: moment.name, timeline});
    }
  }
  const moved = new Set(
    playing.flatMap(moment => Object.keys(moment.timeline.tracks)),
  );
  for (const property of Object.keys(over.rest)) {
    if (!moved.has(property)) {
      applyTrack(world, actor, property, over.rest[property]);
      delete over.rest[property];
    }
  }
  over.moments = playing.map(({name, t, from}) => ({name, t, from}));
  writeOver(actor, over);
  for (const moment of ended) {
    if (moment.timeline) {
      world.emit(AnimationEndedEvent, actor, moment.name);
    }
  }
  return playing;
}

/** What a line of `AskedProperty` starts with where it asks for a stop. */
const STOP = '\t';
/** …and where it asks for a reset. */
const RESET = '\v';

/**
 * Stop the animation `name` on an actor, where it is playing. A moment puts
 * back what it moved, as at its end. A look stops where it is, with any
 * under it, and the actor stays as drawn. Neither says it ended.
 */
function stopNamed(world: World, actor: Actor, name: string): void {
  const over = readOver(actor);
  if (over.moments.some(moment => moment.name === name)) {
    over.moments = over.moments.filter(moment => moment.name !== name);
    const moved = new Set(
      over.moments.flatMap(moment =>
        Object.keys(world.timelineOf(actor, moment.name)?.tracks ?? {}),
      ),
    );
    for (const property of Object.keys(over.rest)) {
      if (!moved.has(property)) {
        applyTrack(world, actor, property, over.rest[property]);
        delete over.rest[property];
      }
    }
    writeOver(actor, over);
  }
  if (actor.get(AnimationProperty) === name) {
    actor.set(AnimationProperty, '');
    return;
  }
  const under = readUnder(actor);
  if (under.some(look => look.name === name)) {
    const kept = under.filter(look => look.name !== name);
    actor.set(UnderProperty, kept.length ? JSON.stringify(kept) : '');
  }
}

type Began = Record<string, Record<string, unknown>>;

const readBegan = (actor: Actor): Began => {
  const held = actor.get(BeganProperty);
  return held ? (JSON.parse(held) as Began) : {};
};

/** Keep what each property `timeline` moves is now, for a reset of `name`. */
function noteBegan(
  world: World,
  actor: Actor,
  name: string,
  timeline: Timeline,
): void {
  const began = readBegan(actor);
  began[name] = Object.fromEntries(
    Object.keys(timeline.tracks).map(property => [
      property,
      readTrack(world, actor, property),
    ]),
  );
  actor.set(BeganProperty, JSON.stringify(began));
}

/**
 * Reset the animation `name` on an actor: stop it where it is playing, and
 * put back what each property it moves was when it started. A moment does
 * that as at its end. A look is taken off, the one under it becoming the
 * look again, and a look that has ended is reset the same. A property that
 * another animation is moving now is left to that one.
 */
function resetNamed(world: World, actor: Actor, name: string): void {
  if (readOver(actor).moments.some(moment => moment.name === name)) {
    stopNamed(world, actor, name);
    return;
  }
  const under = readUnder(actor).filter(look => look.name !== name);
  if (actor.get(AnimationProperty) === name) {
    const next = under.pop();
    actor.set(AnimationProperty, next?.name ?? '');
    actor.set(PlayingProperty, next?.name ?? '');
    actor.set(FrameProperty, next?.frame ?? 0);
    actor.set(ElapsedProperty, (next?.t ?? 0) * 1000);
    actor.set(DoneProperty, false);
    actor.set(FromProperty, next?.from ? JSON.stringify(next.from) : '');
  }
  actor.set(UnderProperty, under.length ? JSON.stringify(under) : '');
  const began = readBegan(actor);
  const was = began[name];
  if (!was) {
    return;
  }
  const playing = [
    actor.get(AnimationProperty),
    ...under.map(look => look.name),
    ...readOver(actor).moments.map(moment => moment.name),
  ];
  const moved = new Set(
    playing.flatMap(one =>
      Object.keys((one && world.timelineOf(actor, one)?.tracks) || {}),
    ),
  );
  for (const [property, value] of Object.entries(was)) {
    if (!moved.has(property)) {
      applyTrack(world, actor, property, value);
    }
  }
  delete began[name];
  actor.set(
    BeganProperty,
    Object.keys(began).length ? JSON.stringify(began) : '',
  );
}

export const AdvanceAnimationStep = rule.addStepIn(
  'advanceAnimation',
  'animate',
  (world, delta) => {
    for (const actor of world.actors.with(AppearanceTrait)) {
      // Every actor that is drawn at all, before the animation guards below
      // send a picture-only one away — it has a size too.
      publishPictureSize(world, actor);
      // What `playAnimation` asked for, consumed either way: a moment plays
      // over the look; anything else becomes the look.
      const asked = actor.get(AskedProperty);
      let requested = false;
      if (asked) {
        actor.set(AskedProperty, '');
        for (const name of asked.split('\n')) {
          if (name.startsWith(RESET)) {
            resetNamed(world, actor, name.slice(RESET.length));
            continue;
          }
          if (name.startsWith(STOP)) {
            stopNamed(world, actor, name.slice(STOP.length));
            continue;
          }
          const wanted = world.timelineOf(actor, name);
          if (wanted && isMoment(name, wanted)) {
            startMoment(world, actor, name, wanted);
          } else {
            actor.set(AnimationProperty, name);
            requested = true;
          }
        }
      }
      const look = actor.get(PlayingProperty);
      let id = actor.get(AnimationProperty);
      // The actor's KIND's animation of that name, kept on the kind
      // (specs/ANIMATION_PLAN.md). There is no other kind of animation.
      let timeline = id ? world.timelineOf(actor, id) : undefined;
      // A moment named outright, by a `set`, plays over the look as well,
      // which stays the one it was.
      if (timeline && id !== look && isMoment(id, timeline)) {
        startMoment(world, actor, id, timeline);
        actor.set(AnimationProperty, look);
        id = look;
        timeline = id ? world.timelineOf(actor, id) : undefined;
      }
      // `set sprite` stopped the look, every layer of it.
      if (!id && look) {
        actor.set(UnderProperty, '');
      }
      keepSetValues(world, actor);
      // Before the look sets its tracks, so a look still moving a property
      // a moment gave back has the last word on it.
      const moments = advanceMoments(world, actor, delta);
      startLook(world, actor, id, timeline, requested);
      playUnder(world, actor, timeline, delta);
      if (timeline && !actor.get(DoneProperty)) {
        publishAnimationSize(actor, timeline);
        const now = playTimeline(
          world,
          actor,
          timeline,
          {
            t: actor.get(ElapsedProperty) / 1000,
            frame: actor.get(FrameProperty),
            from: readFrom(actor),
          },
          delta,
        );
        if (timeline.tracks.sprite) {
          actor.set(FrameProperty, now.frame);
        }
        // Where it is, not how long it has run: kept small while it loops,
        // so a game left running for an hour is not counting milliseconds a
        // float can no longer tell apart.
        actor.set(ElapsedProperty, now.t * 1000);
        if (now.ended) {
          actor.set(DoneProperty, true);
          world.emit(AnimationEndedEvent, actor, id);
        }
      }
      for (const moment of moments) {
        applyTracks(
          world,
          actor,
          moment.timeline,
          moment.t,
          undefined,
          moment.from,
        );
      }
      if (moments.length) {
        noteDrawn(world, actor);
      }
    }
  },
);

/**
 * A value given while a moment moves its property, by a `set` block, is
 * what the moment puts back. It is told by the value differing from the one
 * the moments last left, so giving the value they are showing is not seen.
 */
function keepSetValues(world: World, actor: Actor): void {
  if (!actor.get(OverProperty)) {
    return;
  }
  const over = readOver(actor);
  let kept = false;
  for (const property of Object.keys(over.drew ?? {})) {
    if (!(property in over.rest)) {
      continue;
    }
    const now = readTrack(world, actor, property);
    if (JSON.stringify(now) !== JSON.stringify(over.drew?.[property])) {
      over.rest[property] = now;
      kept = true;
    }
  }
  if (kept) {
    writeOver(actor, over);
  }
}

/** Remember what the moments left, for {@link keepSetValues}. */
function noteDrawn(world: World, actor: Actor): void {
  const over = readOver(actor);
  over.drew = Object.fromEntries(
    Object.keys(over.rest).map(property => [
      property,
      readTrack(world, actor, property),
    ]),
  );
  writeOver(actor, over);
}

/** A look playing under a newer one: where it is, and its picture's count. */
interface UnderLook {
  name: string;
  t: number;
  frame: number;
  from?: Starts;
}

const readFrom = (actor: Actor): Starts | undefined => {
  const held = actor.get(FromProperty);
  return held ? (JSON.parse(held) as Starts) : undefined;
};

const readUnder = (actor: Actor): UnderLook[] => {
  const held = actor.get(UnderProperty);
  return held ? (JSON.parse(held) as UnderLook[]) : [];
};

/**
 * Make `id` the newest look where the selection changed, or where a replay
 * of a look that does not loop was asked for. A loop is already cycling, so
 * replaying it leaves it be; one that does not loop has stopped, so
 * replaying it starts it over.
 *
 * The look it takes over from goes on playing under it, if it had not
 * ended: what it had already set stays set either way.
 */
function startLook(
  world: World,
  actor: Actor,
  id: string,
  timeline: Timeline | undefined,
  requested: boolean,
): void {
  const was = actor.get(PlayingProperty);
  const changed = id !== was;
  if (!changed && !(requested && !timeline?.loop)) {
    return;
  }
  if (changed && id) {
    const under = readUnder(actor).filter(
      one => one.name !== id && one.name !== was,
    );
    if (was && !actor.get(DoneProperty) && world.timelineOf(actor, was)) {
      under.push({
        name: was,
        t: actor.get(ElapsedProperty) / 1000,
        frame: actor.get(FrameProperty),
        from: readFrom(actor),
      });
    }
    actor.set(UnderProperty, under.length ? JSON.stringify(under) : '');
  }
  if (id && id !== MAIN && timeline) {
    noteBegan(world, actor, id, timeline);
  }
  actor.set(PlayingProperty, id);
  actor.set(FrameProperty, 0);
  actor.set(ElapsedProperty, 0);
  actor.set(DoneProperty, false);
  const starts = startsOf(world, actor, timeline);
  actor.set(FromProperty, starts ? JSON.stringify(starts) : '');
}

/**
 * Advance the looks under the newest, oldest first, each setting only the
 * tracks no newer look has. One with no track left to set is dropped, as is
 * one that ended: what it set last stays set.
 */
function playUnder(
  world: World,
  actor: Actor,
  newest: Timeline | undefined,
  delta: number,
): void {
  if (!actor.get(UnderProperty)) {
    return;
  }
  const looks = readUnder(actor).map(one => ({
    ...one,
    timeline: world.timelineOf(actor, one.name),
  }));
  const taken = new Set(Object.keys(newest?.tracks ?? {}));
  const kept: UnderLook[] = [];
  // Newest first, so each knows what the newer ones have taken.
  const order: Array<() => void> = [];
  for (const look of [...looks].reverse()) {
    const timeline = look.timeline;
    if (!timeline) {
      continue;
    }
    const skip = new Set(taken);
    const own = Object.keys(timeline.tracks).filter(one => !skip.has(one));
    for (const property of own) {
      taken.add(property);
    }
    if (!own.length) {
      continue;
    }
    order.unshift(() => {
      const now = playTimeline(world, actor, timeline, look, delta, skip);
      if (own.includes('sprite')) {
        publishAnimationSize(actor, timeline);
        actor.set(FrameProperty, now.frame);
      }
      if (now.ended) {
        world.emit(AnimationEndedEvent, actor, look.name);
      } else {
        kept.push({
          name: look.name,
          t: now.t,
          frame: now.frame,
          from: look.from,
        });
      }
    });
  }
  for (const play of order) {
    play();
  }
  actor.set(UnderProperty, kept.length ? JSON.stringify(kept) : '');
}

/** Set what each of a timeline's tracks says at `t`. */
function applyTracks(
  world: World,
  actor: Actor,
  timeline: Timeline,
  t: number,
  skip?: ReadonlySet<string>,
  from?: Starts,
): void {
  for (const [property, track] of Object.entries(timeline.tracks)) {
    if (skip?.has(property)) {
      continue;
    }
    const value = valueAt(track, t, from?.[property]);
    if (value !== undefined) {
      applyTrack(world, actor, property, value);
    }
  }
}

/** A picture a sprite key names: a file, or one cell of one. */
type SpriteKey = string | {sprite: string; cell?: Cell};

/**
 * Advance a look from where it `was` and set what each of its tracks says
 * now, but for those in `skip` (specs/ANIMATION_PLAN.md, step 2;
 * `core/keyframes`). Reports where it is, which picture, and whether it
 * ended.
 *
 * The frame is which picture the sprite track shows, so `animation frame
 * changes` means what it meant for a flipbook: a new picture. Only the look
 * setting the picture says so. A track that says nothing yet, before its
 * first key, leaves its property as the actor has it.
 */
function playTimeline(
  world: World,
  actor: Actor,
  timeline: Timeline,
  was: {t: number; frame: number; from?: Starts},
  delta: number,
  skip?: ReadonlySet<string>,
): {t: number; frame: number; ended: boolean} {
  const {t, ended} = timeIn(timeline, was.t + delta);
  applyTracks(world, actor, timeline, t, skip, was.from);
  if (skip?.has('sprite')) {
    return {t, frame: was.frame, ended};
  }
  // The frame is which PICTURE, counted as they change: a key repeating the
  // one before it — the closing key that gives a flipbook's last picture its
  // time (`core/keyframes`) — is the same frame, and changes nothing.
  const sprites = timeline.tracks.sprite ?? [];
  let frame = -1;
  for (let at = 0; at < sprites.length && sprites[at].at <= t; at++) {
    if (
      at === 0 ||
      JSON.stringify(sprites[at].value) !==
        JSON.stringify(sprites[at - 1].value)
    ) {
      frame += 1;
    }
  }
  // Against the frame before, which a start has put at 0: so starting says
  // nothing, and every picture after it says which it is.
  if (frame >= 0 && frame !== was.frame) {
    world.emit(FrameChangedEvent, actor, frame);
  }
  return {t, frame: Math.max(frame, 0), ended};
}

/** What a track's property is now, as a key's value would say it. */
function readTrack(world: World, actor: Actor, property: string): unknown {
  const ref = parseTrack(property);
  if (ref.kind === 'effect') {
    return actor.effects().some(effect => effect.path === ref.path);
  }
  if (ref.kind === 'knob') {
    const worn = actor.effects().find(effect => effect.path === ref.path);
    return (
      (worn?.values as Record<string, unknown> | undefined)?.[ref.param] ?? null
    );
  }
  if (ref.kind === 'trait') {
    const held = world.propertyOn(actor, ref.key);
    if (!held) {
      return null;
    }
    const value = actor.get(held) as unknown;
    return isVectorType(held.type)
      ? {x: (value as Vector).x, y: (value as Vector).y}
      : value;
  }
  switch (property) {
    case 'sprite': {
      const origin = actor.get(SpriteCellOriginProperty);
      const size = actor.get(SpriteCellSizeProperty);
      return {
        sprite: actor.get(SpriteProperty),
        cell: {x: origin.x, y: origin.y, width: size.x, height: size.y},
      };
    }
    case 'drawnOffset': {
      const at = actor.get(DrawnOffsetProperty);
      return {x: at.x, y: at.y};
    }
    case 'drawnScale':
      return actor.get(DrawnScaleProperty);
    case 'drawnTurn':
      return actor.get(DrawnTurnProperty);
    case 'opacity':
      return actor.get(OpacityProperty);
  }
  return null;
}

const isVectorType = (type: string): boolean =>
  type === 'vector' || type === 'point' || type === 'position';

/** Set one track's value on the actor. A track nothing knows is left alone. */
function applyTrack(
  world: World,
  actor: Actor,
  property: string,
  value: unknown,
): void {
  if (value === undefined) {
    return;
  }
  const ref = parseTrack(property);
  if (ref.kind === 'effect') {
    const worn = actor.effects().some(effect => effect.path === ref.path);
    if (value === true && !worn) {
      const effect = world.animationEffect(actor, ref.path);
      if (effect) {
        actor.addEffect(ref.path, effect.document, effect.values);
      }
    } else if (value === false && worn) {
      actor.removeEffect(ref.path);
    }
    return;
  }
  if (ref.kind === 'knob') {
    // A knob of an effect the actor is wearing; one it is not has nothing
    // to turn. `null` is the knob as the effect itself sets it, which is
    // what a moment puts back where the actor had said nothing.
    const worn = actor.effects().find(effect => effect.path === ref.path);
    if (!worn) {
      return;
    }
    const values: Record<string, unknown> = {...worn.values};
    if (value === null) {
      delete values[ref.param];
    } else {
      values[ref.param] = value;
    }
    actor.addEffect(
      ref.path,
      worn.document,
      values as AppliedEffectSpec['values'],
    );
    return;
  }
  if (ref.kind === 'trait') {
    const held = world.propertyOn(actor, ref.key);
    if (!held || value === null) {
      return;
    }
    actor.set(
      held,
      isVectorType(held.type)
        ? Vector.from(value as {x: number; y: number})
        : value,
    );
    return;
  }
  if (value === null) {
    return;
  }
  switch (property) {
    case 'sprite': {
      const key = value as SpriteKey;
      const sprite = typeof key === 'string' ? key : key.sprite;
      const cell = typeof key === 'string' ? undefined : key.cell;
      actor.set(SpriteProperty, sprite);
      actor.set(
        SpriteCellOriginProperty,
        new Vector(cell?.x ?? 0, cell?.y ?? 0),
      );
      actor.set(
        SpriteCellSizeProperty,
        new Vector(cell?.width ?? 0, cell?.height ?? 0),
      );
      return;
    }
    case 'drawnOffset': {
      const at = value as {x: number; y: number};
      actor.set(DrawnOffsetProperty, new Vector(at.x, at.y));
      return;
    }
    case 'drawnScale':
      actor.set(DrawnScaleProperty, value as number);
      return;
    case 'drawnTurn':
      actor.set(DrawnTurnProperty, value as number);
      return;
    case 'opacity':
      actor.set(OpacityProperty, value as number);
      return;
  }
}

/** Anything the `playAnimation` routine can drive: an Actor or its ActorBuilder. */
interface AnimationTarget {
  set<T>(property: Property<T>, value: T): unknown;
  get?<T>(property: Property<T>): T;
}

/**
 * Ask for an animation to be played on an actor (written by the `play
 * animation` block). The step decides what that means: a moment plays over
 * the look; a look takes the place of the one playing, and a replay of the
 * same look that does not loop starts it over.
 *
 * On an ActorBuilder (an `.actor` setup body) it is the look the actor is
 * made with, written outright: nothing is playing yet for it to play over,
 * and the first snapshot draws its first picture before any step has run.
 */
export function playAnimation(target: AnimationTarget, id: string): void {
  if (!target.get) {
    target.set(AnimationProperty, id);
    return;
  }
  const asked = target.get(AskedProperty);
  target.set(AskedProperty, asked ? `${asked}\n${id}` : id);
}

/**
 * Ask for an animation to be stopped on an actor (written by the `stop
 * animation` block). Taken in the order asked among the plays, so a play
 * after a stop in one frame plays. On an ActorBuilder nothing is playing.
 */
export function stopAnimation(target: AnimationTarget, id: string): void {
  if (!target.get) {
    return;
  }
  const asked = target.get(AskedProperty);
  target.set(AskedProperty, asked ? `${asked}\n${STOP}${id}` : `${STOP}${id}`);
}

/**
 * Ask for an animation to be reset on an actor (written by the `reset
 * animation` block): stopped, and what it moved put back as it was when the
 * animation started. Taken in the order asked, as a stop is.
 */
export function resetAnimation(target: AnimationTarget, id: string): void {
  if (!target.get) {
    return;
  }
  const asked = target.get(AskedProperty);
  target.set(
    AskedProperty,
    asked ? `${asked}\n${RESET}${id}` : `${RESET}${id}`,
  );
}

/**
 * Put an actor as its animation `name` has it `t` seconds in, with no step
 * run: for a picture of one moment (the Actor Editor's preview). Main is
 * set first, where it is another, since the actor is made playing it and
 * the animation takes over only what it moves.
 *
 * `timelines` stand in for the kind's own: the editor's, not yet compiled.
 */
export function poseAnimation(
  world: World,
  actor: Actor,
  name: string,
  t: number,
  timelines?: Readonly<Record<string, Timeline>>,
): void {
  for (const id of name === MAIN ? [MAIN] : [MAIN, name]) {
    const timeline = timelines ? timelines[id] : world.timelineOf(actor, id);
    if (timeline) {
      applyTracks(
        world,
        actor,
        timeline,
        timeIn(timeline, t).t,
        undefined,
        startsOf(world, actor, timeline),
      );
    }
  }
}

// NO STOCK ANIMATIONS. An animation is the actor's own, made in the Actor
// Editor or copied from the appearance library (`src/appearance/stock`) onto
// the actor that takes it; the rule owns timing and the properties, and plays
// what the kind declares (`ActorBuilder.useAnimations`).

export const AnimationRule = rule.build();

/**
 * Draw what each of `actors` looks like now, in a row from `x`, each fitted
 * in a square `size` across with a quarter of that between them: a bag's
 * contents, on the HUD. A picture is the frame its animation shows.
 */
export function drawPictures(
  pen: Pen,
  actors: ActorValue | undefined,
  x: number,
  y: number,
  size: number,
): void {
  all(actors ?? []).forEach((actor, at) =>
    pen.picture(
      actor.get(SpriteProperty),
      x + at * size * 1.25,
      y,
      size,
      size,
      false,
    ),
  );
}
