import {
  Button,
  ButtonProps,
  FormControl,
  FormHelperText,
  FormLabel,
  IconButton,
  IconButtonProps,
  InputBase,
} from '@mui/material';
import classNames from 'classnames';
import {
  AriaAttributes,
  KeyboardEvent,
  ReactNode,
  memo,
  useCallback,
  useEffect,
  useRef,
} from 'react';

import {
  DropdownProviderWrapper,
  useCloseDropdownMenu,
  useDropdownContext,
} from '@/common/contexts/DropdownContext';
import {getAriaPropsFromProps} from '@/common/helpers';
import {ComponentSizeXSToL, DropdownColor} from '@/common/types';
import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';

import styles from './muiCustomDropdown.module.scss';

export type MuiCustomDropdownMenuPlacement = 'left' | 'right';
export type MuiCustomDropdownMenuVerticalPlacement = 'top' | 'bottom';

export interface MuiCustomDropdownProps extends AriaAttributes {
  /**
   * Names the dropdown: the root's `id` is `<name>-dropdown`, the trigger's
   * `<name>-dropdown-button`, and the default trigger `aria-label` is
   * `<name> filter dropdown`. It is also the open state's key, so it must be
   * unique on the page.
   */
  name: string;
  /**
   * Class on the root, a MUI FormControl. The wrapper's root rules carry two
   * classes, so `.yourClass.yourClass` only ties them; three, such as
   * `.yourClass.yourClass:global(.MuiFormControl-root)`, win in any order.
   */
  className?: string;
  /**
   * `black` for light surfaces, `gray` for a stronger border and no error
   * border. `white` is deprecated and logs a warning: it draws a black
   * trigger with white text, for dark surfaces.
   * @default 'black'
   */
  color?: DropdownColor;
  /**
   * Trigger heights 1.5, 2, 2.5 and 3rem for xs, s, m and l, with matching
   * text, icon, row and button-trigger sizes.
   */
  size: ComponentSizeXSToL;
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
   * Disables the trigger and dims it; a field trigger dims the helper text
   * too. The label keeps its colour.
   * @default false
   */
  disabled?: boolean;
  /**
   * Shades the trigger and renders it disabled: it cannot open and is
   * skipped by Tab. The error text, if any, loses its error colour.
   * @default false
   */
  readOnly?: boolean;
  /**
   * The trigger's text, the label above it with `styleAsFormField`, and the
   * `IconButton` trigger's `aria-label` when `triggerButtonProps` sets none.
   */
  labelText: string;
  /**
   * `thick` sets the trigger text semi-bold, `thin` regular.
   * `styleAsFormField` always uses `thin`.
   * @default 'thick'
   */
  labelType?: 'thick' | 'thin';
  /**
   * Draws a solid `check-circle` icon first in the trigger.
   * @default false
   */
  isSomeValueSelected?: boolean;
  /** Font Awesome icon in the trigger, before its text. */
  icon?: FontAwesomeV6IconProps;
  /**
   * Renders the trigger as a MUI `Button`, styled by `triggerButtonProps`.
   * @default false
   */
  useMuiButtonAsTrigger?: boolean;
  /**
   * Renders the trigger as a MUI `IconButton`, styled by
   * `triggerButtonProps`.
   * @default false
   */
  useMuiIconButtonAsTrigger?: boolean;
  /**
   * @deprecated Use useMuiButtonAsTrigger instead.
   * @default false
   */
  useDSCOButtonAsTrigger?: boolean;
  /**
   * Props for the `Button` or `IconButton` trigger, spread after the
   * dropdown's own, so they can replace its `id`, `onClick` and
   * `data-toggle`. `className` is merged with `force-hover` while open.
   * @default {}
   */
  triggerButtonProps?: ButtonProps | IconButtonProps;
  /** The menu's content. It stays mounted while the menu is closed. */
  children: ReactNode;
  /** Text below the trigger; hidden while `errorMessage` is set. */
  helperMessage?: string;
  /** Font Awesome icon before `helperMessage`, drawn even without a message. */
  helperIcon?: FontAwesomeV6IconProps;
  /**
   * Error text below the trigger, in place of `helperMessage`, after a
   * `circle-exclamation` icon. On a field trigger, draws the error border,
   * except on `gray` or `readOnly`.
   */
  errorMessage?: string;
  /**
   * Draws `labelText` above the trigger and `selectedValueText` in it, and
   * fixes the dropdown at 18.75rem wide with an ellipsis for long values.
   * @default false
   */
  styleAsFormField?: boolean;
  /**
   * The trigger's content with `styleAsFormField`: usually a string, but any
   * node renders, such as an icon and a label.
   */
  selectedValueText?: ReactNode;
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

/**
 * ### Production-ready Checklist:
 * * (✔) implementation of component approved by design team;
 * * (✔) has storybook, covered with stories and documentation;
 * * (✔) has tests: test every prop, every state and every interaction that's js related;
 * * (see ./__tests__/MuiCustomDropdown.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: CustomDropdown on MUI `FormControl`, `FormLabel`,
 * `InputBase` with a `<button>` input slot (or a MUI `Button` or
 * `IconButton`) and `FormHelperText`, styled by the shared field overrides
 * and its own module. It takes the legacy `CustomDropdown` props unchanged
 * and renders the legacy DOM, the menu in place beside the trigger. Open
 * state lives in `DropdownContext`, one provider per instance; children read
 * it with `useDropdownContext`.
 */
const MuiCustomDropdown: React.FunctionComponent<MuiCustomDropdownProps> = ({
  name,
  className,
  labelText,
  labelType = 'thick',
  children,
  isSomeValueSelected = false,
  icon,
  disabled = false,
  readOnly = false,
  color = 'black',
  size = 'm',
  menuPlacement = 'left',
  menuVerticalPlacement = 'bottom',
  useMuiButtonAsTrigger = false,
  useMuiIconButtonAsTrigger = false,
  useDSCOButtonAsTrigger = false,
  triggerButtonProps = {} as ButtonProps | IconButtonProps,
  helperMessage,
  helperIcon,
  errorMessage,
  styleAsFormField = false,
  selectedValueText,
  ...rest
}) => {
  const {activeDropdownName, setActiveDropdownName} = useDropdownContext();
  const closeMenu = useCloseDropdownMenu();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const isOpen = activeDropdownName === name;

  // Per instance, on mousedown and keydown, not MUI's ClickAwayListener; see
  // "Deferred changes (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md.
  const handleClickOutside = useCallback(
    (event: Event) => {
      if (
        activeDropdownName &&
        dropdownRef.current &&
        event.target instanceof Node &&
        !dropdownRef.current.contains(event.target)
      ) {
        setActiveDropdownName('');
      }
    },
    [setActiveDropdownName, activeDropdownName],
  );

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleClickOutside);
    };
  }, [handleClickOutside]);

  useEffect(() => {
    if (color === 'white') {
      console.warn(
        'CustomDropdown: `white` variant is deprecated. Use `black` or `gray` and define theme context for light or dark.',
      );
    }
  }, [color]);

  // Opening leaves focus on the trigger; see "Deferred changes (menu family)"
  // in DROPDOWN_MIGRATION_TO_MUI.md.
  const toggleDropdown = useCallback(() => {
    setActiveDropdownName(activeDropdownName !== name ? name : '');
  }, [name, activeDropdownName, setActiveDropdownName]);

  // Escape propagates, so a surrounding dialog closes too; see "Deferred
  // changes (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && isOpen) {
      closeMenu(event.currentTarget);
    }
  };

  const ariaProps = getAriaPropsFromProps(rest);
  const useButtonTrigger =
    useMuiButtonAsTrigger ||
    useMuiIconButtonAsTrigger ||
    useDSCOButtonAsTrigger;
  const triggerId = `${name}-dropdown-button`;
  // English, and it replaces the visible text as the name; see "Deferred
  // changes (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md.
  const defaultAriaLabel = ariaProps['aria-label'] || `${name} filter dropdown`;

  const renderButtonTrigger = () => {
    const sharedTriggerProps = {
      id: triggerId,
      onClick: toggleDropdown,
      disabled: disabled || readOnly,
      'aria-haspopup': true as const,
      'data-toggle': 'dropdown',
      className: classNames(
        isOpen && 'force-hover',
        triggerButtonProps?.className,
      ),
      'data-force-hover': isOpen || undefined,
      'aria-label':
        triggerButtonProps?.['aria-label'] ||
        (useMuiIconButtonAsTrigger ? labelText : undefined) ||
        defaultAriaLabel,
    };

    return useMuiIconButtonAsTrigger ? (
      <IconButton
        size={MUI_SIZES[size]}
        {...sharedTriggerProps}
        {...(triggerButtonProps as IconButtonProps)}
        className={sharedTriggerProps.className}
      />
    ) : (
      <Button
        size={MUI_SIZES[size]}
        {...sharedTriggerProps}
        {...(triggerButtonProps as ButtonProps)}
        className={sharedTriggerProps.className}
      />
    );
  };

  const renderFieldTrigger = () => (
    <InputBase
      className={styles.inputRoot}
      slots={{input: 'button'}}
      id={triggerId}
      // Disabled reaches the trigger, not FormControl, so the label does not
      // dim; see "Deferred changes (menu family)" in
      // DROPDOWN_MIGRATION_TO_MUI.md.
      disabled={disabled || readOnly}
      // For the MuiInputBase-readOnly class; inputProps drops the attribute.
      readOnly={readOnly}
      // The legacy gray dropdown draws no error border.
      error={color === 'gray' ? false : undefined}
      inputProps={{
        type: 'button',
        // Replace InputBase's own aria-invalid; a caller's still lands.
        'aria-invalid': undefined,
        readOnly: undefined,
        // The Bootstrap hook stays, and no aria-expanded is set; see
        // "Deferred changes (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md.
        'data-toggle': 'dropdown',
        onClick: toggleDropdown,
        ...ariaProps,
        'aria-haspopup': true,
        'aria-label': defaultAriaLabel,
        className: classNames(
          styles.dropdownButton,
          isOpen && styles.activeDropdownButton,
        ),
        children: (
          <>
            {isSomeValueSelected && (
              <FontAwesomeV6Icon iconName="check-circle" iconStyle="solid" />
            )}
            {icon && (
              <FontAwesomeV6Icon
                iconName={icon.iconName}
                iconStyle={icon.iconStyle}
                title={icon.title}
                className={icon.className}
              />
            )}
            <span
              className={classNames(
                styles.dropdownLabel,
                styles[
                  `dropdownLabel-${styleAsFormField ? 'thin' : labelType}`
                ],
              )}
            >
              {styleAsFormField ? selectedValueText : labelText}
            </span>
            <FontAwesomeV6Icon iconStyle="solid" iconName="chevron-down" />
          </>
        ),
      }}
    />
  );

  // The legacy helper dims only with the field trigger, and read-only wins.
  const helperDisabled = !useButtonTrigger && disabled && !readOnly;

  return (
    <FormControl
      id={`${name}-dropdown`}
      className={classNames(
        {
          [styles.open]: isOpen,
          [styles.hasError]: errorMessage,
          [styles.readOnly]: readOnly,
          [styles.styleAsFormField]: styleAsFormField,
        },
        styles.dropdownContainer,
        styles[`dropdownContainer-${menuPlacement}-menuPlacement`],
        styles[
          `dropdownContainer-${menuVerticalPlacement}-menuVerticalPlacement`
        ],
        styles[`dropdownContainer-${color}`],
        styles[`dropdownContainer-${size}`],
        className,
      )}
      color={MUI_COLORS[color]}
      size={MUI_SIZES[size]}
      // Read-only masks the error colours, as in the legacy dropdown.
      error={Boolean(errorMessage) && !readOnly}
      onKeyDown={onKeyDown}
      ref={dropdownRef}
      // useCloseDropdownMenu finds the trigger through this, not by id.
      data-dropdown-root
    >
      {styleAsFormField && labelText && (
        // A div tied to nothing, not a <label for>; see "Deferred changes
        // (menu family)" in DROPDOWN_MIGRATION_TO_MUI.md.
        <FormLabel component="div" className={styles.dropdownFieldLabel}>
          <span>{labelText}</span>
        </FormLabel>
      )}
      {useButtonTrigger ? renderButtonTrigger() : renderFieldTrigger()}
      <div className={styles.dropdownMenuContainer}>{children}</div>

      {!errorMessage && (helperMessage || helperIcon) && (
        <FormHelperText
          component="div"
          disabled={helperDisabled}
          className={styles.helperSection}
        >
          {helperIcon && <FontAwesomeV6Icon {...helperIcon} />}
          {helperMessage && <span>{helperMessage}</span>}
        </FormHelperText>
      )}
      {errorMessage && (
        <FormHelperText
          component="div"
          disabled={helperDisabled}
          className={styles.helperSection}
        >
          <FontAwesomeV6Icon iconName="circle-exclamation" />
          <span>{errorMessage}</span>
        </FormHelperText>
      )}
    </FormControl>
  );
};

const WrappedMuiCustomDropdown = (props: MuiCustomDropdownProps) => (
  <DropdownProviderWrapper>
    <MuiCustomDropdown {...props} />
  </DropdownProviderWrapper>
);

export default memo(WrappedMuiCustomDropdown);
