// The stock effect library: `.effect` documents the lab ships, ready to be
// copied into a project.
//
// Effect-domain DATA, not a layer. It imports `model` and nothing else, so the
// lab's default project (src/constants.ts) and the import dialog can
// both read it without reaching into the editor or the compiler.
//
// Every one of these is written to be READ, not just run. A learner meeting
// their first shader opens one of these and has to be able to follow it, so
// each carries:
//
//   - a `description`, the one line an import dialog shows beside its name;
//   - a Comment node explaining what the effect is for and the idea behind it;
//   - a `note` on every working node saying what that step does and why.
//
// Those notes are not decoration. The compiler carries them into the generated
// GLSL as line comments above each node's own statements, so the shader a
// learner eventually reads is annotated in the same words as the graph.
//
// They are shelved by what they do (`STOCK_GROUPS`), and the shelves and what
// is on each are ordered by how much they ask of the reader. They build on each
// other deliberately: Tint introduces sampling and multiplying a color; Fade
// introduces taking a color apart; Grayscale introduces mixing; Pulse
// introduces the clock; Pixelate introduces changing *where* the picture is
// read; Ripple uses all of it at once; Radial Ripple turns Ripple a quarter
// turn, driving the same wave from distance-to-a-point rather than one axis;
// Clouds adds a node that GENERATES a picture instead of reading one, and shows
// what octaves are; Fire moves WHERE the noise is read, masks by a coordinate,
// and turns a number into a color through a ramp; Spotlight counts in pixels
// rather than UV, at a center a block can move; Halftone gives each square of a
// grid a shape of its own; Heat Haze moves where the picture is read by
// noise; Rain and Snow give each cell of a sliding grid a Random of its own.
// Anything added here should
// say where it belongs in that progression.

import type {EffectDocument} from '../model/types';

import {blurEffect} from './blur';
import {brightnessContrastEffect} from './brightnessContrast';
import {bulgeEffect} from './bulge';
import {chromaticAberrationEffect} from './chromaticAberration';
import {cloudsEffect} from './clouds';
import {dissolveEffect} from './dissolve';
import {dropShadowEffect} from './dropShadow';
import {fadeEffect} from './fade';
import {filmGrainEffect} from './filmGrain';
import {fireEffect} from './fire';
import {flashEffect} from './flash';
import {frozenEffect} from './frozen';
import {glowEffect} from './glow';
import {gradientMapEffect} from './gradientMap';
import {grayscaleEffect} from './grayscale';
import {halftoneEffect} from './halftone';
import {heatHazeEffect} from './heatHaze';
import {hueShiftEffect} from './hueShift';
import {invertEffect} from './invert';
import {irisWipeEffect} from './irisWipe';
import {kaleidoscopeEffect} from './kaleidoscope';
import {
  appearEffect,
  joltEffect,
  popEffect,
  sparkleEffect,
  vanishEffect,
} from './oneShots';
import {outlineEffect} from './outline';
import {pictureFillEffect} from './pictureFill';
import {pixelateEffect} from './pixelate';
import {posterizeEffect} from './posterize';
import {pulseEffect} from './pulse';
import {radialRippleEffect} from './radialRipple';
import {rainEffect} from './rain';
import {rainbowEffect} from './rainbow';
import {rippleEffect} from './ripple';
import {scanlinesEffect} from './scanlines';
import {sepiaEffect} from './sepia';
import {shakeEffect} from './shake';
import {shineEffect} from './shine';
import {silhouetteEffect} from './silhouette';
import {snowEffect} from './snow';
import {spotlightEffect} from './spotlight';
import {swirlEffect} from './swirl';
import {tintEffect} from './tint';
import {
  diamondCloseEffect,
  diamondOpenEffect,
  fadeInEffect,
  fadeOutEffect,
  irisCloseEffect,
  irisOpenEffect,
  wipeInEffect,
  wipeOutEffect,
} from './transitions';
import {underwaterEffect} from './underwater';
import {vignetteEffect} from './vignette';
import {waveEffect} from './wave';

export {
  appearEffect,
  joltEffect,
  popEffect,
  sparkleEffect,
  vanishEffect,
} from './oneShots';
export {
  blurEffect,
  brightnessContrastEffect,
  bulgeEffect,
  chromaticAberrationEffect,
  cloudsEffect,
  dissolveEffect,
  dropShadowEffect,
  fadeEffect,
  filmGrainEffect,
  fireEffect,
  flashEffect,
  frozenEffect,
  glowEffect,
  gradientMapEffect,
  grayscaleEffect,
  halftoneEffect,
  heatHazeEffect,
  hueShiftEffect,
  invertEffect,
  irisWipeEffect,
  kaleidoscopeEffect,
  outlineEffect,
  pictureFillEffect,
  pixelateEffect,
  posterizeEffect,
  pulseEffect,
  radialRippleEffect,
  rainEffect,
  rainbowEffect,
  rippleEffect,
  scanlinesEffect,
  sepiaEffect,
  shakeEffect,
  shineEffect,
  silhouetteEffect,
  snowEffect,
  spotlightEffect,
  swirlEffect,
  tintEffect,
  underwaterEffect,
  vignetteEffect,
  waveEffect,
};

/** One entry in the library. */
export interface StockEffect {
  /**
   * File stem this is imported as — `ripple` becomes `effects/ripple.effect`.
   *
   * Separate from the document's `name` because that is learner-facing text
   * they may rename ("Ripple" → "Underwater Wobble"), while this has to stay a
   * safe file name.
   */
  id: string;
  document: EffectDocument;
  /**
   * What the simple lab offers it for (specs/SIMPLE_EFFECTS_PLAN.md): a kind
   * of actor, a scene, or neither when absent.
   */
  fits?: ReadonlyArray<'actor' | 'scene'>;
}

/** A shelf of the library: effects that do the same kind of thing. */
export interface StockGroup {
  /** Learner-facing heading. */
  name: string;
  effects: readonly StockEffect[];
}

/**
 * The library, by shelf.
 *
 * Order is meaningful: it is the order an import dialog lists them in, and the
 * order they teach in, shelf by shelf and within each shelf.
 */
export const STOCK_GROUPS: readonly StockGroup[] = [
  {
    name: 'Color',
    effects: [
      {id: 'tint', document: tintEffect},
      {id: 'invert', document: invertEffect},
      {id: 'brightnessContrast', document: brightnessContrastEffect},
      {id: 'fade', document: fadeEffect},
      {id: 'silhouette', document: silhouetteEffect},
      {id: 'grayscale', document: grayscaleEffect, fits: ['scene']},
      {id: 'sepia', document: sepiaEffect, fits: ['scene']},
      {id: 'gradientMap', document: gradientMapEffect},
      {id: 'hueShift', document: hueShiftEffect},
      {id: 'posterize', document: posterizeEffect},
    ],
  },
  {
    name: 'Over time',
    effects: [
      {id: 'pulse', document: pulseEffect, fits: ['actor']},
      {id: 'flash', document: flashEffect, fits: ['actor']},
      {id: 'rainbow', document: rainbowEffect, fits: ['actor']},
      {id: 'shine', document: shineEffect, fits: ['actor']},
      {
        id: 'filmGrain',
        document: filmGrainEffect,
        fits: ['scene'],
      },
    ],
  },
  {
    name: 'Moving the picture',
    effects: [
      {id: 'pixelate', document: pixelateEffect},
      {id: 'shake', document: shakeEffect},
      {id: 'ripple', document: rippleEffect},
      {id: 'wave', document: waveEffect},
      {id: 'radialRipple', document: radialRippleEffect},
      {id: 'swirl', document: swirlEffect},
      {id: 'bulge', document: bulgeEffect},
      {id: 'kaleidoscope', document: kaleidoscopeEffect},
    ],
  },
  {
    name: 'Patterns',
    effects: [
      {id: 'scanlines', document: scanlinesEffect, fits: ['scene']},
      {id: 'vignette', document: vignetteEffect, fits: ['scene']},
      {id: 'spotlight', document: spotlightEffect},
      {id: 'irisWipe', document: irisWipeEffect},
      {id: 'halftone', document: halftoneEffect},
      {id: 'clouds', document: cloudsEffect},
      {id: 'dissolve', document: dissolveEffect},
      {id: 'fire', document: fireEffect},
      {id: 'pictureFill', document: pictureFillEffect},
    ],
  },
  {
    name: 'Weather and water',
    effects: [
      {id: 'heatHaze', document: heatHazeEffect, fits: ['scene']},
      {
        id: 'underwater',
        document: underwaterEffect,
        fits: ['scene'],
      },
      {id: 'rain', document: rainEffect, fits: ['scene']},
      {id: 'snow', document: snowEffect, fits: ['scene']},
    ],
  },
  {
    name: 'Edges and blur',
    effects: [
      {id: 'blur', document: blurEffect},
      {id: 'outline', document: outlineEffect, fits: ['actor']},
      {id: 'glow', document: glowEffect, fits: ['actor']},
      {id: 'dropShadow', document: dropShadowEffect, fits: ['actor']},
      {id: 'chromaticAberration', document: chromaticAberrationEffect},
      {id: 'frozen', document: frozenEffect, fits: ['actor']},
    ],
  },
  {
    // Each plays once and is over (`oneShots.ts`). Flash, the first of the
    // kind, is on the shelf of what it teaches.
    name: 'Once',
    effects: [
      {id: 'pop', document: popEffect, fits: ['actor']},
      {id: 'sparkle', document: sparkleEffect, fits: ['actor']},
      {id: 'jolt', document: joltEffect, fits: ['actor']},
      {id: 'vanish', document: vanishEffect, fits: ['actor']},
      {id: 'appear', document: appearEffect, fits: ['actor']},
    ],
  },
  {
    // One-shots for the screen, as one scene ends and the next begins
    // (`transitions.ts`).
    name: 'Between scenes',
    effects: [
      {id: 'irisClose', document: irisCloseEffect, fits: ['scene']},
      {id: 'irisOpen', document: irisOpenEffect, fits: ['scene']},
      {id: 'diamondClose', document: diamondCloseEffect, fits: ['scene']},
      {id: 'diamondOpen', document: diamondOpenEffect, fits: ['scene']},
      {id: 'fadeOut', document: fadeOutEffect, fits: ['scene']},
      {id: 'fadeIn', document: fadeInEffect, fits: ['scene']},
      {id: 'wipeOut', document: wipeOutEffect, fits: ['scene']},
      {id: 'wipeIn', document: wipeInEffect, fits: ['scene']},
    ],
  },
];

/** The library in one list, in the shelves' order. */
export const STOCK_EFFECTS: readonly StockEffect[] = STOCK_GROUPS.flatMap(
  group => group.effects,
);

/** Look one up by its file stem. */
export function stockEffect(id: string): StockEffect | undefined {
  return STOCK_EFFECTS.find(effect => effect.id === id);
}
