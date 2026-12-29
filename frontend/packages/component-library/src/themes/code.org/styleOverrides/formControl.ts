import type {Components, Theme} from '@mui/material/styles';

/**
 * The Field Wrapper: MUI's FormControl laid out as the legacy FormFieldWrapper
 * label. MUI passes `size` only to InputBase and FormHelperText and `color`
 * only to InputBase and FormLabel, so FormControl, which receives both,
 * publishes the type and colours of its label and helper text as inherited
 * `--cdo-field-*` properties. Values follow the Figma Field Wrapper set;
 * src/textField/TEXTFIELD_MIGRATION_TO_MUI.md explains the selectors.
 */

export const FORM_CONTROL_OVERRIDES: Components<Theme>['MuiFormControl'] = {
  styleOverrides: {
    root: {
      // MUI's root sets these, so a one-class consumer rule loses to them in apps.
      // MUI's min-width 0 is kept off; see "Deferred changes" in
      // src/textField/TEXTFIELD_MIGRATION_TO_MUI.md.
      minWidth: '18.75rem',
      margin: 0,
      position: 'static',
      verticalAlign: 'baseline',
      // MUI's root leaves these unset. Layered rules lose to every unlayered
      // one, so a consumer `className` rule wins, as it did on the legacy label.
      '@layer cdo-field': {
        alignItems: 'flex-start',
        gap: '0.125rem',
      },
      '--cdo-field-font-size': 'var(--font-size-body-sm)',
      '--cdo-field-line-height': '1.57',
      '--cdo-field-helper-gap': '0.25rem',
      '--cdo-field-text': 'var(--text-neutral-primary)',
      '--cdo-field-helper-text': 'var(--text-neutral-tertiary)',
      '--cdo-field-error-text': 'var(--text-error-primary-fixed)',
      '--cdo-field-disabled-text': 'var(--text-neutral-disabled)',
    },
  },
  variants: [
    {
      props: {size: 'large'},
      style: {
        '--cdo-field-font-size': 'var(--font-size-body-md)',
        '--cdo-field-line-height': '1.5',
        '--cdo-field-helper-gap': '0.375rem',
      },
    },
    {
      props: {size: 'small'},
      style: {
        '--cdo-field-font-size': 'var(--font-size-body-xs)',
        '--cdo-field-line-height': '1.5',
      },
    },
    {
      // The legacy xs dropdown sets its label a step smaller than its helper.
      props: {size: 'extraSmall'},
      style: {
        '--cdo-field-label-font-size': 'var(--font-size-body-xxs)',
        '--cdo-field-label-line-height': '1.6',
        '--cdo-field-font-size': 'var(--font-size-body-xs)',
        '--cdo-field-line-height': '1.5',
      },
    },
    {
      // The legacy white field draws error text in the plain inverse colour.
      props: {color: 'white'},
      style: {
        '--cdo-field-text': 'var(--text-neutral-inverse)',
        '--cdo-field-helper-text': 'var(--text-neutral-inverse)',
        '--cdo-field-error-text': 'var(--text-neutral-inverse)',
        '--cdo-field-disabled-text': 'var(--text-neutral-tertiary)',
      },
    },
  ],
};
