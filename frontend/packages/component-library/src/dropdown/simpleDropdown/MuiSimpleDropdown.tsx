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
  value: string;
  text: string;
  disabled?: boolean;
}

export interface MuiSimpleDropdownProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'children'> {
  /**
   * Options. Ignored when `itemGroups` has entries.
   * @default []
   */
  items?: MuiSimpleDropdownItem[];
  /**
   * Options grouped under `<optgroup>` labels. Wins over `items`.
   * @default []
   */
  itemGroups?: {
    label: string;
    groupItems: MuiSimpleDropdownItem[];
  }[];
  /** Selected value. Leave it out for an uncontrolled select. */
  selectedValue?: string;
  /** Change handler; read `event.target.value`. */
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  /** Label text, or the `aria-label` when `isLabelVisible` is false. */
  labelText: string;
  /**
   * Weight of the selected value: semi-bold or regular.
   * @default 'thick'
   */
  dropdownTextThickness?: 'thick' | 'thin';
  /**
   * Shows the label. When false, `labelText` becomes the `aria-label`.
   * @default true
   */
  isLabelVisible?: boolean;
  /** The select's `name`. */
  name: string;
  /** The select's `id`. */
  id?: string;
  /** Class on the wrapping `<label>`, not on the `<select>`. */
  className?: string;
  /**
   * Disables the select.
   * @default false
   */
  disabled?: boolean;
  /**
   * Shades the select and disables it, so it is skipped by Tab and left out
   * of form submission.
   * @default false
   */
  readOnly?: boolean;
  /**
   * `black` for light surfaces, `gray` for a stronger border. `white`, for
   * dark surfaces, is deprecated.
   * @default 'black'
   */
  color?: 'white' | 'black' | 'gray';
  /**
   * Select size.
   * @default 'm'
   */
  size?: ComponentSizeXSToL;
  /** Icon inside the select, before the value. */
  iconLeft?: FontAwesomeV6IconProps;
  /** Text below the select. Hidden while `errorMessage` is set. */
  helperMessage?: string;
  /** Icon before `helperMessage`. */
  helperIcon?: FontAwesomeV6IconProps;
  /** Error text below the select. Marks the select invalid. */
  errorMessage?: string;
  /**
   * Fixes the width at 18.75rem and ends a long value with an ellipsis.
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
 * * (✔) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: SimpleDropdown on MUI `FormControl` and `NativeSelect`,
 * styled by CdoTheme. It takes the legacy props and renders the legacy DOM;
 * other `<select>` attributes land on the `<select>`.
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

  // A hidden label leaves the message out of the name, so it describes instead.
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

  // A wrapping <label> with no ids, as legacy; see the plan's Deferred changes.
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
            // For the MuiInputBase-readOnly class; <select> has no readonly.
            readOnly={readOnly}
            inputProps={{readOnly: undefined}}
          />
        }
        IconComponent={ChevronIcon}
        id={id}
        name={name}
        value={selectedValue}
        onChange={onChange}
        // Not on FormControl, so the label keeps its colour, as legacy.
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
          // A visible label already names the message; RE-253 changes that.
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
