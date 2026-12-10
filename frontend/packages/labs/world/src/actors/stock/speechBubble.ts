// "Speech Bubble" — the words an actor is saying, over its head.
//
// IT HAS NO CODE, as a Health Bar has none: the actor that speaks fills it,
// in that actor's own code (`enhance/saysThings`, specs/ACTOR_SUBJECT_PLAN.md).
//
// ITS SPEAKER'S CHILD, AND LEVEL. A child turns with its parent; `Shows
// Speech` turns it back each frame and keeps it over the head (`rules/speech`).
//
// LIGHT WITH DARK WORDS, the reverse of the Speech Box. A box is a sheet over
// the scene that a line is read from; a bubble belongs to somebody in it.
//
// THE TRIANGLE IS THE TAIL, pointing at the speaker: a bubble with nothing
// pointing at anybody reads as a caption. It is drawn inside the box, so the
// panel is the box less the tail's height. Where along the box it is, and
// whether it is under the panel or on top, the Speech rule says each frame,
// as it keeps the bubble in view.

import {actorDocument} from '../actorDocument';

import {boxValue, labelHalf, labelSizeOf} from './label';
import {RADIUS} from './look';
import {
  corner,
  drawing,
  drawParagraph,
  fill,
  labelValue,
  me,
  noOutline,
  outline,
  rectangle,
  swatch,
  textOf,
  triangle,
  useStyle,
} from './workspace';

/** As wide as a bubble grows: about eighteen letters to a line. */
export const BUBBLE_WIDTH = 120;
/** How wide one letter is taken to be, at the text size below. */
export const BUBBLE_LETTER = 6;
/** As narrow as a bubble gets: its corners and its tail. */
export const BUBBLE_NARROWEST = 36;
const HEIGHT = 32;
/** How tall the tail under the panel is, and how wide where it joins. */
export const BUBBLE_TAIL = 8;
const TAIL_WIDTH = 12;
/** Room either side of the words. */
export const BUBBLE_MARGIN = 6;

const PAPER = '#ffffff';
const INK = '#1c1c28';

const width = () => labelSizeOf('Width');
const height = () => labelSizeOf('Height');

const math = (op: string, a: object, b: object) => ({
  block: {type: 'math_arithmetic', fields: {OP: op}, inputs: {A: a, B: b}},
});
/** `draw line from x ⟨⟩ y ⟨⟩ to x ⟨⟩ y ⟨⟩`, each end an expression. */
const line = (x1: object, y1: object, x2: object, y2: object) => ({
  type: 'world_draw_line',
  inputs: {X1: x1, Y1: y1, X2: x2, Y2: y2},
});
const literal = (value: number) => ({
  shadow: {type: 'math_number', fields: {NUM: value}},
});
const minus = (of: object, by: number) => math('MINUS', of, literal(by));
const plus = (of: object, by: number) => math('ADD', of, literal(by));

/** What the Speech rule says of this bubble's tail (`rules/speech`). */
const tail = (name: 'TailAt' | 'TailSide') => ({
  block: {type: `world_get_Speech_${name}Property`, inputs: {ACTOR: me()}},
});
/** Across the box, where the tail points. */
const tailX = () => math('ADD', labelHalf(width()), tail('TailAt'));
/**
 * A height that is `under` with the tail under the panel and `over` with it
 * on top: `under + side × (over − under)`, the side being 0 or 1.
 */
const sided = (under: object, over: number) =>
  math(
    'ADD',
    under,
    math('MULTIPLY', tail('TailSide'), math('MINUS', literal(over), under)),
  );
/** Where the panel starts: the top, or under a tail on top. */
const panelY = () => math('MULTIPLY', tail('TailSide'), literal(BUBBLE_TAIL));

export const speechBubbleActor = actorDocument({
  name: 'Speech Bubble',
  actsLike: 'actors/label',
  icon: 'speech',
  traits: ['Speech#ShowsSpeechTrait'],
  values: [
    boxValue('Width', BUBBLE_WIDTH),
    boxValue('Height', HEIGHT),
    labelValue('TextProperty', {type: 'string', value: 'Hello!'}),
    labelValue('TextSizeProperty', {type: 'number', value: 10}),
    labelValue('TextColorProperty', {type: 'color', value: INK}),
  ],
  drawing: drawing({
    width: width(),
    height: height(),
    commands: [
      fill(swatch(PAPER)),
      outline(swatch(INK), 1),
      corner(RADIUS),
      rectangle(0, panelY(), width(), minus(height(), BUBBLE_TAIL)),
      // The tail: a point toward the speaker, from whichever edge faces it.
      // Filled with no outline, over the panel's edge, so the two are one
      // shape; then its two sloping sides are drawn from that edge. An
      // outlined triangle's corners stood proud of the edge.
      noOutline(),
      triangle(
        minus(tailX(), TAIL_WIDTH / 2),
        sided(minus(height(), BUBBLE_TAIL + 1), BUBBLE_TAIL + 1),
        plus(tailX(), TAIL_WIDTH / 2),
        sided(minus(height(), BUBBLE_TAIL + 1), BUBBLE_TAIL + 1),
        tailX(),
        sided(minus(height(), 1), 1),
      ),
      outline(swatch(INK), 1),
      line(
        minus(tailX(), TAIL_WIDTH / 2),
        sided(minus(height(), BUBBLE_TAIL), BUBBLE_TAIL),
        tailX(),
        sided(minus(height(), 1), 1),
      ),
      line(
        plus(tailX(), TAIL_WIDTH / 2),
        sided(minus(height(), BUBBLE_TAIL), BUBBLE_TAIL),
        tailX(),
        sided(minus(height(), 1), 1),
      ),
      noOutline(),
      fill(swatch(INK)),
      useStyle('caption'),
      fill(textOf('TextColorProperty')),
      drawParagraph(
        labelHalf(width()),
        math('ADD', panelY(), labelHalf(minus(height(), BUBBLE_TAIL))),
        minus(width(), BUBBLE_MARGIN * 2),
      ),
    ],
  }),
});
