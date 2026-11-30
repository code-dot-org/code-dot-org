// The say and think bubbles for a sprite, drawn for this lab in place of
// the shared library's: the page's font, one ink for the border and the
// text, room around the text, the bubble kept inside the view, the tail
// drawn as one path with the bubble, and bubbles on screen at the same
// time kept from overlapping.

import {ellipsify} from '@cdo/apps/utils';

import {APP_HEIGHT, APP_WIDTH} from '../../constants';

// p5's own text rendering, the parts the drawing uses.
interface BubbleCanvas {
  push(): void;
  pop(): void;
  textFont(font: string): void;
  textSize(size: number): void;
  textAlign(horizontal: string, vertical: string): void;
  BASELINE: string;
  textWidth(text: string): number;
  /** The canvas context p5 draws on; its text metrics give the height of
      a capital, which p5 itself does not report. */
  drawingContext?: {
    measureText(text: string): {actualBoundingBoxAscent?: number};
  };
  fill(color: string): void;
  noStroke(): void;
  stroke(color: string): void;
  strokeWeight(weight: number): void;
  strokeJoin(join: string): void;
  text(text: string, x: number, y: number): void;
  rect(x: number, y: number, w: number, h: number, radius: number): void;
  ellipse(x: number, y: number, d: number): void;
  beginShape(): void;
  vertex(x: number, y: number): void;
  bezierVertex(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number
  ): void;
  endShape(mode: string): void;
  CENTER: string;
  TOP: string;
  ROUND: string;
  CLOSE: string;
}

/** The text's width at a size, in canvas pixels. */
export type MeasureText = (text: string, size: number) => number;

/** The part of the world on screen, in world coordinates. */
export interface BubbleView {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The text's lines, size and the box they need; the same for every
    bubble that says the same thing. */
export interface TextLayout {
  lines: string[];
  textSize: number;
  lineHeight: number;
  paddingY: number;
  width: number;
  height: number;
}

/** The sprite a bubble belongs to: `x` is its horizontal center, `top`
    and `bottom` are its edges, all in world coordinates. */
export interface Speaker {
  x: number;
  top: number;
  bottom: number;
}

export interface BubbleLayout extends TextLayout {
  /** The bubble's box. */
  x: number;
  y: number;
  /** True when the bubble is under its speaker, with the tail on the
      bubble's top edge. */
  below: boolean;
  /** The say tail: its base along the edge that faces the speaker, and
      its tip. */
  tail: {baseLeft: number; baseRight: number; tipX: number; tipY: number};
}

export const MAX_TEXT_LENGTH = 150;
// Text sizes tried in turn; the first whose lines fit its count wins, and
// the smallest takes whatever is left.
const TEXT_SIZES: [size: number, maxLines: number][] = [
  [20, 2],
  [16, 4],
  [13, Infinity],
];
const LINE_HEIGHT = 1.25;
// Each line is centered on its capitals, so a line with no descenders sits
// as low in its box as one with. The capitals' height is measured from the
// font (see capHeight); this share of the text size stands in where the
// canvas cannot measure it, and is about right for the page font.
const CAP_HEIGHT_FALLBACK = 0.7;
// The text's room inside the bubble, as shares of the text size.
const PADDING_X = 0.7;
const PADDING_Y = 0.5;
// The widest the text runs before wrapping.
const MAX_TEXT_WIDTH = 240;
const MIN_WIDTH = 56;
export const RADIUS = 10;
export const STROKE = 2;
// The bubble keeps this far in from the view's edges, so its border is
// never cut off.
export const MARGIN = 4;
// The room kept between two bubbles.
export const GAP = 4;
// A bubble under its speaker goes back above only once it fits there with
// this much room to spare, so a speaker moving a pixel up and down at the
// height where the bubble only just fits does not flip its bubble on every
// frame.
export const FLIP_SLACK = 8;
// Two bubbles that were slid apart or stacked on the last frame stay that
// way until they would clear each other by this much more than GAP, so
// speakers moving a pixel back and forth at the distance where their
// bubbles only just clear each other do not rearrange their bubbles on
// every frame.
export const HOLD_SLACK = 8;
// A bubble glides to a new place instead of jumping: each frame it covers
// this share of the distance left, and at least this many pixels. A place
// that moves less than that per frame is followed exactly.
const GLIDE_SHARE = 0.3;
export const GLIDE_MIN_STEP = 4;
export const TAIL_HEIGHT = 12;
const TAIL_BASE = 14;
// The tail's tip stands this far from the speaker's center, on the side the
// tail leans away from.
export const TAIL_LEAD = 5;
export const INK = '#222222';
const FILL = '#ffffff';
// The page's main font, used when the CSS variable cannot be read.
const FONT_FALLBACK = "'Geist', 'Noto Sans', sans-serif";
const WORLD_VIEW: BubbleView = {
  x: 0,
  y: 0,
  width: APP_WIDTH,
  height: APP_HEIGHT,
};
// Text layouts by text, so a bubble is wrapped and measured once, not on
// every frame it shows.
const TEXT_LAYOUTS = new Map<string, TextLayout>();
const TEXT_LAYOUTS_KEPT = 64;

// Reading the variable forces a style recalculation, so it is read once it
// is there.
let pageFontRead: string | null = null;

// Capital heights by font and size, measured once each.
const CAP_HEIGHTS = new Map<string, number>();

/** The height of a capital letter in the font and size p5 is set to, in
    canvas pixels: measured from the canvas, which p5 keeps at the font and
    size last set, or a share of the size where the canvas gives no such
    metric. */
export function capHeight(
  p5: Pick<BubbleCanvas, 'drawingContext'>,
  font: string,
  size: number
): number {
  const key = `${size}px ${font}`;
  const kept = CAP_HEIGHTS.get(key);
  if (kept !== undefined) {
    return kept;
  }
  const measured = p5.drawingContext?.measureText('H').actualBoundingBoxAscent;
  const height = measured || size * CAP_HEIGHT_FALLBACK;
  CAP_HEIGHTS.set(key, height);
  return height;
}

/** The page's main font family, for the canvas. */
export function pageFont(): string {
  if (pageFontRead) {
    return pageFontRead;
  }
  if (typeof getComputedStyle !== 'function' || !document.body) {
    return FONT_FALLBACK;
  }
  const family = getComputedStyle(document.body)
    .getPropertyValue('--font-family-main')
    .trim();
  if (family) {
    pageFontRead = family;
  }
  return family || FONT_FALLBACK;
}

// What a too-wide word breaks between: whole glyph clusters where the
// browser can tell them apart, so a joined emoji or an accented letter is
// not cut in two; code points elsewhere.
function graphemes(word: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return [...new Intl.Segmenter().segment(word)].map(part => part.segment);
  }
  return [...word];
}

/** Breaks text into lines no wider than `maxWidth`, at spaces where it
    can, and inside a word that is itself too wide. */
export function wrapText(
  measure: MeasureText,
  text: string,
  size: number,
  maxWidth: number
): string[] {
  const fits = (s: string) => measure(s, size) <= maxWidth;
  const lines: string[] = [];
  let line = '';
  const place = (word: string) => {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      return;
    }
    if (line) {
      lines.push(line);
      line = '';
    }
    if (fits(word)) {
      line = word;
      return;
    }
    // Too wide alone: as many characters as fit, then the rest.
    let piece = '';
    for (const char of graphemes(word)) {
      if (piece && !fits(piece + char)) {
        lines.push(piece);
        piece = '';
      }
      piece += char;
    }
    line = piece;
  };
  text.split(/\s+/).filter(Boolean).forEach(place);
  if (line || lines.length === 0) {
    lines.push(line);
  }
  return lines;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

// The first size whose line count fits; the last size takes any count.
function fitText(
  measure: MeasureText,
  text: string
): {textSize: number; lines: string[]} {
  for (const [size, maxLines] of TEXT_SIZES.slice(0, -1)) {
    const lines = wrapText(measure, text, size, MAX_TEXT_WIDTH);
    if (lines.length <= maxLines) {
      return {textSize: size, lines};
    }
  }
  const [size] = TEXT_SIZES[TEXT_SIZES.length - 1];
  return {textSize: size, lines: wrapText(measure, text, size, MAX_TEXT_WIDTH)};
}

/** The lines `text` wraps to and the box around them. */
export function layoutBubbleText(
  measure: MeasureText,
  text: string
): TextLayout {
  const kept = TEXT_LAYOUTS.get(text);
  if (kept) {
    return kept;
  }
  const {textSize, lines} = fitText(measure, ellipsify(text, MAX_TEXT_LENGTH));
  const lineHeight = Math.round(textSize * LINE_HEIGHT);
  const paddingX = Math.round(textSize * PADDING_X);
  const paddingY = Math.round(textSize * PADDING_Y);
  const textWidth = Math.max(...lines.map(line => measure(line, textSize)));
  const layout = {
    lines,
    textSize,
    lineHeight,
    paddingY,
    width: Math.max(MIN_WIDTH, Math.ceil(textWidth) + 2 * paddingX),
    height: lines.length * lineHeight + 2 * paddingY,
  };
  if (TEXT_LAYOUTS.size >= TEXT_LAYOUTS_KEPT) {
    TEXT_LAYOUTS.delete(TEXT_LAYOUTS.keys().next().value as string);
  }
  TEXT_LAYOUTS.set(text, layout);
  return layout;
}

// A bubble's box while bubbles are being kept apart. `minX` and `maxX` are
// as far as it may slide with its tail still reaching the speaker.
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  below: boolean;
  speaker: Speaker;
  minX: number;
  maxX: number;
}

// Where a bubble goes before other bubbles are considered: above the
// speaker and centered on it as far as the view allows. It goes under the
// speaker instead when it does not fit above and the speaker has more
// room below it than above it. A bubble that was under its speaker on the
// last frame stays there until it fits above with FLIP_SLACK to spare.
function homeBox(
  text: TextLayout,
  speaker: Speaker,
  view: BubbleView,
  wasBelow = false
): Box {
  const {width, height} = text;
  const leftmost = view.x + MARGIN;
  const rightmost = view.x + view.width - MARGIN - width;
  const x = clamp(speaker.x - width / 2, leftmost, rightmost);
  const highest = view.y + MARGIN;
  const lowest = view.y + view.height - MARGIN - height;
  const above = speaker.top - TAIL_HEIGHT - height;
  const slack = wasBelow ? FLIP_SLACK : 0;
  const below =
    above < highest + slack &&
    view.y + view.height - speaker.bottom + slack > speaker.top - view.y;
  const y = clamp(
    below ? speaker.bottom + TAIL_HEIGHT : above,
    highest,
    lowest
  );
  return {
    x,
    y,
    width,
    height,
    below,
    speaker,
    // Each limit is where the tail's tip is at one end of the straight part
    // of the bubble's edge (the right end when the bubble slides left, the
    // left end when it slides right), or the view's edge when that is
    // nearer. A bubble too wide for the view cannot slide either way.
    minX: Math.min(
      x,
      Math.max(leftmost, speaker.x - TAIL_LEAD + RADIUS - width)
    ),
    maxX: Math.max(x, Math.min(rightmost, speaker.x + TAIL_LEAD - RADIUS)),
  };
}

const tooClose = (a: Box, b: Box, gap = GAP) =>
  a.x < b.x + b.width + gap &&
  b.x < a.x + a.width + gap &&
  a.y < b.y + b.height + gap &&
  b.y < a.y + a.height + gap;

// A set of pairs of speakers. Each speaker is named by the `key` of its
// bubble, and a pair is found whichever of the two is given first.
class Pairs {
  private readonly others = new Map<unknown, Set<unknown>>();

  add(a: unknown, b: unknown): void {
    if (a === undefined || b === undefined) {
      return;
    }
    [
      [a, b],
      [b, a],
    ].forEach(([one, other]) => {
      const set = this.others.get(one) ?? new Set();
      set.add(other);
      this.others.set(one, set);
    });
  }

  has(a: unknown, b: unknown): boolean {
    return !!this.others.get(a)?.has(b);
  }
}

// The pairs whose bubbles were slid apart, and those stacked, on a frame.
interface Arrangement {
  slid: Pairs;
  stacked: Pairs;
}

const newArrangement = (): Arrangement => ({
  slid: new Pairs(),
  stacked: new Pairs(),
});

// Slides two bubbles apart sideways: the one whose speaker is further left
// moves left, the other moves right. Each moves half the distance, or
// more when the other cannot move its half, and neither passes its `minX`
// or `maxX`. Returns whether either moved.
function slideApart(first: Box, second: Box, gap: number): boolean {
  const [left, right] =
    first.speaker.x <= second.speaker.x ? [first, second] : [second, first];
  const need = left.x + left.width + gap - right.x;
  if (need <= 0) {
    return false;
  }
  const leftRoom = left.x - left.minX;
  const rightRoom = right.maxX - right.x;
  const rightMove = Math.min(rightRoom, Math.max(need / 2, need - leftRoom));
  const leftMove = Math.min(leftRoom, need - rightMove);
  left.x -= leftMove;
  right.x += rightMove;
  return leftMove > 0 || rightMove > 0;
}

// Sliding two bubbles apart can move one of them too close to a third
// bubble, so every pair is checked again, up to this many times.
const SLIDE_PASSES = 4;

// Moves apart the boxes that are too close. They slide sideways first,
// because that does not move a bubble further above or below its
// speaker. A pair still too close after that is stacked: one of the two
// moves up or down, away from its speaker, until it clears the other.
// With `last`, a pair slid apart or stacked on the last frame stays that
// way until its bubbles would clear each other by HOLD_SLACK more than GAP.
function arrange(
  boxes: Box[],
  keys: readonly unknown[],
  view: BubbleView,
  last?: Arrangement
): Arrangement {
  const now = newArrangement();
  const keyOf = new Map(boxes.map((box, i) => [box, keys[i]]));
  const slack = (pairs: Pairs | undefined, a: Box, b: Box) =>
    pairs?.has(keyOf.get(a), keyOf.get(b)) ? HOLD_SLACK : 0;
  for (let pass = 0; pass < SLIDE_PASSES; pass++) {
    let moved = false;
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach(b => {
        // A pair that was slid and still had to be stacked stays stacked
        // until sliding alone leaves HOLD_SLACK more than GAP between the
        // two, so sliding aims for that much.
        const slidSlack = slack(last?.slid, a, b);
        const stackedSlack = slidSlack && slack(last?.stacked, a, b);
        if (tooClose(a, b, GAP + slidSlack)) {
          now.slid.add(keyOf.get(a), keyOf.get(b));
          moved = slideApart(a, b, GAP + stackedSlack) || moved;
        }
      })
    );
    if (!moved) {
      break;
    }
  }
  const highest = view.y + MARGIN;
  // Bubbles are placed one at a time, and a placed bubble does not move
  // again. Those above their speakers go first, lowest first, so each
  // stack builds upward; then those under their speakers, highest first,
  // so each stack builds downward.
  const order = [...boxes].sort(
    (a, b) =>
      Number(a.below) - Number(b.below) || (a.below ? a.y - b.y : b.y - a.y)
  );
  // Where `box` goes among the placed boxes, and which of them it had to
  // clear.
  const stack = (box: Box, placed: Box[]) => {
    const lowest = view.y + view.height - MARGIN - box.height;
    const moved = {...box};
    const against: Box[] = [];
    // The placed bubbles this one has already moved clear of. Each is
    // checked only once, because a pair kept stacked by HOLD_SLACK still
    // counts as too close when it is GAP apart.
    const cleared = new Set<Box>();
    for (let tries = 0; tries < placed.length; tries++) {
      const other = placed.find(
        fixed =>
          !cleared.has(fixed) &&
          tooClose(moved, fixed, GAP + slack(last?.stacked, box, fixed))
      );
      if (!other) {
        break;
      }
      against.push(other);
      cleared.add(other);
      // A bubble only moves further from its speaker, never back toward a
      // bubble it has cleared.
      const y = moved.below
        ? Math.max(moved.y, other.y + other.height + GAP)
        : Math.min(moved.y, other.y - GAP - moved.height);
      if (y >= highest && y <= lowest) {
        moved.y = y;
        continue;
      }
      // The next place in the stack is outside the view. The bubble goes to
      // the other side of its speaker if it is inside the view there and not
      // too close to a placed bubble. Otherwise it stays where it is, too
      // close to one.
      const flipped = {
        ...moved,
        below: !moved.below,
        y: moved.below
          ? moved.speaker.top - TAIL_HEIGHT - moved.height
          : moved.speaker.bottom + TAIL_HEIGHT,
      };
      if (
        flipped.y >= highest &&
        flipped.y <= lowest &&
        !placed.some(fixed => tooClose(flipped, fixed))
      ) {
        moved.y = flipped.y;
        moved.below = flipped.below;
      }
      break;
    }
    return {moved, against};
  };
  const placed: Box[] = [];
  order.forEach(box => {
    const {moved, against} = stack(box, placed);
    box.y = moved.y;
    box.below = moved.below;
    against.forEach(other => now.stacked.add(keyOf.get(box), keyOf.get(other)));
    placed.push(box);
  });
  return now;
}

// Moves apart the boxes that are too close (see arrange). With `last`, the
// pairs slid apart or stacked on the last frame are held that way, unless
// that leaves any two bubbles too close: then the boxes are arranged from
// where they started with nothing held.
function keepApart(
  boxes: Box[],
  keys: readonly unknown[],
  view: BubbleView,
  last?: Arrangement
): Arrangement {
  if (last) {
    const held = boxes.map(box => ({...box}));
    const arrangement = arrange(held, keys, view, last);
    const clear = held.every((a, i) =>
      held.slice(i + 1).every(b => !tooClose(a, b))
    );
    if (clear) {
      held.forEach((box, i) => Object.assign(boxes[i], box));
      return arrangement;
    }
  }
  return arrange(boxes, keys, view);
}

// The tail from a box in its final place to its speaker. The base is on
// the straight part of the bubble's edge, between the rounded corners.
// The tip is at the speaker, or as near to it as the ends of that
// straight part allow.
function tailFor(
  box: Box,
  speaker: Speaker,
  view: BubbleView
): BubbleLayout['tail'] {
  const {x, y, width, height, below} = box;
  // One side of the tail is vertical and the other slants. The left side is
  // the vertical one, with the base to the right of the tip, unless the
  // bubble's center is left of the speaker: then the tail is mirrored. The
  // half pixel of slack keeps floating-point error from mirroring the tail
  // of a bubble that is centered on its speaker.
  const mirrored = x + width / 2 < speaker.x - 0.5;
  const left = Math.round(x);
  const top = Math.round(y);
  const runLeft = left + RADIUS;
  const runRight = left + width - RADIUS;
  const tipX = Math.round(
    clamp(speaker.x + (mirrored ? -TAIL_LEAD : TAIL_LEAD), runLeft, runRight)
  );
  let baseLeft = mirrored ? tipX - TAIL_BASE : tipX;
  let baseRight = mirrored ? tipX : tipX + TAIL_BASE;
  if (baseLeft < runLeft) {
    baseRight += runLeft - baseLeft;
    baseLeft = runLeft;
  } else if (baseRight > runRight) {
    baseLeft -= baseRight - runRight;
    baseRight = runRight;
  }
  const bottom = top + height;
  // The tip is at the speaker's edge. When the speaker overlaps the bubble
  // the tip stays one pixel outside the bubble, and when the speaker is
  // outside the view the tip stops MARGIN inside the view's edge.
  const tipY = Math.round(
    below
      ? clamp(speaker.bottom, Math.min(top - 1, view.y + MARGIN), top - 1)
      : clamp(
          speaker.top,
          bottom + 1,
          Math.max(bottom + 1, view.y + view.height - MARGIN)
        )
  );
  return {baseLeft, baseRight, tipX, tipY};
}

// Where a bubble is, measured from its speaker: `dx` from the speaker's
// center to the bubble's, and `dy` from the speaker's edge to the bubble
// edge that faces it.
interface Place {
  below: boolean;
  dx: number;
  dy: number;
}

/** What is kept about the bubbles between frames: where each speaker's
    bubble was, so bubbles can glide, and which pairs were slid apart or
    stacked, so they stay that way (see HOLD_SLACK). `key` on a bubble names
    its speaker. */
export interface BubbleMotion {
  places: Map<unknown, Place>;
  arrangement: Arrangement;
}

export const newBubbleMotion = (): BubbleMotion => ({
  places: new Map(),
  arrangement: newArrangement(),
});

const placeOf = (box: Box): Place => ({
  below: box.below,
  dx: box.x + box.width / 2 - box.speaker.x,
  dy: box.below
    ? box.y - box.speaker.bottom
    : box.y + box.height - box.speaker.top,
});

const stepToward = (from: number, to: number) => {
  const left = to - from;
  const step = Math.max(GLIDE_MIN_STEP, Math.abs(left) * GLIDE_SHARE);
  return Math.abs(left) <= step ? to : from + Math.sign(left) * step;
};

// Moves each box from where its bubble was on the last frame toward where
// it belongs, and records where it got to. A bubble that was not showing
// on the last frame, or has changed sides of its speaker, goes straight to
// its place.
function glide(
  boxes: Box[],
  keys: readonly unknown[],
  view: BubbleView,
  motion: BubbleMotion
): void {
  const places = new Map<unknown, Place>();
  boxes.forEach((box, i) => {
    if (keys[i] === undefined) {
      return;
    }
    const target = placeOf(box);
    const last = motion.places.get(keys[i]);
    const place =
      last && last.below === target.below
        ? {
            below: target.below,
            dx: stepToward(last.dx, target.dx),
            dy: stepToward(last.dy, target.dy),
          }
        : target;
    places.set(keys[i], place);
    const {speaker, width, height} = box;
    // The speaker may have moved since the last frame, so a bubble partway
    // to its place can fall outside the view.
    box.x = clamp(
      speaker.x + place.dx - width / 2,
      view.x + MARGIN,
      view.x + view.width - MARGIN - width
    );
    box.y = clamp(
      place.below ? speaker.bottom + place.dy : speaker.top + place.dy - height,
      view.y + MARGIN,
      view.y + view.height - MARGIN - height
    );
  });
  motion.places = places;
}

/**
 * Where the bubbles shown together go. Each sits above its speaker and
 * centered on it as far as the view allows, or under a speaker with no
 * room above. Bubbles that would touch slide apart sideways, and stack
 * where sliding is not enough. Whole pixels, so the stroke is crisp.
 * When the same `motion` is passed on every frame, a bubble whose place
 * changes suddenly glides there over the following frames, and two bubbles
 * slid apart or stacked stay that way until they would clear each other by
 * HOLD_SLACK more than GAP.
 */
export function layoutSpeechBubbles(
  measure: MeasureText,
  bubbles: readonly {text: string; speaker: Speaker; key?: unknown}[],
  view: BubbleView = WORLD_VIEW,
  motion?: BubbleMotion
): BubbleLayout[] {
  const texts = bubbles.map(({text}) => layoutBubbleText(measure, text));
  const keys = bubbles.map(({key}) => key);
  const boxes = bubbles.map(({speaker}, i) =>
    homeBox(texts[i], speaker, view, motion?.places.get(keys[i])?.below)
  );
  const arrangement =
    boxes.length > 1
      ? keepApart(boxes, keys, view, motion?.arrangement)
      : newArrangement();
  if (motion) {
    motion.arrangement = arrangement;
    glide(boxes, keys, view, motion);
  }
  return boxes.map((box, i) => ({
    ...texts[i],
    x: Math.round(box.x),
    y: Math.round(box.y),
    below: box.below,
    tail: tailFor(box, bubbles[i].speaker, view),
  }));
}

// A quarter circle as a cubic curve.
const KAPPA = 0.5523;

// The bubble and its tail as one closed path, so the stroke runs unbroken
// where the tail meets the edge.
function sayPath(p5: BubbleCanvas, layout: BubbleLayout): void {
  const {x, y, width, height, tail, below} = layout;
  const r = RADIUS;
  const k = r * KAPPA;
  const right = x + width;
  const bottom = y + height;
  p5.beginShape();
  p5.vertex(x + r, y);
  if (below) {
    p5.vertex(tail.baseLeft, y);
    p5.vertex(tail.tipX, tail.tipY);
    p5.vertex(tail.baseRight, y);
  }
  p5.vertex(right - r, y);
  p5.bezierVertex(right - r + k, y, right, y + r - k, right, y + r);
  p5.vertex(right, bottom - r);
  p5.bezierVertex(
    right,
    bottom - r + k,
    right - r + k,
    bottom,
    right - r,
    bottom
  );
  if (!below) {
    p5.vertex(tail.baseRight, bottom);
    p5.vertex(tail.tipX, tail.tipY);
    p5.vertex(tail.baseLeft, bottom);
  }
  p5.vertex(x + r, bottom);
  p5.bezierVertex(x + r - k, bottom, x, bottom - r + k, x, bottom - r);
  p5.vertex(x, y + r);
  p5.bezierVertex(x, y + r - k, x + r - k, y, x + r, y);
  p5.endShape(p5.CLOSE);
}

// A thought bubble: a rounder box and two circles trailing to the sprite.
function thinkShapes(p5: BubbleCanvas, layout: BubbleLayout): void {
  const {x, y, width, height, tail, below} = layout;
  p5.rect(x, y, width, height, RADIUS * 2);
  const centerX = x + width / 2;
  const nearX = (tail.tipX + centerX) / 2;
  const farX = (tail.tipX + nearX) / 2;
  const edge = below ? y : y + height;
  const toward = below ? -1 : 1;
  const reach = Math.max(1, Math.abs(tail.tipY - edge));
  const size = Math.min(TAIL_HEIGHT, reach);
  // The circle nearer the bubble stays at least its radius from the
  // bubble's edge, so it does not overlap the box.
  p5.ellipse(nearX, edge + toward * Math.max(reach * 0.35, size / 2), size);
  p5.ellipse(farX, edge + toward * reach * 0.85, size / 2);
}

export interface SpokenBubble {
  text: unknown;
  speaker: Speaker;
  /** The same value on every frame for the same speaker. */
  key?: unknown;
  /** 'think' trails circles instead of a tail. */
  bubbleType?: string;
}

/** Draws the bubbles shown together, kept inside `view` and apart from
    each other. */
export function drawSpeechBubbles(
  p5: BubbleCanvas,
  bubbles: readonly SpokenBubble[],
  view?: BubbleView,
  motion?: BubbleMotion
): BubbleLayout[] {
  const font = pageFont();
  p5.push();
  p5.textFont(font);
  const measure: MeasureText = (s, size) => {
    p5.textSize(size);
    return p5.textWidth(s);
  };
  const layouts = layoutSpeechBubbles(
    measure,
    bubbles.map(({text, speaker, key}) => ({
      text:
        typeof text === 'string'
          ? text
          : typeof text === 'number'
          ? String(text)
          : '',
      speaker,
      key,
    })),
    view,
    motion
  );
  const tailLength = ({y, height, below, tail}: BubbleLayout) =>
    below ? y - tail.tipY : tail.tipY - (y + height);
  // Drawn longest tail first, so that the long tail of a stacked bubble is
  // covered by any bubble between it and its speaker.
  const order = layouts
    .map((layout, i) => ({layout, type: bubbles[i].bubbleType}))
    .sort((a, b) => tailLength(b.layout) - tailLength(a.layout));
  p5.strokeJoin(p5.ROUND);
  order.forEach(({layout, type}) => {
    p5.stroke(INK);
    p5.strokeWeight(STROKE);
    p5.fill(FILL);
    if (type === 'think') {
      thinkShapes(p5, layout);
    } else {
      sayPath(p5, layout);
    }
    p5.noStroke();
    p5.fill(INK);
    p5.textSize(layout.textSize);
    p5.textAlign(p5.CENTER, p5.BASELINE);
    // Each line's capitals centered in its own line box.
    const baseline =
      (layout.lineHeight + capHeight(p5, font, layout.textSize)) / 2;
    layout.lines.forEach((line, i) =>
      p5.text(
        line,
        layout.x + layout.width / 2,
        layout.y + layout.paddingY + baseline + i * layout.lineHeight
      )
    );
  });
  p5.pop();
  return layouts;
}
