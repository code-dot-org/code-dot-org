// The actor at one moment of an animation, as the engine has it
// (specs/ANIMATION_EDITOR_PLAN.md, step 6).
//
// The sandbox poses the actor and returns its picture and its look
// (`PlacementLook`). Here the picture is drawn where the look puts it, and
// then each effect the actor is wearing is run over the result, in order,
// with the values the actor has set. So a track that turns a knob, or moves
// a trait's property the actor draws itself from, shows.
//
// One WebGL context to an effect, made when the effect is first worn and
// kept: an actor wears a few.

import {useEffect, useMemo, useRef, useState} from 'react';

import {compileEffect} from '../../effect/compiler/compileEffect';
import type {EffectDocument, EffectLiteral} from '../../effect/model/types';
import {
  previewEffectTime,
  previewTime,
} from '../../effect/preview/previewClock';
import {
  ShaderPreview,
  type ShaderPreviewParameterValue,
} from '../../effect/preview/ShaderPreview';
import type {PlacementLook} from '../../runtime/messages';

import {posePlacement} from './posePaint';

export interface LivePreviewProps {
  /** The posed actor's picture, as a data URL. */
  picture: string;
  look: PlacementLook;
  /** How big the actor is, in world units, where that is known. */
  size?: {width: number; height: number};
  /** The box's edge, in CSS pixels. */
  box: number;
  label: string;
}

interface Pass {
  path: string;
  fragmentSource: string;
  parameters: Map<string, ShaderPreviewParameterValue>;
}

/** Each worn effect as a shader and its uniforms; one that will not compile is left out. */
const passesOf = (look: PlacementLook): Pass[] =>
  look.effects.flatMap(effect => {
    try {
      const compiled = compileEffect(effect.document as EffectDocument);
      const parameters = new Map<string, ShaderPreviewParameterValue>();
      for (const parameter of compiled.parameters) {
        const set = effect.values?.[parameter.parameterId];
        parameters.set(parameter.name, {
          type: parameter.type,
          value:
            set === undefined ? parameter.defaultValue : (set as EffectLiteral),
        });
      }
      return [
        {
          path: effect.path,
          fragmentSource: compiled.fragmentSource,
          parameters,
        },
      ];
    } catch {
      return [];
    }
  });

export const LivePreview = ({
  picture,
  look,
  size,
  box,
  label,
}: LivePreviewProps) => {
  const shownRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement>();
  useEffect(() => {
    let alive = true;
    const next = new Image();
    next.onload = () => alive && setImage(next);
    next.src = picture;
    return () => {
      alive = false;
    };
  }, [picture]);

  const passes = useMemo(() => passesOf(look), [look]);
  // A context per effect path, kept across renders; the flat picture too.
  const shaders = useRef(
    new Map<string, {canvas: HTMLCanvasElement; preview: ShaderPreview}>(),
  );
  const flat = useRef<HTMLCanvasElement>();
  useEffect(
    () => () => {
      for (const {preview} of shaders.current.values()) {
        preview.dispose();
      }
      shaders.current.clear();
    },
    [],
  );

  useEffect(() => {
    const shown = shownRef.current;
    const context = shown?.getContext('2d');
    if (!shown || !context || !image) {
      return undefined;
    }
    const base = (flat.current ??= document.createElement('canvas'));
    base.width = box;
    base.height = box;
    const paint = base.getContext('2d');
    if (!paint) {
      return undefined;
    }
    const at = posePlacement(look, size, box);
    paint.clearRect(0, 0, box, box);
    paint.save();
    paint.imageSmoothingEnabled = false;
    paint.globalAlpha = at.opacity;
    paint.translate(at.x, at.y);
    paint.rotate((at.turn * Math.PI) / 180);
    paint.scale(at.scaleX, at.scaleY);
    paint.drawImage(image, -at.width / 2, -at.height / 2, at.width, at.height);
    paint.restore();

    // Each effect reads the one before it; one WebGL cannot make is skipped.
    const chain = passes.flatMap(pass => {
      let held = shaders.current.get(pass.path);
      if (!held) {
        const canvas = document.createElement('canvas');
        canvas.width = box;
        canvas.height = box;
        try {
          held = {canvas, preview: new ShaderPreview(canvas)};
        } catch {
          return [];
        }
        shaders.current.set(pass.path, held);
      }
      try {
        held.preview.setFragmentShader(pass.fragmentSource);
      } catch {
        return [];
      }
      return [{...held, parameters: pass.parameters}];
    });

    const still = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    let frame = 0;
    const draw = () => {
      let source: HTMLCanvasElement = base;
      for (const pass of chain) {
        pass.preview.setTexture(source);
        pass.preview.render(
          previewTime(),
          previewEffectTime(),
          pass.parameters,
        );
        source = pass.canvas;
      }
      context.clearRect(0, 0, box, box);
      context.drawImage(source, 0, 0, box, box);
      // An effect moves with time; a picture with none is drawn once, as
      // is one for a reader who asked for less motion.
      if (chain.length && !still) {
        frame = requestAnimationFrame(draw);
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [image, look, size, box, passes]);

  return (
    // The canvas is the picture; the name is on what holds it.
    <span role="img" aria-label={label}>
      <canvas ref={shownRef} width={box} height={box} aria-hidden="true" />
    </span>
  );
};

export default LivePreview;
