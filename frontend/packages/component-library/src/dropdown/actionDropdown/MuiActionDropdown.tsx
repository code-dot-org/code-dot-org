import {ButtonProps, IconButtonProps} from '@mui/material';
import classNames from 'classnames';
import {AriaAttributes} from 'react';

import {useCloseDropdownMenu} from '@/common/contexts/DropdownContext';
import {ComponentSizeXSToL} from '@/common/types';
import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';
import Tags from '@/tags';

import MuiCustomDropdown, {
  MuiCustomDropdownMenuPlacement,
  MuiCustomDropdownMenuVerticalPlacement,
} from '../MuiCustomDropdown';

import styles from './../muiCustomDropdown.module.scss';

export interface MuiActionDropdownOption {
  /** The row's React key. */
  value: string;
  /** The row's text. */
  label: string;
  /**
   * Disables the row's button and greys the row out.
   * @default false
   */
  isOptionDisabled?: boolean;
  /** Called when the row is chosen; the menu then closes. */
  onClick: () => void;
  /**
   * Draws the row in the error colours, for actions such as delete.
   * @default false
   */
  isOptionDestructive?: boolean;
  /** Font Awesome icon before the row's text. */
  icon: FontAwesomeV6IconProps;
  /** Short text shown in a tag after the label, e.g. "Beta". */
  tag?: string;
}

export interface MuiActionDropdownProps extends AriaAttributes {
  /**
   * Names the dropdown: the root's `id` is `<name>-dropdown` and the
   * trigger's `<name>-dropdown-button`. It must be unique on the page.
   */
  name: string;
  /** Class on the root, a MUI FormControl. */
  className?: string;
  /**
   * Trigger and row size.
   * @default 'm'
   */
  size?: ComponentSizeXSToL;
  /**
   * Aligns the menu with the root's start (`left`) or end (`right`) edge,
   * mirrored in RTL.
   * @default 'left'
   */
  menuPlacement?: MuiCustomDropdownMenuPlacement;
  /**
   * Opens the menu below (`bottom`) or above (`top`) the trigger.
   * @default 'bottom'
   */
  menuVerticalPlacement?: MuiCustomDropdownMenuVerticalPlacement;
  /**
   * Disables the trigger and every row.
   * @default false
   */
  disabled?: boolean;
  /**
   * The `IconButton` trigger's `aria-label` when `triggerButtonProps` sets
   * none.
   */
  labelText: string;
  /** One row per option, in order. */
  options: MuiActionDropdownOption[];
  /**
   * Props for the `IconButton` or `Button` trigger: its icon, text, variant
   * and colour.
   */
  triggerButtonProps?: ButtonProps | IconButtonProps;
  /**
   * Renders the trigger as a MUI `IconButton` (true) or `Button` (false).
   * @default true
   */
  useIconButton?: boolean;
}

const MuiActionDropdownMenu: React.FunctionComponent<
  Pick<MuiActionDropdownProps, 'options' | 'disabled'>
> = ({options, disabled}) => {
  const closeMenu = useCloseDropdownMenu();

  // Plain list rows, not MUI's MenuList and MenuItem; see "Deferred changes
  // (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md.
  return (
    <ul>
      {options.map(option => {
        const {
          value,
          label,
          onClick,
          isOptionDisabled,
          isOptionDestructive,
          tag,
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
            className={classNames(isOptionDisabled && styles.disabledRow)}
          >
            <button
              className={classNames(
                styles.dropdownMenuItem,
                isOptionDestructive && styles.destructiveDropdownMenuItem,
              )}
              disabled={isOptionDisabled || disabled}
              type="button"
              onClick={event => {
                if (!disabled) {
                  onClick();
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
              {tag && <Tags tagsList={[{label: tag}]} size="s" />}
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
 * * (see ./__tests__/MuiActionDropdown.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: ActionDropdown on `MuiCustomDropdown`, with a MUI
 * `IconButton` or `Button` trigger and a menu of action rows. It takes the
 * legacy `ActionDropdown` props unchanged. Choosing an enabled row calls its
 * `onClick`, closes the menu and returns focus to the trigger.
 */
const MuiActionDropdown: React.FunctionComponent<MuiActionDropdownProps> = ({
  name,
  className,
  labelText,
  options,
  disabled = false,
  menuPlacement = 'left',
  menuVerticalPlacement = 'bottom',
  size = 'm',
  triggerButtonProps,
  useIconButton = true,
  ...rest
}) => {
  return (
    <MuiCustomDropdown
      useMuiButtonAsTrigger={!useIconButton}
      useMuiIconButtonAsTrigger={useIconButton}
      name={name}
      className={className}
      labelText={labelText}
      disabled={disabled}
      menuPlacement={menuPlacement}
      menuVerticalPlacement={menuVerticalPlacement}
      size={size}
      {...rest}
      triggerButtonProps={triggerButtonProps}
    >
      <MuiActionDropdownMenu options={options} disabled={disabled} />
    </MuiCustomDropdown>
  );
};

export default MuiActionDropdown;
