// The bar a starter level shows under the stage with nothing selected: the
// scene's picture, stretched or tiled, or with none, its color; and on a
// line of its own, how big the scene is
// (specs/STARTER_MODE_PLAN.md). The scene's counterpart to `StarterChoices`;
// it writes what the scene's inspector would (`BackgroundField`).

import {Typography} from '@mui/material';

import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';

import {ColorSwatch} from '../colorPicker/ColorField';
import {DEFAULT_SCENE_COLOR} from '../engine/core/sceneColor';

import styles from './sceneEditor.module.css';
import type {SceneSlotDoc} from './sceneModel';
import {StarterBackgroundButton} from './StarterBackgroundButton';
import type {StarterSceneSize} from './starterChoices';
import type {StarterDistance} from './starterDistance';
import {StarterEffectButton, type StarterEffect} from './StarterEffectButton';

export interface StarterSceneChoicesProps {
  /** The background as the scene says it, or nothing. */
  slot: SceneSlotDoc | undefined;
  /** The project's backgrounds, by file name. */
  backgrounds: readonly string[];
  onBackground: (change: Partial<SceneSlotDoc>) => void;
  /** The color behind everything, if the scene sets one. */
  color: string | undefined;
  onColor: (color: string | undefined) => void;
  /**
   * The scene's one effect, '' for none, and what could be chosen
   * (specs/SIMPLE_EFFECTS_PLAN.md). Absent leaves the choice off the bar.
   */
  effect?: StarterEffect;
  /**
   * How far behind the scene its picture is; absent where the camera has
   * nowhere to go and distance would not show.
   */
  distance?: {
    current: StarterDistance;
    onChoose: (to: StarterDistance) => void;
  };
  /** Undefined where it is none of the three. */
  sceneSize: StarterSceneSize | undefined;
  /** Resize the scene; absent leaves the size off the bar. */
  onSceneSize?: (size: StarterSceneSize) => void;
}

export const StarterSceneChoices = ({
  slot,
  backgrounds,
  onBackground,
  color,
  onColor,
  effect,
  distance,
  sceneSize,
  onSceneSize,
}: StarterSceneChoicesProps) => {
  const picture = slot?.sprite || undefined;
  return (
    <div
      className={styles.starterChoices}
      role="group"
      aria-label="Change the background"
      data-testid="starter-scene-choices"
    >
      <div className={styles.starterChoice}>
        <StarterBackgroundButton
          current={picture ?? ''}
          backgrounds={backgrounds}
          onChoose={file => onBackground({sprite: file})}
        />
        {!picture && (
          <ColorSwatch
            className={styles.starterColor}
            label="Background color"
            value={color ?? DEFAULT_SCENE_COLOR}
            onValue={value => onColor(value || undefined)}
          />
        )}
      </div>
      {picture && distance && (
        <div
          className={styles.starterChoice}
          role="group"
          aria-label="Background distance"
        >
          <Typography variant="body4" component="span" aria-hidden>
            Distance
          </Typography>
          <SegmentedButtons
            size="xs"
            selectedButtonValue={distance.current}
            onChange={value => distance.onChoose(value as StarterDistance)}
            buttons={[
              {value: 'close', label: 'Close'},
              {value: 'near', label: 'Near'},
              {value: 'far', label: 'Far'},
            ]}
          />
        </div>
      )}
      {effect && effect.choices.length > 0 && (
        <StarterEffectButton
          className={styles.starterChoice}
          effect={effect}
          label="Scene effect"
          name="starter-scene-effect"
        />
      )}
      {onSceneSize && (
        <>
          <span className={styles.starterBreak} aria-hidden />
          <div
            className={styles.starterChoice}
            role="group"
            aria-label="Scene size"
          >
            <Typography variant="body4" component="span" aria-hidden>
              Scene size
            </Typography>
            <SegmentedButtons
              size="xs"
              selectedButtonValue={sceneSize ?? ''}
              onChange={value => onSceneSize(value as StarterSceneSize)}
              buttons={[
                {value: 'small', label: 'Small'},
                {value: 'medium', label: 'Medium'},
                {value: 'large', label: 'Large'},
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
};
