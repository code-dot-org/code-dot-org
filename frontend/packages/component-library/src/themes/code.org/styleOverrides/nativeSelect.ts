import type {Components, Theme} from '@mui/material/styles';

/**
 * The legacy SimpleDropdown's select and chevron on NativeSelect's select and
 * icon slots, ported from simpleDropdown.module.scss. The field chrome the
 * legacy select shares with TextField (border colours, background, error and
 * disabled borders) comes from inputBase.ts; this file holds what only a
 * select has and neutralises the InputBase and NativeSelect defaults the
 * legacy select lacks. The slots see neither size nor colour, so the rules
 * key on the InputBase root's classes, each one class above the rule it
 * beats; see "Approach and exports" in
 * src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md. Every rule needs a FormControl
 * ancestor, so a NativeSelect outside a field keeps MUI's look.
 */

// Zero specificity: the InputBase root inside a FormControl. The leading `*`
// keeps emotion from reading a leading `:` as `&:`.
const inField = (rootClasses = '') =>
  `*${rootClasses}:where(.MuiInputBase-formControl)`;

// (0,3,0): above InputBaseInput's (0,2,0) states, and emitted after
// NativeSelect's own `&&&` in the same class.
const SELECT = `${inField()} > &&&`;
// (0,4,0) and up: the legacy size, colour and state rules.
const select = (rootClasses: string, state = '') =>
  `${inField(rootClasses)} > &&&${state}`;

// (0,2,0): above NativeSelect's icon, whose state rule is (0,2,0).
const ICON = `${inField()} > &&`;
const icon = (rootClasses: string, state = '') =>
  `${inField(rootClasses)} > &&${state}`;

const ENABLED_HOVER = ':hover:not(:disabled)';
const ENABLED_ACTIVE = ':active:not(:disabled)';

const WHITE = '.MuiInputBase-colorWhite';
const READ_ONLY = '.MuiInputBase-readOnly';
const ADORNED = '.MuiInputBase-adornedStart';

const SIZES = {
  Large: {
    select: {height: '3rem', padding: '0.625rem 1rem', end: '3rem'},
    icon: {fontSize: '1.1875rem', box: '1.5rem', end: '1rem', top: '0.825rem'},
  },
  Small: {
    select: {height: '2rem', padding: '0.3125rem 1rem', end: '2.625rem'},
    icon: {fontSize: '0.875rem', box: '1.125rem', end: '1rem', top: '0.425rem'},
  },
  ExtraSmall: {
    select: {height: '1.5rem', padding: '0.125rem 0.5rem', end: '1.75rem'},
    icon: {
      fontSize: '0.8125rem',
      box: '1rem',
      end: '0.5rem',
      top: '0.25rem',
    },
  },
};

const sizeRules = Object.entries(SIZES).reduce(
  (rules, [size, metrics]) => ({
    ...rules,
    [select(`.MuiInputBase-size${size}`)]: {
      height: metrics.select.height,
      padding: metrics.select.padding,
      paddingInlineEnd: metrics.select.end,
    },
    // The iconLeft clearance equals the chevron's at every size.
    [select(`.MuiInputBase-size${size}${ADORNED}`)]: {
      paddingInlineStart: metrics.select.end,
    },
  }),
  {},
);

const iconSizeRules = Object.entries(SIZES).reduce(
  (rules, [size, {icon: metrics}]) => ({
    ...rules,
    [icon(`.MuiInputBase-size${size}`)]: {
      fontSize: metrics.fontSize,
      height: metrics.box,
      width: metrics.box,
      insetInlineEnd: metrics.end,
      top: metrics.top,
    },
  }),
  {},
);

export const NATIVE_SELECT_OVERRIDES: Components<Theme>['MuiNativeSelect'] = {
  styleOverrides: {
    select: {
      [SELECT]: {
        // InputBaseInput sets block, content-box, `border: 0` and
        // `letter-spacing: inherit`; NativeSelect sets `user-select: none`, a
        // 0 or 4px radius and a physical `padding-right`.
        display: 'inline-flex',
        alignItems: 'center',
        alignSelf: 'stretch',
        boxSizing: 'border-box',
        minWidth: 'auto',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderRadius: '0.25rem',
        letterSpacing: 'normal',
        userSelect: 'auto',
        appearance: 'none',
        transition: '150ms ease, color 150ms ease',
        // The thin m select sets this to currentcolor, which every state
        // below outranks.
        color: 'var(--cdo-select-text, var(--text-neutral-primary))',
        height: '2.5rem',
        padding: '0.5rem 1rem',
        paddingInlineEnd: '2.75rem',
      },
      [select(ADORNED)]: {
        paddingInlineStart: '2.75rem',
      },
      ...sizeRules,
      // The native popup keeps the page's colours, not background.paper; see
      // "Deferred changes" in src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md.
      [`${SELECT}:not([multiple]) option, ${SELECT}:not([multiple]) optgroup`]:
        {
          backgroundColor: 'revert',
        },
      [`${SELECT}:invalid`]: {
        boxShadow: 'revert',
      },
      // A ring on :focus-visible only; MUI's focused colours stay off. See
      // "Deferred changes" in src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md.
      [`${SELECT}:focus-visible`]: {
        outline: '2px solid var(--border-focused-primary)',
        outlineOffset: '2px',
        borderRadius: '0.25rem',
      },
      [select(WHITE)]: {
        // Primitives kept as legacy has them; RE-211 audits them.
        color: 'var(--neutral-base-white)',
        backgroundColor: 'var(--neutral-base-black)',
      },
      [select('', ENABLED_HOVER)]: {
        color: 'var(--text-neutral-primary)',
        backgroundColor: 'var(--background-neutral-tertiary)',
      },
      [select('', ENABLED_ACTIVE)]: {
        color: 'var(--text-neutral-primary)',
      },
      [select(WHITE, ENABLED_HOVER)]: {
        color: 'var(--neutral-base-white)',
        backgroundColor: 'var(--neutral-gray-90)',
      },
      [select(WHITE, ENABLED_ACTIVE)]: {
        color: 'var(--neutral-base-white)',
      },
      // Outranks inputBase.ts's error border, which beats disabled on gray.
      [select('', ':disabled')]: {
        // The browser's disabled select opacity, which InputBaseInput sets to 1.
        opacity: 'revert',
        cursor: 'not-allowed',
        color: 'var(--text-neutral-disabled)',
        borderColor: 'var(--borders-neutral-disabled)',
        WebkitTextFillColor: 'currentcolor',
      },
      [select(WHITE, ':disabled')]: {
        color: 'var(--neutral-gray-90)',
        borderColor: 'var(--neutral-gray-90)',
      },
      // Read-only is a disabled select; see "Deferred changes" (RE-241).
      [select(READ_ONLY, ':disabled')]: {
        opacity: 1,
        color: 'var(--text-neutral-primary)',
        borderColor: 'var(--borders-neutral-disabled)',
        backgroundColor: 'var(--background-neutral-secondary)',
      },
      [select(`${WHITE}${READ_ONLY}`, ':disabled')]: {
        color: 'var(--text-neutral-inverse)',
        borderColor: 'var(--neutral-gray-70)',
        backgroundColor: 'var(--neutral-white-alpha-10)',
      },
    },
    // The legacy chevron, a Font Awesome glyph whose weight follows the
    // label's. MUI's svg icon stays off; see "Deferred changes" in
    // src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md.
    icon: {
      [ICON]: {
        insetInlineStart: 'auto',
        insetInlineEnd: '1rem',
        top: '0.625rem',
        width: '1.25rem',
        height: '1.25rem',
        fontFamily: "'Font Awesome 6 Pro', sans-serif",
        fontSize: '1rem',
        lineHeight: 1.25,
        textAlign: 'center',
        pointerEvents: 'none',
        color: 'var(--text-neutral-primary)',
        '&::before': {
          content: '"\\f078"',
        },
      },
      ...iconSizeRules,
      [icon(WHITE)]: {
        color: 'var(--neutral-base-white)',
      },
      [icon('', '.Mui-disabled')]: {
        color: 'var(--text-neutral-disabled)',
      },
      [icon(WHITE, '.Mui-disabled')]: {
        color: 'var(--neutral-gray-90)',
      },
      [icon(READ_ONLY, '.Mui-disabled')]: {
        color: 'var(--text-neutral-primary)',
        borderColor: 'var(--borders-neutral-disabled)',
        backgroundColor: 'var(--background-neutral-secondary)',
      },
      [icon(`${WHITE}${READ_ONLY}`, '.Mui-disabled')]: {
        color: 'var(--text-neutral-inverse)',
        borderColor: 'var(--neutral-gray-70)',
        backgroundColor: 'var(--neutral-white-alpha-10)',
      },
    },
  },
};
