import {useMemo, useState} from 'react';

import styles from './PreviewCanvas.module.css';
import type {ShaderPreviewParameterValue} from './ShaderPreview';
import {useShaderPreview} from './useShaderPreview';

export interface PreviewCanvasProps {
  fragmentSource: string | null;
  texture: TexImageSource | null;
  parameters?: ReadonlyMap<string, ShaderPreviewParameterValue>;
  /** Edge length in CSS pixels. Previews are square, matching the spec's boxes. */
  size?: number;
  paused?: boolean;
  /** Called once the canvas has drawn — see `useShaderPreview`. */
  onFirstFrame?: () => void;
  /**
   * Filled with a function returning the current frame as a PNG.
   *
   * For a caller that replaces this canvas with a picture and wants the seam to
   * be invisible: the picture it leaves behind can be the frame that was there.
   */
  snapshotRef?: React.MutableRefObject<
    ((target: HTMLCanvasElement) => boolean) | null
  >;
  /** Describes what is being previewed, for screen readers. */
  label: string;
  className?: string;
}

/**
 * A square canvas running one compiled effect.
 *
 * Used for the output row and for every node's "eye" thumbnail, which is why
 * it takes a fragment source rather than a document — the inspector compiles a
 * different shader for the same graph.
 */
export function PreviewCanvas({
  fragmentSource,
  texture,
  parameters,
  size = 128,
  paused,
  onFirstFrame,
  snapshotRef,
  label,
  className,
}: PreviewCanvasProps) {
  // Where the pointer is over the canvas, 0 to 1 as UV is, for an actor
  // setting to follow; none while it is away.
  const [pointer, setPointer] = useState<[number, number] | null>(null);
  const following = useMemo(() => {
    if (!pointer || ![...(parameters?.values() ?? [])].some(p => p.follows)) {
      return parameters;
    }
    return new Map(
      [...parameters!].map(([name, value]) => [
        name,
        value.follows ? {...value, value: pointer} : value,
      ]),
    );
  }, [parameters, pointer]);
  const {canvasRef, error, snapshotInto} = useShaderPreview({
    fragmentSource,
    texture,
    parameters: following,
    paused,
    onFirstFrame,
  });
  if (snapshotRef) {
    snapshotRef.current = snapshotInto;
  }

  return (
    <div
      className={className ? `${styles.wrapper} ${className}` : styles.wrapper}
      style={{width: size, height: size}}
      // The rendered result is the image, so the label belongs on the wrapper;
      // the canvas element itself carries no meaning for a screen reader.
      role="img"
      aria-label={label}
      onPointerMove={event => {
        const box = event.currentTarget.getBoundingClientRect();
        setPointer([
          (event.clientX - box.left) / box.width,
          1 - (event.clientY - box.top) / box.height,
        ]);
      }}
      onPointerLeave={() => setPointer(null)}
    >
      <canvas
        ref={canvasRef}
        // Backing store matches the display size; effects are cheap enough that
        // there is no reason to render below it.
        width={size}
        height={size}
        className={styles.canvas}
        aria-hidden="true"
      />
      {error && (
        <p className={styles.error} role="status">
          {error.message}
        </p>
      )}
    </div>
  );
}
