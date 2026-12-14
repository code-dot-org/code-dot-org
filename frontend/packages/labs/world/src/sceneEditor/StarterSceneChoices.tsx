// The bar a starter level shows under the stage with nothing selected: the
// scene's picture, stretched or tiled, or with none, its color; and on a
// line of its own, how big the scene is
// (specs/STARTER_MODE_PLAN.md). The scene's counterpart to `StarterChoices`;
// it writes what the scene's inspector would (`BackgroundField`).

import {Button, Typography} from '@mui/material';

import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';

import {requestAppearanceImport} from '../appearance/appearanceImport';
import {label} from '../blockly/label';
import {ColorSwatch} from '../colorPicker/ColorField';
import {DEFAULT_SCENE_COLOR} from '../engine/core/sceneColor';

import styles from './sceneEditor.module.css';
import type {SceneSlotDoc} from './sceneModel';
import type {StarterSceneSize} from './starterChoices';
import type {StarterEffectChoice} from './starterEffects';
import {useAfterImport} from './useAfterImport';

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
  effect?: {
    current: string;
    choices: readonly StarterEffectChoice[];
    onChoose: (id: string) => void;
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
  sceneSize,
  onSceneSize,
}: StarterSceneChoicesProps) => {
  const importThen = useAfterImport(backgrounds, file =>
    onBackground({sprite: file}),
  );
  const picture = slot?.sprite || undefined;
  return (
    <div
      className={styles.starterChoices}
      role="group"
      aria-label="Change the background"
      data-testid="starter-scene-choices"
    >
      <div className={styles.starterChoice}>
        <Typography variant="body4" component="span" aria-hidden>
          Background
        </Typography>
        <SimpleDropdown
          name="starter-background"
          labelText="Background"
          isLabelVisible={false}
          size="xs"
          selectedValue={picture ?? ''}
          items={[
            {value: '', text: 'Color'},
            ...backgrounds.map(file => ({
              value: file,
              text: label(file.replace(/\.[^.]+$/, '')),
            })),
          ]}
          onChange={event => onBackground({sprite: event.target.value})}
        />
        {!picture && (
          <ColorSwatch
            className={styles.starterColor}
            label="Background color"
            value={color ?? DEFAULT_SCENE_COLOR}
            onValue={value => onColor(value || undefined)}
          />
        )}
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          startIcon={<FontAwesomeV6Icon iconName="image" iconStyle="solid" />}
          onClick={() =>
            importThen(() => requestAppearanceImport('background'), undefined)
          }
        >
          Get more…
        </Button>
      </div>
      {picture && (
        <div className={styles.starterChoice} role="group" aria-label="Fit">
          <Typography variant="body4" component="span" aria-hidden>
            Fit
          </Typography>
          <SegmentedButtons
            size="xs"
            selectedButtonValue={slot?.repeat ? 'tile' : 'stretch'}
            onChange={value => onBackground({repeat: value === 'tile'})}
            buttons={[
              {value: 'stretch', label: 'Stretch'},
              {value: 'tile', label: 'Tile'},
            ]}
          />
        </div>
      )}
      {effect && effect.choices.length > 0 && (
        <div className={styles.starterChoice}>
          <Typography variant="body4" component="span" aria-hidden>
            Effect
          </Typography>
          <SimpleDropdown
            name="starter-scene-effect"
            labelText="Scene effect"
            isLabelVisible={false}
            size="xs"
            selectedValue={effect.current}
            items={[{value: '', text: 'None'}, ...effect.choices]}
            onChange={event => effect.onChoose(event.target.value)}
          />
        </div>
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
