// The words the model was sent for each cached picture, for showing back
// (copied from Quest Builder: ai/images/imageGeneration, characterSet,
// views/sentence/sentPrompts). Nothing here asks a model for anything: these
// are the prompts the published pictures were drawn from, and a learner is
// shown them so the chips are not mistaken for the whole of what was asked.
//
// They must stay the prompts of IMAGE_CACHE_VERSION, which is why the clauses
// are copied word for word rather than rewritten.

import {chooseKeyColor, type KeyColor} from './keyColor';
import type {BodyPlan, BuildKind} from './sentences';

/** The model draws about this many pixels square. */
export const MODEL_OUTPUT_PX = 1024;

/** How many model pixels each art pixel was asked to be, by kind. */
export const PIXEL_BLOCK: Record<BuildKind, number> = {
  character: 32,
  object: 32,
  block: 32,
  place: 8,
};

function styleClause(blockSize: number): string {
  const logical = MODEL_OUTPUT_PX / blockSize;
  return (
    'Render as crisp pixel art with a small, limited color palette and ' +
    'hard-edged pixels — no anti-aliasing, gradients, or soft shading. ' +
    `Draw on a strict ${logical}x${logical} pixel grid: every logical ` +
    `pixel is a uniform ${blockSize}x${blockSize} block, perfectly ` +
    'aligned to the image edges.'
  );
}

const SPRITE_PROMPT_CLAUSE =
  'Use a plain solid background of one single flat color that contrasts strongly with the subject and appears nowhere on the subject, extending to all edges. Do not include any scenery, ground, sky, or other background elements — only the subject on that flat background.';

const NO_WRITING_CLAUSE =
  'No writing anywhere in the image: no letters, words, numbers, signs or logos.';

const BACKGROUND_PROMPT_CLAUSE =
  'The place is deserted: scenery only, with nobody in it, no people, characters, creatures or figures of any kind. The scene itself fills the entire image, reaching all four edges. Do not frame the picture: no border and no margin, and nothing along the edges that is not part of the scene.';

const BLOCK_PROMPT_CLAUSE =
  'This is one square of solid ground in a side-view platform game: the terrain a character stands on and walks across. Show the material as the surface of that ground, with a flat level top edge and a texture that continues across the square, not as a single object or item sitting inside the square. Compose the artwork to completely fill one large centered square region, edge to edge, so that copies placed side by side connect seamlessly. Leave a clear margin around all four sides of that square in one plain solid flat color that contrasts strongly with the artwork and appears nowhere in it, extending to the image edges. No background scene — just the artwork on that flat color.';

/** The prompt one picture was drawn from: an object, a block or a place. */
export function picturePrompt(prompt: string, kind: BuildKind): string {
  const sentence = /[.!?]$/.test(prompt) ? prompt : `${prompt}.`;
  const clause =
    kind === 'block'
      ? BLOCK_PROMPT_CLAUSE
      : kind === 'place'
        ? BACKGROUND_PROMPT_CLAUSE
        : SPRITE_PROMPT_CLAUSE;
  return `${sentence} ${styleClause(PIXEL_BLOCK[kind])} ${clause} ${NO_WRITING_CLAUSE}`;
}

const STANCE: Record<BodyPlan, string> = {
  upright:
    'Arms hanging relaxed at the sides, hands open and empty. Feet near ' +
    'the bottom of the image, nothing cut off.',
  quadruped:
    'A real animal on all four legs, the whole body in side profile with ' +
    'the head toward the right. Not a person and not person-shaped: it ' +
    'does not stand upright and has no arms or hands. Paws near the ' +
    'bottom of the image, nothing cut off.',
  bird:
    'A real bird standing on its two legs with its wings held at its ' +
    'sides, seen from the side with the beak toward the right. No arms or ' +
    'hands. Feet near the bottom of the image, nothing cut off.',
};

const ONLY_THIS_CHARACTER =
  'Only this one character, alone: no other creatures, people, pets, objects or companions, and nothing added that is not part of the character itself.';

function keyClause(key: KeyColor): string {
  return `Use a plain, solid, flat background of exactly one color, ${key.name} (${key.hex}), filling the image to every edge — no gradient, no scenery, no ground, and no shadow under the character. Only the character on that flat ${key.name}. The character itself must contain no ${key.name} or anything close to it anywhere — not on clothes, hat, hair, skin or accessories; choose other colors for those.`;
}

/** A frame drawn from the first picture: its name and what changed. */
export interface PosedFrame {
  label: 'idling' | 'walking' | 'jumping' | 'landing';
  pose: string;
}

const IDLE_FRAME: PosedFrame = {
  label: 'idling',
  pose:
    'a second idle frame: the very same standing pose with only a subtle ' +
    'change — a small breath, the head or shoulders shifted a touch. The ' +
    'feet do not move',
};

const POSED_FRAMES: Record<BodyPlan, PosedFrame[]> = {
  upright: [
    IDLE_FRAME,
    {
      label: 'walking',
      pose:
        'halfway through a walking stride, seen from the side — mainly the ' +
        'legs moving, one leg forward and one back, the arms swinging ' +
        'slightly',
    },
    {
      label: 'jumping',
      pose:
        'the rising frame of a jump: knees bent and tucked, body springing ' +
        'upward',
    },
    {
      label: 'landing',
      pose:
        'the falling frame of a jump: body upright in the air, legs loose ' +
        'beneath it, coming down',
    },
  ],
  quadruped: [
    IDLE_FRAME,
    {
      label: 'walking',
      pose:
        'halfway through a walking stride on all four legs, seen from the ' +
        'side — the front and back legs in motion, one of each pair forward ' +
        'and one back, the body still on four legs',
    },
    {
      label: 'jumping',
      pose:
        'the rising frame of a leap on four legs: hind legs pushing off, ' +
        'front legs reaching forward, body springing upward',
    },
    {
      label: 'landing',
      pose:
        'the falling frame of a leap: body level in the air on four legs, ' +
        'legs reaching down toward the ground, coming down',
    },
  ],
  bird: [
    IDLE_FRAME,
    {
      label: 'walking',
      pose:
        'halfway through a waddling step, seen from the side — one foot ' +
        'forward and one back, the wings held at its sides',
    },
    {
      label: 'jumping',
      pose:
        'the rising frame of a hop: legs tucked, wings lifted a little, ' +
        'body springing upward',
    },
    {
      label: 'landing',
      pose:
        'the falling frame of a hop: body upright in the air, legs ' +
        'reaching down, wings out a little, coming down',
    },
  ],
};

/** The frames a character of this body plan was drawn in, after the first. */
export const posedFrames = (bodyPlan: BodyPlan = 'upright'): PosedFrame[] =>
  POSED_FRAMES[bodyPlan];

/** The prompt a character's first picture was drawn from. */
export function characterPrompt(
  prompt: string,
  bodyPlan: BodyPlan = 'upright',
): string {
  return (
    `${prompt}. Show the whole character standing, facing right: its face ` +
    `and body point toward the right side of the image. ${STANCE[bodyPlan]} ` +
    `${ONLY_THIS_CHARACTER} ${styleClause(PIXEL_BLOCK.character)} ${keyClause(
      chooseKeyColor(prompt),
    )} ` +
    NO_WRITING_CLAUSE
  );
}

/** Stands in for the pose in the words every other frame shares. */
export const POSE_MARK = '[pose]';

/** The prompt each later frame was sent with its pose, as an edit of the first. */
export function posePrompt(prompt: string, pose: string = POSE_MARK): string {
  return (
    `The provided image shows this character: ${prompt}. Redraw the same ` +
    `character as ${pose}. Keep everything else exactly as in the ` +
    'provided image: the same design, colors, proportions, outfit and art ' +
    'style, facing right, and the character at exactly the same size and ' +
    'position in the frame. ' +
    `${ONLY_THIS_CHARACTER} ${keyClause(chooseKeyColor(prompt))} ${styleClause(
      PIXEL_BLOCK.character,
    )} ` +
    NO_WRITING_CLAUSE
  );
}

/** The words the model got for a picture, for showing back. */
export interface SentPrompts {
  /** For one picture, or a character's first. */
  picture: string;
  /** For a character: the words every later frame shared, and each pose. */
  poses?: {common: string; frames: PosedFrame[]};
}

/** What the model was sent for `prompt`, as `kind`. */
export function sentPromptsFor(
  prompt: string,
  kind: BuildKind,
  bodyPlan?: BodyPlan,
): SentPrompts {
  if (kind !== 'character') {
    return {picture: picturePrompt(prompt, kind)};
  }
  return {
    picture: characterPrompt(prompt, bodyPlan),
    poses: {common: posePrompt(prompt), frames: posedFrames(bodyPlan)},
  };
}
