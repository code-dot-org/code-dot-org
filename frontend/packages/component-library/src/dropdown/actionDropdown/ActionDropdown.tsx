import {
  ButtonProps as MuiButtonProps,
  IconButtonProps as MuiIconButtonProps,
} from '@mui/material';
import classNames from 'classnames';
import {AriaAttributes} from 'react';

import {useCloseDropdownMenu} from '@/common/contexts/DropdownContext';
import {ComponentSizeXSToL} from '@/common/types';
import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';
import Tags from '@/tags';

import CustomDropdown, {
  CustomDropdownMenuPlacement,
  CustomDropdownMenuVerticalPlacement,
  CustomDropdownOption,
} from '../CustomDropdown';

import moduleStyles from './../customDropdown.module.scss';

/**
 * @deprecated Use `MuiActionDropdownOption` from `@code-dot-org/component-library/dropdown/actionDropdown`.
 * Codemod: `codemods/menuDropdowns-to-mui.ts` in `frontend/packages/component-library`.
 */
export interface ActionDropdownOption extends CustomDropdownOption {
  onClick: () => void;
  isOptionDestructive?: boolean;
  icon: FontAwesomeV6IconProps;
  /** Short text shown in a tag after the label, e.g. "Beta" */
  tag?: string;
}

/**
 * @deprecated Use `MuiActionDropdownProps` from `@code-dot-org/component-library/dropdown`.
 * Codemod: `codemods/menuDropdowns-to-mui.ts` in `frontend/packages/component-library`.
 */
export interface ActionDropdownProps extends AriaAttributes {
  /** ActionDropdown name.
   * Name of the dropdown, used as unique identifier of the dropdown's HTML element */
  name: string;
  /** ActionDropdown custom class name */
  className?: string;
  /** ActionDropdown size */
  size?: ComponentSizeXSToL;
  /** ActionDropdown Menu placement */
  menuPlacement?: CustomDropdownMenuPlacement;
  /** ActionDropdown menu vertical placement */
  menuVerticalPlacement?: CustomDropdownMenuVerticalPlacement;
  /** ActionDropdown disabled state */
  disabled?: boolean;
  /** ActionDropdown label
   * The user-facing label of the dropdown */
  labelText: string;
  /** ActionDropdown options */
  options: ActionDropdownOption[];
  /** ActionDropdown trigger button props */
  triggerButtonProps?: MuiButtonProps | MuiIconButtonProps;
  /** Whether to use MUI IconButton (true, default) or MUI Button (false) as trigger
   * @default true */
  useIconButton?: boolean;
}

const ActionDropdownMenu: React.FunctionComponent<
  Pick<ActionDropdownProps, 'options' | 'disabled'>
> = ({options, disabled}) => {
  const closeMenu = useCloseDropdownMenu();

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
          <li key={value}>
            <button
              className={classNames(
                moduleStyles.dropdownMenuItem,
                isOptionDisabled && moduleStyles.disabledDropdownMenuItem,
                isOptionDestructive && moduleStyles.destructiveDropdownMenuItem,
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
 * * (see ./__tests__/ActionDropdown.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: Action Dropdown Component.
 * Used to render dropdowns with a menu/list of different actions.
 *
 * @deprecated Use `MuiActionDropdown` from `@code-dot-org/component-library/dropdown`; it takes the same props.
 * Codemod: `codemods/menuDropdowns-to-mui.ts` in `frontend/packages/component-library`.
 * See `src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md`.
 */
const ActionDropdown: React.FunctionComponent<ActionDropdownProps> = ({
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
    <CustomDropdown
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
      <ActionDropdownMenu options={options} disabled={disabled} />
    </CustomDropdown>
  );
};

export default ActionDropdown;
