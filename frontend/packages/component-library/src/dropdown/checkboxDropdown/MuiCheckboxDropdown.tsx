import {Button} from '@mui/material';
import classNames from 'classnames';
import {AriaAttributes} from 'react';

import Checkbox from '@/checkbox';
import {useCloseDropdownMenu} from '@/common/contexts/DropdownContext';
import {ComponentSizeXSToL, DropdownColor} from '@/common/types';
import {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';

import MuiCustomDropdown, {
  MuiCustomDropdownMenuPlacement,
  MuiCustomDropdownMenuVerticalPlacement,
} from '../MuiCustomDropdown';

import styles from './../muiCustomDropdown.module.scss';

export interface MuiCheckboxDropdownOption {
  /** The checkbox's `name` and `value`; listed in `checkedOptions` when checked. */
  value: string;
  /** The checkbox's label, and its part of the trigger text. */
  label: string;
  /**
   * Disables the checkbox and greys the row out.
   * @default false
   */
  isOptionDisabled?: boolean;
}

interface BaseMuiCheckboxDropdownProps extends AriaAttributes {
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
   * rows, checkboxes and action buttons.
   * @default 'm'
   */
  size?: ComponentSizeXSToL;
  /**
   * Disables the trigger and every checkbox, and dims the helper text.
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
  /** One checkbox row per option, in order. */
  allOptions: MuiCheckboxDropdownOption[];
  /**
   * Values of the checked options. Any entry draws a `check-circle` in the
   * trigger.
   * @default []
   */
  checkedOptions: string[];
  /** Called with a checkbox's native change event; read `e.target.value`. */
  onChange: (args: React.ChangeEvent<HTMLInputElement>) => void;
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
   * Draws `labelText` above the trigger and the checked labels, joined by
   * ", ", in it, at 18.75rem wide.
   * @default false
   */
  styleAsFormField?: boolean;
}

type ActionClickEvent =
  | React.MouseEvent<HTMLButtonElement>
  | React.MouseEvent<HTMLAnchorElement>;

interface MuiCheckboxDropdownWithoutControlProps
  extends BaseMuiCheckboxDropdownProps {
  /** Leaves out the row of Select all, Clear all and Done buttons. */
  hideControls: true;
}

interface MuiCheckboxDropdownWithControlsProps
  extends BaseMuiCheckboxDropdownProps {
  /**
   * Leaves out the row of Select all, Clear all and Done buttons.
   * @default false
   */
  hideControls?: false;
  /** Called by the toggle while nothing is checked. */
  onSelectAll: (event: ActionClickEvent) => void;
  /** Called by the toggle while anything is checked. */
  onClearAll: (event: ActionClickEvent) => void;
  /** Shown on the toggle when nothing is selected. */
  selectAllText: string;
  /** Shown on the toggle when one or more options are selected. */
  clearAllText: string;
  /** Closes the menu. Selection count is appended when greater than zero, e.g. "Done (2)". */
  doneText: string;
}

export type MuiCheckboxDropdownProps =
  | MuiCheckboxDropdownWithoutControlProps
  | MuiCheckboxDropdownWithControlsProps;

function actionButtonSize(
  size: ComponentSizeXSToL,
): 'medium' | 'small' | 'extraSmall' {
  if (size === 'l') {
    return 'medium';
  }
  if (size === 'm') {
    return 'small';
  }
  return 'extraSmall';
}

const MuiCheckboxDropdownActionRow: React.FunctionComponent<{
  size: ComponentSizeXSToL;
  selectionCount: number;
  onSelectAll: (event: ActionClickEvent) => void;
  onClearAll: (event: ActionClickEvent) => void;
  selectAllText: string;
  clearAllText: string;
  doneText: string;
}> = ({
  size,
  selectionCount,
  onSelectAll,
  onClearAll,
  selectAllText,
  clearAllText,
  doneText,
}) => {
  const closeMenu = useCloseDropdownMenu();
  const hasSelection = selectionCount > 0;

  return (
    <div className={styles.bottomButtonsContainer}>
      <Button
        variant="text"
        color="secondary"
        size={actionButtonSize(size)}
        onClick={hasSelection ? onClearAll : onSelectAll}
      >
        {hasSelection ? clearAllText : selectAllText}
      </Button>
      <Button
        variant="contained"
        color="secondary"
        size={actionButtonSize(size)}
        onClick={event => closeMenu(event.currentTarget)}
      >
        {hasSelection ? `${doneText} (${selectionCount})` : doneText}
      </Button>
    </div>
  );
};

/**
 * ### Production-ready Checklist:
 * * (✔) implementation of component approved by design team;
 * * (✔) has storybook, covered with stories and documentation;
 * * (✔) has tests: test every prop, every state and every interaction that's js related;
 * * (see ./__tests__/MuiCheckboxDropdown.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: CheckboxDropdown on `MuiCustomDropdown`: a field-style
 * trigger and a menu of DSCO `Checkbox` rows, with a row of Select all or
 * Clear all and Done buttons pinned below them. It takes the legacy
 * `CheckboxDropdown` props unchanged.
 */
const MuiCheckboxDropdown: React.FunctionComponent<
  MuiCheckboxDropdownProps
> = ({
  name,
  className,
  labelText,
  labelType = 'thick',
  allOptions,
  checkedOptions = [],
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
    <MuiCustomDropdown
      name={name}
      className={classNames(
        !rest.hideControls && styles.pinnedActions,
        className,
      )}
      labelText={labelText}
      labelType={labelType}
      color={color}
      disabled={disabled}
      readOnly={readOnly}
      size={size}
      isSomeValueSelected={checkedOptions.length > 0}
      helperMessage={helperMessage}
      helperIcon={helperIcon}
      errorMessage={errorMessage}
      styleAsFormField={styleAsFormField}
      selectedValueText={checkedOptions
        ?.map(str => allOptions.find(opt => opt.value === str)?.label)
        .join(', ')}
      menuPlacement={menuPlacement}
      menuVerticalPlacement={menuVerticalPlacement}
      {...rest}
    >
      {/* Plain list rows, not MUI's MenuList and MenuItem; see "Deferred
          changes (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md. */}
      <ul>
        {allOptions.map(({value, label, isOptionDisabled}) => {
          const checked = checkedOptions.includes(value);
          const rowDisabled = disabled || isOptionDisabled;
          return (
            <li
              key={value}
              className={classNames(
                checked && styles.checkedRow,
                rowDisabled && styles.disabledCheckboxRow,
              )}
            >
              <Checkbox
                checked={checked}
                disabled={rowDisabled}
                onChange={onChange}
                size={size}
                name={value}
                value={value}
                label={label}
              />
            </li>
          );
        })}
      </ul>
      {!rest.hideControls && (
        <MuiCheckboxDropdownActionRow
          size={size}
          selectionCount={checkedOptions.length}
          onSelectAll={rest.onSelectAll}
          onClearAll={rest.onClearAll}
          selectAllText={rest.selectAllText}
          clearAllText={rest.clearAllText}
          doneText={rest.doneText}
        />
      )}
    </MuiCustomDropdown>
  );
};

export default MuiCheckboxDropdown;
