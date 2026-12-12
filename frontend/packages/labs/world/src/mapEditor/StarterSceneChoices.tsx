// The bar a starter level shows under the stage with nothing selected: the
// scene's picture, stretched or tiled, or with none, its color; and on a
// line of its own, how big the map is
// (specs/STARTER_MODE_PLAN.md). The scene's counterpart to `StarterChoices`;
// it writes what the map's inspector would (`BackgroundField`).

import {Button, Typography} from '@mui/material';

import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';

import {requestAppearanceImport} from '../appearance/appearanceImport';
import {label} from '../blockly/label';
import {ColorSwatch} from '../colorPicker/ColorField';

import styles from './mapEditor.module.css';
import type {MapSlotDoc} from './mapModel';
import type {StarterMapSize} from './starterChoices';
import {useAfterImport} from './useAfterImport';

export interface StarterSceneChoicesProps {
  /** The background as the map says it, or nothing. */
  slot: MapSlotDoc | undefined;
  /** The project's backgrounds, by file name. */
  backgrounds: readonly string[];
  onBackground: (change: Partial<MapSlotDoc>) => void;
  /** The color behind everything, if the map sets one. */
  color: string | undefined;
  onColor: (color: string | undefined) => void;
  /** Undefined where it is none of the three. */
  mapSize: StarterMapSize | undefined;
  /** Resize the map; absent leaves the size off the bar. */
  onMapSize?: (size: StarterMapSize) => void;
}

export const StarterSceneChoices = ({
  slot,
  backgrounds,
  onBackground,
  color,
  onColor,
  mapSize,
  onMapSize,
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
            value={color ?? ''}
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
      {onMapSize && (
        <>
          <span className={styles.starterBreak} aria-hidden />
          <div
            className={styles.starterChoice}
            role="group"
            aria-label="Map size"
          >
            <Typography variant="body4" component="span" aria-hidden>
              Map size
            </Typography>
            <SegmentedButtons
              size="xs"
              selectedButtonValue={mapSize ?? ''}
              onChange={value => onMapSize(value as StarterMapSize)}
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
