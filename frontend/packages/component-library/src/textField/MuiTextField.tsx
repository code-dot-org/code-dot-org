import {FormControl, FormHelperText, FormLabel, InputBase} from '@mui/material';
import {ChangeEvent, forwardRef, InputHTMLAttributes, useId} from 'react';

import {ComponentSizeXSToL} from '@/common/types';
import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';

import styles from './muiTextField.module.scss';

export interface MuiTextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /**
   * Called with the native change event of the `<input>`. Required, even for
   * a read-only field.
   */
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  /**
   * `id` of the `<input>`. The label needs none: it wraps the input, and no id
   * is generated for it.
   */
  id?: string;
  /**
   * `type` of the `<input>`.
   * @default 'text'
   */
  inputType?: 'text' | 'email' | 'password' | 'number' | 'date';
  /** `name` of the `<input>`; a submitted form sends the value under it. */
  name: string;
  /** Value of the `<input>`. Leave it out for an uncontrolled field. */
  value?: string | number;
  /**
   * Text above the input, inside the wrapping `<label>`. Nothing is drawn when
   * it is empty; give the input an `aria-label` then.
   */
  label?: string;
  /**
   * Text below the input; hidden while `errorMessage` is set. The label wraps
   * it, so it is part of the input's accessible name.
   */
  helperMessage?: string;
  /**
   * Font Awesome icon before `helperMessage`. Hidden from assistive
   * technology unless these props set `aria-hidden` themselves.
   */
  helperIcon?: FontAwesomeV6IconProps;
  /** Placeholder of the `<input>`. Not a substitute for `label`. */
  placeholder?: string;
  /**
   * Makes the `<input>` read-only: shaded, with a `not-allowed` cursor, but
   * still focusable.
   * @default false
   */
  readOnly?: boolean;
  /**
   * Disables the `<input>`, dims the label and helper text, and sets
   * `aria-disabled="true"`.
   * @default false
   */
  disabled?: boolean;
  /**
   * Error text below the input, in place of `helperMessage`, after a
   * `circle-exclamation` icon. Sets `aria-invalid="true"` and puts the text's
   * id first in `aria-describedby`.
   */
  errorMessage?: string;
  /**
   * Class on the wrapping `<label>`, not on the `<input>`; style the input as
   * `.yourClass input`.
   */
  className?: string;
  /**
   * `black` for light surfaces, `gray` for a stronger border, `white` for dark
   * surfaces. The white field has no error border.
   * @default 'black'
   */
  color?: 'black' | 'gray' | 'white';
  /**
   * Type size and padding of the label, input and helper text.
   * @default 'm'
   */
  size?: Exclude<ComponentSizeXSToL, 'xs'>;
  /** `maxlength` of the `<input>`. */
  maxLength?: number;
  /** `minlength` of the `<input>`. */
  minLength?: number;
  /** `autocomplete` of the `<input>`. */
  autoComplete?: string;
  /** Native `required` of the `<input>`. No marker is drawn. */
  required?: boolean;
}

const MUI_SIZES = {s: 'small', m: 'medium', l: 'large'} as const;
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
 * * (see ./__tests__/MuiTextField.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: TextField on MUI `FormControl`, `FormLabel`, `InputBase` and
 * `FormHelperText`, styled by the shared field overrides in CdoTheme. It takes
 * the legacy `TextField` props unchanged and renders the legacy DOM plus one
 * layout-free `<div>`: a `<label>`, which takes `className`, wrapping the
 * label text, the `<input>` and the helper or error text. Any other `<input>`
 * attribute, `style` and `aria-*` included, lands on the `<input>`, and `ref`
 * is the `<input>`.
 */
const MuiTextField = forwardRef<HTMLInputElement, MuiTextFieldProps>(
  (
    {
      id,
      inputType = 'text',
      label,
      onChange,
      name,
      value,
      placeholder,
      disabled = false,
      readOnly = false,
      helperMessage,
      helperIcon,
      errorMessage,
      className,
      maxLength,
      minLength,
      autoComplete,
      color = 'black',
      size = 'm',
      onBlur,
      onFocus,
      onKeyDown,
      onKeyUp,
      ['aria-describedby']: describedBy,
      ['aria-invalid']: ariaInvalid,
      ['aria-disabled']: ariaDisabled,
      ...inputAttributes
    },
    ref,
  ) => {
    const errorId = useId();
    const describedByIds =
      [errorMessage ? errorId : undefined, describedBy]
        .filter(Boolean)
        .join(' ') || undefined;

    // A wrapping <label> with no ids, not MUI's <label for> and generated
    // ids; see "Deferred changes" in TEXTFIELD_MIGRATION_TO_MUI.md.
    return (
      <FormControl
        component="label"
        className={className}
        color={MUI_COLORS[color]}
        size={MUI_SIZES[size]}
        disabled={disabled}
        error={Boolean(errorMessage)}
      >
        {label && <FormLabel component="span">{label}</FormLabel>}

        <InputBase
          className={styles.inputRoot}
          // A host <input>, not MUI's full-width styled one; see "Deferred
          // changes" in TEXTFIELD_MIGRATION_TO_MUI.md.
          slots={{input: 'input'}}
          inputRef={ref}
          id={id}
          type={inputType}
          name={name}
          value={value}
          placeholder={placeholder}
          readOnly={readOnly}
          autoComplete={autoComplete}
          onChange={onChange}
          onBlur={onBlur}
          onFocus={onFocus}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          aria-describedby={describedByIds}
          slotProps={{
            input: {
              // Holds `required`: FormControl would draw MUI's asterisk (see
              // "Deferred changes"); InputBase would also set it on its <div>.
              ...inputAttributes,
              maxLength,
              minLength,
              // Explicit keys replace InputBase's own aria-invalid="false".
              'aria-invalid': errorMessage ? true : ariaInvalid,
              'aria-disabled': disabled ? true : ariaDisabled,
            },
          }}
        />

        {!errorMessage && helperMessage && (
          <FormHelperText component="div">
            {helperIcon && (
              <FontAwesomeV6Icon aria-hidden="true" {...helperIcon} />
            )}
            <span>{helperMessage}</span>
          </FormHelperText>
        )}

        {errorMessage && (
          <FormHelperText component="div">
            {/* Figma draws xmark-circle; see "Deferred changes" in
                TEXTFIELD_MIGRATION_TO_MUI.md. */}
            <FontAwesomeV6Icon
              iconName="circle-exclamation"
              aria-hidden="true"
            />
            <span id={errorId}>{errorMessage}</span>
          </FormHelperText>
        )}
      </FormControl>
    );
  },
);

MuiTextField.displayName = 'MuiTextField';

export default MuiTextField;
