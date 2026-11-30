import {
  BubbleView,
  capHeight,
  GAP,
  layoutSpeechBubbles,
  MARGIN,
  MAX_TEXT_LENGTH,
  RADIUS,
  Speaker,
  TAIL_HEIGHT,
  TAIL_LEAD,
  wrapText,
} from '@cdo/apps/p5lab/spritelab/lab2/speechBubble';

// Half the size per character, like a plain sans-serif.
const measure = (text: string, size: number) => text.length * size * 0.5;

// A speaker one grid square tall, its top center at (x, top).
const at = (x: number, top: number) => ({x, top, bottom: top + 40});

const alone = (text: string, speaker: Speaker, view?: BubbleView) =>
  layoutSpeechBubbles(measure, [{text, speaker}], view)[0];

describe('wrapText', () => {
  it('breaks at spaces, and inside a word too wide to fit', () => {
    expect(wrapText(measure, 'We did it!', 20, 240)).toEqual(['We did it!']);
    expect(wrapText(measure, 'one two three four five six', 20, 100)).toEqual([
      'one two',
      'three four',
      'five six',
    ]);
    expect(wrapText(measure, 'abcdefghijklmnop', 20, 60)).toEqual([
      'abcdef',
      'ghijkl',
      'mnop',
    ]);
    expect(wrapText(measure, '', 20, 100)).toEqual(['']);
  });

  it('keeps a joined emoji whole when it breaks inside a word', () => {
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    expect(wrapText(measure, `ab${family}cd`, 20, 30)).toEqual([
      'ab',
      family,
      'cd',
    ]);
  });
});

describe('layoutSpeechBubbles, one bubble', () => {
  it('sits centered above a sprite, the tail straight-edged on its left and leading right', () => {
    const b = alone('We did it!', at(200, 300));
    expect(b.textSize).toBe(20);
    expect(b.lines).toEqual(['We did it!']);
    expect(b.x + b.width / 2).toBe(200);
    expect(b.y + b.height + TAIL_HEIGHT).toBe(300);
    expect(b.tail.tipX).toBe(200 + TAIL_LEAD);
    expect(b.tail.tipY).toBe(300);
    expect(b.tail.baseLeft).toBe(b.tail.tipX);
    expect(b.tail.baseRight).toBeGreaterThan(b.tail.tipX);
  });

  it('keeps inside the view by a margin, the tail sliding to the sprite', () => {
    const left = alone('We did it!', at(5, 300));
    expect(left.x).toBe(MARGIN);
    // The tip stops at the end of the bottom edge's straight part.
    expect(left.tail.tipX).toBe(left.x + RADIUS);
    // The speaker far to the left: the tail's left edge stands straight.
    expect(left.tail.baseLeft).toBeCloseTo(left.tail.tipX);
    const right = alone('We did it!', at(395, 300));
    expect(right.x + right.width).toBe(400 - MARGIN);
    expect(right.tail.tipX).toBe(right.x + right.width - RADIUS);
    expect(right.tail.baseRight).toBeCloseTo(right.tail.tipX);
    // A speaker under the straight part keeps the tip just right of itself.
    expect(alone('We did it!', at(20, 300)).tail.tipX).toBe(20 + TAIL_LEAD);
  });

  it('keeps inside the part of the world the camera shows', () => {
    const view = {x: 200, y: 200, width: 200, height: 200};
    const b = alone('We did it!', at(215, 300), view);
    expect(b.x).toBe(view.x + MARGIN);
    const low = alone('Hi', at(300, 900), view);
    expect(low.y + low.height).toBe(view.y + view.height - MARGIN);
    // The tail stops just past the bubble rather than following a sprite
    // that has fallen out of view.
    expect(low.tail.tipY).toBe(low.y + low.height + 1);
  });

  it('lays the box out in whole pixels', () => {
    const b = alone('Odd', at(200.4, 300.6));
    [b.x, b.y, b.width, b.height, b.tail.tipX, b.tail.tipY].forEach(n =>
      expect(Number.isInteger(n)).toBe(true)
    );
    expect(b.paddingY).toBe(10);
  });

  it('mirrors the tail once the bubble is pushed left of the speaker', () => {
    const b = alone('A fairly long line of talk', at(330, 300));
    expect(b.x + b.width).toBe(400 - MARGIN);
    expect(b.tail.tipX).toBe(330 - TAIL_LEAD);
    expect(b.tail.baseRight).toBe(b.tail.tipX);
    expect(b.tail.baseLeft).toBeLessThan(b.tail.tipX);
  });

  it('goes under a speaker that has no room above it, with the tail on the top edge of the bubble', () => {
    const b = alone('Hi', at(200, 10));
    expect(b.below).toBe(true);
    expect(b.y).toBe(10 + 40 + TAIL_HEIGHT);
    expect(b.tail.tipY).toBe(10 + 40);
    expect(alone('Hi', at(200, 300)).below).toBe(false);
    // With the camera zoomed in, the room above a speaker is measured from
    // the top of the view.
    const view = {x: 200, y: 200, width: 200, height: 200};
    const zoomed = alone('Hi', at(300, 205), view);
    expect(zoomed.below).toBe(true);
    expect(zoomed.y).toBe(205 + 40 + TAIL_HEIGHT);
  });

  it('stays above a speaker when the room below it is no bigger than the room above', () => {
    const tall = {x: 200, top: 30, bottom: 380};
    const b = alone('Hi', tall);
    expect(b.below).toBe(false);
    expect(b.y).toBe(MARGIN);
    // The speaker overlaps the bubble, so the tail's tip is one pixel under
    // the bubble.
    expect(b.tail.tipY).toBe(b.y + b.height + 1);
  });

  it('steps the text down in size as it wraps to more lines, and cuts it off', () => {
    const short = alone('Twelve words of text', at(200, 300));
    expect(short.textSize).toBe(20);
    const medium = alone(
      'A longer sentence that needs more than two lines to say at twenty',
      at(200, 300)
    );
    expect(medium.textSize).toBe(16);
    expect(medium.lines.length).toBeLessThanOrEqual(4);
    const long = alone('word '.repeat(60), at(200, 300));
    expect(long.textSize).toBe(13);
    expect(long.lines.join(' ').length).toBeLessThanOrEqual(MAX_TEXT_LENGTH);
    expect(long.lines[long.lines.length - 1].endsWith('...')).toBe(true);
  });
});

describe('layoutSpeechBubbles, several bubbles', () => {
  const apart = (
    a: {x: number; y: number; width: number; height: number},
    b: {x: number; y: number; width: number; height: number}
  ) =>
    a.x + a.width + GAP <= b.x ||
    b.x + b.width + GAP <= a.x ||
    a.y + a.height + GAP <= b.y ||
    b.y + b.height + GAP <= a.y;

  it('leaves bubbles that are far apart where each would be on its own', () => {
    const [a, b] = layoutSpeechBubbles(measure, [
      {text: 'Hi', speaker: at(80, 300)},
      {text: 'Hi', speaker: at(320, 300)},
    ]);
    expect(a).toEqual(alone('Hi', at(80, 300)));
    expect(b).toEqual(alone('Hi', at(320, 300)));
  });

  it('slides two neighbors apart by the same amount, each tail still at its speaker', () => {
    const [a, b] = layoutSpeechBubbles(measure, [
      {text: 'We did it!', speaker: at(180, 300)},
      {text: 'What next?', speaker: at(220, 300)},
    ]);
    expect(apart(a, b)).toBe(true);
    expect(a.y).toBe(b.y);
    expect(a.x + a.width + GAP).toBe(b.x);
    expect(180 - (a.x + a.width / 2)).toBe(b.x + b.width / 2 - 220);
    // The left bubble's tail takes the mirror shape.
    expect(a.tail.tipX).toBe(180 - TAIL_LEAD);
    expect(a.tail.baseRight).toBe(a.tail.tipX);
    expect(b.tail.tipX).toBe(220 + TAIL_LEAD);
    expect(b.tail.baseLeft).toBe(b.tail.tipX);
  });

  it('moves only the other bubble when one is already against the edge of the view', () => {
    const [a, b] = layoutSpeechBubbles(measure, [
      {text: 'We did it!', speaker: at(30, 300)},
      {text: 'What next?', speaker: at(150, 300)},
    ]);
    expect(a.x).toBe(MARGIN);
    expect(apart(a, b)).toBe(true);
    expect(a.y).toBe(b.y);
  });

  it('stacks the second bubble above the first when sliding cannot separate them', () => {
    const [a, b] = layoutSpeechBubbles(measure, [
      {text: 'We did it!', speaker: at(200, 300)},
      {text: 'What next?', speaker: at(204, 300)},
    ]);
    expect(apart(a, b)).toBe(true);
    expect(a.y + a.height + TAIL_HEIGHT).toBe(300);
    expect(b.y + b.height + GAP).toBe(a.y);
    // The upper bubble's tail still ends at its speaker, to the right of the
    // lower bubble.
    expect(b.tail.tipY).toBe(300);
    expect(b.tail.tipX).toBeGreaterThanOrEqual(a.x + a.width);
  });

  it('stacks downward under speakers at the top of the view', () => {
    const [a, b] = layoutSpeechBubbles(measure, [
      {text: 'We did it!', speaker: at(200, 10)},
      {text: 'What next?', speaker: at(204, 10)},
    ]);
    expect(a.below && b.below).toBe(true);
    expect(a.y).toBe(10 + 40 + TAIL_HEIGHT);
    expect(b.y).toBe(a.y + a.height + GAP);
    expect(b.tail.tipY).toBe(10 + 40);
  });

  it('puts a bubble under its speaker when a stack has no room to grow', () => {
    const [a, b] = layoutSpeechBubbles(measure, [
      {text: 'We did it!', speaker: at(200, 80)},
      {text: 'What next?', speaker: at(204, 80)},
    ]);
    expect(apart(a, b)).toBe(true);
    expect(a.below).toBe(false);
    expect(b.below).toBe(true);
    expect(b.y).toBe(80 + 40 + TAIL_HEIGHT);
    expect(b.tail.tipY).toBe(80 + 40);
  });

  it('leaves a bubble wider than the view at the view edge when another touches it', () => {
    const view = {x: 100, y: 100, width: 134, height: 134};
    const wide = {text: 'A fairly long line of talk', speaker: at(160, 200)};
    const [a] = layoutSpeechBubbles(
      measure,
      [wide, {text: 'Hi', speaker: at(120, 200)}],
      view
    );
    expect(a.width).toBeGreaterThan(view.width);
    expect(a.x).toBe(view.x + MARGIN);
    expect(a.x).toBe(alone(wide.text, wide.speaker, view).x);
  });

  it('keeps apart the bubbles of three speakers side by side', () => {
    const layouts = layoutSpeechBubbles(measure, [
      {text: 'One', speaker: at(160, 300)},
      {text: 'Two', speaker: at(200, 300)},
      {text: 'Three', speaker: at(240, 300)},
    ]);
    layouts.forEach((a, i) =>
      layouts.slice(i + 1).forEach(b => expect(apart(a, b)).toBe(true))
    );
  });
});

describe('capHeight', () => {
  it('measures a capital from the canvas, once per font and size', () => {
    const measureText = jest.fn(() => ({actualBoundingBoxAscent: 14.2}));
    const p5 = {drawingContext: {measureText}};
    expect(capHeight(p5, 'Geist', 20)).toBe(14.2);
    expect(capHeight(p5, 'Geist', 20)).toBe(14.2);
    expect(measureText).toHaveBeenCalledTimes(1);
  });

  it('falls back to a share of the size where the canvas has no metric', () => {
    const p5 = {drawingContext: {measureText: () => ({})}};
    expect(capHeight(p5, 'Nothing', 20)).toBe(14);
    expect(capHeight({}, 'Nothing', 10)).toBe(7);
  });
});
