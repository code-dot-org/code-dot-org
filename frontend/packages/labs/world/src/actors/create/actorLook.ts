// What an actor LOOKS like, and how big it is drawn: the wizard both reads and
// writes them. A copied Crawler arrives at the picture step already looking
// like something, so the step opens on that answer rather than on an empty
// grid. Neither is something every actor has — an interface actor paints
// itself and must not carry a picture over the top (specs/UI_ACTORS.md) — so
// "no look" is a real answer rather than a missing one.
//
// A pure transform over an actor's data (`actors/actorData`): the wizard
// builds its actor in a draft source and commits once, so nothing here knows
// about the project or about React.

import type {Timeline} from '../../engine/core/keyframes';
import {
  isActorData,
  lookOf as dataLookOf,
  withLookOf,
  withMainAnimation,
  type ActorData,
} from '../actorData';
import {stockAnimations} from '../stock/workspace';

/** What an actor is drawn as. */
export type ActorLook =
  | {
      kind: 'sprite';
      value: string;
      /** A built character's own: Main, and others to play by name. */
      animations?: Record<string, Timeline>;
    }
  | {kind: 'animation'; value: string};

/** The data a file holds, or nothing for a file that is not an actor. */
const dataOf = (contents: string): ActorData | undefined => {
  try {
    const held = JSON.parse(contents) as unknown;
    return isActorData(held) ? held : undefined;
  } catch {
    return undefined;
  }
};

/** The file with its data changed, or as it was when it holds none. */
const changed = (
  contents: string,
  change: (data: ActorData) => ActorData,
): string => {
  const data = dataOf(contents);
  return data ? JSON.stringify(change(data), null, 2) : contents;
};

/**
 * The look an actor already has: its Main's picture, or the first one an
 * animated Main shows (specs/ANIMATION_PLAN.md).
 */
export function lookOf(contents: string): ActorLook | undefined {
  const data = dataOf(contents);
  const look = data && dataLookOf(data);
  return look ? {kind: 'sprite', value: look.sprite} : undefined;
}

/**
 * Make the actor look like this, replacing whatever it looked like: a
 * picture is a still Main, and an animation from the library is its Main.
 */
export const withLook = (contents: string, look: ActorLook): string =>
  changed(contents, data =>
    look.kind === 'animation'
      ? withMainAnimation(data, stockAnimations({Main: look.value}).Main)
      : look.animations
        ? {
            ...data,
            animations: {...(data.animations ?? {}), ...look.animations},
          }
        : withLookOf(data, {sprite: look.value}),
  );
