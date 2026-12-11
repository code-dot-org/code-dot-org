// A built character playing in the frame, one pose at a time, the pose's
// name in the corner (after Quest Builder's views/AnimatedSheetPreview):
// idling a few times, walking a few strides, then one jump, up and down.

import {useEffect, useMemo, useRef, useState} from 'react';

import {CHARACTER_FRAMES} from './imageCache';

import styles from './buildPicture.module.scss';

const at = (name: (typeof CHARACTER_FRAMES)[number]) =>
  CHARACTER_FRAMES.indexOf(name);

/** Each pose's frames, how long each is held, and how many times it plays. */
const TURNS = [
  {
    name: 'Idle',
    frames: [at('idling'), at('base')],
    seconds: 20 / 30,
    times: 2,
  },
  {
    name: 'Walk',
    frames: [at('base'), at('walking')],
    seconds: 8 / 30,
    times: 6,
  },
  {name: 'Jump', frames: [at('jumping'), at('landing')], seconds: 1, times: 1},
];

export interface CharacterPreviewProps {
  /** The strip. */
  src: string;
  /** Its square cell. */
  cell: number;
  /** What it is, for a screen reader. */
  label: string;
}

export const CharacterPreview = ({src, cell, label}: CharacterPreviewProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pose, setPose] = useState(TURNS[0].name);
  const plan = useMemo(
    () =>
      TURNS.flatMap(turn =>
        Array.from({length: turn.times * turn.frames.length}, (_, i) => ({
          name: turn.name,
          frame: turn.frames[i % turn.frames.length],
          seconds: turn.seconds,
        })),
      ),
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      return undefined;
    }
    const image = new Image();
    let timer = 0;
    let cancelled = false;
    let step = 0;
    const draw = () => {
      const now = plan[step % plan.length];
      setPose(now.name);
      ctx.clearRect(0, 0, cell, cell);
      ctx.drawImage(image, now.frame * cell, 0, cell, cell, 0, 0, cell, cell);
      step++;
      timer = window.setTimeout(draw, now.seconds * 1000);
    };
    image.onload = () => {
      if (!cancelled) {
        draw();
      }
    };
    image.src = src;
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [src, cell, plan]);

  return (
    <div className={styles.sheetPreview} role="img" aria-label={label}>
      <canvas ref={canvasRef} width={cell} height={cell} aria-hidden />
      <span className={styles.sheetPreviewCaption} aria-hidden>
        {pose}
      </span>
    </div>
  );
};
