// A color in a side panel: its swatch, which opens the lab's picker
// (`buildColorPicker`) in a popover. MUI's Popover holds the focus inside it,
// closes on Escape or a click outside, and gives the focus back to the swatch.

import {Popover} from '@mui/material';
import {useEffect, useRef, useState} from 'react';

import {useMaybeLevelProperties} from '@code-dot-org/lab/contexts';

import {usesSimpleColors, type WorldLevelProperties} from '../levelData';

import {buildColorPicker} from './buildColorPicker';
import styles from './colorField.module.css';
import {cssOf, parseColor, type PickedColor} from './colorValue';

export interface ColorFieldProps {
  name: string;
  label: string;
  /** `#rrggbb`, or `#rrggbbaa` when `alpha`. */
  value: string;
  /** The color has an opacity to choose as well. */
  alpha?: boolean;
  disabled?: boolean;
  onValue: (value: string) => void;
}

export const ColorField = ({
  name,
  label,
  value,
  alpha = false,
  disabled = false,
  onValue,
}: ColorFieldProps) => {
  const simple = usesSimpleColors(
    useMaybeLevelProperties<WorldLevelProperties>(),
  );
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [holder, setHolder] = useState<HTMLDivElement | null>(null);
  // The picker reports every move; the latest handler is the one to call.
  const onValueRef = useRef(onValue);
  onValueRef.current = onValue;
  // Read when the picker opens, so a value the picker itself sent does not
  // rebuild it under the pointer.
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!holder) {
      return;
    }
    const picker = buildColorPicker({
      value: valueRef.current,
      alpha,
      simple,
      label,
      onChange: next => onValueRef.current(next),
      onDone: () => setAnchor(null),
    });
    holder.replaceChildren(picker.element);
    picker.focus();
    return () => holder.replaceChildren();
  }, [holder, alpha, simple, label]);

  const shown: PickedColor = parseColor(value) ?? {
    rgb: [255, 255, 255],
    alpha: 1,
  };
  const opacity = alpha
    ? `, ${Math.round(shown.alpha * 100)} percent opaque`
    : '';

  return (
    <div className={styles.field}>
      <span>{label}</span>
      <button
        type="button"
        name={name}
        className={styles.swatch}
        disabled={disabled}
        aria-label={`${label}: ${value}${opacity}`}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        onClick={event => setAnchor(event.currentTarget)}
      >
        <span className={styles.fill} style={{background: cssOf(shown)}} />
      </button>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{vertical: 'bottom', horizontal: 'right'}}
        transformOrigin={{vertical: 'top', horizontal: 'right'}}
        slotProps={{
          paper: {role: 'dialog', 'aria-label': `${label} color`},
        }}
      >
        <div ref={setHolder} />
      </Popover>
    </div>
  );
};
