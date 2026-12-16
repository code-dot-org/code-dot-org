// The stock library's contract.
//
// These effects are shipped, not authored by a learner, so a broken one is a
// broken *product* — it would be imported and would not run. And because they
// exist to be read as much as to be run, "carries an explanation" is part of
// the contract, not a nicety: an effect with no notes teaches nothing, and a
// learner meeting their first shader has only these to learn from.

import {describe, expect, it} from 'vitest';

import {compileEffect} from '../../compiler';
import {effectDocumentSchema} from '../../model/schema';
import {STOCK_EFFECTS, STOCK_GROUPS, stockEffect} from '../index';

describe('every stock effect', () => {
  it.each(STOCK_EFFECTS.map(effect => [effect.id, effect] as const))(
    '%s compiles to a shader',
    (_id, effect) => {
      // The one that matters: a stock effect that will not compile is one a
      // learner imports and cannot run, with an error they did not cause.
      const compiled = compileEffect(effect.document);

      expect(compiled.fragmentSource).toContain('void main');
      expect(compiled.fragmentSource).toContain('gl_FragColor');
    },
  );

  it.each(
    STOCK_EFFECTS.filter(effect => effect.document.calmer).map(
      effect => [effect.id, effect] as const,
    ),
  )('%s has a calmer form that compiles', (_id, effect) => {
    expect(compileEffect(effect.document.calmer!).fragmentSource).toContain(
      'gl_FragColor',
    );
  });

  it.each(STOCK_EFFECTS.map(effect => [effect.id, effect] as const))(
    '%s is a valid document on disk',
    (_id, effect) => {
      // It will be written into a project as a `.effect` file and parsed back.
      expect(() => effectDocumentSchema.parse(effect.document)).not.toThrow();
    },
  );

  it.each(STOCK_EFFECTS.map(effect => [effect.id, effect] as const))(
    '%s introduces itself',
    (_id, effect) => {
      // Name and description are what an import dialog lists; an effect with
      // neither is an unlabelled row.
      expect(effect.document.name.trim()).not.toBe('');
      expect(effect.document.description?.trim()).toBeTruthy();
    },
  );

  it.each(STOCK_EFFECTS.map(effect => [effect.id, effect] as const))(
    '%s explains the graph as a whole',
    (_id, effect) => {
      const comments = effect.document.nodes.filter(
        node => node.type === 'comment' && node.note?.trim(),
      );
      expect(comments).not.toHaveLength(0);
    },
  );

  it.each(STOCK_EFFECTS.map(effect => [effect.id, effect] as const))(
    '%s explains every step',
    (_id, effect) => {
      // A note on each working node. The compiler carries these into the
      // generated GLSL, so this is also what makes the shader readable.
      const unexplained = effect.document.nodes
        .filter(node => node.type !== 'comment' && !node.note?.trim())
        .map(node => node.id);
      expect(unexplained).toEqual([]);
    },
  );

  it.each(STOCK_EFFECTS.map(effect => [effect.id, effect] as const))(
    '%s describes each knob it offers',
    (_id, effect) => {
      const undescribed = effect.document.parameters
        .filter(parameter => !parameter.description?.trim())
        .map(parameter => parameter.id);
      expect(undescribed).toEqual([]);
    },
  );

  it.each(STOCK_EFFECTS.map(effect => [effect.id, effect] as const))(
    '%s actually reads every knob it offers',
    (_id, effect) => {
      // A declared-but-unread parameter is a dial that does nothing — worse
      // than no dial, because the learner turns it and concludes the effect is
      // broken. `compileEffect` reports which ones the graph reaches.
      const unused = compileEffect(effect.document)
        .parameters.filter(parameter => !parameter.used)
        .map(parameter => parameter.label);
      expect(unused).toEqual([]);
    },
  );
});

describe('the library as a whole', () => {
  it('has unique file stems, ignoring case', () => {
    // Compared LOWERCASED, and that is the point rather than tidiness. Each
    // stem becomes `effects/<id>.effect`, and macOS and Windows treat file
    // names case-insensitively — so `Ripple` and `ripple` are two distinct
    // strings that are one file for half the people who would open this
    // project. Comparing them exactly would let that through.
    const ids = STOCK_EFFECTS.map(effect => effect.id.toLowerCase());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has unique names, so a picker never shows two of the same', () => {
    const names = STOCK_EFFECTS.map(effect => effect.document.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('uses file-safe stems, since each becomes effects/<id>.effect', () => {
    // Letters and digits, starting with a letter — camelCase included, which
    // is how the stock sprites and backdrops beside this already read
    // (`coinSpin.png`, `sunAndRainbow.png`, through the same `${id}.png`).
    // This used to bar capitals as "file-safe", which they are not: camelCase
    // is a perfectly good file name, and the rule made effects stricter than
    // the two libraries next to them for no reason anybody wrote down.
    //
    // What lowercase-only really bought was immunity to case-insensitive
    // filesystems, and that hazard is now caught by name in the test above
    // rather than by a proxy that also forbade a legal spelling.
    for (const {id} of STOCK_EFFECTS) {
      expect(id).toMatch(/^[a-zA-Z][a-zA-Z0-9-]*$/);
    }
  });

  it('keeps its teaching order', () => {
    // The order is the order an import dialog lists them, and the order they
    // teach in: each introduces one idea the next one assumes.
    //
    //   Color
    //   tint      sample a color, multiply it
    //   invert    1 minus a color is its opposite; put the alpha back
    //   brightnessContrast  spread a color from the middle gray, then shift it
    //   fade      take a color apart; alpha is not like the other three
    //   silhouette     keep only the alpha, and fill it with one color
    //   grayscale measure brightness; Mix applies an effect PARTLY
    //   sepia     brightness turned into a color through a ramp
    //   gradientMap    the same ramp, its colors knobs
    //   hueShift  a color turned round the gray line by cosine and sine
    //   posterize Floor rounds a color into a few flat steps
    //   Over time
    //   pulse     the clock, and turning it into a back-and-forth
    //   flash     the effect's own clock, remapped into a one-shot fade
    //   rainbow   a spot's place read as a number; a hue that wraps
    //   shine     a repeat with a rest in it: Fract, stretched past the edges
    //   filmGrain Floor makes the clock tick in frames; Random each frame
    //   Moving the picture
    //   pixelate  change WHERE you read, not what you do with it
    //   shake     move where you read by a random step each tick
    //   ripple    all of the above at once
    //   wave      Ripple turned on its side, each part of a wave a knob
    //   radialRipple   the same wave, driven by distance from a point
    //   swirl     To Polar: turn each spot by more the nearer the middle
    //   bulge     From Polar: push each spot outward from the middle
    //   kaleidoscope   Modulo folds every angle into one mirrored slice
    //   Patterns
    //   scanlines Fract makes a pattern repeat, Step cuts it into stripes
    //   vignette       distance, softened by Smooth Step, as a "how much"
    //   spotlight      the same, in pixels, at a center a block moves
    //   irisWipe       a progress number: Effect Time over the seconds, mixed
    //   halftone       cells: each square of a grid draws its own dot
    //   clouds         noise: a node that MAKES a picture, and octaves
    //   dissolve       a threshold: Step against noise as a mask
    //   fire           time moves WHERE you read; a coordinate as a mask; a ramp
    //   pictureFill    a picture knob, read by a Sample whose Edge repeats it
    //   Weather and water
    //   heatHaze       noise moves where the picture is read, and rises
    //   underwater     two waves crossed, Sine and Cosine; a tint by an alpha
    //   rain           a sliding grid of one-pixel cells, Random per cell
    //   snow           the same grid with a shape per cell, three Randoms
    //   Edges and blur
    //   blur           many readings averaged into one
    //   outline        blur a shape and take the shape away: the ring is left
    //   glow           layers: a blurred colored copy under the sharp picture
    //   dropShadow     the same layers, the copy moved and laid under
    //   chromaticAberration  red, green and blue each read from somewhere else
    //   frozen         Edge Detect: where the brightness changes sharply
    //
    // Pinned rather than derived, because the obvious proxy is wrong: by node
    // count Grayscale (8) would follow Pulse (6), yet split-and-recombine is a
    // gentler idea than the clock, and Pixelate is only four nodes while asking
    // more of the reader than either. Complexity here is conceptual, and no
    // count measures it — so reordering the library is a deliberate act that
    // updates this list.
    expect(
      STOCK_GROUPS.map(group => [
        group.name,
        group.effects.map(effect => effect.id),
      ]),
    ).toEqual([
      [
        'Color',
        [
          'tint',
          'invert',
          'brightnessContrast',
          'fade',
          'silhouette',
          'grayscale',
          'sepia',
          'gradientMap',
          'hueShift',
          'posterize',
        ],
      ],
      ['Over time', ['pulse', 'flash', 'rainbow', 'shine', 'filmGrain']],
      [
        'Moving the picture',
        [
          'pixelate',
          'shake',
          'ripple',
          'wave',
          'radialRipple',
          'swirl',
          'bulge',
          'kaleidoscope',
        ],
      ],
      [
        'Patterns',
        [
          'scanlines',
          'vignette',
          'spotlight',
          'irisWipe',
          'halftone',
          'clouds',
          'dissolve',
          'fire',
          'pictureFill',
        ],
      ],
      ['Weather and water', ['heatHaze', 'underwater', 'rain', 'snow']],
      [
        'Edges and blur',
        [
          'blur',
          'outline',
          'glow',
          'dropShadow',
          'chromaticAberration',
          'frozen',
        ],
      ],
      // Each a loop above with its clock changed to count once through.
      ['Once', ['pop', 'sparkle', 'jolt', 'vanish', 'appear']],
      // Iris Wipe with its ends set, for the screen between scenes.
      [
        'Between scenes',
        [
          'irisClose',
          'irisOpen',
          'diamondClose',
          'diamondOpen',
          'fadeOut',
          'fadeIn',
          'wipeOut',
          'wipeIn',
        ],
      ],
    ]);
  });

  it('finds an effect by its stem', () => {
    expect(stockEffect('ripple')?.document.name).toBe('Ripple');
    expect(stockEffect('nope')).toBeUndefined();
  });
});
