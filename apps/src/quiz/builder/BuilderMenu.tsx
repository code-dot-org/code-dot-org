import {useDropdownContext} from '@code-dot-org/component-library/common/contexts';
import {MuiCustomDropdown as CustomDropdown} from '@code-dot-org/component-library/dropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Tooltip} from '@mui/material';
import classNames from 'classnames';
import React from 'react';

import DisabledReason, {ariaDisabledProps} from './DisabledReason';

import styles from './builder-menu.module.scss';

export interface BuilderMenuItem {
  label: string;
  onClick: () => void;
  iconName?: string;
  // Group labels are hidden from screen readers, so name the item fully.
  ariaLabel?: string;
  disabled?: boolean;
  // Turns the item off but keeps it focusable, to show this in a tooltip.
  disabledReason?: string;
  destructive?: boolean;
}

export type BuilderMenuEntry =
  | BuilderMenuItem
  | {groupLabel: string}
  | 'separator';

interface BuilderMenuProps {
  // Unique per instance; CustomDropdown uses it as the element id.
  name: string;
  // The trigger's accessible name, e.g. "Question options".
  label: string;
  entries: BuilderMenuEntry[];
  disabled?: boolean;
  // Keeps the menu shut but its trigger focusable, to show this in a tooltip.
  disabledReason?: string;
  // A filled "+" trigger instead of "…".
  isAddMenu?: boolean;
}

// Must render inside CustomDropdown to reach the context that closes it.
const MenuItem: React.FunctionComponent<BuilderMenuItem> = ({
  label,
  onClick,
  iconName,
  ariaLabel,
  disabled = false,
  disabledReason,
  destructive = false,
}) => {
  const {setActiveDropdownName} = useDropdownContext();
  return (
    <li>
      <Tooltip describeChild title={disabledReason ?? ''} placement="left">
        <button
          type="button"
          className={classNames(styles.item, destructive && styles.destructive)}
          disabled={disabled}
          aria-disabled={disabledReason ? true : undefined}
          aria-label={ariaLabel}
          onClick={() => {
            if (disabledReason) {
              return;
            }
            onClick();
            setActiveDropdownName('');
          }}
        >
          {iconName && (
            <FontAwesomeV6Icon
              iconName={iconName}
              iconStyle="solid"
              className={styles.icon}
            />
          )}
          <span>{label}</span>
        </button>
      </Tooltip>
    </li>
  );
};

// A "…" menu for a page or question header, or a "+" menu. Built on
// CustomDropdown because ActionDropdown has no separators or group labels.
const BuilderMenu: React.FunctionComponent<BuilderMenuProps> = ({
  name,
  label,
  entries,
  disabled = false,
  disabledReason,
  isAddMenu = false,
}) => (
  <DisabledReason reason={disabledReason}>
    <CustomDropdown
      name={name}
      labelText={label}
      disabled={disabled}
      menuPlacement="right"
      size="xs"
      useMuiIconButtonAsTrigger
      triggerButtonProps={{
        children: (
          <FontAwesomeV6Icon
            iconName={isAddMenu ? 'plus' : 'ellipsis-vertical'}
          />
        ),
        color: isAddMenu ? 'primary' : 'tertiary',
        variant: isAddMenu ? 'contained' : 'outlined',
        size: 'extraSmall',
        'aria-label': label,
        ...ariaDisabledProps(disabledReason),
      }}
    >
      <ul className={styles.menu}>
        {entries.map((entry, index) =>
          entry === 'separator' ? (
            <li key={index} role="separator" className={styles.separator} />
          ) : 'groupLabel' in entry ? (
            <li key={index} className={styles.groupLabel} aria-hidden>
              {entry.groupLabel}
            </li>
          ) : (
            <MenuItem key={index} {...entry} />
          )
        )}
      </ul>
    </CustomDropdown>
  </DisabledReason>
);

export default BuilderMenu;
