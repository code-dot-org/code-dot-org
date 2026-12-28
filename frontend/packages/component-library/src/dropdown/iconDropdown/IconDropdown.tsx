import classNames from 'classnames';
import {AriaAttributes} from 'react';

import {useCloseDropdownMenu} from '@/common/contexts/DropdownContext';
import {ComponentSizeXSToL, DropdownColor} from '@/common/types';
import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';

import CustomDropdown, {
  CustomDropdownMenuPlacement,
  CustomDropdownMenuVerticalPlacement,
} from '../CustomDropdown';

import styles from './../customDropdown.module.scss';

export interface IconDropdownOption {
  /** Identifies the option; compared with `selectedOption.value`. */
  value: string;
  /** The row's text, and the trigger's with `styleAsFormField`. */
  label: string;
  /**
   * Disables the row's button and greys the row out.
   * @default false
   */
  isOptionDisabled?: boolean;
  /** Font Awesome icon before the row's text, and in the trigger. */
  icon: FontAwesomeV6IconProps;
}

export interface IconDropdownProps extends AriaAttributes {
  /**
   * Names the dropdown: the root's `id` is `<name>-dropdown`, the trigger's
   * `<name>-dropdown-button`, and the default trigger `aria-label` is
   * `<name> filter dropdown`. It must be unique on the page.
   */
  name: string;
  /** Class on the root, a MUI FormControl. */
  className?: string;
  /**
   * `black` for light surfaces, `gray` for a stronger border and no error
   * border. `white` is deprecated and logs a warning.
   * @default 'black'
   */
  color?: DropdownColor;
  /**
   * Trigger heights 1.5, 2, 2.5 and 3rem for xs, s, m and l, with matching
   * rows.
   * @default 'm'
   */
  size?: ComponentSizeXSToL;
  /**
   * Disables the trigger and every row, and dims the helper text.
   * @default false
   */
  disabled?: boolean;
  /**
   * Shades the trigger and renders it disabled: it cannot open and is
   * skipped by Tab.
   * @default false
   */
  readOnly?: boolean;
  /** The trigger's text, or the label above it with `styleAsFormField`. */
  labelText: string;
  /**
   * `thick` sets the trigger text semi-bold, `thin` regular.
   * @default 'thick'
   */
  labelType?: 'thick' | 'thin';
  /** One row per option, in order. */
  options: IconDropdownOption[];
  /**
   * The chosen option: its row is marked selected and its icon shows in the
   * trigger, with its label too under `styleAsFormField`.
   */
  selectedOption: IconDropdownOption;
  /** Called with the chosen option; the menu then closes. */
  onChange: (option: IconDropdownOption) => void;
  /**
   * Aligns the menu with the root's start (`left`) or end (`right`) edge,
   * mirrored in RTL.
   * @default 'left'
   */
  menuPlacement?: CustomDropdownMenuPlacement;
  /**
   * Opens the menu below (`bottom`) or above (`top`) the trigger.
   * @default 'bottom'
   */
  menuVerticalPlacement?: CustomDropdownMenuVerticalPlacement;
  /** Text below the trigger; hidden while `errorMessage` is set. */
  helperMessage?: string;
  /** Font Awesome icon before `helperMessage`, drawn even without a message. */
  helperIcon?: FontAwesomeV6IconProps;
  /**
   * Error text below the trigger, in place of `helperMessage`. Draws the
   * error border, except on `gray` or `readOnly`.
   */
  errorMessage?: string;
  /**
   * Draws `labelText` above the trigger and the selected label in it, at
   * 18.75rem wide.
   * @default false
   */
  styleAsFormField?: boolean;
}

const IconDropdownMenu: React.FunctionComponent<
  Pick<IconDropdownProps, 'options' | 'onChange' | 'disabled'> & {
    selectedValue?: string;
  }
> = ({options, selectedValue, onChange, disabled}) => {
  const closeMenu = useCloseDropdownMenu();

  // Plain list rows, not MUI's MenuList and MenuItem; see "Deferred changes
  // (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md.
  return (
    <ul>
      {options.map(option => {
        const {
          value,
          label,
          isOptionDisabled,
          icon: {
            iconName,
            iconStyle,
            title: iconTitle,
            className: iconClassName,
          },
        } = option;
        return (
          <li
            key={value}
            className={classNames(
              isOptionDisabled && styles.disabledRow,
              selectedValue === value && styles.selectedRow,
            )}
          >
            <button
              className={styles.dropdownMenuItem}
              disabled={isOptionDisabled || disabled}
              type="button"
              onClick={event => {
                if (!disabled && !isOptionDisabled) {
                  onChange(option);
                  closeMenu(event.currentTarget);
                }
              }}
            >
              <FontAwesomeV6Icon
                iconName={iconName}
                iconStyle={iconStyle}
                title={iconTitle}
                className={iconClassName}
              />
              <span>{label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};

/**
 * ### Production-ready Checklist:
 * * (✔) implementation of component approved by design team;
 * * (✔) has storybook, covered with stories and documentation;
 * * (✔) has tests: test every prop, every state and every interaction that's js related;
 * * (see ./__tests__/IconDropdown.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: IconDropdown on `CustomDropdown`: a field-style trigger
 * showing the selected option's icon, and a menu of icon rows. It takes the
 * DSCO component's props unchanged. Choosing an enabled row calls
 * `onChange`, closes the menu and returns focus to the trigger.
 */
const IconDropdown: React.FunctionComponent<IconDropdownProps> = ({
  name,
  className,
  labelText,
  labelType = 'thick',
  options,
  selectedOption,
  onChange,
  disabled = false,
  readOnly = false,
  color = 'black',
  size = 'm',
  helperMessage,
  helperIcon,
  errorMessage,
  styleAsFormField = false,
  menuPlacement = 'left',
  menuVerticalPlacement = 'bottom',
  ...rest
}) => {
  return (
    <CustomDropdown
      name={name}
      className={className}
      labelText={labelText}
      labelType={labelType}
      disabled={disabled}
      readOnly={readOnly}
      color={color}
      icon={selectedOption?.icon}
      size={size}
      helperMessage={helperMessage}
      helperIcon={helperIcon}
      errorMessage={errorMessage}
      styleAsFormField={styleAsFormField}
      selectedValueText={selectedOption?.label}
      menuPlacement={menuPlacement}
      menuVerticalPlacement={menuVerticalPlacement}
      {...rest}
    >
      <IconDropdownMenu
        options={options}
        selectedValue={selectedOption?.value}
        onChange={onChange}
        disabled={disabled}
      />
    </CustomDropdown>
  );
};

export default IconDropdown;
