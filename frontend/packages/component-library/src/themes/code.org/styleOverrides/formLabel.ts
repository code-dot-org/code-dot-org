import type {Components, Theme} from '@mui/material/styles';

/**
 * Field label text, the legacy FormFieldWrapper label. Size and colour come
 * from the `--cdo-field-*` properties MuiFormControl publishes. `&&` matches
 * the legacy (0,2,0).
 */

export const FORM_LABEL_OVERRIDES: Components<Theme>['MuiFormLabel'] = {
  styleOverrides: {
    root: {
      // Outranks MUI's focused and error colours, kept off; see "Deferred
      // changes" in src/textField/TEXTFIELD_MIGRATION_TO_MUI.md.
      '&&': {
        fontFamily: 'var(--font-family-main)',
        fontWeight: 'var(--font-weight-semi-bold)',
        fontStyle: 'normal',
        fontSize: 'var(--cdo-field-font-size)',
        lineHeight: 'var(--cdo-field-line-height)',
        letterSpacing: 'inherit',
        color: 'var(--cdo-field-text)',
        marginBottom: 0,
        position: 'static',
      },
      '&&.Mui-disabled': {
        color: 'var(--cdo-field-disabled-text)',
      },
    },
    // MUI draws " *" for a required FormControl. Kept off; see "Deferred
    // changes" in src/textField/TEXTFIELD_MIGRATION_TO_MUI.md.
    asterisk: {
      display: 'none',
    },
  },
};
