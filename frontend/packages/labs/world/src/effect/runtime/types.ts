import type {CompiledEffect} from '../compiler/types';
import type {EffectLiteral} from '../model/types';

/**
 * The Phaser namespace, taken as a value rather than imported.
 *
 * Phaser is an optional peer dependency: the editor, the compiler, and the
 * WebGL preview all work without it, and the World lab loads its own vendored
 * build. Accepting the namespace keeps this package from pinning a second copy
 * of the engine into the bundle.
 */
export type PhaserNamespace = typeof import('phaser');

/**
 * Values supplied for an effect's parameters, keyed by `EffectParameter.id`.
 *
 * A switch parameter accepts a boolean as well as 1/0, since `{glow: true}` is
 * what a game would naturally write.
 */
export type EffectParameterValues = Readonly<
  Record<string, EffectLiteral | boolean | string>
>;

/** A compiled effect registered with a renderer and ready to apply. */
export interface RegisteredEffect {
  /** Name of the render node registered with the renderer. */
  renderNodeName: string;
  compiled: CompiledEffect;
  /**
   * How many times this effect's shader has been swapped in place
   * (`updateEffect`). It seeds the program name, which is what keeps two
   * versions of one effect from colliding in the renderer's program cache.
   */
  version: number;
}

/** What `applyEffect` hands back so the caller can update or remove it. */
export interface AppliedEffect {
  /** The Phaser filter controller driving this effect. */
  controller: EffectFilterController;
  /** Replace the parameter values in place. */
  setValues: (values: EffectParameterValues) => void;
  /** Restart the effect's own clock, replaying a one-shot animation. */
  restart: () => void;
  /** Remove the effect from whatever it was applied to. */
  remove: () => void;
  /** Move it to the end of its filter list, which runs last. */
  reattach: () => void;
}

/**
 * The controller interface the render node reads from.
 *
 * Declared structurally rather than as a class type because the class itself
 * is built at runtime against the caller's Phaser namespace.
 */
export interface EffectFilterController {
  active: boolean;
  effect: RegisteredEffect;
  /** Parameter values by uniform name, ready to hand to `setUniform`. */
  uniformValues: Map<string, number | number[]>;
  /**
   * The texture key each picture parameter reads, in texture-unit order from
   * unit 1 (`pictureKeysOf`); unit 0 is the picture being filtered.
   */
  pictureKeys: string[];
  /** What it draws on. */
  target: 'actor' | 'world';
  /**
   * `uFrame`: where the picture it filters sits in the effect's UV, as
   * offset x, y and scale x, y. Identity for an actor; for the world, the
   * camera's window onto the scene, set each frame.
   */
  frame: number[];
  /** `uResolution` in place of the drawing's size: the scene's, for the world. */
  resolution?: number[];
  /** The wrap code for `uWrap`, which a reading node set to Auto uses (`hostWrap`). */
  wrap: number;
  /** Scene clock reading when this effect was applied, in milliseconds. */
  startedAt: number;
  /** Phaser's own: the room past the picture's edge (`applyPadding`). */
  setPaddingOverride(
    left: number,
    top: number,
    right: number,
    bottom: number,
  ): unknown;
}
