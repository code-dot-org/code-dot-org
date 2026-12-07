import {Components, Theme} from '@mui/material/styles';

import {
  ACCORDION_DETAILS_OVERRIDES,
  ACCORDION_OVERRIDES,
  ACCORDION_SUMMARY_OVERRIDES,
} from './accordion';
import {BREADCRUMBS_OVERRIDES} from './breadcrumbs';
import {BUTTON_OVERRIDES} from './button';
import {DIVIDER_OVERRIDES} from './divider';
import {FOOTER_OVERRIDES} from './footer';
import {FORM_CONTROL_OVERRIDES} from './formControl';
import {FORM_HELPER_TEXT_OVERRIDES} from './formHelperText';
import {FORM_LABEL_OVERRIDES} from './formLabel';
import {ICON_BUTTON_OVERRIDES} from './iconButton';
import {INPUT_BASE_OVERRIDES} from './inputBase';
import {LINK_OVERRIDES} from './link';
import {NATIVE_SELECT_OVERRIDES} from './nativeSelect';
import {TOOLTIP_OVERRIDES} from './tooltip';
import {TYPOGRAPHY_OVERRIDES} from './typography';

const BUTTON_BASE_OVERRIDES: Components<Theme>['MuiButtonBase'] = {
  defaultProps: {
    disableRipple: true,
  },
};

export const STYLE_OVERRIDES: Components<Theme> = {
  MuiTypography: TYPOGRAPHY_OVERRIDES,
  MuiLink: LINK_OVERRIDES,
  MuiBreadcrumbs: BREADCRUMBS_OVERRIDES,
  MuiButtonBase: BUTTON_BASE_OVERRIDES,
  MuiButton: BUTTON_OVERRIDES,
  MuiIconButton: ICON_BUTTON_OVERRIDES,
  MuiDivider: DIVIDER_OVERRIDES,
  MuiFooter: FOOTER_OVERRIDES,
  MuiTooltip: TOOLTIP_OVERRIDES,
  MuiAccordion: ACCORDION_OVERRIDES,
  MuiAccordionSummary: ACCORDION_SUMMARY_OVERRIDES,
  MuiAccordionDetails: ACCORDION_DETAILS_OVERRIDES,
  MuiFormControl: FORM_CONTROL_OVERRIDES,
  MuiFormLabel: FORM_LABEL_OVERRIDES,
  MuiFormHelperText: FORM_HELPER_TEXT_OVERRIDES,
  MuiInputBase: INPUT_BASE_OVERRIDES,
  MuiNativeSelect: NATIVE_SELECT_OVERRIDES,
};
