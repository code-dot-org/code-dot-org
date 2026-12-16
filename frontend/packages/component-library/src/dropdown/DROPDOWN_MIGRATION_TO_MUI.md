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
DOM, styles or behavior with `SimpleDropdown`. That run, RE-260, is now
planned under
[Second run: the menu family (RE-260)](#second-run-the-menu-family-re-260),
after Outcome.

| Component          | Consumer files                                                     | Stories | Run             |
| ------------------ | ------------------------------------------------------------------ | ------- | --------------- |
| `SimpleDropdown`   | 79: 70 `apps/src`, 1 apps test, 3 in this package, 5 in `frontend` | 13      | First (RE-248)  |
| `ActionDropdown`   | 23: 19 source, 4 tests                                             | 12      | Second (RE-260) |
| `CustomDropdown`   | 11                                                                 | 9       | Second (RE-260) |
| `CheckboxDropdown` | 5                                                                  | 16      | Second (RE-260) |
| `IconDropdown`     | 3 (one imports a type only)                                        | 14      | Second (RE-260) |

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

The second run's approach and exports are under
[Approach and exports (menu family)](#approach-and-exports-menu-family).
It keeps the existing absolute container rather than `Popper`, whose
placement and flip are MUI behaviors that run keeps off.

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

The menu family's props are mapped under
[Prop map (menu family)](#prop-map-menu-family). No call site changes
there either. `dropdownColors` is re-exported unchanged. The direction-only
table that stood here is replaced. Two of its rows changed: placement uses
the container's logical insets, not `Popper`, since flip is a deferred
behavior; `CheckboxDropdown` rows use the design system's `Checkbox`, DSCO today,
and follow that component's own migration.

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
- The menu family's defects. The second run fixes the Escape state desync
  under
  [Legacy defects fixed while here (menu family)](#legacy-defects-fixed-while-here-menu-family)
  and defers the rest: `aria-expanded` is row 8, the English default
  `aria-label` row 4, physical item padding row 16, and in-place clipping
  rows 14 and 15 of
  [Deferred changes (menu family)](#deferred-changes-menu-family).

## Shared globals

| Legacy global                                                                                                                                                | Manager the MUI version shares                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SimpleDropdown`: none. No scroll lock, no document or window listener, no z-index, no portal                                                                | Nothing to share. InputBase injects one global stylesheet (the `mui-auto-fill` keyframes) once per page; it holds no state. FormControl state is per instance                                                                                                                   |
| Second run. Document `mousedown` and `keydown` listeners per CustomDropdown instance (`handleClickOutside`)                                                  | The same per-instance listeners. No `ClickAwayListener` beside them                                                                                                                                                                                                             |
| Second run. Open state in `DropdownContext`, a provider per instance. `useDropdownContext` is exported from `common/contexts`; `useCloseDropdownMenu` is not | The same provider and hooks from `@/common/contexts/DropdownContext`. `ThemeMenu`, `SceneMenu` and `BuilderMenu`'s `MenuItem` read or set it from inside the menu. Corrected by the second run: `useCloseDropdownMenu` is internal, and `AiDiffChatHeader` imports neither hook |
| Second run. `$zindex-dropdown` (1000) on the in-place menu                                                                                                   | The same variable. No MUI `zIndex.modal` or `zIndex.popper` layer                                                                                                                                                                                                               |
| Second run. No portal, no scroll lock, no `aria-hidden` on siblings, no focus trap                                                                           | None added: no `Menu`, `Popover`, `Select` or other `Modal`. DSCO Dialog is already MUI `Dialog`, so a second `Modal` inside it would stack two `ModalManager` entries                                                                                                          |
| Second run. Escape removes the open class straight from the DOM                                                                                              | Fixed through context state; the DOM write is not ported, so one mechanism remains. The second run lists it as defect 1                                                                                                                                                         |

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

## Second run: the menu family (RE-260)

### Summary (menu family)

This run moves the menu family: `CustomDropdown` and the three components
built on it, `ActionDropdown`, `CheckboxDropdown` and `IconDropdown`. They
have 42 consumer files and 51 stories. Each gets a thin wrapper,
`MuiCustomDropdown`, `MuiActionDropdown`, `MuiCheckboxDropdown` and
`MuiIconDropdown`, shipped beside the untouched legacy exports.

The root is MUI `FormControl`. The trigger is the existing MUI `Button` or
`IconButton`; the field-style trigger is an `InputBase` whose input slot is
a `<button>`. `FormLabel` and `FormHelperText` carry the label and helper
rows. The menu stays an in-place `div` under `$zindex-dropdown`: no `Menu`,
`Popover`, `Select`, `Popper` or `Modal`. Open state stays in
`DropdownContext`. No theme override is added or edited; field chrome comes
from the four shared overrides, as for `MuiSimpleDropdown`.

An import-only codemod moves the 42 files in four stacked PRs. The target
is today's DSCO rendering: all 51 twins identical in Light and Dark, ltr and
rtl, closed and open. Six legacy defects are fixed; none changes a twin.
Sixteen behaviors where MUI differs stay as legacy, one row each under
[Deferred changes (menu family)](#deferred-changes-menu-family).

Owner direction, binding:

- The parity target is today's DSCO rendering, not Figma.
- The trigger is the existing MUI `Button`/`IconButton`.
- The menu renders in place: no `Menu`, `Popover`, `Select` or `Modal`.
- Open state stays in `DropdownContext`. `$zindex-dropdown` stays.
- `ActionDropdown` and `IconDropdown` keep closing after a choice, and
  refocus the trigger (#77312).
- Field-style triggers reuse `MuiFormControl`, `MuiFormLabel`,
  `MuiFormHelperText` and `MuiInputBase` under the `MuiSimpleDropdown`
  conventions. Hover, pressed and read-only stay deferred (RE-241,
  RE-274). `styleAsFormField` is set at two classes. The `MuiInputBase`
  override is not edited, so `TablePagination`'s select in
  `WorkshopEnrollments.tsx` keeps MUI's look.
- Every MUI behavior that stays off has its own deferred row.
- Inner parts use whatever the design system prescribes for them today:
  DSCO `Checkbox` and `Tags` in the rows, MUI `Button` in the action row,
  `FontAwesomeV6Icon` for icons. When a part's own migration lands, its
  codemod moves these uses; this run defers no swap of them.
- Consumer stylesheets are checked for hazards (Codemod residue below).
- A chunk touching `frontend/packages/users` runs that package's
  Playwright suite. No menu consumer is in users.

### Approach and exports (menu family)

Approach: **wrapper**. MUI has no component with this DOM: a button trigger
and an in-place container that holds arbitrary children. `Menu`, `Popover`
and `Select` go through `Modal`, which portals out of Lab2's Dark subtree
and out of dialogs, locks scroll and sets `aria-hidden` on siblings.
`Popper` was the other candidate; its placement and flip are MUI behaviors
this run keeps off (deferred row 14), so the existing absolute container
stays. The wrapper composes MUI parts to the legacy shape. The field chrome
comes from the shared overrides; the rest of the look is
`customDropdown.module.scss`, ported into the wrapper's module. No
override and no `muiAugmentation.ts` entry is needed: `FormControl` and
`InputBase` already carry `extraSmall`, `large` and `white`.

DOM with the field-style trigger (no `use*AsTrigger` prop):

```
div.MuiFormControl-root#<name>-dropdown.<className>   FormControl; data-dropdown-root, onKeyDown, ref
  div.MuiFormLabel-root                               FormLabel component="div", only with styleAsFormField and labelText
    span                                              labelText
  div.MuiInputBase-root                               InputBase; display: contents
    button.MuiInputBase-input#<name>-dropdown-button  slots.input 'button'; data-toggle, aria-haspopup, aria-label, aria rest
      i  i  span  i                                   check-circle, icon, label or selectedValueText, chevron-down; as today
  div.<dropdownMenuContainer>                         wrapper module; children, always mounted
  div.MuiFormHelperText-root                          FormHelperText component="div"; helper or error
    i  span                                           as today
```

With `useMuiButtonAsTrigger`, `useMuiIconButtonAsTrigger` or
`useDSCOButtonAsTrigger`, the MUI `Button` or `IconButton` takes the
InputBase's place and stays a direct child of the root, as today. The field
trigger gains one parent, the InputBase root, which has no box. Label,
trigger and helper gain MUI classes. Nothing else moves.

Which part carries each style:

| Part (file)                                    | Carries                                                                                                                                                                                                                                                                                                                                                                                            | Why this part                                                                                                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MuiFormControl` (`formControl.ts`, unchanged) | Root reset; the `--cdo-field-*` properties per size and colour                                                                                                                                                                                                                                                                                                                                     | Shared chrome. The legacy black and gray label, helper and error colours are the shared values                                                        |
| `MuiFormLabel` (`formLabel.ts`, unchanged)     | Label type per size, and the xs label pair                                                                                                                                                                                                                                                                                                                                                         | The legacy `label-one` to `label-four` match it                                                                                                       |
| `MuiFormHelperText` (`formHelperText.ts`)      | Unchanged. Helper and error rows: gap, type, colour, error and disabled colours                                                                                                                                                                                                                                                                                                                    | The legacy rows match it at l, m and s                                                                                                                |
| `MuiInputBase` (`inputBase.ts`, unchanged)     | Reaches the trigger, which is `.MuiInputBase-input` inside a FormControl: radius, 1px border, `border-box`, `height: unset`, border and background per colour, error border, disabled border and colour                                                                                                                                                                                            | Shared chrome. Where the legacy trigger agrees with it, nothing is restated                                                                           |
| `MuiButton`, `MuiIconButton` (unchanged)       | The button trigger, including `force-hover` and `data-force-hover`                                                                                                                                                                                                                                                                                                                                 | Already the trigger today                                                                                                                             |
| wrapper (`muiCustomDropdown.module.scss`, new) | Root `display: inline-block`, `position: relative`, `min-width: auto`. InputBase root `display: contents`, with `font`, `letter-spacing`, `color` and `cursor` inherited. Trigger metrics per size and `labelType`. Trigger states (hover, open, pressed, read-only), the `white` primitives, `styleAsFormField`, the menu container, rows, placements, the action row and the `codeai-next` block | Composition, and what only this component has. The legacy rules are ported rule for rule, in source order, so equal-specificity ties resolve as today |

Colour properties the wrapper sets, because legacy differs from the shared
values:

- The field label is `--text-neutral-primary` in every colour. The wrapper
  sets `--cdo-field-text` on the FormLabel element itself, so `white` does
  not reach it.
- `white`: `--cdo-field-error-text: var(--text-error-primary)` and
  `--cdo-field-disabled-text: var(--neutral-gray-70)` on the FormControl.
  The trigger keeps `--neutral-base-white`, `--neutral-base-black` and
  `--neutral-gray-90` (RE-211).
- `gray` draws no error border: InputBase gets `error={false}` on gray.

Precedence. apps injects emotion after the bundled CSS; Storybook and
`frontend/apps/studio` layer it. The wrapper's rules therefore beat the
shared ones by specificity, never by order:

| Rule                                                                                  | Specificity                                                                    |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `inputBase.ts` base, `&:where(.MuiInputBase-formControl) :where(.MuiInputBase-input)` | (0,1,0)                                                                        |
| `inputBase.ts` per colour; `:focus-visible`                                           | (0,2,0)                                                                        |
| `inputBase.ts` `:disabled`; error                                                     | (0,3,0)                                                                        |
| `formLabel.ts`, `formHelperText.ts` (`&&`, including `margin: 0`)                     | (0,2,0)                                                                        |
| wrapper root; trigger metrics; `styleAsFormField`                                     | (0,2,0). `.themeDropdown.themeDropdown button` (0,2,1) still wins over metrics |
| wrapper label `margin-bottom: 0.125rem`, helper `margin-top: 0.125rem`                | (0,3,0)                                                                        |
| wrapper trigger colours, hover, open, pressed                                         | (0,3,0)                                                                        |
| wrapper disabled and read-only colours                                                | (0,4,0)                                                                        |

The focus ring is legacy's (2px `--border-focused-primary`, 2px offset);
it is restated only where the shared `:focus-visible` differs.

Wrapper logic:

- `size` xs/s/m/l becomes FormControl `extraSmall`/`small`/`medium`/
  `large`; `color` black/gray/white becomes `primary`/`secondary`/`white`.
  The button trigger keeps `buttonSizeToMuiSizeMap`.
- FormControl gets `error` when `errorMessage` is set and the dropdown is
  not read-only. It never gets `disabled` or `required`.
- The trigger gets `disabled` when `disabled` or `readOnly`, as today.
  InputBase also gets `readOnly`, for its class only. FormHelperText gets
  `disabled`.
- `inputProps`: `type: 'button'`, the children, `onClick`, `data-toggle`,
  `aria-haspopup`, `aria-label`, the aria rest, and `aria-invalid` and
  `readOnly` set to `undefined`, after InputBase's own props.
- Open state from `@/common/contexts/DropdownContext`, the module legacy
  imports, with a `DropdownProviderWrapper` per instance. The document
  `mousedown` and `keydown` listeners are per instance, as today.

Files (Execute):

| File                                                                                                 | Role                                                                        |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `dropdown/MuiCustomDropdown.tsx`, `dropdown/muiCustomDropdown.module.scss`                           | Wrapper; the module is shared by the four wrappers, as legacy's is          |
| `dropdown/actionDropdown/MuiActionDropdown.tsx`                                                      | Wrapper                                                                     |
| `dropdown/checkboxDropdown/MuiCheckboxDropdown.tsx`                                                  | Wrapper                                                                     |
| `dropdown/iconDropdown/MuiIconDropdown.tsx`                                                          | Wrapper                                                                     |
| `dropdown/stories/MuiCustomDropdown.story.tsx`, `dropdown/*/stories/Mui*.story.tsx`, a story module  | Twins; the inline story layout moves to a class                             |
| `dropdown/__tests__/MuiCustomDropdown.test.tsx`, `dropdown/*/__tests__/Mui*.test.tsx`                | Legacy tests ported, plus the DOM and ARIA parity tests listed under Parity |
| `dropdown/index.ts`, `actionDropdown/index.ts`, `checkboxDropdown/index.ts`, `iconDropdown/index.ts` | Add the new exports; legacy lines unchanged                                 |
| `CustomDropdown.tsx`, `ActionDropdown.tsx`, `CheckboxDropdown.tsx`, `IconDropdown.tsx`               | `@deprecated` JSDoc only                                                    |
| `codemods/menuDropdowns-to-mui.ts`                                                                   | See Codemod (menu family)                                                   |

Exports after Execute:

| Name                                                                                                 | Status                                           |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `MuiCustomDropdown`, `MuiCustomDropdownProps`                                                        | New, from `dropdown`                             |
| `MuiActionDropdown`, `MuiActionDropdownProps`; `MuiActionDropdownOption`                             | New, from `dropdown`; all three from the subpath |
| `MuiCheckboxDropdown`, `MuiCheckboxDropdownProps`; `MuiCheckboxDropdownOption`                       | New, from `dropdown`; all three from the subpath |
| `MuiIconDropdown`, `MuiIconDropdownProps`; `MuiIconDropdownOption`                                   | New, from `dropdown`; all three from the subpath |
| `CustomDropdown`, `ActionDropdown`, `CheckboxDropdown`, `IconDropdown`, their Props and Option types | Legacy, unchanged, `@deprecated`                 |
| `default` of `dropdown/actionDropdown`, `dropdown/checkboxDropdown`, `dropdown/iconDropdown`         | Legacy, unchanged, `@deprecated`                 |
| `dropdownColors`                                                                                     | Unchanged                                        |

Policy: MuiX beside the untouched legacy names, with an alias swap at step
4, as for `MuiSimpleDropdown`. Taking the plain names in Execute would flip
all 42 consumers, and the manage students, lesson materials and student
snapshot eyes baselines, in one PR with no per-chunk revert. The Mui Props
and Option types are declared field for field, not aliased, so step 4 can
delete the legacy files without touching them. `CheckboxDropdownProps`
keeps its `hideControls` union.

### Prop map (menu family)

Every prop keeps its name and value at the call site. `kind` says how the
MUI side implements it; `consumer` says what a call site edits.

| DSCO prop                                                                                                                                                          | MUI side                                                                                                                                                                    | kind          | consumer |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | -------- |
| `CustomDropdown` (component)                                                                                                                                       | `MuiCustomDropdown`: FormControl root, field or button trigger, in-place menu, FormLabel, FormHelperText; a provider per instance; `memo` as today; DOM above               | wrapper-logic | none     |
| `CustomDropdown.name`                                                                                                                                              | Root `id="<name>-dropdown"`, trigger `id="<name>-dropdown-button"`, the default `aria-label` `<name> filter dropdown`, the context key                                      | wrapper-logic | none     |
| `CustomDropdown.className`                                                                                                                                         | FormControl `className`                                                                                                                                                     | direct        | none     |
| `CustomDropdown.color`                                                                                                                                             | FormControl `color`: black→`primary`, gray→`secondary`, white→`white`; trigger colours in the module; the `white` `console.warn` stays                                      | wrapper-logic | none     |
| `CustomDropdown.size`                                                                                                                                              | FormControl `size`: xs→`extraSmall`, s→`small`, m→`medium`, l→`large`; trigger and row metrics in the module; button trigger through `buttonSizeToMuiSizeMap`               | wrapper-logic | none     |
| `CustomDropdown.menuPlacement`                                                                                                                                     | Root module class; `inset-inline-start: 0` or `inset-inline-end: 0` on the menu, as today                                                                                   | wrapper-logic | none     |
| `CustomDropdown.menuVerticalPlacement`                                                                                                                             | Root module class; the menu above or below the trigger, as today                                                                                                            | wrapper-logic | none     |
| `CustomDropdown.disabled`                                                                                                                                          | Trigger `disabled` (InputBase or Button), FormHelperText `disabled`; never FormControl, so the label keeps its colour                                                       | wrapper-logic | none     |
| `CustomDropdown.readOnly`                                                                                                                                          | Trigger `disabled`; InputBase `readOnly` for its class, `inputProps.readOnly` undefined; FormControl `error` withheld; read-only colours in the module                      | wrapper-logic | none     |
| `CustomDropdown.labelText`                                                                                                                                         | Trigger text; FormLabel text with `styleAsFormField`; the IconButton's `aria-label` fallback                                                                                | wrapper-logic | none     |
| `CustomDropdown.labelType`                                                                                                                                         | Module class: thick or thin trigger text                                                                                                                                    | wrapper-logic | none     |
| `CustomDropdown.isSomeValueSelected`                                                                                                                               | `check-circle` icon first in the field trigger                                                                                                                              | wrapper-logic | none     |
| `CustomDropdown.icon`                                                                                                                                              | `FontAwesomeV6Icon` before the trigger text                                                                                                                                 | wrapper-logic | none     |
| `CustomDropdown.useMuiButtonAsTrigger`                                                                                                                             | MUI `Button` as the root's child; `force-hover` class and `data-force-hover` while open                                                                                     | direct        | none     |
| `CustomDropdown.useMuiIconButtonAsTrigger`                                                                                                                         | MUI `IconButton`, likewise; `aria-label` falls back to `labelText`                                                                                                          | direct        | none     |
| `CustomDropdown.useDSCOButtonAsTrigger`                                                                                                                            | MUI `Button`, as legacy already renders it                                                                                                                                  | wrapper-logic | none     |
| `CustomDropdown.triggerButtonProps`                                                                                                                                | Spread after the shared trigger props; `className` merged with `force-hover`                                                                                                | direct        | none     |
| `CustomDropdown.children`                                                                                                                                          | Menu container content, always mounted                                                                                                                                      | wrapper-logic | none     |
| `CustomDropdown.helperMessage`                                                                                                                                     | FormHelperText `component="div"`, icon then `<span>`; hidden while `errorMessage` is set                                                                                    | wrapper-logic | none     |
| `CustomDropdown.helperIcon`                                                                                                                                        | `FontAwesomeV6Icon` before the helper text                                                                                                                                  | wrapper-logic | none     |
| `CustomDropdown.errorMessage`                                                                                                                                      | FormControl `error`, except when read-only; FormHelperText with `circle-exclamation` and a `<span>`; InputBase `error={false}` on gray                                      | wrapper-logic | none     |
| `CustomDropdown.styleAsFormField`                                                                                                                                  | FormLabel shown; the trigger shows `selectedValueText` in thin type; module class at two classes: `$form-field-width`, ellipsis                                             | wrapper-logic | none     |
| `CustomDropdown.selectedValueText`                                                                                                                                 | Trigger text when `styleAsFormField`                                                                                                                                        | wrapper-logic | none     |
| `CustomDropdown` aria rest (`AriaAttributes`)                                                                                                                      | Trigger, through `getAriaPropsFromProps`; a caller's `aria-label` replaces the default; not copied to the root                                                              | wrapper-logic | none     |
| `ActionDropdown` (component), with `name`, `className`, `size`, `menuPlacement`, `menuVerticalPlacement`, `disabled`, `labelText`, `triggerButtonProps`, aria rest | `MuiActionDropdown`: the shared props pass to `MuiCustomDropdown`; size defaults to m                                                                                       | wrapper-logic | none     |
| `ActionDropdown.options` (`value`, `label`, `isOptionDisabled`, `onClick`, `isOptionDestructive`, `icon`, `tag`)                                                   | `ul > li > button` rows: icon, label, DSCO `Tags`. An enabled row calls `onClick`, then closes and refocuses the trigger (#77312). Destructive and disabled are row classes | wrapper-logic | none     |
| `ActionDropdown.useIconButton`                                                                                                                                     | `IconButton` trigger when true (the default), `Button` when false                                                                                                           | wrapper-logic | none     |
| `IconDropdown` (component), with `name`, `className`, `color`, `size`, `disabled`, `readOnly`, `labelText`, `labelType`, placements, field props, aria rest        | `MuiIconDropdown`: the shared props pass to `MuiCustomDropdown`, field trigger                                                                                              | wrapper-logic | none     |
| `IconDropdown.options`                                                                                                                                             | `ul > li > button` rows: icon and label; a disabled row ignores clicks                                                                                                      | wrapper-logic | none     |
| `IconDropdown.selectedOption`                                                                                                                                      | Selected row class; trigger icon, and the trigger text with `styleAsFormField`. No `{}` default (defect 6)                                                                  | wrapper-logic | none     |
| `IconDropdown.onChange`                                                                                                                                            | Called with the option; then the menu closes and refocuses the trigger (#77312)                                                                                             | wrapper-logic | none     |
| `CheckboxDropdown` (component), with the shared props                                                                                                              | `MuiCheckboxDropdown`: field trigger; `selectedValueText` is the checked labels joined by ", "                                                                              | wrapper-logic | none     |
| `CheckboxDropdown.allOptions`                                                                                                                                      | DSCO `Checkbox` rows, `name` set to the value, `size` passed                                                                                                                | wrapper-logic | none     |
| `CheckboxDropdown.checkedOptions`                                                                                                                                  | Checkbox `checked`; checked row class                                                                                                                                       | wrapper-logic | none     |
| `CheckboxDropdown.onChange`                                                                                                                                        | Checkbox `onChange`; the native change event                                                                                                                                | direct        | none     |
| `CheckboxDropdown.hideControls`                                                                                                                                    | Omits the action row; the discriminated union is kept                                                                                                                       | wrapper-logic | none     |
| `CheckboxDropdown.onSelectAll`, `onClearAll`                                                                                                                       | One text secondary MUI `Button`: Select all with nothing checked, else Clear all; sized l→medium, m→small, else extraSmall                                                  | wrapper-logic | none     |
| `CheckboxDropdown.selectAllText`, `clearAllText`, `doneText`                                                                                                       | Action row labels. Done is a contained secondary MUI `Button`, reads `Done (n)` when n > 0, and closes and refocuses the trigger                                            | wrapper-logic | none     |

`dropdownColors` is re-exported unchanged.

### Codemod (menu family)

Required. No prop's consumer change is `rewrite` or `drop`; every call site
edits only its import. The transform is idempotent.

Script: `codemods/menuDropdowns-to-mui.ts`, run with `yarn jscodeshift`.
Sources: `'@code-dot-org/component-library/dropdown'`, its
`/actionDropdown`, `/checkboxDropdown` and `/iconDropdown` subpaths, and
the package-internal `'@/dropdown…'` forms.

Transforms:

1. The named value specifiers `CustomDropdown`, `ActionDropdown`,
   `CheckboxDropdown` and `IconDropdown` become `MuiX as X`, keeping the
   local name. No `as` when the local name is already `MuiX`.
2. The named type specifiers `XProps`, from `dropdown` or the matching
   subpath, become `MuiXProps as XProps`. `import type` and inline `type`
   modifiers are kept.
3. `ActionDropdownOption`, `CheckboxDropdownOption` and `IconDropdownOption`
   from the subpaths become `MuiXOption as XOption`.
4. A subpath's default import (`import L from '…/dropdown/checkboxDropdown'`,
   or `{default as L}`) becomes `{MuiCheckboxDropdown as L}`, merged into
   an existing named import from the same source and of the same kind.
5. `jest.mock`, `jest.doMock`, `vi.mock` or `vi.doMock` of a source with an
   object-literal factory gains the `MuiX` key carrying the legacy value
   when that value is a plain reference; otherwise it is reported. None
   exists today.
6. Left as written: JSX, local names, `find(ActionDropdown)` by reference
   (the alias keeps the four apps tests working), imports from
   `common/contexts`, and `SimpleDropdown`, `MuiSimpleDropdown` and
   `dropdownColors` specifiers.
7. Reported for hand work, not rewritten: enzyme string selectors,
   namespace imports, re-exports, and `require()` or `import()` of a
   source.

Expected residue:

- Root rules at one class lose in apps to FormControl's emotion
  `margin: 0`, or to the wrapper's `min-width: auto` at (0,2,0):
  `lesson-materials.module.scss` `.viewOptionsDropdown {margin-left: 16px}`
  and `backpack-list-controls.module.scss` `.controlDropdown {min-width: 0}`.
  Raise each to two classes.
- Child-combinator rules that expect the field trigger as the root's
  child stop matching: `network-panel.module.scss:97`
  `.sortDropdown.sortDropdown > button > span {display: none}`, and
  `signUpFlowStyles.module.scss` `.sourcesDropdown > button` (height, the
  span, the chevron's weight). Rewrite them through the InputBase root.
  `.sourcesDropdown div:first-of-type` now also matches the InputBase root,
  which has no box; no visible change.
- Unaffected, checked: `rubrics.module.scss` `.sectionSelector` and
  `.studentSelector` (widths at (0,1,0), which lost to the (0,2,0)
  `styleAsFormField` width before and still do), and
  `sprite-lab2-view.module.scss:290` `.sceneDropdown > button.sceneTrigger`
  (button path; the trigger stays the root's child).
  `theme-dropdown.module.scss` was listed here too; see Outcome.
- The four apps tests ride with their sources.
- Comments naming the legacy components: `DisabledReason.tsx:13`,
  `QuestionMenu.tsx:6`, `CourseOverviewActionRowTest.tsx`. Edit by hand.

How to run (build the package first; apps resolves it to `dist/`):

```bash
cd frontend/packages/component-library
yarn build
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/menuDropdowns-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register \
  ../../../apps/src/templates/manageStudents ../../../apps/test/unit/templates/manageStudents
```

### Parity (menu family)

Tolerance: 0.005 mismatch ratio per capture. The goal is pixel-identical.

Twins: each legacy story gets an MUI story with the same export name, args,
template and play function, under `DesignSystem/Dropdown/MuiCustomDropdown`,
`MuiActionDropdown`, `MuiCheckboxDropdown` and `MuiIconDropdown`, in a
`Mui*.story.tsx` beside the legacy story. The inline `display: flex; gap`
layout moves to a story module class with the same values. Execute
confirms the ids against `index.json`. The MUI ids replace the legacy
prefix `designsystem-dropdown-<x>-dropdown--` with
`designsystem-dropdown-mui<x>dropdown--`, export part unchanged:

| DSCO story id                                                                    | MUI story id                                                                       |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `designsystem-dropdown-custom-dropdown--default-custom-dropdown`                 | `designsystem-dropdown-muicustomdropdown--default-custom-dropdown`                 |
| `designsystem-dropdown-custom-dropdown--disabled-custom-dropdown`                | `designsystem-dropdown-muicustomdropdown--disabled-custom-dropdown`                |
| `designsystem-dropdown-custom-dropdown--with-icon-custom-dropdown`               | `designsystem-dropdown-muicustomdropdown--with-icon-custom-dropdown`               |
| `designsystem-dropdown-custom-dropdown--with-selected-value-custom-dropdown`     | `designsystem-dropdown-muicustomdropdown--with-selected-value-custom-dropdown`     |
| `designsystem-dropdown-custom-dropdown--styled-as-form-field-custom-dropdown`    | `designsystem-dropdown-muicustomdropdown--styled-as-form-field-custom-dropdown`    |
| `designsystem-dropdown-custom-dropdown--with-helper-message-custom-dropdown`     | `designsystem-dropdown-muicustomdropdown--with-helper-message-custom-dropdown`     |
| `designsystem-dropdown-custom-dropdown--with-error-message-custom-dropdown`      | `designsystem-dropdown-muicustomdropdown--with-error-message-custom-dropdown`      |
| `designsystem-dropdown-custom-dropdown--with-mui-button-trigger-custom-dropdown` | `designsystem-dropdown-muicustomdropdown--with-mui-button-trigger-custom-dropdown` |
| `designsystem-dropdown-custom-dropdown--with-menu-placement-custom-dropdown`     | `designsystem-dropdown-muicustomdropdown--with-menu-placement-custom-dropdown`     |

`ActionDropdown` (12): `default-action-dropdown`,
`disabled-action-dropdown`, `with-disabled-option-action-dropdown`,
`with-tagged-option-action-dropdown`,
`with-destructive-option-action-dropdown`, `with-button-trigger`,
`group-of-action-dropdown-colors`,
`group-of-action-dropdown-menu-placements`,
`group-of-sizes-of-action-dropdown`, `group-of-menu-placement-options`,
`group-of-menu-vertical-placement-options`, `group-of-all-placements`.

`CheckboxDropdown` (16): `default-checkbox-dropdown`,
`long-list-checkbox-dropdown`, `no-select-or-clear-all-checkbox-dropdown`,
`read-only-checkbox-dropdown`, `disabled-checkbox-dropdown`,
`with-disabled-option-checkbox-dropdown`,
`styled-as-field-checkbox-dropdown`, `with-error-checkbox-dropdown`,
`with-helper-message-checkbox-dropdown`,
`with-helper-message-and-icon-checkbox-dropdown`,
`thick-and-thin-checkbox-dropdowns`, `group-of-checkbox-dropdown-colors`,
`group-of-sizes-of-checkbox-dropdown`, `group-of-menu-placement-options`,
`group-of-menu-vertical-placement-options`, `group-of-all-placements`.

`IconDropdown` (14): `default-icon-dropdown`, `read-only-icon-dropdown`,
`disabled-icon-dropdown`, `with-disabled-option-icon-dropdown`,
`styled-as-field-icon-dropdown`, `with-error-dropdown`,
`with-helper-message-dropdown`, `with-helper-message-and-icon-dropdown`,
`thick-and-thin-icon-dropdowns`, `group-of-icon-dropdown-colors`,
`group-of-sizes-of-icon-dropdown`, `group-of-menu-placement-options`,
`group-of-menu-vertical-placement-options`, `group-of-all-placements`.

Must be identical: all 51, in Light and Dark, ltr and rtl. That is 204
story captures, 108 of them with the single trigger clicked open, and 104
open-menu captures, one per root of the placement stories. The capture
script (`parity/dropdown/capture-wt.cjs`) finds the root by
`[data-dropdown-root]`, the trigger by `[data-toggle="dropdown"]` under
it, and the menu by `[class*="dropdownMenuContainer"]`; the wrapper keeps
all three. No defect fix below changes a capture. Capture both sides in
the same Chrome.

Tests that pin DOM and ARIA parity (Execute, in `__tests__`):

- Root: `id="<name>-dropdown"`, `data-dropdown-root`, the caller's
  `className`, no `aria-describedby`.
- Trigger: `id="<name>-dropdown-button"`, `type="button"`,
  `data-toggle="dropdown"`, `aria-haspopup="true"`, the default
  `aria-label` unless the caller sets one, the caller's aria props; no
  `aria-invalid`, `readonly` or `aria-expanded`.
- Field trigger children in order: `check-circle` when selected, the icon,
  the text span, the chevron.
- The menu is always mounted and holds `children`; it shows only while
  open.
- A click opens and a second click closes. A `mousedown` or `keydown`
  outside the root closes it.
- Escape closes through state, refocuses the trigger, and propagates.
- Button trigger: `force-hover` and `data-force-hover` while open;
  `triggerButtonProps` spread; IconButton's `aria-label` falls back to
  `labelText`.
- `ActionDropdown`: an enabled row calls `onClick`, closes and refocuses
  the trigger; a disabled row does nothing; tags render.
- `IconDropdown`: the selected and disabled row classes; `onChange` with the
  option, then close and refocus.
- `CheckboxDropdown`: Select all, Clear all, `Done (n)`, Done closes and
  refocuses; `hideControls` omits the row and the pinned-row class; checked
  and disabled row classes. `ActionDropdown`'s disabled row class.
- `readOnly` renders a disabled trigger; `required` is not forwarded.
- `color="white"` warns once.
- `ThemeMenu`-style children read and set the context from inside the
  menu.
- `TablePagination`'s select still renders without the field border (the
  existing test).

Ported tests address the root through `closest('[data-dropdown-root]')`:
`CustomDropdown.test` reads `open` and `hasError` from
`dropdownButton.parentElement`, which on the field path is now the
InputBase root.

Storybook is not apps; the twins do not prove apps parity. Apps parity
sample, one surface per chunk where it fits:

1. `/teacher_dashboard/home`, signed in as `re183.teacher@example.com`.
   Open a section card's options (SectionOptionsDropdown) and the
   go-to-lesson field (CourseContentDropdown), and the header's
   ActionDropdown. Chunks 1 and 3.
2. `/catalog`, signed out. Open the Grade CheckboxDropdown (gray, size s,
   action row). Chunk 4.
3. `/projects/applab/new`, same account. Design mode, add a screen
   element, open the Theme property (ThemeDropdown, the
   `.themeDropdown.themeDropdown button` height rule). Chunk 1.
4. `/projects/weblab2/new`, same account. Open the debug panel's Network
   tab and its sort IconDropdown (Lab2 Dark, the
   `.sortDropdown.sortDropdown` rule). Chunk 4.

Chunk 2 checks the unit overview's Resources ActionDropdown on a unit page
as the same account.

### Legacy defects fixed while here (menu family)

| Defect                                                                                                                                                                              | Fix                                                                                                                                                                                             | Stories changed |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Escape removes the `open` class from the DOM while context state stays open. The next click "closes" a closed menu, and any render brings the class back                            | Escape closes through context state with `useCloseDropdownMenu` semantics and refocuses the trigger. It does not stop propagation. The DOM write is not ported                                  | none            |
| Trigger hover, open, pressed, disabled and read-only colours, and the row selected, checked, disabled and pinned-action-row states, key on `:has()`, which Firefox 115 to 120 lacks | The trigger's own `:hover`, `:active`, `:disabled` and state classes; row state classes on the `li`; a container class for the pinned row. The `codeai-next` checkbox focus fill keeps `:has()` | none            |
| The caller's `aria-describedby` is copied onto the root `div`, where it does nothing                                                                                                | Dropped from the root; the trigger keeps it                                                                                                                                                     | none            |
| The xs helper and error rows have no type rule of their own, so they take whatever type the surrounding page sets                                                                   | The shared `extraSmall` pair (`--font-size-body-xs` at 1.5, gap 0.25rem). No story renders an xs helper                                                                                         | none            |
| The `triggerButtonProps` warning cannot fire: the prop defaults to `{}`                                                                                                             | Not ported                                                                                                                                                                                      | none            |
| `IconDropdown`'s required `selectedOption` defaults to `{}`, which is not an `IconDropdownOption` and hides a missing prop from the type checker                                    | No default. The trigger already reads the option through optional chaining, so nothing renders differently                                                                                      | none            |

Not fixed:

- Row padding is physical, so rows are mirrored wrong in RTL. Fixing it
  changes the RTL twins; it is part of deferred row 16.
- The default `aria-label` is English and replaces the visible text as the
  name (deferred row 4).
- Fixed trigger heights and paddings; text never wraps (deferred row 6).
- `white` uses primitives (RE-211).
- `readOnly` is faked with `disabled`: the trigger is skipped by Tab.
- `triggerButtonProps` is spread after the shared trigger props, so a
  caller can override `id`, `onClick` and `data-toggle`.
- Children are always mounted, hidden by `display: none` (deferred row
  13).
- The trigger is coupled to Bootstrap 3's dropdown data-api through
  `data-toggle` (deferred row 7).

### Shared globals (menu family)

| Legacy global                                                                                                                                                                                                                                                                                                                                                                         | Manager the MUI version shares                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document `mousedown` and `keydown` listeners per instance; a target outside the root closes the menu                                                                                                                                                                                                                                                                                  | The same per-instance listeners. No `ClickAwayListener` beside them                                                                                                                                                                                                                                 |
| Open state in `DropdownContext`, a provider per instance. `useDropdownContext` is exported from `common/contexts`; `useCloseDropdownMenu` is not                                                                                                                                                                                                                                      | The same `DropdownProviderWrapper` and hooks from `@/common/contexts/DropdownContext`. `ThemeDropdown`'s `ThemeMenu`, `SceneDropdown`'s `SceneMenu` and `BuilderMenu`'s `MenuItem` read or set it from inside the menu. `TrainPanel`'s outer provider is shadowed by the per-instance one, as today |
| Escape removes the open class from the DOM                                                                                                                                                                                                                                                                                                                                            | Context state only (defect 1). One mechanism                                                                                                                                                                                                                                                        |
| `$zindex-dropdown` (1000) on the in-place menu                                                                                                                                                                                                                                                                                                                                        | The same variable. No `zIndex.modal` or `zIndex.popper` layer                                                                                                                                                                                                                                       |
| No portal, scroll lock, `aria-hidden` on siblings or focus trap                                                                                                                                                                                                                                                                                                                       | None added. DSCO dialogs are MUI `Dialog`, so a `Modal`-based menu inside one would stack a second `ModalManager` entry                                                                                                                                                                             |
| DSCO `Checkbox`, `Tags` and `FontAwesomeV6Icon` in the rows; `force-hover` styles in `button.tsx` and `iconButton.tsx`                                                                                                                                                                                                                                                                | The same components and override rules                                                                                                                                                                                                                                                              |
| Bootstrap 3's dropdown data-api, loaded on dashboard pages by `code-studio.js`, acts on `[data-toggle="dropdown"]`: on click it focuses the trigger, writes `aria-expanded` and toggles a global `open` class on the trigger's parent; it adds a fixed backdrop on touch devices; on Space, ArrowUp, ArrowDown and Escape it prevents the default and stops propagation at `document` | Shared by keeping `data-toggle` on the trigger. On the field path the trigger's parent is the InputBase root, so the global `open` class and the touch backdrop land inside it; neither is styled there. Removing the attribute is deferred row 7                                                   |

### Deferred changes (menu family)

The wrapper keeps these legacy behaviors. Each row is one later PR, after
step 4 (RE-262) deletes the legacy source. A PR deletes its row when it lands; the
status rows become **Migrated** when the table is empty. Rows 1, 2, 3, 5
and 6 have a SimpleDropdown twin (RE-251, RE-252, RE-253, RE-254, RE-256)
but their own tickets, so the two migrations finish independently. Where the
MUI behavior comes from a shared override, the PR that lands second removes
only its own wrapper's stand-in.

| Behavior                           | Legacy today                                                                                                                                                                                                                             | With MUI                                                                                                                                                                     | UI tests at risk                                                                                                                                                                                                                                                                                                                                               | After                                              | Moves DOM | Ticket |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------- | ------ |
| 1. Hover, pressed and read-only    | The field trigger fills on hover and while open (`white`: `--neutral-gray-90`); pressed changes text only. Read-only is a disabled button with `field-read-only-*` colours on trigger, text and helper                                   | InputBase has no hover, pressed or read-only look for a button host. Figma's Dropdown and Text Input states differ; RE-241 decides                                           | None                                                                                                                                                                                                                                                                                                                                                           | —                                                  | Yes       | RE-274 |
| 2. Disabled label dimming          | The field label keeps `--text-neutral-primary` when disabled; helper and error dim                                                                                                                                                       | FormControl `disabled` puts `.Mui-disabled` on FormLabel, which the shared override dims                                                                                     | None                                                                                                                                                                                                                                                                                                                                                           | —                                                  | Yes       | RE-275 |
| 3. Field association               | The field label is a `div > span` tied to nothing. Helper and error text are tied to nothing. The trigger is named by its `aria-label`                                                                                                   | FormLabel as `<label for>` the trigger, or `aria-labelledby`; FormHelperText `id` in `aria-describedby`; ids from `useId`. Dashboard's global `label` rules then apply       | `demo-section-card.ts:25-29`; `demo-section-card.spec.ts:41-47` (axe); `CheckboxDropdown.story.tsx:202-232`, `:316-331`                                                                                                                                                                                                                                        | —                                                  | Yes       | RE-276 |
| 4. Default accessible name         | The trigger's `aria-label` defaults to the English `<name> filter dropdown`, which replaces the visible text as its name. IconButton falls back to `labelText`                                                                           | No default: the name comes from the trigger's content or its associated label                                                                                                | `demo-section-card.ts:25-29`; `CheckboxDropdown.story.tsx:202-232`, `:316-331`; `CourseOverviewActionRowTest.tsx:133-135`, `:178`                                                                                                                                                                                                                              | Field association                                  | No        | RE-263 |
| 5. Focused state                   | A ring on the trigger's `:focus-visible` only (2px `--border-focused-primary`, 2px offset). Label and border keep their colours                                                                                                          | InputBase's focus handler puts `.Mui-focused` on FormLabel, FormHelperText and the InputBase root on any focus. The shared overrides keep it off                             | None found                                                                                                                                                                                                                                                                                                                                                     | —                                                  | Yes       | RE-277 |
| 6. Control metrics and field width | Trigger heights 3, 2.5, 2 and 1.5rem with fixed paddings; text never wraps; `styleAsFormField` fixes `$form-field-width`; no minimum width otherwise; the menu is at least the root's width and never wraps                              | `fullWidth`; FormControl `min-width: 0`; height from line height and padding                                                                                                 | `manage_students_tab_views_eyes.feature`, `lesson_materials_eyes.feature`, `student_snapshot_eyes.feature`, `csp_top_instructions_eyes.feature:42`. Needs eyes and the test build                                                                                                                                                                              | —                                                  | Yes       | RE-278 |
| 7. Bootstrap hook attribute        | `data-toggle="dropdown"` on the trigger. `useCloseDropdownMenu` and the parity script find the trigger by it, and on dashboard pages it hands the trigger to Bootstrap 3's data-api (Shared globals)                                     | No such attribute; the trigger is found by ref. Bootstrap no longer focuses it, writes `aria-expanded`, adds the touch backdrop or swallows Space, the arrows and Escape     | None by selector; `capture-wt.cjs` keys on it                                                                                                                                                                                                                                                                                                                  | —                                                  | Yes       | RE-264 |
| 8. Expanded state                  | React sets no `aria-expanded`. On dashboard pages Bootstrap writes one on click, which drifts from state after Escape, a choice or an outside close                                                                                      | `aria-expanded` and `aria-controls` from state on the trigger                                                                                                                | None found by attribute                                                                                                                                                                                                                                                                                                                                        | Bootstrap hook attribute                           | No        | RE-265 |
| 9. Menu roles and arrow keys       | `ul > li > button` rows and checkbox rows with no menu roles; Tab walks the rows; on dashboard pages Bootstrap swallows ArrowUp and ArrowDown                                                                                            | `MenuList`: `role="menu"`, `menuitem` or `menuitemcheckbox`, roving `tabindex`, arrow keys, Home, End and typeahead                                                          | `demo-section-card.ts:25-29` (`getByRole('listitem')`); `demo-section-card.spec.ts:41-47`; `teacher_homepage_v2.feature:25-66`, `:82`; `level_summary.feature:100-102`, `:168-170`; `personal_project_gallery.feature:21-54`; `teacher_dashboard_progress_v2.feature:52-64`; `section_management_steps.rb:293`; `reviewSyllabusOnboarding.ts:20-22` (app code) | Expanded state                                     | Yes       | RE-266 |
| 10. Focus on open and close        | Opening leaves focus on the trigger. A choice in `ActionDropdown` or `IconDropdown` and Done refocus the trigger, and Escape does too since defect 1's fix (legacy Escape left focus alone); an outside close leaves focus where it went | `Menu` focuses the first or selected item on open and restores focus to the trigger on every close                                                                           | `CourseOverviewActionRowTest.tsx:139-150`; `CheckboxDropdown.story.tsx:202-232`, `:316-331`                                                                                                                                                                                                                                                                    | Menu roles and arrow keys                          | No        | RE-267 |
| 11. Outside close                  | `mousedown` or `keydown` outside the root closes; focus leaving the root by Tab closes nothing until the next key                                                                                                                        | `ClickAwayListener` on `click`, or the `Modal` backdrop                                                                                                                      | None found                                                                                                                                                                                                                                                                                                                                                     | —                                                  | No        | RE-268 |
| 12. Escape propagation             | Escape closes the menu (defect 1) and propagates, so a surrounding DSCO dialog closes as well                                                                                                                                            | `Modal` handles Escape at the topmost modal only; a `Popper` menu stops propagation                                                                                          | None found                                                                                                                                                                                                                                                                                                                                                     | —                                                  | No        | RE-269 |
| 13. Mount on open                  | The menu and its children are always mounted, hidden by `display: none`. App code and tests reach closed rows by id                                                                                                                      | `Popper` and `Popover` mount children on open                                                                                                                                | `reviewSyllabusOnboarding.ts:20-22`, `:115`, `:125`, `:129`; `callouts.ts:71`, `:76`; `CourseOverviewActionRowTest.tsx:139-150`; `workshop_form.feature:14-24`; `curriculum_catalog_filters.feature:7`, `:11`, `:17`, `:51`, `:66`                                                                                                                             | —                                                  | Yes       | RE-270 |
| 14. Placement and collision        | Logical insets per `menuPlacement` and `menuVerticalPlacement`, `margin: 0.25rem 0`; no flip or shift; an `overflow` ancestor clips the menu                                                                                             | `Popper` placement with flip and overflow prevention                                                                                                                         | The eyes features of row 6; `chat_multimodal.feature:24`, `:37`                                                                                                                                                                                                                                                                                                | Mount on open                                      | Yes       | RE-271 |
| 15. Portal and modal behaviors     | In place, inside the consumer's subtree (Lab2's Dark theme, dialogs); no scroll lock, no `aria-hidden` on siblings, no focus trap; `$zindex-dropdown`                                                                                    | `Menu` and `Popover` portal to `body` through `Modal`: scroll lock, `aria-hidden` siblings, focus trap, `zIndex.modal`. A portal leaves Lab2's `[data-theme='Dark']` subtree | `teacher_homepage_v2.feature:52` (`#ui-test-archive-section`); `chat_multimodal.feature:24`, `:37`; the eyes features of row 6                                                                                                                                                                                                                                 | Placement and collision, Menu roles and arrow keys | Yes       | RE-272 |
| 16. Row components                 | Native `li > button` rows with physical padding (wrong in RTL)                                                                                                                                                                           | `MenuItem`, `ListItemIcon`, `ListItemText`; logical padding. The rows' `Checkbox` and `Tags` stay what the design system prescribes and move with their own migrations       | `workshop_form.feature:14-24` (`input[name='K']`, `label:contains(…)`); `sign_up.feature:18`; `curriculum_catalog_filters.feature:7`, `:51`, `:66`; `section_management_steps.rb:293`; `teacher_dashboard_progress_v2.feature:52-64`; the eyes features of row 6                                                                                               | Menu roles and arrow keys                          | Yes       | RE-273 |

### Story gaps (menu family)

| State                                                                                                   | Why                                                                                       |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Field trigger hover and pressed in black, gray and white                                                | Moved from `:has()` to the trigger's `:hover` and `:active`; no story captures them       |
| Keyboard focus on the field trigger, the button trigger and rows; the `codeai-next` checkbox focus fill | The shared `:focus-visible` and the legacy ring meet here; the fill keeps `:has()`        |
| Row hover, pressed and selected, in the default brand and `codeai-next`                                 | Moved from `li:has()` to row classes; only resting rows are captured                      |
| Error on gray and white                                                                                 | Gray draws no error border (`error={false}`); white error text overrides the shared value |
| Disabled and read-only on gray and white                                                                | White uses `--neutral-gray-90` and `--neutral-gray-70`; only black is storied             |
| Sizes xs, s and l with label, helper and error                                                          | The xs helper fix and the shared `extraSmall` label pair render only here                 |
| Thin text at xs, s and l                                                                                | Only m is storied                                                                         |
| The checkbox action row at xs, s and l                                                                  | The MUI `Button` size mapping and the pinned row's maximum height                         |
| Top placement with a label and helper; a menu inside an `overflow: hidden` box or a dialog              | The in-place offsets and clipping that rows 14 and 15 change                              |
| `styleAsFormField` with a long value                                                                    | The ellipsis now runs on a span inside the InputBase root                                 |
| A button trigger with a label, helper or error                                                          | FormLabel and FormHelperText around a `Button` root child                                 |
| A destructive row pressed, and a tagged row disabled                                                    | Row state combinations moved off `:has()`                                                 |

### Consumer chunks (menu family)

Chunk size 12. Stacked on the Execute PR, which stacks on the
`SimpleDropdown` stack (#77594 to #77599) and targets `staging-next` while
the freeze lasts (to 2026-12-14). `CustomDropdown` goes first. File counts
exclude stylesheets:

| PR  | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Files | Parity sample                      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------- |
| 1   | `CustomDropdown`: `aiTeacherDrawer/rubrics/SectionSelector.jsx`, `StudentSelector.jsx`; `applab/designElements/ThemeDropdown.tsx`; `p5lab/.../SceneDropdown.tsx`; `quiz/builder/BuilderMenu.tsx` (with its `ActionDropdown`); `templates/rubrics/SectionSelector.jsx`, `StudentSelector.jsx`; `sectionProgressV2/DownloadProgressCsv.tsx`; `teacherHomepageV2/CourseContentDropdown.tsx`, `DemoSectionOptionsDropdown.tsx`, `SectionOptionsDropdown.tsx` | 11    | Teacher home; App Lab theme        |
| 2   | `ActionDropdown`: `aiTeacherDrawer/AiDiffChatHeader.tsx`, `aichat/.../UploadButton.tsx`, `ailab/.../SaveTreeImageMenu.tsx` and its test, `code-studio/.../ResourcesDropdown.jsx` and its test, `UnitOverviewActionRow.tsx`, `lab2/.../BackpackFileChip.tsx`, `quiz/builder/CreateQuestionDropdown.tsx`, `templates/levelSummary/FreeResponseResponses.jsx`, `templates/projects/FeaturedProjectsTable.jsx`, `PersonalProjectsTableActionsCell.jsx`       | 12    | Unit overview Resources            |
| 3   | `ActionDropdown`: `templates/manageStudents/ManageStudentsActionsCell.jsx`, `ManageStudentsActionsHeaderCell.jsx` and their tests, `SharingControlActionsHeaderCell.jsx`, `Table/UsStateColumn/Header.tsx`, `sectionProgressV2/MoreOptionsDropdown.jsx`, `studentSnapshot/widgetTemplate/index.tsx`, `teacherHomepageV2/Header.tsx`, `lessonMaterials/ResourceViewOptionsDropdown.tsx`, `UnitResourcesDropdown.tsx`                                      | 11    | Teacher home header                |
| 4   | `CheckboxDropdown` and `IconDropdown`: `ailab/.../TrainPanel.tsx`, `workshop_form/sections/Basics.tsx`, `lab2/levelEditors/ailabMode/FeaturesField.tsx`, `signUpFlow/FinishTeacherAccount.tsx`, `courseOfferings/filters/CourseOfferingsFilters.tsx`, `Backpack/BackpackListControls.tsx`, `backpackFileFilters.ts` (type only), `weblab2/debugPanel/NetworkPanel.tsx`; Migrate docs                                                                     | 8     | Catalog filters; Web Lab 2 Network |

Discover counted 41 files; `backpackFileFilters.ts`, a type-only
`IconDropdownOption` import, makes 42. After PR 4 the four dual-import
files have no legacy specifier left. No chunk touches
`frontend/packages/users`. Per PR: `yarn build` the package, run the
codemod on the scope and its tests, fix the residue, run jest for the
touched tests (`--maxWorkers=2`), run
`tools/hooks/lint.rb origin/staging <branch>`, and check the parity sample
on the local studio. PR 3 carries the manage students, lesson materials
and student snapshot eyes features.

### Docs (menu family)

Execute:

- `@deprecated` JSDoc on `CustomDropdown`, `ActionDropdown`,
  `CheckboxDropdown`, `IconDropdown`, their Props and Option types, and the
  three subpaths' `default`, naming the Mui name and the codemod.
- `src/dropdown/README.md`: the menu family is migrating; link this part.
  `actionDropdown/README.md`, `checkboxDropdown/README.md` and
  `iconDropdown/README.md`: both APIs, the import lines, the DOM above.
- `codemods/README.md`: a section for `menuDropdowns-to-mui.ts`.
- `MIGRATION_STATUS.md`: the `dropdown`, `actionDropdown`,
  `checkboxDropdown` and `iconDropdown` rows become In Progress, linking
  `src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260`.
  The Style Overrides Reference block is unchanged: no override is added.
- `.agents/skills/design-system/SKILL.md`: an "is migrating" line for the
  menu family.

Migrate (only when all 42 consumer files are moved):

- `MIGRATION_STATUS.md`: the four rows become Migrated, behavior pending,
  linking
  `src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md#deferred-changes-menu-family`.
  The `simpleDropdown` row keeps `#deferred-changes`.
- `.agents/skills/design-system/SKILL.md`: move the menu family from "Use
  DSCO for" to "Use MUI for", via the Mui names; drop the "is migrating"
  line.
- `apps/.eslintrc.js`: split the existing `no-restricted-imports` entry.
  `@code-dot-org/component-library/dropdown` lists the `SimpleDropdown`
  names plus `CustomDropdown`, `CustomDropdownProps`, `ActionDropdown`,
  `ActionDropdownProps`, `CheckboxDropdown`, `CheckboxDropdownProps`,
  `IconDropdown` and `IconDropdownProps`; `dropdown/simpleDropdown` keeps
  its list. Add `dropdown/actionDropdown`, `dropdown/checkboxDropdown` and
  `dropdown/iconDropdown`, each with `['default', 'XProps', 'XOption']`,
  and a message naming the codemod.

### Risks (menu family)

- Bootstrap 3's data-api runs on dashboard pages, not in Storybook or
  jest. Reading its code, Space and ArrowDown on a closed trigger are
  swallowed at `document`, so they do not open the menu today. Execute
  confirms legacy and MUI behave the same on a studio page before PR 1.
- An InputBase with a `button` input slot is not a documented MUI use.
  InputBase still attaches `onFocus`, `onBlur` and `onChange` and reads
  the FormControl context; `aria-invalid` and `readOnly` are overridden in
  `inputProps`. A MUI upgrade can change what it forwards. The parity
  tests pin the attribute set.
- There are three precedence regimes, as in the first run. The twins pass
  under layered emotion; apps injects emotion last. The per-chunk apps
  sample is the check.
- Consumer stylesheets: two root rules and two child-combinator rules
  change (Codemod residue). Others written against the legacy DOM may
  exist outside the 42 files; each chunk greps the ids it touches.
- App code reaches into the menu: `reviewSyllabusOnboarding.ts` by id and
  `ul li`, `callouts.ts` by `#scene-dropdown-dropdown-button` and
  `#scene-option-<id>`, `SceneMenu` by `closest('#scene-dropdown-dropdown')`.
  Ids, list markup and always-mounted children are kept.
- `ResourcePanelTest.tsx:79` mocks `common/contexts` without the dropdown
  hooks. The wrappers import `@/common/contexts/DropdownContext`, as
  legacy does, so the mock reaches neither.
- Lab2 forces `data-theme="Dark"` on `BackpackListControls`,
  `BackpackFileChip`, `NetworkPanel` and `SceneDropdown`. The twins run
  Dark.
- `dist/` is gitignored and can hold another branch's build. Rebuild
  before any apps or Storybook check.
- The freeze: the stack targets `staging-next` until 2026-12-14 and merges
  back with it.

### Deviations (menu family)

Where Execute departs from this part:

- The `white` helper text. Besides the two colours listed under Approach,
  the wrapper sets `--cdo-field-text: var(--text-neutral-primary)` on a
  `white` FormControl at l, m and s, and keeps `--text-neutral-inverse` at
  xs. Legacy's size rules, which come after its colour rules, give the white
  helper the default text colour at every size with a type rule; xs has none.
- The trigger text. Legacy colours the label span with a rule per colour and
  state, each giving it the trigger's own colour. The wrapper sets
  `color: inherit` on the span instead; the rendering is the same. The
  read-only span rules are ported as written, since they also paint a
  background, which shows twice on `white`.
- Hover and pressed are (0,4,0), not (0,3,0): legacy's `:not(:disabled)` is
  kept, so a disabled or read-only trigger never takes them.
- The pinned action row. `MuiCheckboxDropdown` puts the container class,
  `pinnedActions`, on the root through `className`, and the rule is
  `.dropdownContainer.open.pinnedActions .dropdownMenuContainer`, at
  legacy's (0,4,0). `MuiCustomDropdown` takes no class for its menu `div`.
- Escape closes the menu only while it is open; on a closed dropdown it
  moves no focus. It still propagates either way.
- `aria-invalid`: InputBase's own is dropped, but a caller's still reaches
  the field trigger, as legacy forwards it.
- The helper and error rows dim only with the field trigger. Legacy keys the
  dimming on `.dropdownButton:disabled`, which a `Button` trigger does not
  carry, so FormHelperText gets `disabled` only on the field path.
- Tests read the open state through `useDropdownContext`, not the root's
  `open` and `hasError` classes: a child that reads the context in
  `MuiCustomDropdown.test.tsx`, the same reader added inside each provider
  by a `vi.mock` of `DropdownContext` in the `IconDropdown` and
  `CheckboxDropdown` tests, and `data-force-hover` in the `ActionDropdown`
  test. No test checks that the label lacks `Mui-disabled`, a class name;
  the twins show the label colour.
- The codemod reports a re-export only when it names a menu dropdown or is
  `export *`; `export {dropdownColors} from …` is left unreported.
- `.agents/skills/design-system/SKILL.md` gets no "is migrating" line here.
  The file is outside the paths Execute edits; it still needs the line, by
  the first consumer PR at the latest.

### Outcome (menu family)

Consumers: 41 of the 42 files moved, in four stacked PRs cut by directory,
not the four of Consumer chunks cut by component. One is left on the legacy
names: `lab2/.../Backpack/backpackFileFilters.ts`, a type-only
`IconDropdownOption` import from `dropdown/iconDropdown`. No chunk was
assigned it, so the codemod never ran on it; a run rewrites it to
`MuiIconDropdownOption as IconDropdownOption`. Until it moves, the four
status rows stay In Progress and the ESLint rule is not added. The four
dual-import files keep `MuiSimpleDropdown` and now have no legacy specifier.

Verify: green apart from that file. Every chunk's jest tests passed (25
suites, 176 tests), along with the neighbouring tests that render its
consumers (all passing, none edited), and eslint and stylelint were clean on
the touched files. No test or snapshot needed a change.

Parity: the 51 twins passed the Execute gate. The sweep changed no wrapper,
override or story, so the gate was not re-run.

Apps parity: not checked. No local studio was reachable during the run, and
a studio would have served the main checkout's build. The samples still to
check are the AI Lab train panel features dropdown, the workshop form
Basics dropdowns, the App Lab theme dropdown, the /catalog filters, the
teacher sign-up "How did you hear about us" dropdown, the Lab2 backpack
controls in Dark, the manage students tab, the rubric selectors, the
progress v2 more-options and CSV menus, the teacher home section card and
header, the lesson materials page and the Web Lab 2 Network sort.

Codemod: it rewrote the imports of 41 files (37 sources, 4 tests), each to
`MuiX as X`; JSX, ids, aria and class hooks are unchanged. The other 21
assigned files, all tests, import no menu dropdown and were left alone.
Hand work:

- Seven consumer stylesheets, per the residue above. Root rules that tied
  or lost to the wrapper's (0,2,0) root were raised (`trainPanel`,
  `WorkshopForm`, `theme-dropdown`, `backpack-list-controls`,
  `lesson-materials`). Child-combinator rules on the field trigger now go
  through the InputBase root, `> :where(.MuiInputBase-root) > button`
  (`trainPanel`, `WorkshopForm`, `signUpFlowStyles`, `network-panel`), and
  menu rules that the InputBase root began to match now use
  `> :where(.MuiInputBase-root) + div`.
- `theme-dropdown.module.scss`: its tie with the wrapper's root `margin: 0`
  was not in the "unaffected, checked" list above.
- `CourseOverviewActionRowTest.tsx`: two comments named the DSCO
  component; the one claiming options render only while open was false,
  since the menu's children are always mounted.

Found outside the moved files, not edited:

- `quiz/builder/DisabledReason.tsx:13`: a comment still names
  `ActionDropdown`.
