// Overlays for the picture frame: the picture sharpening from coarse blocks
// to full detail, and a burst of sparks when it appears (copied from Quest
// Builder, views/sentence/PixelReveal).

import classNames from 'classnames';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FunctionComponent,
  type MutableRefObject,
  type ReactNode,
} from 'react';

import {HUES} from './wordHues';

import styles from './pixel-reveal.module.scss';
import wordStyles from './word-menus.module.scss';

/** Whether the learner has asked for less motion. */
const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Blocks across the picture at each step of the resolve.
const RESOLVE_LEVELS = [6, 12, 24, 48, 96];
const RESOLVE_STEP_MS = 110;

interface PixelRevealProps {
  src: string;
  /** The part of the image to show; the whole image by default. */
  crop?: {x: number; y: number; width: number; height: number};
}

/**
 * Lies over the picture and draws it in ever smaller blocks, then fades
 * away. Under reduced motion it draws nothing.
 */
export const PixelReveal: FunctionComponent<PixelRevealProps> = ({
  src,
  crop,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Read through a ref: a fresh crop object each render must not restart
  // the resolve.
  const cropRef = useRef(crop);
  cropRef.current = crop;
  const [phase, setPhase] = useState<'blocks' | 'fading' | 'done'>(
    reducedMotion() ? 'done' : 'blocks',
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || phase !== 'blocks') {
      return;
    }
    const crop = cropRef.current;
    const img = new Image();
    let timer = 0;
    let cancelled = false;
    img.onload = () => {
      if (cancelled) {
        return;
      }
      const box = crop ?? {
        x: 0,
        y: 0,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      const ctx = canvas.getContext('2d');
      const small = document.createElement('canvas');
      const smallCtx = small.getContext('2d');
      if (!ctx || !smallCtx) {
        setPhase('done');
        return;
      }
      // Scaled like the real picture's object-fit: contain.
      const scale = Math.min(
        canvas.width / box.width,
        canvas.height / box.height,
      );
      const dw = box.width * scale;
      const dh = box.height * scale;
      const dx = (canvas.width - dw) / 2;
      const dy = (canvas.height - dh) / 2;
      let step = 0;
      const draw = () => {
        const level = RESOLVE_LEVELS[step];
        small.width = level;
        small.height = Math.max(
          1,
          Math.round((level * box.height) / box.width),
        );
        smallCtx.imageSmoothingEnabled = false;
        smallCtx.clearRect(0, 0, small.width, small.height);
        smallCtx.drawImage(
          img,
          box.x,
          box.y,
          box.width,
          box.height,
          0,
          0,
          small.width,
          small.height,
        );
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(small, dx, dy, dw, dh);
        step++;
        if (step < RESOLVE_LEVELS.length) {
          timer = window.setTimeout(draw, RESOLVE_STEP_MS);
        } else {
          timer = window.setTimeout(() => setPhase('fading'), RESOLVE_STEP_MS);
        }
      };
      draw();
    };
    img.onerror = () => setPhase('done');
    img.src = src;
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [src, phase]);

  if (phase === 'done') {
    return null;
  }
  return (
    <canvas
      ref={canvasRef}
      className={classNames(
        styles.reveal,
        phase === 'fading' && styles.revealFading,
      )}
      aria-hidden
      onTransitionEnd={() => setPhase('done')}
    />
  );
};

interface FirstShowingOnlyProps {
  /** The picture being shown. */
  id: string;
  /** The ids of the pictures that have already been shown. The caller owns
      this set, so it outlives this component. */
  shownIds: MutableRefObject<Set<string>>;
  children: ReactNode;
}

/**
 * Renders its children only the first time a picture is shown, by its id.
 * A picture's frame can be taken down and put back, and the reveal
 * animation inside it should not play again each time.
 */
export const FirstShowingOnly: FunctionComponent<FirstShowingOnlyProps> = ({
  id,
  shownIds,
  children,
}) => {
  // Decided once, when this component is created, so that marking the
  // picture as shown (below) does not hide the animation while it plays.
  const [firstShowing] = useState(() => !shownIds.current.has(id));
  useEffect(() => {
    shownIds.current.add(id);
  }, [shownIds, id]);
  return firstShowing ? <>{children}</> : null;
};

const SPARK_COUNT = 14;
const hueClass = (i: number) => wordStyles[`hue_${HUES[i % HUES.length]}`];
// The spark animation's length plus its longest delay (pixel-reveal.module.scss).
const BURST_MS = 900;

/** Sparks flying out from the middle of the frame, once. */
export const SparkleBurst: FunctionComponent = () => {
  const [done, setDone] = useState(reducedMotion());
  useEffect(() => {
    if (done) {
      return;
    }
    const timer = window.setTimeout(() => setDone(true), BURST_MS);
    return () => window.clearTimeout(timer);
  }, [done]);
  if (done) {
    return null;
  }
  return (
    <div className={styles.burst} aria-hidden>
      {Array.from({length: SPARK_COUNT}, (_, i) => {
        const angle = (i / SPARK_COUNT) * Math.PI * 2 + (i % 2) * 0.2;
        const distance = 38 + (i % 3) * 9;
        const style = {
          '--dx': `${Math.cos(angle) * distance}%`,
          '--dy': `${Math.sin(angle) * distance}%`,
          '--delay': `${(i % 4) * 30}ms`,
        } as CSSProperties;
        return (
          <span
            key={i}
            className={classNames(styles.spark, hueClass(i))}
            style={style}
          />
        );
      })}
    </div>
  );
};
