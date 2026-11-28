// What a new animation may start as (specs/ANIMATION_EDITOR_PLAN.md, step 7).
//
// Each is tracks to be edited, not a kind of animation: once made it is an
// animation like any other, and nothing remembers what it started as. The
// ones that leave the actor changed (a fade, a teleport) stay when they
// end; the rest are moments and put back what they moved.

import type {Timeline} from '../../engine/core/keyframes';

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
