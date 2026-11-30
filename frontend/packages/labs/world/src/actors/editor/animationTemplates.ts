// What a new animation may start as (specs/ANIMATION_EDITOR_PLAN.md, step 7).
//
// Each is tracks to be edited, not a kind of animation: once made it is an
// animation like any other, and nothing remembers what it started as. The
// ones that leave the actor changed (a fade, a teleport) stay when they
// end; the rest are moments and put back what they moved.
//
// Each is written for an actor drawn plainly: solid, at its own size, where
// it stands, unturned. `templateTimeline` makes it for the actor it is added
// to, so Pop on an actor drawn at 150 percent swells from 150.

import type {Key, Timeline} from '../../engine/core/keyframes';

export interface AnimationTemplate {
  id: string;
  /** What it is called in the list, and what the new animation is named. */
  name: string;
  /** What it does, in a line. */
  about: string;
  timeline: Timeline;
}

/** A new animation that moves nothing yet. */
export const BLANK = 'blank';

/** A new animation whose pictures are then chosen from a sheet. */
export const FROM_SHEET = 'sheet';

export const ANIMATION_TEMPLATES: readonly AnimationTemplate[] = [
  {
    id: BLANK,
    name: 'Blank',
    about: 'Moves nothing yet.',
    timeline: {tracks: {}},
  },
  {
    id: 'flash',
    name: 'Flash',
    about: 'Blinks twice, then is as it was.',
    timeline: {
      tracks: {
        opacity: [
          {at: 0, value: 0.2, ease: 'hold'},
          {at: 0.1, value: 1, ease: 'hold'},
          {at: 0.2, value: 0.2, ease: 'hold'},
          {at: 0.3, value: 1, ease: 'hold'},
          {at: 0.4, value: 1},
        ],
      },
    },
  },
  {
    id: 'fade-out',
    name: 'Fade out',
    about: 'Fades to nothing, and stays unseen.',
    timeline: {
      ends: 'stay',
      tracks: {
        opacity: [
          {at: 0, value: 1, current: true},
          {at: 0.5, value: 0},
        ],
      },
    },
  },
  {
    id: 'fade-in',
    name: 'Fade in',
    about: 'Fades to solid, and stays.',
    timeline: {
      ends: 'stay',
      tracks: {
        opacity: [
          {at: 0, value: 0, current: true},
          {at: 0.5, value: 1},
        ],
      },
    },
  },
  {
    id: 'pop',
    name: 'Pop',
    about: 'Swells and settles back.',
    timeline: {
      tracks: {
        drawnScale: [
          {at: 0, value: 1, ease: 'ease-out'},
          {at: 0.1, value: 1.3, ease: 'ease-in-out'},
          {at: 0.25, value: 1},
        ],
      },
    },
  },
  {
    id: 'shake',
    name: 'Shake',
    about: 'Jolts side to side, then is still.',
    timeline: {
      tracks: {
        drawnOffset: [
          {at: 0, value: {x: 0, y: 0}},
          {at: 0.05, value: {x: -3, y: 0}},
          {at: 0.1, value: {x: 3, y: 0}},
          {at: 0.15, value: {x: -3, y: 0}},
          {at: 0.2, value: {x: 3, y: 0}},
          {at: 0.25, value: {x: 0, y: 0}},
        ],
      },
    },
  },
  {
    id: 'teleport-out',
    name: 'Teleport out',
    about: 'Shrinks away to nothing, and stays gone.',
    timeline: {
      ends: 'stay',
      tracks: {
        drawnScale: [
          {at: 0, value: 1, ease: 'ease-in'},
          {at: 0.3, value: 0},
        ],
        opacity: [
          {at: 0, value: 1, current: true},
          {at: 0.3, value: 0},
        ],
      },
    },
  },
  {
    id: 'teleport-in',
    name: 'Teleport in',
    about: 'Grows from nothing, and stays.',
    timeline: {
      ends: 'stay',
      tracks: {
        drawnScale: [
          {at: 0, value: 0, ease: 'ease-out'},
          {at: 0.3, value: 1},
        ],
        opacity: [
          {at: 0, value: 0, current: true},
          {at: 0.3, value: 1},
        ],
      },
    },
  },
  {
    id: FROM_SHEET,
    name: 'From a sprite sheet',
    about: 'Pictures from a sheet, one after another.',
    timeline: {tracks: {}},
  },
];

/**
 * What a new animation from a template is first called: the template's name,
 * numbered where the actor has one of that name. Blank and a sheet's have
 * no name to offer.
 */
export function templateName(
  template: AnimationTemplate,
  taken: readonly string[],
): string {
  if (template.id === BLANK || template.id === FROM_SHEET) {
    return '';
  }
  let name = template.name;
  for (let count = 2; taken.includes(name); count++) {
    name = `${template.name} ${count}`;
  }
  return name;
}

/** What an actor starts with, for each look property it does not leave plain. */
export type LookStarts = Readonly<Record<string, unknown>>;

/**
 * A template's timeline for an actor that starts with `starts`: opacity and
 * drawn scale as shares of the actor's, drawn offset and turn from the
 * actor's.
 */
export function templateTimeline(
  template: AnimationTemplate,
  starts: LookStarts,
): Timeline {
  const share = (property: string) => {
    const held = starts[property];
    return typeof held === 'number' && Number.isFinite(held) ? held : 1;
  };
  const turn = starts.drawnTurn;
  const offset = starts.drawnOffset as {x: number; y: number} | undefined;
  // To four places: 1.3 of 1.5 is not 1.9500000000000002.
  const tidy = (value: number) => Math.round(value * 1e4) / 1e4;
  const made: Record<string, (value: unknown) => unknown> = {
    opacity: value => tidy((value as number) * share('opacity')),
    drawnScale: value => tidy((value as number) * share('drawnScale')),
    drawnTurn: value =>
      tidy((value as number) + (typeof turn === 'number' ? turn : 0)),
    drawnOffset: value => {
      const at = value as {x: number; y: number};
      return {
        x: tidy(at.x + (offset?.x ?? 0)),
        y: tidy(at.y + (offset?.y ?? 0)),
      };
    },
  };
  return {
    ...template.timeline,
    tracks: Object.fromEntries(
      Object.entries(template.timeline.tracks).map(([property, keys]) => [
        property,
        made[property]
          ? keys.map((key: Key) => ({...key, value: made[property](key.value)}))
          : keys,
      ]),
    ),
  };
}
