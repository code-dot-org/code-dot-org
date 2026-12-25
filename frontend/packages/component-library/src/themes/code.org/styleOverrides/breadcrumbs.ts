import {Components, Theme} from '@mui/material/styles';

import type {ComponentSizeXSToL as Size} from '@/common/types';

// box is the crumb's minimum height and width, so an icon-only crumb is square.
const SIZES: Record<
  Size,
  {box: string; gap: string; between: string; sepBox: string; sepGlyph: string}
> = {
  xs: {
    box: '1.125rem',
    gap: '0.375rem',
    between: '0',
    sepBox: '1.375rem',
    sepGlyph: '0.625rem',
  },
  s: {
    box: '1.25rem',
    gap: '0.375rem',
    between: '0.125rem',
    sepBox: '1.5rem',
    sepGlyph: '0.6875rem',
  },
  m: {
    box: '1.375rem',
    gap: '0.5rem',
    between: '0.25rem',
    sepBox: '1.625rem',
    sepGlyph: '0.6875rem',
  },
  l: {
    box: '1.5rem',
    gap: '0.625rem',
    between: '0.375rem',
    sepBox: '1.75rem',
    sepGlyph: '0.75rem',
  },
};

const LINK = '& .MuiLink-root, & .MuiBreadcrumbs-li > a';
const NON_LAST = '& .MuiBreadcrumbs-li:not(:last-child)';
const LAST = '& .MuiBreadcrumbs-li:last-child';

/**
 * MUI Breadcrumbs theme overrides to match the design system Breadcrumbs component.
 *
 * Default size is 'm' (label2: 0.875rem / 14px, line-height: 1.57)
 *
 * Supports size prop: 'xs' | 's' | 'm' | 'l'
 * - size="xs": label4 (0.625rem / 10px, line-height: 1.6)
 * - size="s": label3 (0.75rem / 12px, line-height: 1.5)
 * - size="m": label2 (0.875rem / 14px, line-height: 1.57) - default
 * - size="l": label1 (1rem / 16px, line-height: 1.5)
 */
export const BREADCRUMBS_OVERRIDES: Components<Theme>['MuiBreadcrumbs'] = {
  styleOverrides: {
    root: ({theme, ownerState}) => {
      const size = (ownerState.size as Size) || 'm';
      const box = SIZES[size] ?? SIZES.m;
      const label2Styles = theme.typography.label2;
      const label1Styles = theme.typography.label1;
      const label3Styles = theme.typography.label3;
      const label4Styles = theme.typography.label4;

      // Get typography styles based on size
      const sizeStyles = {
        xs: label4Styles,
        s: label3Styles,
        m: label2Styles,
        l: label1Styles,
      };

      // Get home icon font sizes based on size (for .homeIcon class)
      // const homeIconFontSizes = {
      //   xs: '0.625rem', // 10px
      //   s: '0.75rem', // 12px
      //   m: '0.875rem', // 14px
      //   l: '1rem', // 16px
      // };

      return {
        display: 'inline-flex',
        alignItems: 'center',
        fontFeatureSettings: "'liga' off, 'clig' off",
        // Use typography styles based on size
        ...sizeStyles[size],
        '& .MuiBreadcrumbs-ol': {
          gap: box.between,
        },
        // Style the links within breadcrumbs
        // MUI uses Link components for breadcrumb items
        [LINK]: {
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minWidth: box.box,
          minHeight: box.box,
          color: 'var(--text-neutral-quaternary)',
          textDecoration: 'none',
          borderRadius: 'var(--shape-sm, 0.375rem)',
          margin: 0,
          ...sizeStyles[size],
          lineHeight: 'inherit',
          gap: box.gap,
          // Remove default Link underline
          '&:hover, &:active, &:visited': {
            textDecoration: 'none',
          },
          // Current/active breadcrumb (last item)
          '&[aria-current="page"]': {
            color: 'var(--text-selected-primary-inverse)',
            cursor: 'default',
            pointerEvents: 'none',
          },
          // Focus styles
          '&:focus-visible': {
            color: 'var(--text-neutral-quaternary)',
            outline: '2px solid var(--border-focused-primary)',
            outlineOffset: '2px',
          },
        },
        // Visited, then hover and active, for non-last breadcrumbs
        [`${NON_LAST} .MuiLink-root:visited, ${NON_LAST} > a:visited`]: {
          color: 'var(--text-neutral-quaternary)',
        },
        [`${NON_LAST} .MuiLink-root:hover, ${NON_LAST} > a:hover, ${NON_LAST} .MuiLink-root:active, ${NON_LAST} > a:active`]:
          {
            color: 'var(--text-neutral-secondary)',
          },
        // Last breadcrumb link styling (when not using aria-current)
        [`${LAST} .MuiLink-root, ${LAST} > a`]: {
          color: 'var(--text-selected-primary-inverse)',
          cursor: 'default',
          pointerEvents: 'none',
        },
        // Last breadcrumb Typography styling (current page)
        // Need higher specificity to override Typography default color
        [`${LAST} .MuiTypography-root`]: {
          color: 'var(--text-selected-primary-inverse) !important',
          cursor: 'default',
        },
        // Also target Typography directly within breadcrumbs li:last-child
        [`${LAST} > .MuiTypography-root`]: {
          color: 'var(--text-selected-primary-inverse) !important',
          display: 'inline-flex',
          justifyContent: 'center',
          alignItems: 'center',
          minWidth: box.box,
          minHeight: box.box,
          gap: box.gap,
        },
      };
    },
    ol: {
      display: 'inline-flex',
      alignItems: 'center',
      margin: 0,
      padding: 0,
      listStyle: 'none',
    },
    li: {
      display: 'inline-flex',
      alignItems: 'center',
      margin: 0,
      padding: 0,
    },
    separator: ({ownerState}) => {
      const size = (ownerState.size as Size) || 'm';
      const box = SIZES[size] ?? SIZES.m;

      const separatorStyles = {
        xs: {
          fontSize: '10px',
          width: '13px',
          lineHeight: 1.25,
        },
        s: {
          fontSize: '11px',
          width: '14px',
          lineHeight: 1.25,
        },
        m: {
          fontSize: '12px',
          width: '15px',
          lineHeight: 1.25,
        },
        l: {
          fontSize: '13px',
          width: '16px',
          lineHeight: 1.25,
        },
      };

      const sizeConfig = separatorStyles[size];

      return {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        boxSizing: 'border-box',
        width: box.sepBox,
        height: box.sepBox,
        color: 'var(--text-neutral-quaternary)',
        marginLeft: 0,
        marginRight: 0,
        padding: 0,
        fontSize: sizeConfig.fontSize,
        lineHeight: sizeConfig.lineHeight,
        // Target child icon elements (FontAwesomeV6Icon renders as i or svg)
        // The width and fontSize should be applied to the icon element itself,
        // matching the SCSS where the i element has these properties directly
        '& > i, & > svg, & i, & svg': {
          fontSize: box.sepGlyph,
          width: sizeConfig.width,
          height: 'auto',
          lineHeight: sizeConfig.lineHeight,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0, // Prevent shrinking
        },
      };
    },
  },
};
