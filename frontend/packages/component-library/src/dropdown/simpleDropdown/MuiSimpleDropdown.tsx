import {
  FormControl,
  FormHelperText,
  FormLabel,
  InputBase,
  NativeSelect,
} from '@mui/material';
import classNames from 'classnames';
import {ChangeEvent, SelectHTMLAttributes, useEffect, useId} from 'react';

import {ComponentSizeXSToL} from '@/common/types';
import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';

import styles from './muiSimpleDropdown.module.scss';

interface MuiSimpleDropdownItem {
  /** The `<option>`'s `value`, also its React key. */
  value: string;
  /** The `<option>`'s text. */
  text: string;
  /** Disables the `<option>`. */
  disabled?: boolean;
}

export interface MuiSimpleDropdownProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'children'> {
  /**
   * One `<option>` per item. Ignored while `itemGroups` has any entry.
   * @default []
   */
  items?: MuiSimpleDropdownItem[];
  /**
   * One `<optgroup label>` per group, each holding its items as `<option>`s.
   * Wins over `items` when it has any entry.
   * @default []
   */
  itemGroups?: {
    label: string;
    groupItems: MuiSimpleDropdownItem[];
  }[];
  /**
   * The `<select>`'s `value`. Leave it out for an uncontrolled select; a
   * `value` attribute passed as well wins over it.
   */
  selectedValue?: string;
  /** Called with the `<select>`'s native change event; read `e.target.value`. */
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  /**
   * Text above the select, inside the wrapping `<label>`, or the `<select>`'s
   * `aria-label` when `isLabelVisible` is false.
   */
  labelText: string;
  /**
   * `thick` sets the selected value semi-bold, `thin` regular. A thin m
   * select takes its text colour from the surrounding text.
   * @default 'thick'
   */
  dropdownTextThickness?: 'thick' | 'thin';
  /**
   * Draws `labelText` above the select. When false nothing is drawn and the
   * text becomes the `<select>`'s `aria-label`; an `aria-label` passed as well
   * wins.
   * @default true
   */
  isLabelVisible?: boolean;
  /** The `<select>`'s `name`. UI tests select on it. */
  name: string;
  /**
   * The `<select>`'s `id`. The label needs none: it wraps the select, and no
   * id is generated for it.
   */
  id?: string;
  /**
   * Class on the wrapping `<label>`, not on the `<select>`. The theme
   * outranks a one-class rule. On the root, `label.yourClass` beats MUI's
   * FormControl styles but not the wrapper's `min-width` and `position`. The
   * theme's select rules carry three classes, four for size, colour and
   * state properties: `.yourClass
   * select:global(.MuiNativeSelect-select.MuiInputBase-input)` beats the
   * first.
   */
  className?: string;
  /**
   * Disables the `<select>` and dims it and the helper text. The label keeps
   * its colour.
   * @default false
   */
  disabled?: boolean;
  /**
   * Shades the select and renders it disabled: it cannot be changed, is
   * skipped by Tab and is left out of form submission. The error text, if
   * any, loses its error colour.
   * @default false
   */
  readOnly?: boolean;
  /**
   * `black` for light surfaces, `gray` for a stronger border. `white` is
   * deprecated and logs a warning: it draws a black select with white text,
   * for dark surfaces, and has no error border.
   * @default 'black'
   */
  color?: 'white' | 'black' | 'gray';
  /**
   * Select heights 1.5, 2, 2.5 and 3rem for xs, s, m and l, with matching
   * label, helper and chevron sizes.
   * @default 'm'
   */
  size?: ComponentSizeXSToL;
  /**
   * Font Awesome icon inside the select, before the value. Hidden from
   * assistive technology unless these props set `aria-hidden` themselves.
   */
  iconLeft?: FontAwesomeV6IconProps;
  /**
   * Text below the select; hidden while `errorMessage` is set. The label
   * wraps it, so it is part of the select's accessible name; with
   * `isLabelVisible` false it describes the select instead.
   */
  helperMessage?: string;
  /**
   * Font Awesome icon before `helperMessage`, drawn even without a message.
   * Hidden from assistive technology unless these props set `aria-hidden`
   * themselves.
   */
  helperIcon?: FontAwesomeV6IconProps;
  /**
   * Error text below the select, in place of `helperMessage`, after a
   * `circle-exclamation` icon. Sets `aria-invalid="true"` and, except on
   * `white` or `readOnly`, draws the error border. Reaches assistive
   * technology as `helperMessage` does.
   */
  errorMessage?: string;
  /**
   * Fixes the field at 18.75rem wide and cuts a long value off with an
   * ellipsis.
   * @default false
   */
  styleAsFormField?: boolean;
}

const MUI_SIZES = {
  xs: 'extraSmall',
  s: 'small',
  m: 'medium',
  l: 'large',
} as const;
const MUI_COLORS = {
  black: 'primary',
  gray: 'secondary',
  white: 'white',
} as const;

const ChevronIcon = ({className}: {className?: string}) => (
  <span className={className} aria-hidden="true" />
);

/**
 * ### Production-ready Checklist:
 * * (✔) implementation of component approved by design team;
 * * (✔) has storybook, covered with stories and documentation;
 * * (✔) has tests: test every prop, every state and every interaction that's js related;
 * * (see ./__tests__/MuiSimpleDropdown.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: SimpleDropdown on MUI `FormControl`, `FormLabel`,
 * `NativeSelect` over `InputBase`, and `FormHelperText`, styled by the shared
 * field overrides and `MuiNativeSelect` in CdoTheme. It takes the legacy
 * `SimpleDropdown` props unchanged and renders the legacy DOM: a `<label>`,
 * which takes `className`, wrapping the label text, the native `<select>` and
 * the helper or error text. Any other `<select>` attribute, `value`, `style`
 * and `aria-*` included, lands on the `<select>`.
 */
const MuiSimpleDropdown: React.FunctionComponent<MuiSimpleDropdownProps> = ({
  items = [],
  itemGroups = [],
  selectedValue,
  onChange,
  name,
  id,
  className,
  labelText,
  iconLeft,
  helperMessage,
  helperIcon,
  errorMessage,
  dropdownTextThickness = 'thick',
  isLabelVisible = true,
  disabled = false,
  readOnly = false,
  color = 'black',
  size = 'm',
  styleAsFormField = false,
  ['aria-describedby']: describedBy,
  ['aria-invalid']: ariaInvalid,
  ...rest
}) => {
  useEffect(() => {
    if (color === 'white') {
      console.warn(
        'SimpleDropdown: `white` variant is deprecated. Use `black` or `gray` and define theme context for light or dark.',
      );
    }
  }, [color]);

  // With the label hidden, aria-label replaces the name the wrapping <label>
  // gives, so the message has to describe the select instead.
  const messageId = useId();
  const describesMessage =
    !isLabelVisible && Boolean(errorMessage || helperMessage);
  const describedByIds =
    [describesMessage ? messageId : undefined, describedBy]
      .filter(Boolean)
      .join(' ') || undefined;
  const helperClassName = readOnly
    ? color === 'white'
      ? styles.readOnlyHelperWhite
      : styles.readOnlyHelper
    : undefined;

  // A wrapping <label> with no ids, not MUI's <label for> and generated ids;
  // see "Deferred changes" in DROPDOWN_MIGRATION_TO_MUI.md.
  return (
    <FormControl
      component="label"
      className={classNames(
        styles.dropdown,
        styles[`size-${size}`],
        styles[dropdownTextThickness],
        color === 'white' && styles.white,
        styleAsFormField && styles.styleAsFormField,
        className,
      )}
      color={MUI_COLORS[color]}
      size={MUI_SIZES[size]}
      // Read-only masks the error colours, as in the legacy dropdown.
      error={Boolean(errorMessage) && !readOnly}
    >
      {isLabelVisible && (
        <FormLabel component="span" className={styles.label}>
          {labelText}
        </FormLabel>
      )}

      <NativeSelect
        input={
          <InputBase
            className={styles.inputRoot}
            // For the MuiInputBase-readOnly class; a <select> takes no
            // readonly attribute, so inputProps drops it.
            readOnly={readOnly}
            inputProps={{readOnly: undefined}}
          />
        }
        IconComponent={ChevronIcon}
        id={id}
        name={name}
        value={selectedValue}
        onChange={onChange}
        // Disabled reaches InputBase, not FormControl, so the label does not
        // dim; see "Deferred changes" in DROPDOWN_MIGRATION_TO_MUI.md.
        disabled={disabled || readOnly}
        startAdornment={
          iconLeft && (
            <FontAwesomeV6Icon
              aria-hidden="true"
              {...iconLeft}
              className={classNames(styles.iconLeft, iconLeft.className)}
            />
          )
        }
        inputProps={{
          'aria-label': isLabelVisible ? undefined : labelText,
          ...rest,
          // A visible wrapping <label> already puts the message in the name;
          // RE-253 moves it to aria-describedby.
          'aria-describedby': describedByIds,
          // Replaces InputBase's own aria-invalid="false".
          'aria-invalid': errorMessage ? true : ariaInvalid,
        }}
      >
        {itemGroups.length > 0
          ? itemGroups.map(({label, groupItems}, index) => (
              <optgroup key={index} label={label}>
                {groupItems.map(({value, text, disabled}) => (
                  <option value={value} disabled={disabled} key={value}>
                    {text}
                  </option>
                ))}
              </optgroup>
            ))
          : items.map(({value, text, disabled}) => (
              <option value={value} disabled={disabled} key={value}>
                {text}
              </option>
            ))}
      </NativeSelect>

      {!errorMessage && (helperMessage || helperIcon) && (
        <FormHelperText
          component="div"
          disabled={disabled && !readOnly}
          className={helperClassName}
        >
          {helperIcon && (
            <FontAwesomeV6Icon aria-hidden="true" {...helperIcon} />
          )}
          {helperMessage && (
            <span id={describesMessage ? messageId : undefined}>
              {helperMessage}
            </span>
          )}
        </FormHelperText>
      )}

      {errorMessage && (
        <FormHelperText
          component="div"
          disabled={disabled && !readOnly}
          className={helperClassName}
        >
          <FontAwesomeV6Icon iconName="circle-exclamation" aria-hidden="true" />
          <span id={describesMessage ? messageId : undefined}>
            {errorMessage}
          </span>
        </FormHelperText>
      )}
    </FormControl>
  );
};

export default MuiSimpleDropdown;
