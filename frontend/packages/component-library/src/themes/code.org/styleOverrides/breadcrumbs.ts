import {Components, Theme} from '@mui/material/styles';

type Size = 'xs' | 's' | 'm' | 'l';

// codeai-next draws breadcrumbs per the CADS Figma Breadcrumbs set; legacy
// brands keep the rules below. :where() keeps the brand out of the
// specificity, so each scoped rule wins by source order and consumer
// overrides keep their margin. The leading * stops emotion from reading the
// :where() as a pseudo-class of the root itself.
const CODEAI_NEXT = '*:where([data-brand="codeai-next"]) &';

// Per size: link box (also the icon-only box), icon-to-label gap, gap
// between items, separator box and glyph.
const CODEAI_NEXT_SIZES: Record<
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
      const next = CODEAI_NEXT_SIZES[size];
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
        // Style the links within breadcrumbs
        // MUI uses Link components for breadcrumb items
        '& .MuiLink-root, & .MuiBreadcrumbs-li > a': {
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          color: 'var(--text-neutral-primary)',
          textDecoration: 'none',
          borderRadius: '4px',
          margin: 0,
          ...sizeStyles[size],
          lineHeight: 'inherit',
          gap: '0.375rem',
          // Remove default Link underline
          '&:hover, &:active, &:visited': {
            textDecoration: 'none',
          },
          // Current/active breadcrumb (last item)
          '&[aria-current="page"]': {
            color: 'var(--text-brand-teal-primary)',
            cursor: 'default',
            pointerEvents: 'none',
          },
          // Focus styles
          '&:focus-visible': {
            color: 'var(--text-neutral-primary)',
            outline: '2px solid var(--border-focused-primary)',
            outlineOffset: '2px',
          },
        },
        // Hover, active, visited states for non-last breadcrumbs
        '& .MuiBreadcrumbs-li:not(:last-child) .MuiLink-root:hover, & .MuiBreadcrumbs-li:not(:last-child) > a:hover, & .MuiBreadcrumbs-li:not(:last-child) .MuiLink-root:active, & .MuiBreadcrumbs-li:not(:last-child) > a:active, & .MuiBreadcrumbs-li:not(:last-child) .MuiLink-root:visited, & .MuiBreadcrumbs-li:not(:last-child) > a:visited':
          {
            color: 'var(--text-neutral-secondary)',
          },
        // Last breadcrumb link styling (when not using aria-current)
        '& .MuiBreadcrumbs-li:last-child .MuiLink-root, & .MuiBreadcrumbs-li:last-child > a':
          {
            color: 'var(--text-brand-teal-primary)',
            cursor: 'default',
            pointerEvents: 'none',
          },
        // Last breadcrumb Typography styling (current page)
        // Need higher specificity to override Typography default color
        '& .MuiBreadcrumbs-li:last-child .MuiTypography-root': {
          color: 'var(--text-brand-teal-primary) !important',
          cursor: 'default',
        },
        // Also target Typography directly within breadcrumbs li:last-child
        '& .MuiBreadcrumbs-li:last-child > .MuiTypography-root': {
          color: 'var(--text-brand-teal-primary) !important',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem', // Add gap between icon and text
        },
        [CODEAI_NEXT]: {
          '& .MuiBreadcrumbs-ol': {
            gap: next.between,
          },
          [LINK]: {
            minWidth: next.box,
            minHeight: next.box,
            gap: next.gap,
            borderRadius: 'var(--shape-sm, 0.375rem)',
            color: 'var(--text-neutral-quaternary)',
            '&[aria-current="page"]': {
              color: 'var(--text-selected-primary-inverse)',
            },
            '&:focus-visible': {
              color: 'var(--text-neutral-quaternary)',
            },
          },
          [`${NON_LAST} .MuiLink-root:visited, ${NON_LAST} > a:visited`]: {
            color: 'var(--text-neutral-quaternary)',
          },
          [`${NON_LAST} .MuiLink-root:hover, ${NON_LAST} > a:hover, ${NON_LAST} .MuiLink-root:active, ${NON_LAST} > a:active`]:
            {
              color: 'var(--text-neutral-secondary)',
            },
          [`${LAST} .MuiLink-root, ${LAST} > a`]: {
            color: 'var(--text-selected-primary-inverse)',
          },
          [`${LAST} .MuiTypography-root`]: {
            color: 'var(--text-selected-primary-inverse) !important',
          },
          [`${LAST} > .MuiTypography-root`]: {
            minHeight: next.box,
            gap: next.gap,
          },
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
      const next = CODEAI_NEXT_SIZES[size];

      const separatorStyles = {
        xs: {
          padding: '4px 6px',
          fontSize: '10px',
          width: '13px',
          lineHeight: 1.25,
        },
        s: {
          padding: '5px 6px',
          fontSize: '11px',
          width: '14px',
          lineHeight: 1.25,
        },
        m: {
          padding: '5px 6px',
          fontSize: '12px',
          width: '15px',
          lineHeight: 1.25,
        },
        l: {
          padding: '6px',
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
        color: 'var(--text-neutral-tertiary)',
        marginLeft: 0,
        marginRight: 0,
        padding: sizeConfig.padding,
        fontSize: sizeConfig.fontSize,
        lineHeight: sizeConfig.lineHeight,
        // Target child icon elements (FontAwesomeV6Icon renders as i or svg)
        // The width and fontSize should be applied to the icon element itself,
        // matching the SCSS where the i element has these properties directly
        '& > i, & > svg, & i, & svg': {
          fontSize: sizeConfig.fontSize,
          width: sizeConfig.width,
          height: 'auto',
          lineHeight: sizeConfig.lineHeight,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0, // Prevent shrinking
        },
        [CODEAI_NEXT]: {
          boxSizing: 'border-box',
          width: next.sepBox,
          height: next.sepBox,
          padding: 0,
          color: 'var(--text-neutral-quaternary)',
          '& > i, & > svg, & i, & svg': {
            fontSize: next.sepGlyph,
          },
        },
      };
    },
  },
};
