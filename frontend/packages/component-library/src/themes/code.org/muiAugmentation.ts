/**
 * Design-system MUI module augmentations: Button, IconButton, and
 * Breadcrumbs custom sizes, colors, and variants; the field's `extraSmall`
 * and `large` sizes and `white` color on FormControl and InputBase; anchor
 * attrs on ButtonOwnProps; `data-theme` on Tooltip's tooltip slot and
 * Dialog's paper slot; Typography variants matching the design-system type
 * scale; and the MuiFooter custom component slot declarations.
 */

import '@mui/material/Button';
import '@mui/material/IconButton';
import '@mui/material/Breadcrumbs';
import '@mui/material/Tooltip';
import '@mui/material/Dialog';
import '@mui/material/FormControl';
import '@mui/material/InputBase';

import type {CSSInterpolation, Theme} from '@mui/material/styles';

import type {Theme as DataThemeMode} from '@/common/contexts';

declare module '@mui/material/Button' {
  interface ButtonPropsSizeOverrides {
    extraSmall: true;
    small: true;
    medium: true;
    large: true;
  }

  interface ButtonPropsColorOverrides {
    white: true;
    tertiary: true;
    /** Contained only. Outlined and text orange use that variant's primary styles. */
    orange: true;
  }
}

// Augment the barrel, not '@mui/material/Button': ButtonOwnProps is
// defined in the sub-module and re-exported, and the subpath
// augmentation doesn't merge under node16 resolution.
declare module '@mui/material' {
  interface ButtonOwnProps {
    target?: string;
    rel?: string;
  }
}

declare module '@mui/material/IconButton' {
  interface IconButtonPropsSizeOverrides {
    extraSmall: true;
    small: true;
    medium: true;
    large: true;
  }

  interface IconButtonPropsColorOverrides {
    white: true;
    tertiary: true;
  }

  interface IconButtonPropsVariantOverrides {
    contained: true;
    outlined: true;
    text: true;
  }

  interface IconButtonOwnProps {
    variant?: 'contained' | 'outlined' | 'text';
  }
}

// MuiTextField and MuiSimpleDropdown map the legacy sizes and white color
// onto these; only MuiSimpleDropdown uses extraSmall.
declare module '@mui/material/FormControl' {
  interface FormControlPropsSizeOverrides {
    extraSmall: true;
    large: true;
  }

  interface FormControlPropsColorOverrides {
    white: true;
  }
}

declare module '@mui/material/InputBase' {
  interface InputBasePropsSizeOverrides {
    extraSmall: true;
    large: true;
  }

  interface InputBasePropsColorOverrides {
    white: true;
  }
}

declare module '@mui/material/Breadcrumbs' {
  interface BreadcrumbsOwnProps {
    size?: 'xs' | 's' | 'm' | 'l';
  }
}

// The tooltip portals out of any surrounding `data-theme` subtree, so callers
// pass the theme to its slot explicitly. See styleOverrides/tooltip.ts.
declare module '@mui/material/Tooltip' {
  interface TooltipTooltipSlotPropsOverrides {
    'data-theme'?: DataThemeMode;
  }
}

// The dialog portals out of any surrounding `data-theme` subtree too;
// src/dialog passes the theme to its paper slot.
declare module '@mui/material/Dialog' {
  interface DialogPaperSlotPropsOverrides {
    'data-theme'?: DataThemeMode;
  }
}

declare module '@mui/material/styles' {
  interface TypographyVariants {
    body3: React.CSSProperties;
    body4: React.CSSProperties;
    overline1: React.CSSProperties;
    overline2: React.CSSProperties;
    overline3: React.CSSProperties;
    figcaption: React.CSSProperties;
    label1: React.CSSProperties;
    label2: React.CSSProperties;
    label3: React.CSSProperties;
    label4: React.CSSProperties;
    strong: React.CSSProperties;
    em: React.CSSProperties;
  }

  interface TypographyVariantsOptions {
    body3?: React.CSSProperties;
    body4?: React.CSSProperties;
    overline1?: React.CSSProperties;
    overline2?: React.CSSProperties;
    overline3?: React.CSSProperties;
    figcaption?: React.CSSProperties;
    label1?: React.CSSProperties;
    label2?: React.CSSProperties;
    label3?: React.CSSProperties;
    label4?: React.CSSProperties;
    strong?: React.CSSProperties;
    em?: React.CSSProperties;
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    body3: true;
    body4: true;
    overline: false; // disable the default overline
    overline1: true;
    overline2: true;
    overline3: true;
    caption: false; // disable the default caption
    figcaption: true;
    label1: true;
    label2: true;
    label3: true;
    label4: true;
    strong: true;
    em: true;
  }
}

// Slot values accept either a plain style object or a theme callback.
type SlotOverride =
  | CSSInterpolation
  | ((props: {theme: Theme}) => CSSInterpolation);

declare module '@mui/material/styles' {
  interface Components {
    MuiFooter?: {
      styleOverrides?: {
        root?: SlotOverride;
        grid?: SlotOverride;
        links?: SlotOverride;
        link?: SlotOverride;
        localeSelect?: SlotOverride;
        copyright?: SlotOverride;
        fineprint?: SlotOverride;
        imageLink?: SlotOverride;
      };
    };
  }
}

// Sentinel type so the `export type * from` re-export in ./index.ts
// has a named target. The augmentations themselves apply globally.
export type DesignSystemMuiAugmentations = void;
