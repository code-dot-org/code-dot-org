// A color in a side panel: the design system's text field holding the hex,
// with a swatch inside its left edge that opens the lab's picker
// (`buildColorPicker`) in a popover. MUI's Popover holds the focus inside it,
// closes on Escape or a click outside, and gives the focus back to the swatch.
//
// `ColorSwatch` is the swatch alone, for a surface with no room for a field
// (an effect node).

import {Popover} from '@mui/material';
import classNames from 'classnames';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import TextField from '@code-dot-org/component-library/textField';
import {useMaybeLevelProperties} from '@code-dot-org/lab/contexts';

import {usesSimpleColors, type WorldLevelProperties} from '../levelData';

import {buildColorPicker} from './buildColorPicker';
import styles from './colorField.module.css';
import {cssOf, parseColor} from './colorValue';

interface PickerProps {
  label: string;
  value: string;
  alpha: boolean;
  disabled: boolean;
  onValue: (value: string) => void;
  /** Picking has ended: the popover closed. */
  onSettle?: () => void;
}

/** The swatch button and the popover it opens. */
const SwatchButton = ({
  label,
  value,
  alpha,
  disabled,
  onValue,
  onSettle,
  name,
  className,
  children,
}: PickerProps & {name?: string; className?: string; children?: ReactNode}) => {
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
  const close = () => {
    setAnchor(null);
    onSettle?.();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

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
      onDone: () => closeRef.current(),
    });
    holder.replaceChildren(picker.element);
    picker.focus();
    return () => holder.replaceChildren();
  }, [holder, alpha, simple, label]);

  const shown = parseColor(value);
  const opacity =
    alpha && shown ? `, ${Math.round(shown.alpha * 100)} percent opaque` : '';

  return (
    <>
      <button
        type="button"
        name={name}
        className={className}
        disabled={disabled}
        aria-label={`Pick ${label}: ${value || 'none'}${opacity}`}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        onClick={event => setAnchor(event.currentTarget)}
      >
        <span
          className={styles.fill}
          style={shown ? {background: cssOf(shown)} : undefined}
        />
        {children}
      </button>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{vertical: 'bottom', horizontal: 'left'}}
        transformOrigin={{vertical: 'top', horizontal: 'left'}}
        slotProps={{
          paper: {role: 'dialog', 'aria-label': `${label} color`},
        }}
      >
        <div ref={setHolder} />
      </Popover>
    </>
  );
};

export interface ColorFieldProps {
  name: string;
  label: string;
  /** `#rrggbb`, or `#rrggbbaa` when `alpha`; empty when `onClear` allows none. */
  value: string;
  /** The color has an opacity to choose as well. */
  alpha?: boolean;
  disabled?: boolean;
  /** Every change, picked or typed. */
  onValue: (value: string) => void;
  /** A change has ended: the popover closed or the typed hex was taken. */
  onSettle?: () => void;
  /** Emptying the field means no color, rather than a mistake. */
  onClear?: () => void;
  /** Shown in an empty field. */
  placeholder?: string;
  /** Named by `aria-label` rather than a label drawn above it. */
  hideLabel?: boolean;
  className?: string;
}

const typedFits = (text: string, alpha: boolean) =>
  parseColor(text) !== undefined && (alpha || text.length !== 9);

export const ColorField = ({
  name,
  label,
  value,
  alpha = false,
  disabled = false,
  onValue,
  onSettle,
  onClear,
  placeholder,
  hideLabel = false,
  className,
}: ColorFieldProps) => {
  const errorId = useId();
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  // What the file says, once it says something else.
  useEffect(() => {
    setDraft(value);
    setInvalid(false);
  }, [value]);

  const commit = () => {
    const text = draft.trim().toLowerCase();
    if (!text && onClear) {
      setInvalid(false);
      if (value) {
        onClear();
      }
      return;
    }
    if (!typedFits(text, alpha)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDraft(text);
    if (text !== value.toLowerCase()) {
      onValue(text);
      onSettle?.();
    }
  };

  return (
    <div className={classNames(styles.field, className)}>
      <div className={styles.control}>
        <TextField
          name={name}
          label={hideLabel ? undefined : label}
          aria-label={hideLabel ? label : undefined}
          size="s"
          className={styles.text}
          value={draft}
          placeholder={placeholder}
          disabled={disabled}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            setDraft(event.target.value)
          }
          onBlur={commit}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === 'Enter') {
              (event.target as HTMLInputElement).blur();
            }
          }}
        />
        <SwatchButton
          name={`${name}-swatch`}
          className={styles.swatch}
          label={label}
          value={value}
          alpha={alpha}
          disabled={disabled}
          onValue={onValue}
          onSettle={onSettle}
        />
      </div>
      {invalid && (
        <span id={errorId} className={styles.error}>
          {alpha
            ? 'Type # and six digits, or eight with the opacity, from 0 to 9 and a to f.'
            : 'Type # and six digits from 0 to 9 and a to f.'}
        </span>
      )}
    </div>
  );
};

export interface ColorSwatchProps {
  label: string;
  value: string;
  alpha?: boolean;
  disabled?: boolean;
  onValue: (value: string) => void;
  onSettle?: () => void;
  className?: string;
}

export const ColorSwatch = ({
  label,
  value,
  alpha = false,
  disabled = false,
  onValue,
  onSettle,
  className,
}: ColorSwatchProps) => (
  <SwatchButton
    className={classNames(styles.bare, className)}
    label={label}
    value={value}
    alpha={alpha}
    disabled={disabled}
    onValue={onValue}
    onSettle={onSettle}
  />
);
