// What the stock-effect picker draws, and the values to animate one row with.
//
// The pictures are not rendered here. They are rendered at BUILD time and
// committed (`scripts/build-effect-stills.mjs`), so showing them costs a
// string: no GPU, no compile, nothing to fail. That matters because a machine
// with no WebGL is exactly the one where a learner is choosing an effect from
// words alone, which is the case pictures were added for.
//
// WebGL is needed only to ANIMATE, and only for the one row being looked at.
// A live canvas per row is the obvious build and does not survive contact with
// a browser — contexts come from a pool of about eight to sixteen, the oldest
// is dropped to serve a new one, and the failure is silent, so the rows that
// scrolled past simply go black. One at a time costs one context however long
// the library grows, and nothing at all while somebody is reading.
//
// Imports `../compiler` and `../preview` DIRECTLY, never `../editor`. There is
// deliberately no `src/effect/index.ts` (see the README): a barrel would let
// this drag React Flow and the whole node editor into a dialog that only wants
// to run fragment shaders.

import {useEffect, useMemo, useState} from 'react';

import {compileEffect} from './compiler/compileEffect';
import type {EffectDocument} from './model/types';
import {
  ShaderPreview,
  type ShaderPreviewParameterValue,
} from './preview/ShaderPreview';
import {findTestTexture, renderTestTexture} from './preview/testTextures';
import {EFFECT_STILLS} from './stock/stills';

/**
 * The sample each effect's LIVE canvas runs its shader over.
 *
 * Per effect, from its own `testTexture`, and the same one its still was
 * rendered on — otherwise hovering a row swaps the picture for a different
 * picture, which is exactly what a shared sample did: five effects declare
 * `sprite` and every hover put a checkerboard in its place.
 *
 * The SIZE has to agree too. A 144px sample minified into a 72px canvas is
 * filtered differently from a 72px one drawn at its own size, and that shows as
 * a change in sharpness at the moment a row is promoted.
 */
const FALLBACK_TEXTURE = 'checker';
/** The size the stills were rendered at (`build-effect-stills.mjs`). */
const SAMPLE_SIZE = 72;

export interface EffectPreview {
  /** The first frame, as a PNG. Null when the graph would not compile. */
  still: string | null;
  /** Null when the graph would not compile — nothing to animate either. */
  fragmentSource: string | null;
  /**
   * The knobs at their DECLARED defaults, which is exactly what importing
   * gives. A preview tuned to flatter would be a preview of something else.
   */
  parameters: ReadonlyMap<string, ShaderPreviewParameterValue>;
}

export interface EffectPreviews {
  /** One per document, in the order given. Empty until the stills are drawn. */
  previews: readonly EffectPreview[];
  /** One sample per effect, in the order given — see the note above. */
  textures: readonly (TexImageSource | null)[];
  /** Whether a row may animate at all — a reader's setting, and WebGL's. */
  canAnimate: boolean;
}

/**
 * Compile every document, and render each one's first frame to a PNG.
 *
 * All of it in one effect and one context, because the context is the scarce
 * thing: it is created, used for every effect in turn via `setFragmentShader`,
 * and disposed before this returns.
 */
export function useEffectPreviews(
  documents: readonly EffectDocument[],
  /** Stock ids, parallel to `documents` — what the committed stills key on. */
  ids: readonly string[],
  /**
   * A picture to show every effect on in place of each one's own sample: the
   * actor the effect is being chosen for. The committed stills are then of no
   * use, and every still is drawn.
   */
  own?: string,
  /**
   * Parallel to `documents`: the picture each picture parameter reads, by
   * parameter id, in place of its test picture. A caller holds the array, as
   * it holds `documents`.
   */
  pictures?: ReadonlyArray<ReadonlyMap<string, TexImageSource> | undefined>,
): EffectPreviews {
  // Compiling is pure and cheap; drawing is neither, so they are separate.
  const compiled = useMemo(
    () =>
      documents.map((document, index) => {
        try {
          const effect = compileEffect(document);
          const parameters = new Map<string, ShaderPreviewParameterValue>();
          const chosen = pictures?.[index];
          const pictureKeys: string[] = [];
          for (const parameter of effect.parameters) {
            const picture = chosen?.get(parameter.parameterId);
            parameters.set(parameter.name, {
              type: parameter.type,
              value: parameter.defaultValue,
              ...(picture ? {picture} : {}),
            });
            if (picture) {
              pictureKeys.push(`${parameter.name}=${identityOf(picture)}`);
            }
          }
          return {
            fragmentSource: effect.fragmentSource,
            parameters,
            pictureKey: pictureKeys.join(','),
          };
        } catch {
          // A stock effect that will not compile is a bug in the library, not
          // in the project being edited, and it must not stop a learner from
          // importing the ones that do work.
          return {
            fragmentSource: null,
            parameters: new Map<string, ShaderPreviewParameterValue>(),
            pictureKey: '',
          };
        }
      }),
    [documents, pictures],
  );

  const [textures, setTextures] = useState<readonly (TexImageSource | null)[]>(
    [],
  );
  const [canAnimate, setCanAnimate] = useState(false);
  const reduced = useReducedMotion();
  const ownSample = useOwnSample(own);

  // The sample the live canvas runs its shader over, and the question of
  // whether it can run one at all. Both only matter for the hovered row, so
  // neither is on the path to showing the dialog.
  useEffect(() => {
    // Drawn once per distinct sample, not once per effect: there are four in
    // the library and eight effects, and rasterising the same grid twice is
    // work nobody sees.
    const drawn = new Map<string, TexImageSource | null>();
    setTextures(
      documents.map(document => {
        if (ownSample) {
          return ownSample;
        }
        const id = document.testTexture ?? FALLBACK_TEXTURE;
        if (!drawn.has(id)) {
          drawn.set(id, renderTestTexture(findTestTexture(id), SAMPLE_SIZE));
        }
        return drawn.get(id) ?? null;
      }),
    );
    setCanAnimate(hasWebGL());
  }, [documents, ownSample]);

  // Stills for the documents the library has none for — a project's own
  // effects, which the learner may have changed. Drawn here as the build
  // script draws the library's, in one context, over each one's own sample.
  const [drawnStills, setDrawnStills] = useState<
    readonly (string | null | undefined)[]
  >([]);
  useEffect(() => {
    if (own && !ownSample) {
      // Still loading: the stills on the effects' own samples would be
      // pictures of something else.
      setDrawnStills([]);
      return;
    }
    setDrawnStills(
      drawMissingStills(
        compiled,
        documents.map(document =>
          ownSample
            ? {key: `own:${own}`, sample: ownSample}
            : {key: document.testTexture ?? FALLBACK_TEXTURE},
        ),
        ids.map(id => !ownSample && EFFECT_STILLS[id] !== undefined),
        documents.map(document => document.stillTime ?? 0),
      ),
    );
  }, [compiled, documents, ids, own, ownSample]);

  const previews = useMemo(
    () =>
      compiled.map(({fragmentSource, parameters}, index) => ({
        fragmentSource,
        parameters,
        still:
          (own ? undefined : EFFECT_STILLS[ids[index]]) ??
          drawnStills[index] ??
          null,
      })),
    [compiled, ids, drawnStills, own],
  );

  return {
    previews,
    textures,
    canAnimate: canAnimate && !reduced,
  };
}

/** A number per picture, so a cache key can say which one was read. */
const pictureIds = new WeakMap<object, number>();
let nextPictureId = 0;
const identityOf = (picture: TexImageSource): number => {
  let id = pictureIds.get(picture);
  if (id === undefined) {
    id = nextPictureId++;
    pictureIds.set(picture, id);
  }
  return id;
};

/**
 * Stills already drawn, by sample and shader, so reopening a picker draws
 * only what has changed since.
 */
const stillCache = new Map<string, string | null>();

/**
 * The first frame of each effect not `committed`, as a PNG; undefined for
 * the committed ones, and null where it would not compile or there is no
 * WebGL to draw with.
 */
function drawMissingStills(
  compiled: ReadonlyArray<{
    fragmentSource: string | null;
    parameters: ReadonlyMap<string, ShaderPreviewParameterValue>;
    /** Which pictures it reads, which `parameters` cannot say as text. */
    pictureKey: string;
  }>,
  /** A test texture's id, or a picture already drawn and its key. */
  samples: ReadonlyArray<{key: string; sample?: TexImageSource}>,
  committed: readonly boolean[],
  /** Each one's Effect Time to draw at (`stillTime`). */
  times: readonly number[],
): Array<string | null | undefined> {
  const keyOf = (index: number) =>
    JSON.stringify([
      samples[index].key,
      times[index],
      compiled[index].pictureKey,
      compiled[index].fragmentSource,
      [...compiled[index].parameters],
    ]);
  const wanted = compiled.flatMap((effect, index) =>
    committed[index] || !effect.fragmentSource || stillCache.has(keyOf(index))
      ? []
      : [index],
  );
  if (wanted.length > 0) {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    let preview: ShaderPreview | null = null;
    try {
      preview = new ShaderPreview(canvas);
    } catch {
      preview = null; // no WebGL: the rows keep their icon
    }
    const samplesDrawn = new Map<string, TexImageSource | null>();
    for (const index of wanted) {
      let still: string | null = null;
      if (preview) {
        try {
          const {key, sample: given} = samples[index];
          if (!samplesDrawn.has(key)) {
            samplesDrawn.set(
              key,
              given ?? renderTestTexture(findTestTexture(key), SAMPLE_SIZE),
            );
          }
          const sample = samplesDrawn.get(key);
          if (sample) {
            preview.setTexture(sample);
          }
          preview.setFragmentShader(compiled[index].fragmentSource!);
          // Frame zero of both clocks but where `stillTime` says otherwise,
          // as the library's stills are.
          preview.render(0, times[index], compiled[index].parameters);
          still = preview.snapshot();
        } catch {
          still = null;
        }
      }
      stillCache.set(keyOf(index), still);
    }
    preview?.dispose();
  }
  return compiled.map((effect, index) =>
    committed[index]
      ? undefined
      : effect.fragmentSource
        ? (stillCache.get(keyOf(index)) ?? null)
        : null,
  );
}

/**
 * `url` drawn into a sample-sized square, whole and centered, or null until
 * it has loaded (and for no url, or one that will not load).
 */
function useOwnSample(url: string | undefined): HTMLCanvasElement | null {
  const [sample, setSample] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    setSample(null);
    if (!url) {
      return undefined;
    }
    let alive = true;
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = SAMPLE_SIZE;
      canvas.height = SAMPLE_SIZE;
      const context = canvas.getContext('2d');
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      if (!alive || !context || width === 0 || height === 0) {
        return;
      }
      const scale = SAMPLE_SIZE / Math.max(width, height);
      context.drawImage(
        image,
        (SAMPLE_SIZE - width * scale) / 2,
        (SAMPLE_SIZE - height * scale) / 2,
        width * scale,
        height * scale,
      );
      setSample(canvas);
    };
    image.src = url;
    return () => {
      alive = false;
    };
  }, [url]);
  return sample;
}

/**
 * Whether the reader has asked for less motion.
 *
 * Here it decides whether a row animates AT ALL, rather than pausing one that
 * is already running: with stills doing the ordinary work, honouring the
 * setting costs nothing and the dialog simply never promotes a row.
 */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) {
      return;
    }
    setReduced(query.matches);
    const listen = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', listen);
    return () => query.removeEventListener('change', listen);
  }, []);
  return reduced;
}

/**
 * Whether a row could animate at all.
 *
 * Asked ONCE for the dialog rather than left to each canvas. A `PreviewCanvas`
 * that cannot get a context says so in its own box, which is right when there
 * is one and wrong when there are several — and here the answer is not an
 * apology anyway, it is simply that the pictures do not move.
 */
function hasWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl =
    probe.getContext('webgl') ?? probe.getContext('experimental-webgl');
  if (!gl) {
    return false;
  }
  // Contexts are scarce, and this one was only a question (the same hand-back
  // `PhaserBinding.assertWebGL` does).
  (gl as WebGLRenderingContext)
    .getExtension('WEBGL_lose_context')
    ?.loseContext();
  return true;
}
