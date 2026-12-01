import {
  BubbleView,
  capHeight,
  FLIP_SLACK,
  GAP,
  GLIDE_MIN_STEP,
  HOLD_SLACK,
  layoutSpeechBubbles,
  MARGIN,
  MAX_TEXT_LENGTH,
  newBubbleMotion,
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

describe('layoutSpeechBubbles with motion', () => {
  const pair = (top: number) => [
    {text: 'We did it!', speaker: at(200, 300), key: 'a'},
    {text: 'What next?', speaker: at(200, top), key: 'b'},
  ];

  it('puts a bubble straight in its place on the first frame it shows', () => {
    const motion = newBubbleMotion();
    expect(layoutSpeechBubbles(measure, pair(251), undefined, motion)).toEqual(
      layoutSpeechBubbles(measure, pair(251))
    );
  });

  it('glides to a place that changes suddenly, and arrives', () => {
    const motion = newBubbleMotion();
    const start = layoutSpeechBubbles(measure, pair(251), undefined, motion);
    // One pixel lower, the two bubbles are too close and slide far apart.
    const target = layoutSpeechBubbles(measure, pair(252));
    expect(start[0].x - target[0].x).toBeGreaterThan(40);
    const frames = Array.from(
      {length: 12},
      () => layoutSpeechBubbles(measure, pair(252), undefined, motion)[0].x
    );
    expect(frames[0]).toBeLessThan(start[0].x);
    expect(frames[0]).toBeGreaterThan(target[0].x);
    frames.slice(1).forEach((x, i) => expect(x).toBeLessThanOrEqual(frames[i]));
    expect(frames[11]).toBe(target[0].x);
    expect(layoutSpeechBubbles(measure, pair(252), undefined, motion)).toEqual(
      target
    );
  });

  it('follows exactly a place that moves a few pixels per frame', () => {
    const motion = newBubbleMotion();
    const side = (gap: number) => [
      {text: 'We did it!', speaker: at(200 - gap / 2, 300), key: 'a'},
      {text: 'What next?', speaker: at(200 + gap / 2, 300), key: 'b'},
    ];
    for (let gap = 160; gap >= 40; gap -= 2 * (GLIDE_MIN_STEP - 1)) {
      expect(
        layoutSpeechBubbles(measure, side(gap), undefined, motion)
      ).toEqual(layoutSpeechBubbles(measure, side(gap)));
    }
  });

  it('keeps a bubble under its speaker until it fits above with room to spare', () => {
    const motion = newBubbleMotion();
    const hi = (top: number) =>
      layoutSpeechBubbles(
        measure,
        [{text: 'Hi', speaker: at(200, top), key: 'a'}],
        undefined,
        motion
      )[0];
    const height = alone('Hi', at(200, 300)).height;
    // The smallest speaker top at which the bubble still fits above.
    const line = MARGIN + height + TAIL_HEIGHT;
    expect(hi(line).below).toBe(false);
    expect(hi(line - 1).below).toBe(true);
    expect(hi(line).below).toBe(true);
    expect(hi(line + FLIP_SLACK - 1).below).toBe(true);
    expect(hi(line + FLIP_SLACK).below).toBe(false);
    // Changing sides is not a glide.
    expect(hi(line - 1)).toEqual(alone('Hi', at(200, line - 1)));
  });

  it('glides up into a stack', () => {
    const motion = newBubbleMotion();
    const side = [
      {text: 'We did it!', speaker: at(180, 300), key: 'a'},
      {text: 'What next?', speaker: at(224, 300), key: 'b'},
    ];
    const onTop = [
      {text: 'We did it!', speaker: at(200, 300), key: 'a'},
      {text: 'What next?', speaker: at(204, 300), key: 'b'},
    ];
    const [, start] = layoutSpeechBubbles(measure, side, undefined, motion);
    const [, target] = layoutSpeechBubbles(measure, onTop);
    expect(start.y - target.y).toBeGreaterThan(40);
    const frames = Array.from(
      {length: 12},
      () => layoutSpeechBubbles(measure, onTop, undefined, motion)[1].y
    );
    expect(frames[0]).toBeLessThan(start.y);
    expect(frames[0]).toBeGreaterThan(target.y);
    expect(frames[11]).toBe(target.y);
  });

  it('places bubbles in a zoomed view as it does without motion', () => {
    const motion = newBubbleMotion();
    const view = {x: 200, y: 200, width: 200, height: 200};
    const bubbles = [
      {text: 'Hi', speaker: at(300, 205), key: 'a'},
      {text: 'We did it!', speaker: at(215, 300), key: 'b'},
    ];
    const still = layoutSpeechBubbles(measure, bubbles, view);
    expect(layoutSpeechBubbles(measure, bubbles, view, motion)).toEqual(still);
    expect(layoutSpeechBubbles(measure, bubbles, view, motion)).toEqual(still);
  });

  it('does not glide a bubble that has no key', () => {
    const motion = newBubbleMotion();
    const keyless = (top: number) =>
      pair(top).map(({text, speaker}) => ({text, speaker}));
    layoutSpeechBubbles(measure, keyless(251), undefined, motion);
    expect(
      layoutSpeechBubbles(measure, keyless(252), undefined, motion)
    ).toEqual(layoutSpeechBubbles(measure, keyless(252)));
  });

  it("keeps a tall speaker's bubble under it until there is clearly more room above", () => {
    const motion = newBubbleMotion();
    const tall = (top: number) =>
      layoutSpeechBubbles(
        measure,
        [{text: 'Hi', speaker: {x: 200, top, bottom: top + 340}, key: 'a'}],
        undefined,
        motion
      )[0];
    // Room above and below is equal at top 30.
    expect(tall(30).below).toBe(false);
    expect(tall(29).below).toBe(true);
    expect(tall(30).below).toBe(true);
    expect(tall(30 + FLIP_SLACK / 2 - 1).below).toBe(true);
    expect(tall(30 + FLIP_SLACK / 2).below).toBe(false);
  });

  it('keeps two bubbles slid apart while a speaker moves a pixel back and forth where they only just clear each other', () => {
    const motion = newBubbleMotion();
    const frame = (top: number) =>
      layoutSpeechBubbles(measure, pair(top), undefined, motion);
    // At 251 the bubbles just clear each other; at 252 they are too close.
    expect(layoutSpeechBubbles(measure, pair(251))[0].x).not.toBe(
      layoutSpeechBubbles(measure, pair(252))[0].x
    );
    frame(252);
    const slid = layoutSpeechBubbles(measure, pair(252)).map(b => b.x);
    for (let i = 0; i < 6; i++) {
      expect(frame(251).map(b => b.x)).toEqual(slid);
      expect(frame(252).map(b => b.x)).toEqual(slid);
    }
  });

  it('moves two slid-apart bubbles back over their speakers once they clear each other with room to spare', () => {
    const motion = newBubbleMotion();
    const frame = (top: number) =>
      layoutSpeechBubbles(measure, pair(top), undefined, motion);
    frame(252);
    const slid = layoutSpeechBubbles(measure, pair(252)).map(b => b.x);
    // At 251 - HOLD_SLACK the bubbles clear each other by HOLD_SLACK more
    // than at 251. One pixel short of that, they stay slid apart.
    expect(frame(251 - HOLD_SLACK + 1).map(b => b.x)).toEqual(slid);
    let layout = frame(251 - HOLD_SLACK);
    for (let i = 0; i < 12; i++) {
      layout = frame(251 - HOLD_SLACK);
    }
    expect(layout).toEqual(
      layoutSpeechBubbles(measure, pair(251 - HOLD_SLACK))
    );
  });

  it('keeps two bubbles stacked until sliding clears them with room to spare', () => {
    const motion = newBubbleMotion();
    const sideBySide = (apart: number) => [
      {text: 'We did it!', speaker: at(200, 300), key: 'a'},
      {text: 'What next?', speaker: at(200 + apart, 300), key: 'b'},
    ];
    const frame = (apart: number) =>
      layoutSpeechBubbles(measure, sideBySide(apart), undefined, motion);
    const stacked = ([a, b]: {y: number}[]) => b.y < a.y;
    // Without `motion`, the bubbles stack when the speakers are less than
    // 14 apart.
    expect(stacked(layoutSpeechBubbles(measure, sideBySide(13)))).toBe(true);
    expect(stacked(layoutSpeechBubbles(measure, sideBySide(14)))).toBe(false);
    expect(stacked(frame(13))).toBe(true);
    for (let i = 0; i < 4; i++) {
      expect(stacked(frame(15))).toBe(true);
      expect(stacked(frame(13))).toBe(true);
    }
    expect(stacked(frame(14 + HOLD_SLACK - 1))).toBe(true);
    let layout = frame(14 + HOLD_SLACK);
    for (let i = 0; i < 12; i++) {
      layout = frame(14 + HOLD_SLACK);
    }
    expect(stacked(layout)).toBe(false);
    expect(layout).toEqual(
      layoutSpeechBubbles(measure, sideBySide(14 + HOLD_SLACK))
    );
  });

  describe('with three bubbles', () => {
    const say = (text: string, x: number, top: number, key: string) => ({
      text,
      speaker: at(x, top),
      key,
    });
    const strictlyApart = (
      a: {x: number; y: number; width: number; height: number},
      b: {x: number; y: number; width: number; height: number}
    ) =>
      a.x + a.width <= b.x ||
      b.x + b.width <= a.x ||
      a.y + a.height <= b.y ||
      b.y + b.height <= a.y;

    it('does not rearrange every frame when one speaker moves a pixel back and forth', () => {
      const motion = newBubbleMotion();
      const frame = (top: number) =>
        layoutSpeechBubbles(
          measure,
          [
            say('This is a longer thing to say out loud', 176, top, 'a'),
            say('Hello there friend', 82, 234, 'b'),
            say('Hi', 96, 211, 'c'),
          ],
          undefined,
          motion
        );
      for (let i = 0; i < 12; i++) {
        frame(154 + (i % 2));
      }
      const xs = Array.from({length: 8}, (_, i) => frame(154 + (i % 2))[0].x);
      xs.slice(1).forEach((x, i) =>
        expect(Math.abs(x - xs[i])).toBeLessThanOrEqual(1)
      );
    });

    it('settles on one arrangement while the speakers stand still', () => {
      const motion = newBubbleMotion();
      const frame = () =>
        layoutSpeechBubbles(
          measure,
          [
            say('This is a longer thing to say out loud', 135, 197, 'a'),
            say('Hi', 60, 136, 'b'),
            say(
              'one two three four five six seven eight nine ten eleven twelve',
              34,
              99,
              'c'
            ),
          ],
          undefined,
          motion
        );
      for (let i = 0; i < 12; i++) {
        frame();
      }
      const settled = frame();
      for (let i = 0; i < 6; i++) {
        expect(frame()).toEqual(settled);
      }
    });

    it('does not hold bubbles slid apart where that covers another bubble', () => {
      const motion = newBubbleMotion();
      const frame = (top: number) =>
        layoutSpeechBubbles(
          measure,
          [
            say('ok', 209, top, 'a'),
            say('What next?', 187, 118, 'b'),
            say(
              'one two three four five six seven eight nine ten eleven twelve',
              417,
              172,
              'c'
            ),
          ],
          undefined,
          motion
        );
      frame(94);
      let layout = frame(86);
      for (let i = 0; i < 12; i++) {
        layout = frame(86);
      }
      layout.forEach((a, i) =>
        layout.slice(i + 1).forEach(b => expect(strictlyApart(a, b)).toBe(true))
      );
    });

    it('does not hold a stack that would cover a third bubble', () => {
      const motion = newBubbleMotion();
      const frame = (x: number) =>
        layoutSpeechBubbles(
          measure,
          [
            say('Hi', 196, 178, 'a'),
            say('We did it!', x, 189, 'b'),
            say(
              'one two three four five six seven eight nine ten eleven twelve',
              77,
              121,
              'c'
            ),
          ],
          undefined,
          motion
        );
      // The first two speakers start close enough to stack, then part a
      // little: inside the range where a stack is held.
      for (let i = 0; i < 12; i++) {
        frame(205);
      }
      let layout = frame(213);
      for (let i = 0; i < 12; i++) {
        layout = frame(213);
      }
      layout.forEach((a, i) =>
        layout.slice(i + 1).forEach(b => expect(strictlyApart(a, b)).toBe(true))
      );
    });
  });

  it('forgets a bubble that stops showing', () => {
    const motion = newBubbleMotion();
    layoutSpeechBubbles(measure, pair(251), undefined, motion);
    const onlyA = [pair(251)[0]];
    layoutSpeechBubbles(measure, onlyA, undefined, motion);
    expect(
      layoutSpeechBubbles(measure, pair(252), undefined, motion)[1]
    ).toEqual(layoutSpeechBubbles(measure, pair(252))[1]);
  });

  it('keeps a gliding bubble inside the view', () => {
    const motion = newBubbleMotion();
    const near = (x: number) => [
      {text: 'We did it!', speaker: at(x, 300), key: 'a'},
    ];
    layoutSpeechBubbles(measure, near(200), undefined, motion);
    const [b] = layoutSpeechBubbles(measure, near(390), undefined, motion);
    expect(b.x + b.width).toBeLessThanOrEqual(400 - MARGIN);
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
