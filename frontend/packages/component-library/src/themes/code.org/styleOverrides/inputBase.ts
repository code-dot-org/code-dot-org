import type {Components, CSSObject, Theme} from '@mui/material/styles';

/**
 * The Text Input Building Block: the control box of a field, ported rule for
 * rule and in source order from the legacy textfield.module.scss. The input
 * slot is a host `<input>` that theme overrides cannot reach, so every rule
 * is written on the InputBase root at the legacy specificity less its
 * trailing type selector; see "Precedence" in
 * src/textField/TEXTFIELD_MIGRATION_TO_MUI.md. Every rule needs a FormControl
 * ancestor, so an InputBase outside one (TablePagination's select) keeps
 * MUI's look.
 */

// Zero specificity: the class InputBase gets inside a FormControl.
const IN_FIELD = ':where(.MuiInputBase-formControl)';
// Zero specificity: a `<div>` select value also matches `:read-only`.
const READ_ONLY = ':where(input, textarea):read-only';

// (0,1,0): the legacy `.textField input` and `.textField-size-* input`.
const INPUT = `&${IN_FIELD} :where(.MuiInputBase-input)`;
// (0,2,0): the legacy `.textField.textField-color-* input`.
const COLOR_INPUT = `&${IN_FIELD} .MuiInputBase-input`;
// (0,3,0): the legacy `.textField.textField-color-* input.hasError`.
const ERROR_INPUT = `&.Mui-error${IN_FIELD} .MuiInputBase-input`;

const NEUTRAL_INPUT: CSSObject = {
  [COLOR_INPUT]: {
    borderColor: 'var(--borders-neutral-solid)',
    background: 'var(--background-neutral-primary)',
  },
  [ERROR_INPUT]: {
    borderColor: 'var(--borders-error-primary)',
  },
  [`${COLOR_INPUT}::placeholder`]: {
    color: 'var(--text-neutral-placeholder)',
  },
  [`${COLOR_INPUT}:focus-visible`]: {
    borderColor: 'var(--borders-neutral-solid)',
  },
  [`${COLOR_INPUT}:disabled`]: {
    borderColor: 'var(--borders-neutral-disabled)',
    color: 'var(--text-neutral-disabled)',
  },
  [`${COLOR_INPUT}${READ_ONLY}`]: {
    borderColor: 'var(--borders-neutral-disabled)',
    backgroundColor: 'var(--background-neutral-secondary)',
  },
};

// Applied after NEUTRAL_INPUT, so its error border outranks disabled.
const GRAY_INPUT: CSSObject = {
  [COLOR_INPUT]: {
    borderColor: 'var(--borders-neutral-strong)',
  },
  [ERROR_INPUT]: {
    borderColor: 'var(--borders-error-primary)',
  },
  [`${COLOR_INPUT}:focus-visible`]: {
    borderColor: 'var(--borders-neutral-strong)',
  },
};

// Primitives kept as legacy has them; RE-211 audits them.
const WHITE_INPUT: CSSObject = {
  [COLOR_INPUT]: {
    borderColor: 'var(--neutral-base-white)',
    background: 'var(--background-neutral-primary-inverse)',
    color: 'var(--text-neutral-inverse)',
    caretColor: 'var(--text-neutral-inverse)',
  },
  [`${COLOR_INPUT}::placeholder`]: {
    color: 'var(--text-neutral-placeholder)',
  },
  [`${COLOR_INPUT}:focus-visible`]: {
    borderColor: 'var(--neutral-base-white)',
  },
  [`${COLOR_INPUT}:disabled`]: {
    borderColor: 'var(--neutral-gray-80)',
    color: 'var(--text-neutral-tertiary)',
  },
  [`${COLOR_INPUT}${READ_ONLY}`]: {
    borderColor: 'var(--neutral-gray-70)',
    backgroundColor: 'var(--neutral-gray-90)',
  },
};

const sizeInput = (
  fontSize: string,
  lineHeight: string,
  padding: string,
): CSSObject => ({
  [INPUT]: {
    fontFamily: 'var(--font-family-main)',
    fontWeight: 'var(--font-weight-regular)',
    fontStyle: 'normal',
    color: 'var(--text-neutral-primary)',
    fontSize,
    lineHeight,
    padding,
    marginBottom: 0,
  },
});

const PLACEHOLDER: CSSObject = {
  [`${INPUT}::placeholder`]: {
    color: 'var(--text-neutral-placeholder)',
  },
};

export const INPUT_BASE_OVERRIDES: Components<Theme>['MuiInputBase'] = {
  styleOverrides: {
    root: {
      [INPUT]: {
        marginBottom: 0,
        borderRadius: '0.25rem',
        borderWidth: '1px',
        borderStyle: 'solid',
        caretColor: 'var(--text-brand-secondary)',
        boxSizing: 'border-box',
        height: 'unset',
      },
      // `:read-only` also matches a disabled input, as in the legacy sheet.
      [`${INPUT}:disabled, ${INPUT}${READ_ONLY}`]: {
        cursor: 'not-allowed',
      },
      [`${INPUT}:focus-visible`]: {
        outline: 'var(--border-focused-primary) solid 2px',
        outlineOffset: '0.125rem',
      },
    },
  },
  variants: [
    {props: {color: 'primary'}, style: NEUTRAL_INPUT},
    {props: {color: 'secondary'}, style: NEUTRAL_INPUT},
    {props: {color: 'secondary'}, style: GRAY_INPUT},
    {props: {color: 'white'}, style: WHITE_INPUT},
    {
      props: {size: 'large'},
      style: sizeInput('var(--font-size-body-lg)', '1.44', '0.625rem 0.875rem'),
    },
    {
      props: {size: 'medium'},
      style: {
        ...sizeInput('var(--font-size-body-md)', '1.5', '0.5rem 0.75rem'),
        ...PLACEHOLDER,
      },
    },
    {
      props: {size: 'small'},
      style: {
        ...sizeInput('var(--font-size-body-sm)', '1.57', '0.3125rem 0.625rem'),
        ...PLACEHOLDER,
      },
    },
  ],
};
