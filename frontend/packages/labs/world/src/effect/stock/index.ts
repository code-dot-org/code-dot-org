// The stock effect library: `.effect` documents the lab ships, ready to be
// copied into a project.
//
// Effect-domain DATA, not a layer. It imports `model` and nothing else, so the
// lab's default project (src/constants.ts) and — later — the import dialog can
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
// They are ordered by how much they ask of the reader, and they build on each
// other deliberately: Tint introduces sampling and multiplying a color; Fade
// introduces taking a color apart; Grayscale introduces mixing; Pulse
// introduces the clock; Pixelate introduces changing *where* the picture is
// read; Ripple uses all of it at once; Radial Ripple turns Ripple a quarter
// turn, driving the same wave from distance-to-a-point rather than one axis;
// Clouds adds a node that GENERATES a picture instead of reading one, and shows
// what octaves are; Fire moves WHERE the noise is read, masks by a coordinate,
// and turns a number into a color through a ramp. Anything added here should
// say where it belongs in that progression.

import type {EffectDocument} from '../model/types';

import {blurEffect} from './blur';
import {chromaticAberrationEffect} from './chromaticAberration';
import {cloudsEffect} from './clouds';
import {dissolveEffect} from './dissolve';
import {fadeEffect} from './fade';
import {fireEffect} from './fire';
import {flashEffect} from './flash';
import {glowEffect} from './glow';
import {grayscaleEffect} from './grayscale';
import {hueShiftEffect} from './hueShift';
import {invertEffect} from './invert';
import {outlineEffect} from './outline';
import {pixelateEffect} from './pixelate';
import {posterizeEffect} from './posterize';
import {pulseEffect} from './pulse';
import {radialRippleEffect} from './radialRipple';
import {rainbowEffect} from './rainbow';
import {rippleEffect} from './ripple';
import {scanlinesEffect} from './scanlines';
import {shineEffect} from './shine';
import {tintEffect} from './tint';
import {vignetteEffect} from './vignette';
import {waveEffect} from './wave';

export {
  blurEffect,
  chromaticAberrationEffect,
  cloudsEffect,
  dissolveEffect,
  fadeEffect,
  fireEffect,
  flashEffect,
  glowEffect,
  grayscaleEffect,
  hueShiftEffect,
  invertEffect,
  outlineEffect,
  pixelateEffect,
  posterizeEffect,
  pulseEffect,
  radialRippleEffect,
  rainbowEffect,
  rippleEffect,
  scanlinesEffect,
  shineEffect,
  tintEffect,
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
}

/**
 * The library, simplest first.
 *
 * Order is meaningful: it is the order an import dialog should list them in,
 * and the order they teach in.
 */
export const STOCK_EFFECTS: readonly StockEffect[] = [
  {id: 'tint', document: tintEffect},
  {id: 'invert', document: invertEffect},
  {id: 'fade', document: fadeEffect},
  {id: 'grayscale', document: grayscaleEffect},
  {id: 'pulse', document: pulseEffect},
  {id: 'flash', document: flashEffect},
  {id: 'rainbow', document: rainbowEffect},
  {id: 'hueShift', document: hueShiftEffect},
  {id: 'shine', document: shineEffect},
  {id: 'scanlines', document: scanlinesEffect},
  {id: 'pixelate', document: pixelateEffect},
  {id: 'posterize', document: posterizeEffect},
  {id: 'ripple', document: rippleEffect},
  {id: 'wave', document: waveEffect},
  {id: 'radialRipple', document: radialRippleEffect},
  {id: 'vignette', document: vignetteEffect},
  {id: 'clouds', document: cloudsEffect},
  {id: 'dissolve', document: dissolveEffect},
  {id: 'fire', document: fireEffect},
  {id: 'blur', document: blurEffect},
  {id: 'outline', document: outlineEffect},
  {id: 'glow', document: glowEffect},
  {id: 'chromaticAberration', document: chromaticAberrationEffect},
];

/** Look one up by its file stem. */
export function stockEffect(id: string): StockEffect | undefined {
  return STOCK_EFFECTS.find(effect => effect.id === id);
}
