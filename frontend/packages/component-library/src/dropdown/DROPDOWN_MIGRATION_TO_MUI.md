# Dropdown Migration: DSCO to MUI

## Summary

The `dropdown` entry point ships five components. This run moves one of
them, `SimpleDropdown`: a native `<select>` inside a wrapping `<label>`,
imported by 79 of the 117 consumer files. It moves onto MUI's
`FormControl`, `FormLabel`, `NativeSelect` (over `InputBase`) and
`FormHelperText`, composed by a thin wrapper, `MuiSimpleDropdown`, that
ships beside the untouched legacy export. Field chrome comes from the four
shared overrides TextField landed. One new override, `MuiNativeSelect`,
carries what only a select has. An import-only codemod moves the 79 files
in four stacked PRs.

The menu family moves in a second run: `CustomDropdown` and the three
components built on it, `ActionDropdown`, `IconDropdown` and
`CheckboxDropdown`. It has 42 consumer files and 51 stories, and shares no
DOM, styles or behavior with `SimpleDropdown`.

| Component          | Consumer files                                                     | Stories | Run    |
| ------------------ | ------------------------------------------------------------------ | ------- | ------ |
| `SimpleDropdown`   | 79: 70 `apps/src`, 1 apps test, 3 in this package, 5 in `frontend` | 13      | This   |
| `ActionDropdown`   | 23: 19 source, 4 tests                                             | 12      | Second |
| `CustomDropdown`   | 11                                                                 | 9       | Second |
| `CheckboxDropdown` | 5                                                                  | 16      | Second |
| `IconDropdown`     | 3 (one imports a type only)                                        | 14      | Second |

Four files import from both families: `ailab/.../TrainPanel.tsx`,
`workshop_form/sections/Basics.tsx`, `signUpFlow/FinishTeacherAccount.tsx`
and `templates/projects/FeaturedProjectsTable.jsx`. This run rewrites only
their `SimpleDropdown` specifier. The total is 117 files.

The target is what DSCO renders today, within 0.005 mismatch per story.
Five legacy defects are fixed. None changes a twin.

Owner direction, binding where it differs from the workflow defaults:

- No visual change toward Figma. The parity target is today's DSCO
  rendering.
- Field chrome is shared. Label, helper, error, disabled and required come
  from `MuiFormControl`, `MuiFormLabel`, `MuiFormHelperText` and
  `MuiInputBase`. This run adds a size to them but forks none.
  `inputBase.ts` is not edited, so `TablePagination`'s select in
  `WorkshopEnrollments.tsx` keeps MUI's look, and its test still pins that.
- Hover, pressed and read-only stay as they are today. The Text Input
  versus Dropdown question is RE-241, recorded under Deferred changes.
- `ActionDropdown` and `IconDropdown` keep closing after an option is
  chosen (#77312). This binds the second run.
- The five components are split across two runs, as recommended above. As a
  result, this run's twins are the 13 `SimpleDropdown` stories, not all 64
  Discover found. The second run twins the 51 menu stories.
- Every MUI behavior that stays off has its own row under Deferred changes.
- The first PR targets `staging-next` while the HoAI freeze lasts (to
  2026-12-14).

RE-211 (the primitive colour audit) covers the `white` variant's select
primitives, which this run keeps.

## Approach and exports

Approach: **both**. Theme overrides alone cannot do this. MUI's `TextField
select` and `Select` render a `div` root, a separate `<label for>` and a
`<p>` helper, and they generate ids. Consumers depend on the legacy shape:

- 35 pass a `className` that lands on the wrapping `<label>`.
- Nine stylesheets style the bare `select`.
- The rest props (`value`, aria, `data-*`, `style`, `onKeyDown`,
  `required`) must land on the `<select>`.
- Cucumber and Playwright select by the select's `id`, `name` and option
  text.

`thickness`, `styleAsFormField` and the option lists are wrapper props MUI
never sees. The wrapper composes MUI's parts to the legacy shape, and the
look lives in the theme so the field chrome stays shared.

DOM. The one change is the chevron. Legacy draws it as `::after` on the
arrow `div`; here it is a `span` after the `select`.

```
label.MuiFormControl-root.<className>          FormControl component="label"
  span.MuiFormLabel-root                       FormLabel component="span", only when isLabelVisible
  div.MuiInputBase-root.MuiNativeSelect-root   InputBase, NativeSelect's input; the legacy arrow div
    i (aria-hidden)                            startAdornment, only when iconLeft is set
    select.MuiNativeSelect-select              id, name, value, rest props; options as today
    span.MuiNativeSelect-icon (aria-hidden)    IconComponent; draws the chevron glyph
  div.MuiFormHelperText-root                   FormHelperText component="div"
    i (aria-hidden)  span[#errorId]            helper or error, as today
```

Which part carries each style:

| Part (file)                                 | Carries                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Why this part                                                                                                                                                                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MuiFormControl` (`formControl.ts`, shared) | As for TextField. Adds an `extraSmall` size: label `--font-size-body-xxs` at 1.6, helper `--font-size-body-xs` at 1.5, helper gap 0.25rem                                                                                                                                                                                                                                                                                                                                                                                                      | The legacy xs label and xs helper differ in type. At l, m and s they share a pair, and the existing variants already match it                                                                                                                                      |
| `MuiFormLabel` (`formLabel.ts`, shared)     | As for TextField. Reads `--cdo-field-label-font-size` and `--cdo-field-label-line-height`, which fall back to the shared pair                                                                                                                                                                                                                                                                                                                                                                                                                  | Only `extraSmall` sets the label properties, so TextField renders as before                                                                                                                                                                                        |
| `MuiFormHelperText` (`formHelperText.ts`)   | Unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | The legacy helper and error rows match it at every size                                                                                                                                                                                                            |
| `MuiInputBase` (`inputBase.ts`, unchanged)  | Reaches the select, which is `.MuiInputBase-input` inside a FormControl: radius, 1px solid border, `border-box`, `height: unset`, border and background per colour, error border, disabled border and colour, base type at (0,1,0)                                                                                                                                                                                                                                                                                                             | Shared chrome. Where the legacy dropdown agrees with it, nothing is restated                                                                                                                                                                                       |
| `MuiNativeSelect` (`nativeSelect.ts`, new)  | Select slot: neutralises the MUI defaults listed below; sets height and padding per size and the `adornedStart` start padding; hover background; restates the focus ring above `InputBaseInput`'s `:focus {outline: 0}`; `cursor: not-allowed` when disabled; disabled over error on gray; the `white` primitives; read-only colours on `.MuiInputBase-readOnly`. Icon slot: the chevron's box, insets and glyph per size (`'Font Awesome 6 Pro'`, `\f078`, `text-align: center`, `pointer-events: none`), and its colour per colour and state | Only a select has these. The size rules key on the InputBase root's `MuiInputBase-sizeLarge`, `-sizeSmall` and `-sizeExtraSmall` classes. Medium has no size class, so the medium values are the base and the other sizes outrank them                             |
| wrapper (`muiSimpleDropdown.module.scss`)   | FormControl root `position: relative`, `min-width: auto`. `styleAsFormField`: 18.75rem width, no wrap, ellipsis. InputBase root as the legacy arrow div: `display: block`, and `font`, `letter-spacing`, `color` and `cursor` inherited in every state. `iconLeft` box and insets per size. Select typography per thickness and size. The read-only helper row's background                                                                                                                                                                    | Composition. Thickness and `styleAsFormField` are wrapper props. The inherited font on the root is load-bearing: the chevron takes its weight from the label (solid under dashboard's bold `label`), and the select sits on a line box whose strut sets the height |

Values: port `simpleDropdown.module.scss` rule for rule, in source order, so
that equal-specificity ties resolve as today. Disabled beats error on every
colour. Read-only is declared after disabled and beats it. The `white`
select keeps `--neutral-base-white`, `--neutral-base-black` and
`--neutral-gray-90`. Thick selects use the `button-*-text` metrics
(semi-bold; 1.25rem/1.4, 1rem/1.48, 0.875rem/1.54, 0.75rem/1.64). Thin
selects use `body-one` to `body-four`, and thin m keeps its
`color: inherit`. Use the CSS variables the mixins resolve to, so brand
overrides keep applying.

Neutralise the MUI defaults the legacy select lacks:

- `InputBaseInput`: padding `4px 0 5px`, `border: 0`, `content-box`,
  `height: 1.4375em`, `display: block`, `min-width: 0`, `background: none`,
  `&:focus {outline: 0}`, `&:invalid {box-shadow: none}`, and the disabled
  `-webkit-text-fill-color`, which would override `color` in Chrome and
  Safari.
- `NativeSelectSelect`: `border-radius: 0`, including on `:focus`;
  `cursor: default` when disabled; `user-select: none`; the outlined
  `&&& {padding-right: 32px; min-width: 16px}`, which is physical and wrong
  in RTL; and `option, optgroup {background-color: background.paper}`.
- The icon: `right: 7px`, `top: calc(50% - .5em)`, `palette.action.*`.
  The physical `right` is reset through `inset-inline-start: auto`, so
  it cannot pin the chevron to the wrong side in RTL.
- `InputBaseRoot`: body1 type, `line-height: 1.4375em`, `inline-flex`,
  `cursor: text`, `text.primary`, and `text.disabled` when disabled. MUI
  sets the disabled root colour at (0,2,0), so the wrapper's rule is
  (0,3,0).

Precedence. apps/ injects emotion after the bundled CSS, so emotion wins
ties there. Storybook and `frontend/apps/studio` put emotion in a layer,
so there any unlayered rule wins. Three emotion classes reach the select:
`InputBaseInput`, `NativeSelectSelect` (which carries the theme's
`MuiNativeSelect` overrides) and the InputBase root's descendant rules.
Their insertion order is not relied on: every competing pair differs in
specificity or sits in one class, where the theme override is emitted after
MUI's default.

| Rule                                                             | Specificity                                                                                                                                                                                       |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `InputBaseInput` base; `:focus`, `.Mui-disabled`                 | (0,1,0); (0,2,0)                                                                                                                                                                                  |
| `NativeSelectSelect` base; `.Mui-disabled`; `&&&`                | (0,1,0); (0,2,0); (0,3,0)                                                                                                                                                                         |
| `inputBase.ts`: base, colour, colour state and error             | (0,1,0), (0,2,0), (0,3,0)                                                                                                                                                                         |
| `nativeSelect.ts`: rules that must beat one above                | One class above the rule they beat                                                                                                                                                                |
| wrapper module: root, typography, `iconLeft`, `styleAsFormField` | (0,2,0) or (0,3,0); nothing above sets these, except that `styleAsFormField`'s width stays at (0,2,0) so the (0,3,0) `> *` width of `Field` and the users `FormDialog` stretches it, as in legacy |

Wrapper module rules always win. Storybook layers emotion, so a module rule
that is meant to lose to a theme state would win there anyway. A value the
wrapper sets that a theme state must outrank therefore reaches the theme as
a custom property. The one such value is thin m's `color: inherit`, which
hover, disabled and read-only colours beat. The wrapper module sets
`--cdo-select-text: currentColor` on the InputBase root. The theme's base
select colour reads `var(--cdo-select-text, …)`; `currentColor` used as
`color` computes as `inherit`.

States. The wrapper passes `disabled` to InputBase and never to FormControl,
so the label does not dim, as legacy has it. The helper row receives an
explicit `disabled`, which dims it. `readOnly` renders as legacy does: the
select is `disabled`, InputBase gets `readOnly` for the
`MuiInputBase-readOnly` class, and `inputProps.readOnly` is `undefined`,
so the select carries no `readonly` attribute. Read-only masks error and
disabled colours, as it does in legacy: when read-only, the wrapper
withholds `error` from FormControl and `disabled` from FormHelperText.
`required` reaches the select through `inputProps`. FormControl never
receives it, so no asterisk renders.

Prop mapping: `size` xs/s/m/l becomes FormControl
`extraSmall`/`small`/`medium`/`large`. `color` black/gray/white becomes
`primary`/`secondary`/`white`. `muiAugmentation.ts` adds
`FormControlPropsSizeOverrides.extraSmall` and
`InputBasePropsSizeOverrides.extraSmall`.

Files (Execute):

| File                                                                                  | Role                                                                     |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `themes/code.org/styleOverrides/nativeSelect.ts`                                      | New; registered in `styleOverrides/index.ts`                             |
| `themes/code.org/styleOverrides/formControl.ts`, `formLabel.ts`                       | The `extraSmall` variant; the label reads the label properties           |
| `themes/code.org/styleOverrides/footer.ts`                                            | Delete the dormant `localeSelect` rules for MUI parts (see Risks)        |
| `themes/code.org/muiAugmentation.ts`                                                  | `extraSmall` on FormControl and InputBase                                |
| `dropdown/simpleDropdown/MuiSimpleDropdown.tsx`, `muiSimpleDropdown.module.scss`      | Wrapper                                                                  |
| `dropdown/simpleDropdown/stories/MuiSimpleDropdown.story.tsx`, a story `.module.scss` | Twins; the story layout moves from inline `style` to a class             |
| `dropdown/simpleDropdown/__tests__/MuiSimpleDropdown.test.tsx`                        | Legacy tests ported, plus the DOM and ARIA parity tests listed in Parity |
| `dropdown/index.ts`, `dropdown/simpleDropdown/index.ts`                               | Add the new exports; legacy lines unchanged                              |
| `dropdown/simpleDropdown/SimpleDropdown.tsx`                                          | `@deprecated` JSDoc only                                                 |
| `codemods/simpleDropdown-to-mui.ts`                                                   | See Codemod                                                              |

Exports after Execute:

| Name                                                                                                  | Status                                             |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `MuiSimpleDropdown`, `MuiSimpleDropdownProps`                                                         | New, from `dropdown` and `dropdown/simpleDropdown` |
| `SimpleDropdown`, `SimpleDropdownProps`, `default` (subpath)                                          | Legacy, unchanged, `@deprecated`                   |
| `ActionDropdown`, `CheckboxDropdown`, `IconDropdown`, `CustomDropdown`, their props, `dropdownColors` | Legacy, untouched until the second run             |

Policy: MuiX beside the untouched legacy names, with an alias swap later, as
for TextField and Dialog. Consumers import both from `dropdown` and the
`dropdown/simpleDropdown` subpath (29 consumer files import the subpath's
`default`).
Giving the plain names to the wrapper in Execute would flip all 79
consumers, and the sign-up, lesson materials, student snapshot and local
nav eyes baselines, in one PR with no per-chunk revert.
`MuiSimpleDropdownProps` is the same interface as `SimpleDropdownProps`, so
`GenericDropdown`'s and `I18nDropdown`'s indexed types keep compiling. After
step 4 deletes the legacy source, the wrapper takes the plain names and the
subpath's `default`, and the `Mui` names go.

Second run, direction only; its own plan decides. A wrapper keeps the
existing MUI `Button`/`IconButton` trigger and puts the menu in place,
either in MUI `Popper` with `disablePortal` or in the existing absolute
container. `Menu`, `Popover` and `Select` are excluded: each goes through
`Modal`, which adds a scroll lock and `aria-hidden` on siblings and portals
out of Lab2's Dark subtree and out of dialogs. That run keeps the ids
`<name>-dropdown` and `<name>-dropdown-button`, `data-dropdown-root`,
`data-toggle="dropdown"`, `force-hover` and `data-force-hover`, the default
`aria-label`, the children-as-menu API, the `DropdownContext` hooks, and
close-on-choice (#77312). `CustomDropdown` goes first in that stack.

## Prop map

Every `SimpleDropdown` prop keeps its name and value at the call site.
`kind` says how the MUI side implements it; `consumer` says what a call site
edits. The wrapper spreads rest props into `inputProps` after its own keys,
as legacy spreads them last on the select. InputBase spreads `inputProps`
after its own attributes, so a caller's `value` or `aria-label` still wins.

| DSCO prop                    | MUI side                                                                                                                                 | kind          | consumer |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------- | -------- |
| `SimpleDropdown` (component) | `MuiSimpleDropdown`: FormControl + FormLabel + NativeSelect over InputBase + FormHelperText; DOM above                                   | wrapper-logic | none     |
| `items`                      | `<option value disabled key={value}>` children of NativeSelect, as today                                                                 | wrapper-logic | none     |
| `itemGroups`                 | `<optgroup key={index} label>` children; wins over `items` when non-empty                                                                | wrapper-logic | none     |
| `selectedValue`              | InputBase `value`                                                                                                                        | rename        | none     |
| `onChange`                   | InputBase `onChange`; the native change event, `e.target.value` as today                                                                 | direct        | none     |
| `labelText`                  | `FormLabel component="span"` text, or the select's `aria-label` when the label is hidden                                                 | wrapper-logic | none     |
| `isLabelVisible`             | `false` renders no FormLabel and moves `labelText` to `inputProps['aria-label']`                                                         | wrapper-logic | none     |
| `name`                       | InputBase `name`                                                                                                                         | direct        | none     |
| `id`                         | InputBase `id`; no `htmlFor`, no generated ids                                                                                           | direct        | none     |
| `dropdownTextThickness`      | Wrapper class on FormControl; select type per thickness and size in the module; thin m colour through `--cdo-select-text`                | wrapper-logic | none     |
| `color`                      | FormControl `color`: black→`primary`, gray→`secondary`, white→`white`; the `white` `console.warn` stays                                  | wrapper-logic | none     |
| `size`                       | FormControl `size`: xs→`extraSmall` (augmented), s→`small`, m→`medium`, l→`large`                                                        | wrapper-logic | none     |
| `iconLeft`                   | InputBase `startAdornment`: `FontAwesomeV6Icon`, `aria-hidden`, positioned by the module; root gets `MuiInputBase-adornedStart`          | wrapper-logic | none     |
| `helperMessage`              | FormHelperText `component="div"`, icon then `<span>`; hidden when `errorMessage` is set                                                  | wrapper-logic | none     |
| `helperIcon`                 | `FontAwesomeV6Icon` before the helper text, `aria-hidden` unless the caller sets it                                                      | wrapper-logic | none     |
| `errorMessage`               | FormControl `error`; FormHelperText with `circle-exclamation` and a `<span>`                                                             | wrapper-logic | none     |
| `styleAsFormField`           | Wrapper class: 18.75rem width, select ellipsis                                                                                           | wrapper-logic | none     |
| `disabled`                   | InputBase `disabled` and FormHelperText `disabled`; never FormControl, so the label keeps its colour                                     | wrapper-logic | none     |
| `readOnly`                   | InputBase `disabled` and `readOnly` (class only); `inputProps.readOnly` undefined                                                        | wrapper-logic | none     |
| `className`                  | FormControl `className` (the `<label>`)                                                                                                  | direct        | none     |
| rest `SelectHTMLAttributes`  | `inputProps`, unfiltered. `aria-describedby`: the caller's, moved off the label. `aria-invalid`: `true` with an error, else the caller's | wrapper-logic | none     |

The menu family moves in the second run, whose plan confirms the mapping
below. Listed here because Discover found these props on this entry point.
No call site changes in that run either.

| DSCO props                                                                                                                                                        | Planned MUI side                                                                                                               | kind          | consumer |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------- | -------- |
| `CustomDropdown` (component), `children`                                                                                                                          | Wrapper: root `div`, existing trigger, in-place menu container holding `children`                                              | wrapper-logic | none     |
| `CustomDropdown.name`                                                                                                                                             | Root `id="<name>-dropdown"`, trigger `id="<name>-dropdown-button"`, default `aria-label`, context key                          | wrapper-logic | none     |
| `CustomDropdown.labelText`, `labelType`, `icon`, `isSomeValueSelected`, `selectedValueText`, `styleAsFormField`                                                   | Default trigger content and field label, as today                                                                              | wrapper-logic | none     |
| `CustomDropdown.size`                                                                                                                                             | MUI Button/IconButton `size` extraSmall/small/medium/large; menu item metrics                                                  | wrapper-logic | none     |
| `CustomDropdown.color`, `disabled`, `readOnly`, `className`, `helperMessage`, `helperIcon`, `errorMessage`, aria rest                                             | As today: trigger state, root `className`, helper row                                                                          | wrapper-logic | none     |
| `CustomDropdown.menuPlacement`, `menuVerticalPlacement`                                                                                                           | Logical insets on the in-place container, or Popper `bottom-start`/`bottom-end`/`top-*` with `disablePortal`; no flip          | wrapper-logic | none     |
| `CustomDropdown.useMuiButtonAsTrigger`, `useMuiIconButtonAsTrigger`, `useDSCOButtonAsTrigger`, `triggerButtonProps`                                               | MUI `Button` or `IconButton` with `force-hover` and `data-force-hover` while open; props spread, `className` merged            | direct        | none     |
| `ActionDropdown` (component), `options`, `useIconButton`, `triggerButtonProps`, `labelText`, `name`, `size`, `menuPlacement`, `menuVerticalPlacement`, `disabled` | Thin over the new CustomDropdown; `<ul><li><button>` rows; closes after a click (#77312)                                       | wrapper-logic | none     |
| `IconDropdown` (component), `options`, `selectedOption`, `onChange`, `labelText`, `color`, `size`, `menuPlacement`, `styleAsFormField`, `className`, `name`       | Thin over the new CustomDropdown; selected row class kept; closes and refocuses the trigger after a choice (#77312)            | wrapper-logic | none     |
| `CheckboxDropdown` (component) and its 17 props                                                                                                                   | Thin over the new CustomDropdown; DSCO or MUI `Checkbox` rows; action row MUI Buttons sized l→medium, m→small, else extraSmall | wrapper-logic | none     |
| Behaviors: open state, ids and attributes, DOM placement, focus, Escape, outside close, scroll lock, `console.warn`, context hooks, `force-hover`, menu width     | Kept as legacy; see Shared globals. MUI's versions go to that run's Deferred changes                                           | wrapper-logic | none     |
| `dropdownColors`                                                                                                                                                  | Re-exported unchanged                                                                                                          | direct        | none     |

## Codemod

Required. No prop's consumer change is `rewrite` or `drop`; every call site
edits only its import. The transform is idempotent, so it can be re-run
when staging gains consumers while the PRs are open.

Script: `codemods/simpleDropdown-to-mui.ts`, run with `yarn jscodeshift`.

Transforms:

1. The named `SimpleDropdown` specifier from
   `'@code-dot-org/component-library/dropdown'` becomes
   `MuiSimpleDropdown as SimpleDropdown`, keeping the local name. No `as`
   when the local name is `MuiSimpleDropdown`. Other specifiers in the same
   import (`ActionDropdown`, `CheckboxDropdown` in the four dual-import
   files) are untouched.
2. The named type specifier `SimpleDropdownProps`, from either source,
   becomes `MuiSimpleDropdownProps as SimpleDropdownProps`. `import type`
   and inline `type` modifiers are kept.
3. `import L from '@code-dot-org/component-library/dropdown/simpleDropdown'`,
   and `import {default as L}`, become
   `import {MuiSimpleDropdown as L} from '…/dropdown/simpleDropdown'`. The
   rewrite merges into an existing named import from the same source.
4. Package-internal `'@/dropdown'` and `'@/dropdown/simpleDropdown'`
   (`FooterLocalePicker`, the two `form` stories) take the same rewrites.
5. `jest.mock`, `jest.doMock`, `vi.mock` or `vi.doMock` of either source
   with an object-literal factory gains a `MuiSimpleDropdown` key carrying
   the `SimpleDropdown` or `default` value when that value is a plain
   reference. Any other value is reported. None exists today.
6. Left as written: JSX, local names, `typeof SimpleDropdown`, and
   `find(SimpleDropdown)` by reference, which the alias keeps working
   (`UnitCalendarDialogTest`). Files without either source, and specifiers
   already on `Mui` names, are untouched. No prop is dropped, so no call
   site is skipped.
7. Reported for hand work, not rewritten: enzyme string selectors
   (`find('SimpleDropdown')`), namespace imports, re-exports, and
   `require()` or `import()` of either source. None exists today.

Run it on the test directories too. `UnitCalendarDialogTest` imports the
named export, and the TextField run missed eight such tests.

Expected residue:

- In apps, emotion injects the `MuiFormControl-root` rule last. It sets
  `display`, `flex-direction`, `margin`, `padding`, `border`,
  `vertical-align`, and the wrapper sets `position` and `min-width` at
  (0,2,0). A consumer rule on the dropdown's `className` at one class that
  sets one of these now loses. Each chunk greps its own stylesheets and
  raises the rule to `label.x`. Storybook hides this, because emotion is
  layered there.
- Consumer rules on the bare `select` now compete with three emotion
  classes, not one module class. Each chunk rechecks
  `AccountInformation/style.module.scss`,
  `accounts/common/common.styles.module.scss`,
  `applab/screen-selector.module.scss`,
  `progress/unit-overview.module.scss`, `SessionsEditor.module.scss`,
  `TimeZoneEditor.module.scss`, lab2's `settings-panel.module.scss`,
  `I18nDropdown/style.scss` and `signUpFlowStyles.module.scss`.
  `SessionsEditor`'s `> div > select` still matches.
- The chevron `span` follows the select. A consumer `:last-child` or
  `> *` rule inside the arrow `div` now matches the `span`.
- `FooterLocalePicker`'s JSDoc says no MUI replacement exists. Edit it by
  hand.
- No snapshot captures the dropdown DOM. No test mocks either source.

How to run (build the package first; apps resolves it to `dist/`):

```bash
cd frontend/packages/component-library
yarn build
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/simpleDropdown-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register \
  ../../../apps/src/templates ../../../apps/test/unit/templates
```

## Parity

Tolerance: 0.005 mismatch ratio per story. The goal is pixel-identical.

Twins: each `SimpleDropdown` story gets an MUI story with the same export
name, args and template, under `DesignSystem/Dropdown/MuiSimpleDropdown`,
in `dropdown/simpleDropdown/stories/MuiSimpleDropdown.story.tsx`. The
legacy `MultipleTemplate` lays out with an inline `style`; the twin uses a
class from a story `.module.scss` with the same values. Execute confirms the
ids against `index.json`.

| DSCO story id                                                                  | MUI story id                                                                     |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `designsystem-dropdown-simple-dropdown--default-dropdown`                      | `designsystem-dropdown-muisimpledropdown--default-dropdown`                      |
| `designsystem-dropdown-simple-dropdown--read-only-dropdown`                    | `designsystem-dropdown-muisimpledropdown--read-only-dropdown`                    |
| `designsystem-dropdown-simple-dropdown--disabled-dropdown`                     | `designsystem-dropdown-muisimpledropdown--disabled-dropdown`                     |
| `designsystem-dropdown-simple-dropdown--disabled-option-dropdown`              | `designsystem-dropdown-muisimpledropdown--disabled-option-dropdown`              |
| `designsystem-dropdown-simple-dropdown--styled-as-form-field-simple-dropdown`  | `designsystem-dropdown-muisimpledropdown--styled-as-form-field-simple-dropdown`  |
| `designsystem-dropdown-simple-dropdown--with-icon-left-simple-dropdown`        | `designsystem-dropdown-muisimpledropdown--with-icon-left-simple-dropdown`        |
| `designsystem-dropdown-simple-dropdown--with-error-dropdown`                   | `designsystem-dropdown-muisimpledropdown--with-error-dropdown`                   |
| `designsystem-dropdown-simple-dropdown--with-helper-message-dropdown`          | `designsystem-dropdown-muisimpledropdown--with-helper-message-dropdown`          |
| `designsystem-dropdown-simple-dropdown--with-helper-message-and-icon-dropdown` | `designsystem-dropdown-muisimpledropdown--with-helper-message-and-icon-dropdown` |
| `designsystem-dropdown-simple-dropdown--grouped-options-dropdown`              | `designsystem-dropdown-muisimpledropdown--grouped-options-dropdown`              |
| `designsystem-dropdown-simple-dropdown--thick-and-thin-dropdowns`              | `designsystem-dropdown-muisimpledropdown--thick-and-thin-dropdowns`              |
| `designsystem-dropdown-simple-dropdown--group-of-dropdown-colors`              | `designsystem-dropdown-muisimpledropdown--group-of-dropdown-colors`              |
| `designsystem-dropdown-simple-dropdown--group-of-sizes-of-dropdown`            | `designsystem-dropdown-muisimpledropdown--group-of-sizes-of-dropdown`            |

Must be identical: all thirteen, in every theme and direction the gate
renders. No fix below changes a twin's render. The baselines are codeai-next
Light, where `--text-error-primary` and the legacy `--sentiment-error-50`
are one colour, and `--text-neutral-inverse` and `--neutral-base-white` are
one colour. The chevron's weight comes from the label, regular in
Storybook, so both sides draw the same glyph. The native option popup is
drawn by the operating system and is not captured. Capture both sides in
the same Chrome.

After the shared edits (`extraSmall`, the label properties), re-run the 13
TextField twins. They must not move.

Tests that pin DOM and ARIA parity (Execute, in `__tests__`):

- The `<label>` contains the label text, the select and the helper or
  error.
- The select carries `id`, `name`, `value`, `style`, `data-*` and the
  handlers. `className` lands on the label.
- No `for`, `htmlFor` or generated id is added. The label has no
  `aria-describedby`.
- With the label hidden, `labelText` is the select's `aria-label`, and a
  caller's `aria-label` wins.
- `aria-invalid` is absent without an error. With the label visible,
  `aria-describedby` carries the caller's ids only: the helper or error
  text is already in the name. With it hidden, that text's id leads.
- `readOnly` renders a disabled select with no `readonly` attribute.
- `required` draws no asterisk.
- The label never gets `Mui-disabled`.
- The chevron and every icon are `aria-hidden`.
- `onChange` receives the native event.
- `items` are ignored when `itemGroups` is non-empty.
- `color="white"` warns once.
- `TablePagination`'s select still renders without the field border (the
  existing test).

Storybook is not apps. The Storybook decorator wraps stories in
`StyledEngineProvider enableCssLayer` and `CssBaseline`, so unlayered CSS
beats every override there. apps/ uses neither, and it loads dashboard's
global `label` and `select` rules. Twins passing does not prove apps
parity; the apps sample below checks it, one surface per chunk.

Apps parity sample:

1. `/teacher_dashboard/sections/12/progress`, signed in as
   `re183.teacher@example.com`. The section selector in the teacher
   navigation bar and the unit selector (gray and thin variants, a
   `className` on the label, dashboard's bold `label`).
2. `/teacher_dashboard/sections/12/manage_students`, same account. In the
   State column header, open "Actions" and choose "Set state for all
   students" (BulkSetModal: `select#us-state` in a DSCO dialog,
   `labelText` visible).
3. `/projects/applab/new`, same account. Switch to Design mode and capture
   the screen selector. Add a Button and capture its text alignment
   property (`styleAsFormField`, a caller's `style` on the select).
4. `/projects/pythonlab/new`, same account. In the file browser, create a
   folder, open `main.py`'s menu and choose "Move file" (GenericDropdown
   under Lab2's Dark theme).

## Legacy defects fixed while here

| Defect                                                                                                                                                                                                       | Fix                                                                                                                                   | Stories changed |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `aria-describedby` is copied from the select onto the wrapping `<label>`, where it does nothing, and the error text is tied to nothing                                                                       | Dropped from the label; the select keeps the caller's ids and the error stays in the name. `aria-invalid="true"` while an error shows | none            |
| Error text uses the primitive `--sentiment-error-50`. The size rules outrank the colour rules, which name `--text-error-primary`                                                                             | The shared `--cdo-field-error-text`, `--text-error-primary`. Same colour in Light; white in Dark, as TextField's error text           | none            |
| `white` label, helper and error use neutral primitives. The size rules force the helper to `--text-neutral-primary`, dark on a dark field, and the error to red                                              | The shared `white` values: `--text-neutral-inverse`, disabled `--text-neutral-tertiary`. The select keeps its primitives (RE-211)     | none            |
| Hover, disabled, read-only and the `iconLeft` padding key on `:has()`, which Firefox 115 to 120 lacks, so hover and the disabled and read-only colours never apply there                                     | MUI state classes (`.Mui-disabled`, `.MuiInputBase-readOnly`, `.MuiInputBase-adornedStart`) and `:hover` on the select itself         | none            |
| The chevron is CSS-generated content inside the wrapping label, and the left, helper and error icons are bare Font Awesome glyphs there; their private-use characters can enter the select's accessible name | The chevron is an `aria-hidden` span; every icon gets `aria-hidden="true"`, which a caller's `helperIcon` may override                | none            |

Not fixed:

- `readOnly` is faked with `disabled`, so a read-only select is skipped by
  Tab and left out of form submission. Native selects have no read-only
  state; the decision is RE-241's.
- Fixed heights and rem offsets for the chevron and `iconLeft`; select text
  cannot wrap at large text sizes; `styleAsFormField` fixes 18.75rem. See
  Deferred changes.
- The chevron glyph names `'Font Awesome 6 Pro'` in CSS, and its weight
  depends on the label's.
- The menu family's defects (the Escape state desync, no `aria-expanded`,
  the English default `aria-label`, physical item padding, in-place
  clipping). The second run decides them.

## Shared globals

| Legacy global                                                                                                                    | Manager the MUI version shares                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SimpleDropdown`: none. No scroll lock, no document or window listener, no z-index, no portal                                    | Nothing to share. InputBase injects one global stylesheet (the `mui-auto-fill` keyframes) once per page; it holds no state. FormControl state is per instance                                     |
| Second run. Document `mousedown` and `keydown` listeners per CustomDropdown instance (`handleClickOutside`)                      | The same per-instance listeners. No `ClickAwayListener` beside them                                                                                                                               |
| Second run. Open state in `DropdownContext`, a provider per instance; `useDropdownContext` and `useCloseDropdownMenu` are public | The same `DropdownProviderWrapper`, `useDropdownContext` and `useCloseDropdownMenu` from `common/contexts`. `ThemeDropdown`, `SceneDropdown`, `BuilderMenu` and `AiDiffChatHeader` read or set it |
| Second run. `$zindex-dropdown` (1000) on the in-place menu                                                                       | The same variable. No MUI `zIndex.modal` or `zIndex.popper` layer                                                                                                                                 |
| Second run. No portal, no scroll lock, no `aria-hidden` on siblings, no focus trap                                               | None added: no `Menu`, `Popover`, `Select` or other `Modal`. DSCO Dialog is already MUI `Dialog`, so a second `Modal` inside it would stack two `ModalManager` entries                            |
| Second run. Escape removes the open class straight from the DOM                                                                  | Kept, or fixed through context state if that plan lists it as a defect. Never two mechanisms at once                                                                                              |

## Deferred changes

The wrapper keeps these legacy behaviors. Row 1 is the owner's design
question, RE-241. Rows 2 to 9 are MUI behaviors kept off. Each row is one
later PR, after step 4 deletes the legacy source. A PR deletes its row when
it lands; the status row becomes **Migrated** when the table is empty. Rows
3 to 6 touch shared overrides that TextField's rows RE-243 to RE-246 also
cover; one PR adopts a behavior for both.

| Behavior                           | Legacy today                                                                                                                                                                                                                                | With MUI                                                                                                                                                                                                                               | UI tests at risk                                                                                                                                                                                                                                                                           | After             | Moves DOM | Ticket |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | --------- | ------ |
| 1. Hover, pressed and read-only    | Hover: `--background-neutral-tertiary` on an enabled select (`white`: `--neutral-gray-90`). Pressed: no change. Read-only: a disabled select, unfocusable and not submitted, with `field-read-only-*` colours on select, chevron and helper | MUI's NativeSelect has no hover or read-only style of its own. Figma: Text Input hover and press `--background-neutral-secondary`, Dropdown hover `--background-neutral-tertiary`; read-only border and text differ. Design to confirm | None                                                                                                                                                                                                                                                                                       | —                 | Yes       | RE-251 |
| 2. Disabled label dimming          | The label keeps its resting colour when the select is disabled. Helper and error dim                                                                                                                                                        | FormControl `disabled` puts `.Mui-disabled` on FormLabel, which the shared override dims to `--cdo-field-disabled-text`, as TextField's label does                                                                                     | None by colour. `lockout-phase.spec.ts:53-56` and `policy-compliance.spec.ts:246`, `:283` assert disabled selects by state                                                                                                                                                                 | —                 | Yes       | RE-252 |
| 3. Label association               | One `<label>` wraps label, select and helper or error: implicit association. The accessible name carries the label text, and in some engines helper and option text. A click anywhere on it focuses the select                              | `div` root, `<InputLabel for>` or `labelId`, a `<p id>` helper named by `aria-describedby`; the name is the label alone; ids from `useId`                                                                                              | `manage-students-page.ts:22-27`, `:57`; `account-edit-page.ts:15-19`, `:77-78`; RTL name queries in `ChangeUserTypeSectionTest:30`, `PrepareListTest:279`, `EditAilabModeTest:113-125`, `TimeZoneEditorTest`, `WorkshopFormTest`; consumer SCSS that styles `label > select`               | —                 | Yes       | RE-253 |
| 4. Focused state                   | A ring on the select's `:focus-visible` only (2px `--border-focused-primary`, 2px offset). Label, border and chevron keep their colours                                                                                                     | `.Mui-focused` on any focus: FormLabel turns `palette.primary`, the outlined border goes 2px primary. The shared overrides keep it off                                                                                                 | None found                                                                                                                                                                                                                                                                                 | —                 | Yes       | RE-254 |
| 5. Required marker                 | `required` sets the native attribute; nothing is drawn                                                                                                                                                                                      | FormLabel appends `<span aria-hidden> *</span>` when FormControl is required. `formLabel.ts` hides it                                                                                                                                  | None found                                                                                                                                                                                                                                                                                 | —                 | Yes       | RE-255 |
| 6. Control metrics and field width | Heights 1.5, 2, 2.5 and 3rem with fixed paddings; chevron and `iconLeft` at fixed rem offsets; the text never wraps; `styleAsFormField` fixes 18.75rem; no minimum width otherwise                                                          | `fullWidth`; FormControl `min-width: 0`; height from line height and padding; the icon centred at `top: calc(50% - .5em)`                                                                                                              | `lesson_materials_eyes.feature:22`, `:24`, `:27`; `student_snapshot_eyes.feature:37-40`, `:60`; `teacher_dashboard_local_nav_v2_eyes.feature:35`, `:37`, `:42`; `sign_up.feature:20-25`, `:39-42`, `:56-60`; `region_select.feature:8`, `:17`, `:28`, `:34`. Needs eyes and the test build | —                 | Yes       | RE-256 |
| 7. Chevron icon                    | Font Awesome 6 `chevron-down` from CSS `content`. Its weight follows the label: solid under dashboard's bold `label`, regular in Storybook. Coloured per colour and state                                                                   | `IconComponent` renders an svg (MUI's `ArrowDropDown`, or a kit icon) in `palette.action.active`, independent of the label's weight                                                                                                    | The eyes features of row 6                                                                                                                                                                                                                                                                 | —                 | Yes       | RE-257 |
| 8. Option popup colours            | The operating system draws the popup in the page's colours                                                                                                                                                                                  | NativeSelect paints `option` and `optgroup` with `palette.background.paper`, which ignores the DSCO theme. Recorded because it is off; adopting it is not recommended                                                                  | None; eyes do not capture the popup                                                                                                                                                                                                                                                        | —                 | Yes       | RE-258 |
| 9. Custom listbox                  | A native `<select>`: the system popup, typeahead, Selenium `Select` and Playwright `selectOption`                                                                                                                                           | MUI `Select` without `native`: a `div` button and a portaled `Menu` listbox through `Modal` (scroll lock, `aria-hidden` siblings), styleable options                                                                                   | `steps.rb:538-566`, `:1010-1023`; `account_steps.rb:251-252`; `sign-in.ts:130`; `manage-students-page.ts:27`, `:50`; `student-info-modal.ts:19`, `:24`; `policy-compliance.spec.ts:246`, `:283`; `lockout-phase.spec.ts:53-56`; `footer.ts:16-17`                                          | Label association | Yes       | RE-259 |

## Story gaps

| State                                                      | Why                                                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Keyboard focus (`:focus-visible`) in black, gray and white | The ring is restated above `InputBaseInput`'s `:focus {outline: 0}`; no story captures it, and MUI's focused colours would show here |
| Hover in black, gray and white                             | Hover moved from `:has()` to the select's `:hover`; the tertiary and `gray-90` backgrounds are not captured                          |
| Error with disabled                                        | Disabled outranks error on the gray border, which the shared `inputBase.ts` orders the other way; `nativeSelect.ts` restores it      |
| Error on gray and white                                    | White has no error border, and its error text changes under the white defect fix                                                     |
| Disabled and read-only on gray and white                   | White uses primitives (`gray-90`, `gray-70`, `white-alpha-10`); only black is storied                                                |
| Read-only with a helper message                            | The read-only mixin also paints the helper row's and chevron's background; ported as a quirk                                         |
| Sizes xs, s and l with label, helper, error and `iconLeft` | `extraSmall` is new in the shared overrides; the label and helper differ in type at xs; the `iconLeft` offsets are per size          |
| `styleAsFormField` with a long value at each size          | The ellipsis and the 18.75rem width; deferred row 6 is judged against it                                                             |
| Thin at each size                                          | Only m is storied; thin m alone takes `color: inherit` through `--cdo-select-text`                                                   |
| Grouped options with the label shown and a disabled option | `optgroup` rendering under the neutralised `background.paper` rule                                                                   |
| Dark theme in each colour                                  | Lab2 forces `data-theme="Dark"`; the error text and the `white` label follow the theme now                                           |
| RTL                                                        | The chevron, `iconLeft` and padding use logical insets; MUI's physical `right` and `padding-right` are neutralised                   |
| Required                                                   | No asterisk and no `Mui-required` class may render                                                                                   |

## Consumer chunks

Chunk size 25. Stacked on the Execute PR, which targets `staging-next`
during the freeze. The sweep grouped consumers by directory rather than by
the four chunks planned here, so the stack has five consumer PRs. File
counts include tests and stylesheets:

| PR  | Scope                                                                                                         | Files | Parity checked                                                              |
| --- | ------------------------------------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------- |
| 1   | #77595: `component-library` `footer/FooterLocalePicker.tsx`, `form/stories/Field.story.tsx`, `Form.story.tsx` | 3     | Footer stories pixel-identical to legacy at 1280 and 375 px, Light and Dark |
| 2   | #77596: `accounts`, `aiTeacherDrawer`, `aichatLab`, `ailab`, `applab`, `code-studio/components`               | 23    | Not measured                                                                |
| 3   | #77597: `code-studio/pd`, `dance`, `lab2`, `music`                                                            | 30    | Not measured                                                                |
| 4   | #77598: `p5lab`, `quiz`, `sharedComponents/footer`, `signUpFlow`, `simpleSignUp`, `templates`                 | 32    | Not measured                                                                |
| 5   | #77599: `templates/textResponses`, `frontend/packages/lesson-deep-dive`, `frontend/packages/users`; docs      | 9     | Not measured                                                                |

PR 1 goes first because `FooterLocalePicker` renders on every page; its
`white` select must match before anything else moves. The users
package renders in `frontend/apps/studio`, which layers MUI, and is
checked through its Vitest and Playwright suites. lesson-deep-dive's
`ChallengeGallery` renders only in apps, on the tutor page. Per
PR: `yarn build` the package, run the codemod on the scope and its tests,
fix the residue, run jest or vitest for the touched tests, run
`tools/hooks/lint.rb origin/staging <branch>`, and check the chunk's parity
sample on the local studio. The menu family's 42 files are not in these
chunks.

## Docs

Execute:

- `@deprecated` JSDoc on `SimpleDropdown`, `SimpleDropdownProps` and the
  subpath's `default`, naming `MuiSimpleDropdown` and the codemod.
- `src/dropdown/simpleDropdown/README.md`: both APIs, the import lines, the
  wrapping-label DOM, the shared field overrides and `MuiNativeSelect`, the
  size and colour mapping.
- `src/dropdown/README.md`: the entry point is split; `SimpleDropdown` is
  migrating, and the menu family follows in a second run.
- `codemods/README.md`: a section for `simpleDropdown-to-mui.ts`.
- `MIGRATION_STATUS.md`: the `simpleDropdown` row becomes In Progress,
  pointing at this plan, with `nativeSelect.ts` and the shared overrides.
  The `dropdown` row notes the split. The Style Overrides Reference block
  lists `MuiNativeSelect`.

Migrate (only when all 79 consumer files are moved):

- `MIGRATION_STATUS.md`: the `simpleDropdown` row becomes Migrated, behavior
  pending, linking Deferred changes.
- `.agents/skills/design-system/SKILL.md`: move SimpleDropdown from "Use
  DSCO for" to "Use MUI for", via `MuiSimpleDropdown`. Dropdown stays under
  DSCO for the menu family.
- `apps/.eslintrc.js`: `no-restricted-imports` paths entries for
  `@code-dot-org/component-library/dropdown` and
  `@code-dot-org/component-library/dropdown/simpleDropdown`, each with
  `importNames: ['SimpleDropdown', 'SimpleDropdownProps', 'default']` (one
  list covers both paths' legacy exports) and a message naming the codemod.
  Only apps is guarded; `frontend/packages` has no such rule.

## Risks

- There are three precedence regimes. apps/ injects emotion last.
  Storybook and `frontend/apps/studio` layer it, so any unlayered rule
  wins. The mobile studio build injects it first. The specificity rules
  above target apps, where 70 of the consumers live. A rule that loses to
  emotion only in apps still passes the gate. The per-chunk apps sample is
  the check.
- Three emotion classes reach the select, against one for TextField's host
  input. A tie between two of them resolves by insertion order, which
  nothing pins. Execute writes no tie, and the focus ring, disabled cursor
  and padding are the known collisions.
- The shared override edits are global. `extraSmall` and the label
  properties must leave all 13 TextField twins unchanged. `inputBase.ts` is
  not edited. `TablePagination`'s select has no FormControl, so the
  `:where(.MuiInputBase-formControl)` guard and the existing test keep it
  on MUI's look. The new `MuiNativeSelect` rules must carry the same guard,
  since a NativeSelect could appear outside a field.
- `footer.ts` styles `.MuiInputBase-root`, `select.MuiNativeSelect-select`
  (0,2,1), `.MuiNativeSelect-icon` and `.MuiInput-underline` under
  `localeSelect`. These rules have been dormant since the footer moved to
  `SimpleDropdown`, and they wake when `FooterLocalePicker` moves in PR 1.
  Execute deletes them, keeping the slot's own width and skeleton rules.
- The chevron's weight depends on font inheritance through the InputBase
  root. If the root keeps MUI's `font-weight: 400`, apps draws the regular
  chevron where it draws the solid one today, and Storybook cannot show it.
  The apps sample checks it.
- Lab2 forces `data-theme="Dark"`. Of the 15 consumers in `apps/src/lab2`,
  `GenericDropdown`, `GenericPrompt` and `SettingsPanel` render there; the
  12 level editors are levelbuilder pages. The shared error token turns the error text white in Dark, as it
  already does for TextField.
- UI test hooks stay on the select: `id`, `name`, option text and `value`,
  `optgroup[label]`, the `combobox` role and its name. The accessible name
  can change only by losing a private-use glyph.
- The four dual-import files end up with one migrated and one legacy
  specifier until the second run.
- `dist/` is gitignored and can hold another branch's build. Rebuild before
  any apps or Storybook check.
- The sample paths assume the local seed: section 12 with students and
  curriculum on `re183.teacher@example.com`. Execute confirms them before
  capturing.
- The freeze: the stack targets `staging-next` until 2026-12-14 and merges
  back with it.

## Deviations

Where Execute departs from this plan:

- A `white` thin select is not ported when disabled or read-only. Legacy's
  `.dropdownContainer-white.dropdownContainer.dropdownContainer-thin select`
  is (0,3,1) and beats the white disabled and read-only rules at (0,2,2),
  so a thin white select keeps white text, a white border and a black
  background in those states. `MuiSimpleDropdown` shows the white disabled
  and read-only colours at either thickness. Porting the quirk would need a
  wrapper colour above theme states, which Approach routes through custom
  properties only. No consumer passes `color="white"` with thin text
  (`GallerySidebar` and `FooterLocalePicker` are thick), and no story
  renders it.
- The disabled select takes `opacity: revert`. `InputBaseInput` sets
  `opacity: 1` when disabled, which removes the browser's dimming of a
  disabled select; the legacy disabled select relies on that dimming.
  Read-only sets `opacity: 1`, as legacy's `.readOnly` does.
- The select takes `letter-spacing: normal`, one more `InputBaseInput`
  default neutralised: it sets `inherit`, where the legacy select has the
  browser's `normal`.
- The `nativeSelect.ts` guard is written
  `*:where(.MuiInputBase-formControl) > &&&`. Emotion reads a nested
  selector that starts with `:` as `&:`. The `*` adds no specificity.
- `--cdo-select-text` is set to `currentcolor`, lowercase for stylelint.
- No test asserts that the label never gets `Mui-disabled`: the tests
  assert what a user perceives, not classes. The wrapper never passes
  `disabled` to FormControl, and the DisabledDropdown twin shows the
  undimmed label.
- `MuiSimpleDropdownProps` is declared in `MuiSimpleDropdown.tsx`, field
  for field the same as `SimpleDropdownProps`, with its own item type,
  instead of aliasing the legacy interface. Step 4 can then delete the
  legacy file without touching the wrapper's types.
- The codemod merges a default-only import only into a named import of the
  same kind, value or type, since `import type {…}` cannot carry a value.
- `footer.ts` also loses the narrow-viewport width rules for the
  FormControl, InputBase and select, which target MUI parts like the rest.
  The slot keeps `width: 100%`, so the migrated footer select keeps
  today's width on narrow viewports.
- `dropdown/index.ts`: prettier wraps the legacy `SimpleDropdown` import
  across lines once it also names the new exports. The legacy exports are
  unchanged.
- The gate renders every twin in Dark as well as Light, so Parity's
  "the baselines are codeai-next Light" does not hold. Under codeai-next
  Dark, `--text-error-primary` is white and `--text-neutral-inverse` is
  near black, so defect fixes 2 and 3 changed WithErrorDropdown and
  GroupOfDropdownColors in Dark, where neither lists a change. Both fixes
  are narrowed, in the wrapper's module class, to keep all thirteen twins
  identical. The shared `formControl.ts` is unchanged, so TextField keeps
  both values. The Risks bullet on Lab2 and the Story gaps row on Dark,
  which say the error text and the `white` label follow the theme, no
  longer hold for this component.
  - Defect 2 keeps its mechanism, not its colour. The error text still
    comes through `--cdo-field-error-text`, which `MuiSimpleDropdown` sets
    to legacy's `--sentiment-error-50` on its FormControl, so the error
    stays red in Dark. TextField's white Dark error text is not adopted;
    deleting that one declaration adopts it, once WithErrorDropdown Dark is
    listed as changed.
  - Defect 3 takes `--text-neutral-white-fixed` for the `white` label,
    helper and error text, not `--text-neutral-inverse`: the white field is
    drawn for dark surfaces in either theme. The label keeps legacy's
    colour in both themes; the helper and error still drop legacy's
    `--text-neutral-primary` and red. The disabled text keeps
    `--text-neutral-tertiary`.
  - A read-only `white` helper keeps legacy's `--text-neutral-inverse`
    (`field-read-only-white-colors`). No story renders it.
- The error text is not named in `aria-describedby` while the label is
  visible: the wrapping `<label>` already puts it in the select's
  accessible name, so naming it again made screen readers read it twice.
  With `isLabelVisible` false, `aria-label` replaces that name, so the
  helper or error text gets an id and leads `aria-describedby`; legacy
  announced neither. Row 3 (RE-253) moves the visible case to
  `aria-describedby` too.

## Outcome

Consumers: all 79 files moved, none left on the legacy names. They ship in
five stacked PRs, not the four of Consumer chunks: the component-library
internals first, then four apps and `frontend` chunks cut by directory.
The four dual-import files keep their menu-family specifiers on DSCO until
the second run.

Verify: green. No import of `SimpleDropdown`, `SimpleDropdownProps` or the
subpath's `default` remains outside `src/dropdown`. Every chunk's jest or
Vitest tests passed, along with the neighbouring tests that render its
consumers, and eslint and stylelint were clean on the touched files.

Parity: the thirteen twins passed the Execute gate. The sweep changed no
wrapper, override or story, so the gate was not re-run.

Apps parity: checked after the sweep against Rails, with the stack's base
(legacy) and tip (MUI) apps builds loading the same pages in Chrome. Of 92
dropdowns on 44 pages, all but one matched pixel for pixel, at rest and
hovered, in Light, Lab2 Dark and the dark small footer. The teacher panel's
sort dropdown sat 2px low: its `display: block` root put the inline
`FormLabel` on a taller line box, so the label text is now a block, as
legacy's was. Keyboard focus on a workshop session select shows the black
focus border kept in that chunk. Not reached locally: the aichat
compare-models dialog, the tutor gallery, the neighborhood maze generator
and the screens behind AI endpoints, LTI sync and featured projects.

Codemod: it rewrote the imports of all 78 sources. Hand work:

- `UnitCalendarDialogTest` was missed because the chunk did not run the
  codemod over its test directory; the import was rewritten by hand to the
  codemod's output.
- `NeighborhoodMazeGenerator.tsx` and `users/src/sections/UsersActions.tsx`:
  recast reprinted JSX (stray parentheses, dropped blank lines). Both were
  restored to an import-only diff. A re-run over those files brings the
  reprint back.
- `FooterLocalePicker.tsx` JSDoc and a comment in `UnitSelectorV2.jsx`.
- Consumer stylesheets, per the residue above: rules on the
  dropdown root raised to `label.x`, rules on the bare `select` raised to
  the MUI classes, `::after` chevron rules moved to `.MuiNativeSelect-icon`,
  and required-asterisk rules kept off the chevron span.
- The AI Lab dataset manager (`levelbuilder/ailab-dataset-manager`:
  `ColumnFields.tsx`, `DatasetDetailsFields.tsx`, `DatasetList.tsx`)
  reached staging after the sweep, on the legacy name; the codemod moved
  its three imports when staging was merged into the last chunk.

Found outside the moved files, not edited:

- `apps/style/code-studio/legacy.scss` (`.languageSelect` under
  `body.background-dark, body.music-black`) targets the dropped `::after`
  chevron; `I18nDropdown/style.scss` now paints the same colours, so all of
  it but the `::before` globe colour can go. The separate
  `#page-small-footer select { background-color: initial }` rule must stay:
  it keeps the dark footer's select transparent.
