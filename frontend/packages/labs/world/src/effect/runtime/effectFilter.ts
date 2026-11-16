import type {CompiledEffect} from '../compiler/types';
import {
  UNIFORM_EFFECT_TIME,
  UNIFORM_FRAME,
  UNIFORM_RESOLUTION,
  UNIFORM_TIME,
  UNIFORM_WRAP,
} from '../glsl/symbols';
import {parameterRange} from '../glsl/valueTypes';
import {translate} from '../localization';
import {EFFECT_WRAP_CODES} from '../model/types';

import type {
  EffectFilterController,
  EffectParameterValues,
  PhaserNamespace,
  RegisteredEffect,
} from './types';

/**
 * Phaser 4 integration.
 *
 * A custom filter in Phaser 4 is two objects: a *render node* that owns the
 * shader program and a *controller* that carries the per-use state. Both are
 * built here at runtime against the caller's Phaser namespace, because the
 * shader source is generated per effect and there is nothing to declare ahead
 * of time.
 *
 * @see https://docs.phaser.io/phaser/concepts/filters
 */

/**
 * Normalize a supplied value to what `programManager.setUniform` accepts.
 *
 * Booleans are accepted for switch parameters — `{glow: true}` reads better in
 * a game than `{glow: 1}` — and become the 1.0 or 0.0 the float uniform wants.
 */
function toUniformValue(
  value: number | boolean | string | readonly number[],
): number | number[] {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (typeof value === 'string') {
    return 0;
  }
  return typeof value === 'number' ? value : [...value];
}

/** The texture Phaser draws for a picture parameter given none: see-through. */
export const NO_PICTURE = '__DEFAULT';

/**
 * The texture key each picture parameter reads, in texture-unit order from
 * unit 1. A picture is named by its file in the project, which is the key the
 * game loads it under; anything else is no picture.
 */
export function pictureKeysOf(
  compiled: CompiledEffect,
  values: EffectParameterValues = {},
): string[] {
  return compiled.parameters
    .filter(parameter => parameter.kind === 'picture')
    .map(parameter => {
      const supplied = values[parameter.parameterId];
      return typeof supplied === 'string' && supplied ? supplied : NO_PICTURE;
    });
}

/**
 * A scalar held to the parameter's range, when it declares one.
 *
 * The slider keeps a value in range, but code may supply any number: a number
 * block in the slider's place, a variable, a sum. The range is the effect
 * author's promise about what the shader can take, so it holds whatever the
 * value came from. Not a number is the default.
 */
function inRange(
  value: number | number[],
  parameter: CompiledEffect['parameters'][number],
): number | number[] {
  if (typeof value !== 'number') {
    return value;
  }
  if (!Number.isFinite(value)) {
    const fallback = parameter.defaultValue;
    return typeof fallback === 'number' ? fallback : 0;
  }
  // An angle goes round first: 400 is 40, and -90 is 270.
  if (parameter.kind === 'angle') {
    value = ((value % 360) + 360) % 360;
  }
  const {min, max} =
    parameterRange({
      type: parameter.kind,
      min: parameter.min,
      max: parameter.max,
    }) ?? {};
  return Math.min(max ?? Infinity, Math.max(min ?? -Infinity, value));
}

/**
 * Parameter values by uniform name, defaults filled in for anything missing,
 * and each scalar held to its parameter's range.
 */
export function buildUniformValues(
  compiled: CompiledEffect,
  values: EffectParameterValues = {},
): Map<string, number | number[]> {
  const uniforms = new Map<string, number | number[]>();
  let unit = 0;
  for (const parameter of compiled.parameters) {
    if (parameter.kind === 'picture') {
      // A sampler is told its texture unit; the texture is bound to that
      // unit by `setupTextures`.
      unit += 1;
      uniforms.set(parameter.name, unit);
      continue;
    }
    const supplied = values[parameter.parameterId];
    uniforms.set(
      parameter.name,
      inRange(toUniformValue(supplied ?? parameter.defaultValue), parameter),
    );
  }
  return uniforms;
}

/**
 * Register a compiled effect's shader as a render node.
 *
 * Render nodes are keyed by name on the renderer, so the same effect applied
 * to twenty Actors compiles and uploads one program. Re-registering the same
 * name replaces the constructor, which is what makes live editing work.
 */
export function registerEffect(
  phaser: PhaserNamespace,
  scene: Phaser.Scene,
  name: string,
  compiled: CompiledEffect,
): RegisteredEffect {
  const renderNodeName = `EffectShader.${name}`;
  // The registration is built first so the shader class can close over it and
  // read `compiled` at CONSTRUCTION time. A node is built lazily, on the first
  // draw that uses it, which may be after the effect was edited — reading the
  // source captured here at registration would silently resurrect the version
  // the learner has already replaced.
  const registered: RegisteredEffect = {renderNodeName, compiled, version: 0};

  const BaseFilterShader = phaser.Renderer.WebGL.RenderNodes.BaseFilterShader;

  class EffectFilterShader extends BaseFilterShader {
    constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
      super(
        renderNodeName,
        manager,
        undefined,
        registered.compiled.fragmentSource,
      );
    }

    override setupTextures(
      controller: Phaser.Filters.Controller,
      textures: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper[],
    ): void {
      const keys = (controller as unknown as EffectFilterController)
        .pictureKeys;
      const manager = controller.camera.scene.sys.textures;
      keys.forEach((key, at) => {
        const frame = manager.exists(key)
          ? manager.getFrame(key)
          : manager.getFrame(NO_PICTURE);
        if (frame?.glTexture) {
          textures[at + 1] = frame.glTexture;
        }
      });
    }

    override setupUniforms(
      controller: Phaser.Filters.Controller,
      drawingContext: Phaser.Renderer.WebGL.DrawingContext,
    ): void {
      const effectController = controller as unknown as EffectFilterController;
      const {programManager} = this;

      const now = controller.camera.scene.time.now;
      programManager.setUniform(UNIFORM_TIME, now / 1000);
      programManager.setUniform(
        UNIFORM_EFFECT_TIME,
        (now - effectController.startedAt) / 1000,
      );
      programManager.setUniform(
        UNIFORM_RESOLUTION,
        effectController.resolution ?? [
          drawingContext.width,
          drawingContext.height,
        ],
      );
      programManager.setUniform(UNIFORM_FRAME, effectController.frame);
      programManager.setUniform(UNIFORM_WRAP, effectController.wrap);

      for (const [uniform, value] of effectController.uniformValues) {
        programManager.setUniform(uniform, value);
      }
    }
  }

  // `renderNodes` only exists on the WebGL renderer; the Canvas fallback has
  // no shaders to register and no way to run an effect.
  const renderer = scene.game.renderer;
  if (!('renderNodes' in renderer)) {
    throw new Error(
      translate(
        'Effects need the WebGL renderer; this game is running on Canvas.',
      ),
    );
  }

  // Throws if the name is already registered — Phaser has no replace. That is
  // why editing an effect swaps the shader on the existing node
  // (`updateEffect`) instead of registering it again.
  renderer.renderNodes.addNodeConstructor(renderNodeName, EffectFilterShader);

  return registered;
}

/**
 * Replace a registered effect's shader in place, keeping every filter that is
 * already using it.
 *
 * This is what makes editing a `.effect` update a running game rather than
 * restarting it. The obvious route — registering the effect again under the
 * same name — does not work: `addNodeConstructor` *throws* when the name is
 * taken, and even if it did not, the manager caches the constructed node and
 * would never build a second one.
 *
 * So the node stays and its shader is swapped underneath.
 * `ProgramManager.setBaseShader` rewrites the current config, and the program
 * is looked up by a key derived from that config — so a changed source (and a
 * changed name, since two versions of one effect must not collide in the
 * program cache) yields a freshly compiled program on the next draw. Filters
 * hold the node by *name*, so every controller already attached picks up the
 * new program without being touched.
 *
 * The caller is responsible for the controllers' uniform values: a new graph
 * may declare different parameters, and `buildUniformValues` has to be re-run
 * against the new descriptors.
 *
 * @returns the same `RegisteredEffect`, now carrying the new compilation
 */
export function updateEffect(
  scene: Phaser.Scene,
  effect: RegisteredEffect,
  compiled: CompiledEffect,
): RegisteredEffect {
  const renderer = scene.game.renderer;
  if (!('renderNodes' in renderer)) {
    throw new Error(
      translate(
        'Effects need the WebGL renderer; this game is running on Canvas.',
      ),
    );
  }
  const node = renderer.renderNodes.getNode(effect.renderNodeName) as
    | (Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader & {
        programManager: {
          currentConfig: {base: {name: string; vertexShader: string}};
          setBaseShader: (
            name: string,
            vertexShader: string,
            fragmentShader: string,
          ) => void;
        };
      })
    | null;
  if (!node) {
    // Nothing has drawn with this effect yet, so no node was ever constructed.
    // The next draw builds it from the constructor, which closes over the
    // compilation the caller is about to store — nothing to swap.
    effect.compiled = compiled;
    return effect;
  }

  const {programManager} = node;
  const base = programManager.currentConfig.base;
  programManager.setBaseShader(
    // A distinct name per version: the program cache is keyed off this, and
    // reusing it would hand back the previous compile.
    `${effect.renderNodeName}#${effect.version + 1}`,
    // The vertex side is Phaser's own filter vertex shader and does not change.
    base.vertexShader,
    compiled.fragmentSource,
  );

  effect.compiled = compiled;
  effect.version += 1;
  return effect;
}

/** Build the controller class for a registered effect. */
/**
 * Give a filter the room past the picture's edge its effect asks for
 * (`EffectDocument.padding`), or none; again after a recompile, since the
 * room may have changed.
 */
export function applyPadding(
  controller: Pick<EffectFilterController, 'setPaddingOverride'>,
  compiled: CompiledEffect,
): void {
  const room = compiled.padding;
  controller.setPaddingOverride(-room, -room, room, room);
}

/**
 * What a reading node set to Auto gives past the picture's edge, by what the
 * filter draws on: nothing round an actor, where that room is padding for a
 * glow or an outline, and the edge pixels over the world, where a ripple
 * across the whole screen would otherwise open a gap along each side.
 */
export const hostWrap = (target: 'actor' | 'world'): number =>
  EFFECT_WRAP_CODES[target === 'world' ? 'stretch' : 'clear'];

export function createEffectController(
  phaser: PhaserNamespace,
  camera: Phaser.Cameras.Scene2D.Camera,
  effect: RegisteredEffect,
  values: EffectParameterValues = {},
  on: 'actor' | 'world' = 'actor',
): Phaser.Filters.Controller & EffectFilterController {
  class EffectController extends phaser.Filters.Controller {
    effect = effect;
    uniformValues = buildUniformValues(effect.compiled, values);
    pictureKeys = pictureKeysOf(effect.compiled, values);
    startedAt = camera.scene.time.now;
    target = on;
    wrap = hostWrap(on);
    frame = [0, 0, 1, 1];
    resolution: number[] | undefined = undefined;

    constructor() {
      super(camera, effect.renderNodeName);
      applyPadding(this, effect.compiled);
    }
  }

  return new EffectController() as Phaser.Filters.Controller &
    EffectFilterController;
}
