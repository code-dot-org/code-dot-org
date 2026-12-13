// The bar a starter level shows under the stage for the selected placement:
// how big, which way, turned, in front or behind, and gone
// (specs/STARTER_MODE_PLAN.md). Choices, not handles. For a kind in hand it
// is the first three alone: what the next one put down will be.

import {Button, Typography} from '@mui/material';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';

import styles from './sceneEditor.module.css';
import type {StarterFacing, StarterSize} from './starterChoices';

export interface StarterChoicesProps {
  /** What the placement is called, for the bar's name. */
  name: string;
  /** Undefined where its size is none of the three. */
  size: StarterSize | undefined;
  facing: StarterFacing;
  onSize: (size: StarterSize) => void;
  onFacing: (facing: StarterFacing) => void;
  onTurn: () => void;
  /** These three for a placement; a kind in hand has none of them. */
  onFront?: () => void;
  onBack?: () => void;
  onRemove?: () => void;
  /** What the bar is called, where it is not changing a placement. */
  label?: string;
}

export const StarterChoices = ({
  name,
  size,
  facing,
  onSize,
  onFacing,
  onTurn,
  onFront,
  onBack,
  onRemove,
  label,
}: StarterChoicesProps) => (
  <div
    className={styles.starterChoices}
    role="group"
    aria-label={label ?? `Change ${name}`}
    data-testid="starter-choices"
  >
    <div className={styles.starterChoice} role="group" aria-label="Size">
      <Typography variant="body4" component="span" aria-hidden>
        Size
      </Typography>
      <SegmentedButtons
        size="xs"
        // None of the three: nothing is marked, and picking one replaces it.
        selectedButtonValue={size ?? ''}
        onChange={value => onSize(value as StarterSize)}
        buttons={[
          {value: 'small', label: 'Small'},
          {value: 'medium', label: 'Medium'},
          {value: 'big', label: 'Large'},
        ]}
      />
    </div>
    <div className={styles.starterChoice} role="group" aria-label="Facing">
      <Typography variant="body4" component="span" aria-hidden>
        Facing
      </Typography>
      <SegmentedButtons
        size="xs"
        selectedButtonValue={facing}
        onChange={value => onFacing(value as StarterFacing)}
        buttons={[
          {value: 'left', label: 'Left'},
          {value: 'right', label: 'Right'},
        ]}
      />
    </div>
    <Button
      variant="outlined"
      color="secondary"
      size="small"
      startIcon={
        <FontAwesomeV6Icon iconName="rotate-right" iconStyle="solid" />
      }
      onClick={onTurn}
    >
      Turn
    </Button>
    {onFront && (
      <Button
        variant="outlined"
        color="secondary"
        size="small"
        onClick={onFront}
      >
        To front
      </Button>
    )}
    {onBack && (
      <Button
        variant="outlined"
        color="secondary"
        size="small"
        onClick={onBack}
      >
        To back
      </Button>
    )}
    {onRemove && (
      <Button
        variant="outlined"
        color="secondary"
        size="small"
        startIcon={<FontAwesomeV6Icon iconName="trash" iconStyle="solid" />}
        onClick={onRemove}
      >
        Remove
      </Button>
    )}
  </div>
);
