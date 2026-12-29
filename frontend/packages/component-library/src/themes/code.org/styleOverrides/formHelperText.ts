import type {Components, Theme} from '@mui/material/styles';

/**
 * Field helper and error row, the legacy FormFieldWrapper helper. Size and
 * colour come from the `--cdo-field-*` properties MuiFormControl publishes.
 * Disabled is declared after error so it wins, as in the legacy sheet.
 */

export const FORM_HELPER_TEXT_OVERRIDES: Components<Theme>['MuiFormHelperText'] =
  {
    styleOverrides: {
      root: {
        '&&': {
          display: 'flex',
          alignItems: 'flex-start',
          alignSelf: 'stretch',
          gap: 'var(--cdo-field-helper-gap)',
          margin: 0,
          fontFamily: 'var(--font-family-main)',
          fontWeight: 'var(--font-weight-regular)',
          fontStyle: 'normal',
          fontSize: 'var(--cdo-field-font-size)',
          lineHeight: 'var(--cdo-field-line-height)',
          letterSpacing: 'inherit',
          textAlign: 'inherit',
          color: 'var(--cdo-field-helper-text)',
        },
        // Figma's icon column is 2px wider than the glyph. A one-line box
        // keeps the icon on the first line when the message wraps.
        '&& > i': {
          minWidth: 'calc(1em + 2px)',
          lineHeight: 'inherit',
          textAlign: 'center',
        },
        '&&.Mui-error': {
          color: 'var(--cdo-field-error-text)',
        },
        '&&.Mui-disabled': {
          color: 'var(--cdo-field-disabled-text)',
        },
      },
    },
  };
