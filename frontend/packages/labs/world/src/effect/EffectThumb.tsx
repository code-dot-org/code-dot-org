// An effect's small square: its first frame, and the effect running over it
// while `running`, as the Effects picker's rows draw it (`EffectPicker`).

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './effectThumb.module.css';
import {PreviewCanvas} from './preview/PreviewCanvas';
import type {EffectPreview} from './useEffectPreviews';

/** Its edge, in CSS pixels; `effectThumb.module.css` agrees. */
const THUMB = 40;

export interface EffectThumbProps {
  /** Undefined until it is drawn, or for an effect that cannot be read. */
  preview?: EffectPreview;
  texture: TexImageSource | null;
  running: boolean;
  label: string;
}

export const EffectThumb = ({
  preview,
  texture,
  running,
  label,
}: EffectThumbProps) => (
  <span className={styles.thumb} aria-hidden="true">
    {preview?.still ? (
      <img src={preview.still} alt="" />
    ) : (
      <FontAwesomeV6Icon iconName="wand-sparkles" iconStyle="solid" />
    )}
    {running && preview?.fragmentSource && (
      <PreviewCanvas
        className={styles.live}
        fragmentSource={preview.fragmentSource}
        texture={texture}
        parameters={preview.parameters}
        size={THUMB}
        label={label}
      />
    )}
  </span>
);
