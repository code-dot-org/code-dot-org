// What an actor looks like in words: how big, which way it is turned, and
// which way it faces, for the Look blocks.
//
// SIZE IS A RANGE WHEN IT IS ASKED. `grow` and `shrink` leave an actor at
// sizes no word names, so large is large's size or bigger, small is small's
// or smaller, and medium is everything between.
//
// All three are its own transform, as it stores it (`Actor.local`), so a
// carried actor is asked about itself and not its carrier. Size and facing
// are its scale: size is how big, the same both ways; facing is whether it is
// mirrored across, as the stage's Facing choice writes it. Turning is its
// rotation, in quarter turns from as it was drawn.

import type {Actor} from '../core/Actor';
import {Vector} from '../core/Vector';

import {RotationProperty, ScaleProperty} from './spatial';

export type LookSize = 'small' | 'medium' | 'large';
export type LookFacing = 'left' | 'right';
export type LookTurn = 'right' | 'down' | 'left' | 'up';

/** How many times its own size each word is. */
export const LOOK_SIZES: Readonly<Record<LookSize, number>> = {
  small: 0.5,
  medium: 1,
  large: 2,
};

/** Each way, as a rotation: 0 points right and 90 down. */
export const LOOK_TURNS: Readonly<Record<LookTurn, number>> = {
  right: 0,
  down: 90,
  left: 180,
  up: 270,
};

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const sign = (n: number) => (n < 0 ? -1 : 1);

/** How much `grow` makes an actor bigger, and `shrink` smaller. */
export const GROW_BY = 1.25;

/** How big an actor is against its own size: its scale's two sides, averaged. */
const bigness = (actor: Actor) => {
  const scale = actor.local(ScaleProperty);
  return (Math.abs(scale.x) + Math.abs(scale.y)) / 2;
};

/** The size word an actor is: small or smaller, large or bigger, or medium between. */
export function sizeOfLook(actor: Actor): LookSize {
  const big = bigness(actor);
  if (big >= LOOK_SIZES.large || near(big, LOOK_SIZES.large)) {
    return 'large';
  }
  if (big <= LOOK_SIZES.small || near(big, LOOK_SIZES.small)) {
    return 'small';
  }
  return 'medium';
}

/** Make an actor bigger by GROW_BY, or smaller, still facing as it was. */
export function grow(actor: Actor, bigger = true): void {
  const by = bigger ? GROW_BY : 1 / GROW_BY;
  const scale = actor.local(ScaleProperty);
  actor.setLocal(ScaleProperty, new Vector(scale.x * by, scale.y * by));
}

/** Make an actor a size, still facing and standing as it was. */
export function makeSize(actor: Actor, size: LookSize): void {
  const by = LOOK_SIZES[size] ?? 1;
  const scale = actor.local(ScaleProperty);
  actor.setLocal(
    ScaleProperty,
    new Vector(sign(scale.x) * by, sign(scale.y) * by),
  );
}

/** Make an actor as big as another, still facing as it was. */
export function makeSizeLike(actor: Actor, other: Actor): void {
  const mine = actor.local(ScaleProperty);
  const theirs = other.local(ScaleProperty);
  actor.setLocal(
    ScaleProperty,
    new Vector(
      sign(mine.x) * Math.abs(theirs.x),
      sign(mine.y) * Math.abs(theirs.y),
    ),
  );
}

/** Which way an actor faces: right as drawn, left mirrored. */
export function facingOf(actor: Actor): LookFacing {
  return actor.local(ScaleProperty).x < 0 ? 'left' : 'right';
}

/** Face an actor a way, at the size it was. */
export function face(actor: Actor, way: LookFacing): void {
  const scale = actor.local(ScaleProperty);
  const across = Math.abs(scale.x);
  actor.setLocal(
    ScaleProperty,
    new Vector(way === 'left' ? -across : across, scale.y),
  );
}

/** Face an actor the way another faces. */
export function faceLike(actor: Actor, other: Actor): void {
  face(actor, facingOf(other));
}

/** The way an actor is turned, to the nearest quarter turn. */
export function turnOf(actor: Actor): LookTurn {
  const quarters = Math.round(actor.local(RotationProperty) / 90);
  return (['right', 'down', 'left', 'up'] as const)[((quarters % 4) + 4) % 4];
}

/** A quarter turn to the actor's left or right, from where it is turned. */
export function turnBy(actor: Actor, way: 'left' | 'right'): void {
  const now = actor.local(RotationProperty);
  actor.setLocal(RotationProperty, now + (way === 'left' ? -90 : 90));
}

/** Turn an actor to point a way, whichever way it pointed before. */
export function turnToward(actor: Actor, way: LookTurn): void {
  actor.setLocal(RotationProperty, LOOK_TURNS[way] ?? 0);
}

/** Turn an actor the same way as another. */
export function turnLike(actor: Actor, other: Actor): void {
  actor.setLocal(RotationProperty, other.local(RotationProperty));
}
