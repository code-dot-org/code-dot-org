import type {Components, CSSObject, Theme} from '@mui/material/styles';

/**
 * The Text Input Building Block: the control box of a field. Values follow
 * the Figma set; selectors keep the legacy textfield.module.scss specificity
 * and source order. The input slot is a host `<input>` that theme overrides
 * cannot reach, so every rule is written on the InputBase root at the legacy
 * specificity less its trailing type selector; see "Precedence" in
 * src/textField/TEXTFIELD_MIGRATION_TO_MUI.md. Every rule needs a FormControl
 * ancestor, so an InputBase outside one (TablePagination's select) keeps
 * MUI's look.
 */

// Zero specificity: the class InputBase gets inside a FormControl.
const IN_FIELD = ':where(.MuiInputBase-formControl)';
// (0,1,0), as legacy. Unlike legacy it skips the `<div>` select value and
// disabled inputs, which also match `:read-only`.
const READ_ONLY = ':where(input, textarea):read-only:where(:not(:disabled))';

// (0,1,0): the legacy `.textField input` and `.textField-size-* input`.
const INPUT = `&${IN_FIELD} :where(.MuiInputBase-input)`;
// (0,2,0): the legacy `.textField.textField-color-* input`.
const COLOR_INPUT = `&${IN_FIELD} .MuiInputBase-input`;
// (0,3,0): the legacy `.textField.textField-color-* input.hasError`.
const ERROR_INPUT = `&.Mui-error${IN_FIELD} .MuiInputBase-input`;

const NEUTRAL_INPUT: CSSObject = {
  [COLOR_INPUT]: {
    borderColor: 'var(--border-neutral-solid)',
    background: 'var(--background-neutral-primary)',
  },
  [ERROR_INPUT]: {
    borderColor: 'var(--border-error-primary)',
  },
  [`${COLOR_INPUT}::placeholder`]: {
    color: 'var(--text-neutral-placeholder)',
  },
  // Text inputs only: the dropdown triggers keep their own hover at equal
  // specificity. Focus keeps the resting fill; press shows until focus.
  // Touch screens get press only, or a tapped field keeps a hover fill.
  '@media (hover: hover)': {
    [`${COLOR_INPUT}:where(input, textarea):hover:not(:disabled, :focus)`]: {
      backgroundColor: 'var(--background-neutral-secondary)',
    },
  },
  [`${COLOR_INPUT}:where(input, textarea):active:not(:disabled)`]: {
    backgroundColor: 'var(--background-neutral-secondary)',
  },
  [`${COLOR_INPUT}:focus-visible`]: {
    borderColor: 'var(--border-neutral-solid)',
  },
  [`${COLOR_INPUT}:disabled`]: {
    borderColor: 'var(--border-disabled-neutral)',
    color: 'var(--text-disabled-neutral)',
  },
  [`${COLOR_INPUT}:disabled::placeholder`]: {
    color: 'var(--text-disabled-neutral)',
  },
  [`${COLOR_INPUT}${READ_ONLY}`]: {
    borderColor: 'var(--border-neutral-secondary)',
    backgroundColor: 'var(--background-neutral-secondary)',
    color: 'var(--text-neutral-quaternary)',
  },
  [`${COLOR_INPUT}${READ_ONLY}::placeholder`]: {
    color: 'var(--text-neutral-quaternary)',
  },
};

// Applied after NEUTRAL_INPUT, so its error border outranks disabled.
const GRAY_INPUT: CSSObject = {
  [COLOR_INPUT]: {
    borderColor: 'var(--border-neutral-secondary)',
  },
  [ERROR_INPUT]: {
    borderColor: 'var(--border-error-primary)',
  },
  [`${COLOR_INPUT}:focus-visible`]: {
    borderColor: 'var(--border-neutral-secondary)',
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
  // Disabled once matched :read-only; these are the colours it drew then.
  [`${COLOR_INPUT}:disabled`]: {
    borderColor: 'var(--neutral-gray-70)',
    backgroundColor: 'var(--neutral-gray-90)',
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
        borderRadius: 'var(--shape-sm, 0.375rem)',
        borderWidth: '1px',
        borderStyle: 'solid',
        caretColor: 'var(--text-brand-secondary)',
        boxSizing: 'border-box',
        height: 'unset',
      },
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
    // Figma pads from the outer edge, so the 1px border comes off each size;
    // large keeps 10px, as Figma's 48px minimum height centres its line.
    {
      props: {size: 'large'},
      style: sizeInput(
        'var(--font-size-body-lg)',
        '1.44',
        '0.625rem calc(1rem - 1px)',
      ),
    },
    {
      props: {size: 'medium'},
      style: {
        ...sizeInput(
          'var(--font-size-body-md)',
          '1.5',
          'calc(0.5rem - 1px) calc(0.875rem - 1px)',
        ),
        ...PLACEHOLDER,
      },
    },
    {
      props: {size: 'small'},
      style: {
        ...sizeInput(
          'var(--font-size-body-sm)',
          '1.57',
          'calc(0.3125rem - 1px) calc(0.75rem - 1px)',
        ),
        ...PLACEHOLDER,
      },
    },
  ],
};
