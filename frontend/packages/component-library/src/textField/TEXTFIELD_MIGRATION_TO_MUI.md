# TextField Migration: DSCO to MUI

## Summary

`TextField` moves onto MUI form parts: `FormControl`, `FormLabel`,
`InputBase` and `FormHelperText` from `@mui/material`, composed by a thin
wrapper in `src/textField`, the way `notification-banner` is built. The look
lives in four shared theme overrides, one per MUI part. TextField is their
first consumer, not their owner; Select and the dropdowns reuse them later.
The wrapper keeps the legacy API prop for prop and ships as `MuiTextField`
beside the untouched default export. An import-only codemod moves the 87
consumer files in five stacked PRs.

FormFieldWrapper is folded in: its styles become the shared `MuiFormControl`,
`MuiFormLabel` and `MuiFormHelperText` overrides in this run, and the MUI
TextField composes those parts instead of rendering it. Its 11 direct `apps/`
consumers move in a second run on the same overrides (see Approach and
exports).

The target is what DSCO renders today, within 0.005 mismatch per story. Three
non-visual legacy defects are fixed; every twin must render as its DSCO
story does.

Owner direction, binding where it differs from the workflow defaults:

- HoAI code freeze. No visual change toward Figma; the parity target is
  today's DSCO rendering.
- Field chrome is shared, keyed on MUI part and state, not on TextField.
- FormFieldWrapper is folded in; the plan picks when its consumers move.
- The Figma pull in `.agents/skills/figma-pixel-parity/work/` is read-only
  background. It names the parts and records design differences; none of it
  is implemented.
- Four design follow-ups are recorded as deferred changes. They are
  post-freeze work, not this run.
- The first PR targets `staging-next` while the freeze lasts (to 2026-12-14).

Tracked in RE-237 (steps 1 to 3). RE-211 (primitive colour audit) covers the
`white` variant's primitives, which this run keeps.

## Approach and exports

Approach: **both**. Theme overrides alone cannot do this. MUI `TextField`
renders a `div` root, a separate `<label for>` and a `<p>` helper, generates
ids, and puts its `ref` on the root. Consumers depend on the legacy shape: 36
pass a `className` that lands on the wrapping `<label>`, about 30
stylesheets style the bare `input`, 9 focus the input through `ref`, and the
rest props (aria, handlers, `style`, `min`/`max`/`step`) must land on the
input. The wrapper composes MUI's parts to that shape, as MUI's own docs
suggest for customised fields. The look belongs in the theme, so Select can
reuse it.

Figma names the parts: the Field Wrapper (label, control slot, helper row)
and, in its slot, the Text Input Building Block (the control). Here the
Field Wrapper is `FormControl` + `FormLabel` + `FormHelperText`, and the
control is the `InputBase` input.

DOM, unchanged except for one `div`:

```
label.MuiFormControl-root.<className>       FormControl component="label"
  span.MuiFormLabel-root                    FormLabel component="span", only when label is set
  div.MuiInputBase-root                     display: contents (wrapper module)
    input.MuiInputBase-input                slots.input = host 'input'
  div.MuiFormHelperText-root                FormHelperText component="div"
    i (icon, aria-hidden)  span[#errorId]   helper or error, as today
```

Which part carries each style:

| Part (file)                               | Carries                                                                                                                                                                                                                                                    | Why this part                                                                                                                                                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MuiFormControl` (`formControl.ts`)       | Wrapper layout: inline-flex column, `align-items: flex-start`, `gap: 0.125rem`, `min-width: 18.75rem`, `margin: 0`, `position: static`, `vertical-align: baseline`. Per-size and per-color custom properties (`--cdo-field-*`) for label and helper text   | It is the Field Wrapper, and the only part that receives both `size` and `color`. MUI never passes `size` to FormLabel or `color` to FormHelperText, so FormControl publishes them as inherited properties |
| `MuiFormLabel` (`formLabel.ts`)           | Label text: semi-bold, size and colour from the properties; disabled colour; focused and error keep the resting colour; asterisk slot hidden; `position: static`; `letter-spacing: inherit`                                                                | The label slot; keyed on its own `.Mui-disabled`, `.Mui-focused`, `.Mui-error`                                                                                                                             |
| `MuiFormHelperText` (`formHelperText.ts`) | Helper and error row: flex, `align-items: baseline`, `align-self: stretch`, gap and type per size, colour, error colour, disabled outranking error, `margin: 0`, `text-align: inherit`                                                                     | The helper row; FormControl context sets its state classes                                                                                                                                                 |
| `MuiInputBase` (`inputBase.ts`)           | The control box on `.MuiInputBase-input`: radius, 1px border, caret, `box-sizing`, `height: unset`, `margin-bottom: 0`, type and padding per size, border/background/text/placeholder per color, `:focus-visible` ring, disabled, read-only, error, cursor | The Text Input Building Block. InputBase gets `size` and `color` from FormControl context, so it keys its own variants. Select's control is the same part                                                  |
| wrapper (`muiTextField.module.scss`)      | InputBase root `display: contents`                                                                                                                                                                                                                         | Composition, not chrome: TextField's bare input stands in the label as today, so `width: 100%`, `flex-grow` and `align-self` on it resolve against the label. Select's root keeps its box                  |

Values: port `textfield.module.scss` and `formFieldWrapper.module.scss` rule
for rule, in source order, so equal-specificity ties resolve as today (gray's
`:focus-visible` border is declared after read-only and wins on a focused
read-only gray field; disabled is declared after error and wins). Use the same
CSS variables the SCSS mixins resolve to (`--font-family-main`,
`--font-weight-*`, `--font-size-body-*`, line heights 1.44/1.5/1.57/1.5), not
the theme's rem typography, so brand overrides keep applying. Keep the token
names: TutorVideoDialog redefines `--borders-neutral-solid` on the wrapper to
recolour the input. The `white` variant keeps its primitives
(`--neutral-base-white`, `--neutral-gray-70/80/90`).

Neutralise MUI defaults the legacy render lacks: FormControl
`position: relative`, `min-width: 0`, `vertical-align: top`; FormLabel body1
type, `line-height: 1.4375em`, `palette.text.secondary`, focused primary and
error colours, the asterisk; FormHelperText caption type, `margin-top: 3px`
(4px small), the 14px side margins of the `contained` state,
`text-align: left` (physical, wrong in RTL), palette colours. The input slot is
a host `<input>`, so InputBase's styled input (`width: 100%`, its padding,
height, `box-sizing: content-box`, placeholder opacity) never applies.
Dashboard's global `input {width: 220px}` keeps sizing the input in apps, as
it does today.

Required: the wrapper passes `required` to the input only, never to
FormControl, so no asterisk or `Mui-required` class renders. `MuiFormLabel`
also hides the asterisk slot for later consumers.

Precedence. apps/ injects emotion after the bundled CSS, so an override wins
every tie the legacy module rule lost by load order. Each input rule is
written at the legacy specificity less its trailing type selector, which
turns those ties into losses. A tie the legacy rule won by load order, against
a consumer sheet loaded before the library CSS, becomes a loss as well; no
such rule at (0,1,1) or (0,2,1) reaches a TextField today. Every selector
below also carries `:where(.MuiInputBase-formControl)` after `&`, which adds
nothing to its specificity, and `:read-only` is written
`:where(input, textarea):read-only`:

| Legacy rule                                                    | Legacy  | Override selector (on InputBase root)                               | Override |
| -------------------------------------------------------------- | ------- | ------------------------------------------------------------------- | -------- |
| `.textField input`, `.textField-size-m input`                  | (0,1,1) | `& :where(.MuiInputBase-input)`                                     | (0,1,0)  |
| `.textField input:focus-visible`, `:disabled`, `:read-only`    | (0,2,1) | `& :where(.MuiInputBase-input):focus-visible` etc.                  | (0,2,0)  |
| `.textField.textField-color-black input`                       | (0,2,1) | `& .MuiInputBase-input` in a color variant                          | (0,2,0)  |
| color `:focus-visible`, `:disabled`, `:read-only`, `.hasError` | (0,3,1) | `& .MuiInputBase-input:disabled`, `&.Mui-error .MuiInputBase-input` | (0,3,0)  |

Consumer `.x input {…}` (0,1,1) rules therefore beat the base and size rules
and lose to the colour and state rules, exactly as today. Label and helper
text use `&&` (0,2,0); consumers have no class hook on them. The FormControl
root puts `align-items` and `gap`, which MUI's root does not set, in
`@layer cdo-field`. A layered rule loses to every unlayered one, so consumer
rules on the `className` still win. (`:where(&)` would not do: emotion emits
it as `.css-x:where(.css-x)`, one class.) The properties
MUI's root itself sets (`display`, `flex-direction`, `margin`, `min-width`,
`position`, `vertical-align`) beat any one-class consumer rule in apps whatever
the override does; those consumer rules are codemod residue.

Prop mapping: `size` s/m/l becomes FormControl `small`/`medium`/`large`;
`color` black/gray/white becomes `primary`/`secondary`/`white`, matching
Figma's primary/secondary axis. `muiAugmentation.ts` adds
`FormControlPropsSizeOverrides.large`, `FormControlPropsColorOverrides.white`,
`InputBasePropsSizeOverrides.large` and `InputBasePropsColorOverrides.white`.
Consumers never pass MUI props, so `apps/` needs no augmentation.

Files (Execute):

| File                                                                                                 | Role                                                                        |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `themes/code.org/styleOverrides/formControl.ts`, `formLabel.ts`, `formHelperText.ts`, `inputBase.ts` | Shared field chrome; registered in `styleOverrides/index.ts`                |
| `themes/code.org/muiAugmentation.ts`                                                                 | The four overrides above                                                    |
| `textField/MuiTextField.tsx`, `muiTextField.module.scss`                                             | Wrapper; the one `display: contents` rule at (0,2,0)                        |
| `textField/stories/MuiTextField.story.tsx`                                                           | Twins (see Parity)                                                          |
| `textField/__tests__/MuiTextField.test.tsx`                                                          | Legacy tests ported, plus the DOM and ARIA parity tests listed under Parity |
| `textField/index.ts`                                                                                 | Adds the new exports; legacy lines unchanged                                |
| `textField/TextField.tsx`                                                                            | `@deprecated` JSDoc only                                                    |
| `codemods/textField-to-mui.ts`                                                                       | See Codemod                                                                 |

Exports after Execute:

| Name                                    | Status                           |
| --------------------------------------- | -------------------------------- |
| `MuiTextField`, `MuiTextFieldProps`     | New: the MUI wrapper             |
| `default` (TextField), `TextFieldProps` | Legacy, unchanged, `@deprecated` |

Policy: MuiX beside the untouched legacy names, with an alias swap later, as
for Dialog. Both versions ship from `@code-dot-org/component-library/textField`;
giving the plain names to the wrapper in Execute would flip all 87 consumers,
and the sign-in, sign-up, PL and manage-students eyes baselines, in one PR
with no per-chunk revert. `MuiTextFieldProps` is the same interface as
`TextFieldProps`, so AutocompleteInput's type import keeps compiling. After
step 4 deletes the legacy source, `index.ts` exports the wrapper as `default`
and the `Mui` names go.

FormFieldWrapper consumers: **(b), a second run** (`{component:
'formFieldWrapper'}`) on these overrides. This run's gate knows only
TextField's 13 stories; FormFieldWrapper's seven stories need their own
Discover and twins. Its consumers also differ in kind: eight wrap a
`<textarea>` (Figma's `type=area`, out of scope here), one a DSCO Checkbox,
one MultiSelectInput (which imports `FormFieldWrapperProps` and handles
`onClick` on the label), one a bare `<input>`. Dimming from an arbitrary
disabled child (`:has(:disabled)`) needs a decision this run does not. The
legacy FormFieldWrapper stays untouched until then; inside the package only
legacy TextField uses it. The 11:

- `apps/src/accounts/AccountInformation/index.tsx`
- `apps/src/applab/designElements/OptionsSelectRow.jsx`, `PropertyRow.jsx`
- `apps/src/code-studio/pd/workshop_dashboard/workshop_form/components/MultiSelectInput.tsx`
- `apps/src/code-studio/pd/workshop_dashboard/workshop_form/sections/AdditionalInfo.tsx`, `Basics.tsx`, `PublishSettings.tsx`
- `apps/src/quiz/builder/IntroScreenCard.tsx`, `QuizQuestionCard/AnswersTab.tsx`, `QuizQuestionCard/QuestionTab.tsx`
- `apps/src/simpleSignUp/lti/registration/LtiDynamicRegistrationPage.tsx`

## Prop map

Every prop keeps its name and value at the call site. `kind` says how the MUI
side implements it; `consumer` says what a call site edits. Rest props go to
InputBase `slotProps.input` first, so the explicit keys after them win.

| DSCO prop                     | MUI side                                                                                                        | kind          | consumer |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------- | -------- |
| `name`                        | InputBase `name`                                                                                                | direct        | none     |
| `onChange`                    | InputBase `onChange`; the native change event, as today                                                         | direct        | none     |
| `value`                       | InputBase `value`                                                                                               | direct        | none     |
| `label`                       | `FormLabel component="span"`, rendered only when set                                                            | wrapper-logic | none     |
| `size`                        | FormControl `size`: s→`small`, m→`medium`, l→`large` (augmented)                                                | wrapper-logic | none     |
| `className`                   | FormControl `className` (the `<label>`)                                                                         | direct        | none     |
| `errorMessage`                | FormControl `error`; FormHelperText with `circle-exclamation` and `<span id={useId()}>`                         | wrapper-logic | none     |
| `inputType`                   | InputBase `type`                                                                                                | rename        | none     |
| `disabled`                    | FormControl `disabled`, which reaches label, input and helper                                                   | direct        | none     |
| `placeholder`                 | InputBase `placeholder`                                                                                         | direct        | none     |
| `id`                          | InputBase `id`; no `htmlFor`, no generated ids                                                                  | direct        | none     |
| `helperMessage`               | FormHelperText `component="div"`, icon then `<span>`; hidden when `errorMessage` is set                         | wrapper-logic | none     |
| `autoComplete`                | InputBase `autoComplete`                                                                                        | direct        | none     |
| `onKeyDown`                   | InputBase `onKeyDown`, which lands on the input                                                                 | direct        | none     |
| `color`                       | FormControl `color`: black→`primary`, gray→`secondary`, white→`white` (augmented)                               | wrapper-logic | none     |
| `aria-label`                  | `slotProps.input`                                                                                               | direct        | none     |
| `maxLength`                   | `slotProps.input`                                                                                               | direct        | none     |
| `ref`                         | InputBase `inputRef`; the root ref is not exposed                                                               | wrapper-logic | none     |
| `aria-invalid`                | `slotProps.input['aria-invalid']`: `true` with an error, else the caller's; InputBase's own `false` is replaced | wrapper-logic | none     |
| `onBlur`                      | InputBase `onBlur`                                                                                              | direct        | none     |
| `onKeyUp`                     | InputBase `onKeyUp`                                                                                             | direct        | none     |
| `style`                       | `slotProps.input.style`, on the input as today                                                                  | direct        | none     |
| `min`                         | `slotProps.input`                                                                                               | direct        | none     |
| `required`                    | InputBase `required` only; FormControl never gets it, so no asterisk                                            | wrapper-logic | none     |
| `step`                        | `slotProps.input`                                                                                               | direct        | none     |
| `onFocus`                     | InputBase `onFocus`                                                                                             | direct        | none     |
| `readOnly`                    | InputBase `readOnly` (adds `MuiInputBase-readOnly`)                                                             | direct        | none     |
| `aria-describedby`            | InputBase `aria-describedby`: error id first, caller's after, space-joined                                      | wrapper-logic | none     |
| `aria-labelledby`             | `slotProps.input`                                                                                               | direct        | none     |
| `onClick`                     | `slotProps.input.onClick`; InputBase's own `onClick` would sit on the root                                      | direct        | none     |
| `max`                         | `slotProps.input`                                                                                               | direct        | none     |
| `minLength`                   | `slotProps.input`                                                                                               | direct        | none     |
| `helperIcon`                  | `FontAwesomeV6Icon` before the helper text, `aria-hidden` unless the caller sets it                             | wrapper-logic | none     |
| rest `InputHTMLAttributes`    | `slotProps.input`, unfiltered (`fullWidth`, `data-1p-ignore`, `role` reach the input as today)                  | wrapper-logic | none     |
| DOM shape                     | See the tree above; one added `div` with `display: contents`                                                    | wrapper-logic | none     |
| focus ring                    | `inputBase.ts` `:focus-visible` on the input; FormLabel `.Mui-focused` keeps its colour                         | theme-default | none     |
| initial focus and Tab order   | None added; InputBase's root is not focusable                                                                   | direct        | none     |
| key handling                  | None                                                                                                            | direct        | none     |
| ids and roles                 | None generated; the error span keeps its `useId` id                                                             | wrapper-logic | none     |
| console.warn contracts        | None                                                                                                            | direct        | none     |
| `aria-disabled`               | `slotProps.input['aria-disabled']`: `true` when disabled, else the caller's, else omitted (see defects)         | wrapper-logic | none     |
| disabled and read-only cursor | `inputBase.ts` `:disabled`, `:read-only` → `not-allowed`; `:read-only` still matches disabled                   | theme-default | none     |

## Codemod

Required. No prop's consumer change is `rewrite`, `rename` or `drop`; every
call site edits only its import. The transform is idempotent, so it can be
re-run when staging gains consumers while the PRs are open.

Script: `codemods/textField-to-mui.ts`, run with `yarn jscodeshift`.

Transforms:

1. `import L from '@code-dot-org/component-library/textField'` becomes
   `import {MuiTextField as L} from '@code-dot-org/component-library/textField'`
   (no `as` when `L` is `MuiTextField`). It merges into an existing named
   import from the same source.
2. The named type specifier `TextFieldProps` becomes
   `MuiTextFieldProps as TextFieldProps`. `import type` and inline `type`
   modifiers are kept.
3. Package-internal `import L from '@/textField'` (the two form stories)
   becomes `import {MuiTextField as L} from '@/textField'`.
4. `jest.mock`, `jest.doMock`, `vi.mock` or `vi.doMock` of
   `'@code-dot-org/component-library/textField'` with an object-literal
   factory gains a `MuiTextField` key with the `default`
   value when that value is a plain reference, so both keys share one mock;
   any other value is reported for hand work. None exists today.
5. Local names, JSX and identifier references (`find(TextField)`) are left as
   written. Files without the source, and specifiers already on `Mui` names,
   are untouched. No prop is dropped, so no call site is skipped.
6. Reported for hand work, not rewritten: enzyme string selectors
   (`find('TextField')`), namespace imports, re-exports, `require()` or
   `import()` of the entry point. None exists today.

Expected residue:

- Consumer rules on the TextField `className` at one class that set
  `min-width`, `margin`, `display` or `position` lose to the
  `MuiFormControl-root` emotion class in apps. A scan found about 20 call
  sites: `builder-common` and `quiz-configuration-panel` `.fullWidthField`,
  `quiz-question-card` `.optionText`, `sections-refresh`
  `.sectionNameTextField`, `coteacher-settings` `.emailField`,
  `element-toolbar` `.smallInput`, `alt-text-row` `.altTextField`,
  `tutorVideoDialog` `.field`, `WorkshopForm` `.item`, `congrats`
  `.nameInput`, `watchers` `.watchTextFieldInput`, `scenes-dialog`
  `.nameField`, `library-id-copier` `.copyCompact`, `WorkshopEnrollments`
  `.workshopIdField`, `edit-predict-settings` `.fieldArea`. Each chunk
  re-checks its own and raises them to `label.x`. Storybook hides this;
  emotion is layered there.
- `WorkshopForm.module.scss` `.row > * > input`: the input is no longer a
  child of the label. Becomes `.row > * input`. Other structural selectors
  that count the label's children (`> div`, `:nth-child`, `:first-of-type`)
  now see the InputBase root where the input was; grep per chunk.
- No snapshot captures the field DOM. The eight enzyme tests shallow-render
  and `find(TextField)` by reference, which the import alias keeps.
- Pre-existing, not residue: SingleSectionSetUp's `fullWidth` still reaches
  the input as an unknown attribute; Certificate passes no `onChange`.

How to run (build the package first; apps resolves it to `dist/`):

```bash
cd frontend/packages/component-library
yarn build
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/textField-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register \
  ../../../apps/src/accounts ../../../apps/src/signIn ../../../apps/src/signUpFlow
```

## Parity

Tolerance: 0.005 mismatch ratio per story. The goal is pixel-identical.

Twins: each DSCO story gets an MUI story with the same export name, args and
template, under `DesignSystem/TextField/MuiTextField`. Execute confirms the
ids against `index.json`.

| DSCO story id                                                     | MUI story id                                                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `designsystem-textfield--default-text-field`                      | `designsystem-textfield-muitextfield--default-text-field`                      |
| `designsystem-textfield--with-error-text-field`                   | `designsystem-textfield-muitextfield--with-error-text-field`                   |
| `designsystem-textfield--password-text-field`                     | `designsystem-textfield-muitextfield--password-text-field`                     |
| `designsystem-textfield--number-text-field`                       | `designsystem-textfield-muitextfield--number-text-field`                       |
| `designsystem-textfield--email-text-field`                        | `designsystem-textfield-muitextfield--email-text-field`                        |
| `designsystem-textfield--date-text-field`                         | `designsystem-textfield-muitextfield--date-text-field`                         |
| `designsystem-textfield--with-helper-message-text-field`          | `designsystem-textfield-muitextfield--with-helper-message-text-field`          |
| `designsystem-textfield--with-helper-message-and-icon-text-field` | `designsystem-textfield-muitextfield--with-helper-message-and-icon-text-field` |
| `designsystem-textfield--with-placeholder-text-field`             | `designsystem-textfield-muitextfield--with-placeholder-text-field`             |
| `designsystem-textfield--disabled-text-field`                     | `designsystem-textfield-muitextfield--disabled-text-field`                     |
| `designsystem-textfield--read-only-text-field`                    | `designsystem-textfield-muitextfield--read-only-text-field`                    |
| `designsystem-textfield--group-of-text-field-colors`              | `designsystem-textfield-muitextfield--group-of-text-field-colors`              |
| `designsystem-textfield--group-of-text-field-sizes`               | `designsystem-textfield-muitextfield--group-of-text-field-sizes`               |

Must be identical: all thirteen, in Light and Dark, LTR and RTL. No fix below
changes a render. `group-of-text-field-colors` keeps the `white` label
near-invisible on the page background, as legacy does. The date field is 68px
tall and the number spinner shows on hover in both; native controls are
browser-drawn, so capture both sides in the same Chrome.

Tests that pin DOM and ARIA parity (Execute, in `__tests__`): the `<label>`
contains the label text, the input and the helper or error; the input's
accessible name includes the helper text; no `id`, `for` or `htmlFor` is
added; `aria-invalid` is absent without an error; `aria-describedby` lists the
error id before the caller's; `aria-disabled` appears only when disabled;
`ref` is the `<input>`; rest props and `style` land on the input and
`className` on the label; `required` draws no asterisk; label and helper get
`Mui-disabled` when disabled.

Storybook is not apps. The Storybook decorator wraps stories in
`StyledEngineProvider enableCssLayer` and `CssBaseline`, so unlayered CSS beats
every override there. apps/ uses neither, and loads dashboard's global
`label` and `input` rules. Twins passing does not prove apps parity; the
apps sample below checks it, one surface per chunk.

Apps parity sample:

1. `/users/sign_in`, signed out: the email field takes focus on load; capture
   as loaded, then Tab to the password field (SignInForm: default size,
   `ref` focus, `required`, `className`).
2. `/teacher_dashboard/sections/12/manage_students`, signed in as
   `re183.teacher@example.com`: click "Edit all" and type a long family name,
   as the eyes test does (ManageStudentsFamilyNameCell: size s, `aria-label`,
   no label, in a table cell).
3. `/projects/pythonlab/new`, same account: in the file browser, click the
   plus button, choose "New file", type an invalid name to show the error
   (GenericPrompt: gray, error, under Lab2's Dark theme).
4. `/professional-learning/workshops`, signed out: type `99999` into the zip
   field and press Enter (RegionalWorkshopCatalog: `color`, `placeholder`,
   `aria-label`, `onKeyDown`).

## Legacy defects fixed while here

| Defect                                                                                                                                                  | Fix                                                                                                         | Stories changed |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------- |
| `aria-disabled="false"` on every enabled input                                                                                                          | Rendered only when `disabled` is set or the caller passes one                                               | none            |
| Label and helper dim through `:has(:disabled)`, which Firefox 115 to 120 lacks, so they stay undimmed there                                             | FormControl `disabled` puts `.Mui-disabled` on FormLabel and FormHelperText; the dimming keys on that class | none            |
| The error and helper icons are bare Font Awesome glyphs inside the wrapping label, so their private-use character can enter the input's accessible name | `aria-hidden="true"` on both; a caller's `helperIcon` may override                                          | none            |

Not fixed:

- The 18.75rem minimum width, which overflows narrow containers and high zoom.
  The manage-students eyes test types into fields in table cells; see
  Deferred changes.
- `:read-only` also matches disabled inputs, so a disabled field takes the
  read-only background. Changing it is a visual change toward Figma.
- The error text is `--text-error-primary`, which resolves white in Dark.
  Figma uses `--text-error-primary-fixed`; visual, so not in the freeze.
- No required marker is drawn. See Deferred changes.
- Unknown props reach the input unfiltered, and `style` lands on it.
  Consumers rely on both.

## Shared globals

| Legacy global                                                               | Manager the MUI version shares                                                                                                                                                                 |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| None: no scroll lock, no document or window listener, no z-index, no portal | Nothing to share. InputBase injects one global stylesheet (the `mui-auto-fill` keyframes) once per page; it holds no state and touches nothing legacy owns. FormControl state is per instance. |

## Deferred changes

The wrapper keeps these legacy behaviors. Rows 1 to 4 are the owner's
post-freeze design follow-ups, not work for this run. Rows 5 to 8 are MUI
behaviors kept off. Each row is one later PR, after step 4 deletes the legacy
source. A PR deletes its row when it lands; the status row becomes
**Migrated** when the table is empty.

| Behavior                     | Legacy today                                                                                                                                                           | With MUI                                                                                                                                                                                                           | UI tests at risk                                                                                                                                                                                                                                                                        | After | Moves DOM | Ticket |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | --------- | ------ |
| 1. Error helper icon         | `circle-exclamation` (Font Awesome 6) before the error text                                                                                                            | Figma: `xmark-circle` (Font Awesome 7 Pro Solid). Raised with design in Slack                                                                                                                                      | None                                                                                                                                                                                                                                                                                    | —     | Yes       | RE-239 |
| 2. Field scope               | Sizes s, m, l; single-line input; no start icon; error is the only sentiment; colors black, gray, white                                                                | Figma adds extraSmall (24px), a textarea (`type=area`), a start icon, success and warning, and colors primary/secondary with no white (Dark mode instead). Design to confirm which ship                            | None                                                                                                                                                                                                                                                                                    | —     | Yes       | RE-240 |
| 3. Hover, pressed, read-only | No hover or pressed style. Read-only: `--background-neutral-secondary`, `--borders-neutral-disabled`, `cursor: not-allowed`; `:read-only` also matches disabled inputs | Figma: Text Input hover and press `--background-neutral-secondary`; Dropdown hover `--background-neutral-tertiary`; read-only border and text differ between the two. Design to confirm the difference is intended | None                                                                                                                                                                                                                                                                                    | —     | Yes       | RE-241 |
| 4. Disabled label colour     | Label and helper dim to `--text-neutral-disabled` (black, gray) or `--text-neutral-tertiary` (white)                                                                   | Figma defines none; design to confirm. The current colour stays                                                                                                                                                    | None                                                                                                                                                                                                                                                                                    | —     | No        | RE-242 |
| 5. Label association         | One `<label>` wraps label, input and helper or error: implicit association, the name includes helper or error text, a click anywhere focuses the input, no id needed   | `div` root, `<label for={id}>` beside the input, helper `<p id={id}-helper-text>` named by `aria-describedby`; the name is the label alone; ids from `useId`                                                       | Consumer RTL `getByLabelText` and role-name queries that include helper text (unaudited; 483 `getByLabelText` calls in `apps/test/unit` and `frontend/packages/users`); `accounts/common/common.styles.module.scss` `label.input`; `WorkshopForm.module.scss` `.required > span::after` | —     | Yes       | RE-243 |
| 6. Focus styling             | Ring on the input's `:focus-visible` only (2px `--border-focused-primary`, offset 0.125rem); label and border keep their colours                                       | `.Mui-focused` on any focus: FormLabel turns `palette.primary`, OutlinedInput draws a 2px primary border. Figma's focus state does not say which trigger                                                           | `frontend/packages/e2e-tests/tests/pages/sign-in.ts:10` (login input masked for its autofocus ring)                                                                                                                                                                                     | —     | Yes       | RE-244 |
| 7. Required marker           | `required` sets the native attribute; nothing is drawn                                                                                                                 | FormLabel appends `<span aria-hidden> *</span>` when FormControl is required. Figma draws no marker                                                                                                                | None found; five consumers pass `required` (SignInForm, SectionCodeEntry, SingleSectionSetUp, ManageStudentsNameCell, ResetProgressDialog)                                                                                                                                              | —     | Yes       | RE-245 |
| 8. Field and input width     | Label `min-width: 18.75rem`; the input keeps its own width, 220px from dashboard's global `input` rule (intrinsic in Storybook)                                        | FormControl `min-width: 0`; MUI's styled input slot is `width: 100%` of its root, with its own padding, height, placeholder opacity and autofill detection. Figma's control fills the Field Wrapper                | `manage_students_tab_views_eyes.feature:24`; `sign_up.feature:13`, `:25`, `:42`; `pl_landing_page.feature:18`; `global_edition/fa/pl_landing_page.feature:17`. Needs eyes and the test build                                                                                            | —     | Yes       | RE-246 |

## Consumer chunks

Chunk size 25. Stacked on the Execute PR, which targets `staging-next` during
the freeze. Order:

| PR  | Scope                                                                                                                                                                | Files | Parity sample        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------------------- |
| 1   | Inside-out: `component-library/src/form/stories/Field.story.tsx`, `Form.story.tsx`; `frontend/packages/users` (10)                                                   | 12    | Storybook, Vitest    |
| 2   | `apps/src/accounts` (7), `signIn` (2), `signUpFlow` (3)                                                                                                              | 12    | 1, sign-in           |
| 3   | `apps/src/templates` (14), plus `AddCoteacherTest`, `SingleSectionSetUpTest`, `JoinSectionTest`                                                                      | 17    | 2, manage students   |
| 4   | `apps/src/code-studio` (12), `storage` (6), `lib` (1), plus `LibraryIdCopierTest`, `LibraryPublisherTest`, `AddKeyRowTest`, `AddTableListRowTest`, `AddTableRowTest` | 24    | 4, workshop catalog  |
| 5   | `apps/src/applab` (3), `lab2` (6), `levelbuilder` (3), `p5lab` (2), `quiz` (3), `sketchlab` (3), `ailab` (1), `aiDifferentiation` (1)                                | 22    | 3, Python Lab prompt |

PR 1 has no inside-out component: inside the package only the two form
stories import TextField. The users package renders in `frontend/apps/studio`,
which layers MUI, so it is checked through its Vitest suite and the twins.
FormFieldWrapper's 11 consumers are not in these chunks; they move in the
second run. Per PR: `yarn build` the package, run the codemod on the scope,
fix the residue, run jest or vitest for the touched tests, run
`tools/hooks/lint.rb origin/staging <branch>`, and check the chunk's parity
sample on the local studio.

## Docs

Execute:

- `@deprecated` JSDoc on the legacy default export and `TextFieldProps`,
  naming `MuiTextField` and the codemod.
- `src/textField/README.md`: both APIs, the import lines, the wrapping-label
  DOM, the shared field overrides, the size and color mapping.
- `src/formFieldWrapper/README.md`: its styles now also live in the shared
  `MuiFormControl`, `MuiFormLabel` and `MuiFormHelperText` overrides; its
  consumers move in a later run.
- `codemods/README.md`: a section for the textField codemod.
- `MIGRATION_STATUS.md`: the `textField` row becomes In Progress, pointing at
  this plan, with the four override files. The `formFieldWrapper` row notes
  the shared overrides and the second run. The Style Overrides Reference
  block lists the four new entries.

Migrate (only when all 87 consumer files are moved):

- `MIGRATION_STATUS.md`: the `textField` row becomes Migrated, behavior
  pending, linking Deferred changes.
- `.agents/skills/design-system/SKILL.md`: move TextField from "Use DSCO for"
  to "Use MUI for", via `MuiTextField`.
- `apps/.eslintrc.js`: a `no-restricted-imports` paths entry for
  `@code-dot-org/component-library/textField` with
  `importNames: ['default', 'TextFieldProps']` and a message naming the
  codemod.

## Risks

- Three precedence regimes. apps/ injects emotion last; Storybook and
  `frontend/apps/studio` layer it, so any unlayered rule wins; the mobile
  studio build injects it first. The specificity table targets apps, where 67
  of the consumers live. A rule that loses to emotion only in apps passes the
  gate; the per-chunk apps sample is the check.
- The overrides are global. The one other MUI form part in `apps/` or
  `frontend/` is `TablePagination`'s rows-per-page select in
  `WorkshopEnrollments.tsx`: an InputBase with no FormControl, which the
  `:where(.MuiInputBase-formControl)` prefix leaves alone (a test pins it).
  The dropdown run must check Select inside a FormControl against them:
  `min-width: 18.75rem` and `position: static` on FormControl (a floating
  InputLabel needs `relative`) and the `.MuiInputBase-input` box rules will
  reach its parts. FormLabel and FormHelperText outside a FormControl read
  undefined `--cdo-field-*` properties and inherit size and colour.
  `footer.ts` still styles `.MuiInputBase-root` under the locale slot, which
  now renders SimpleDropdown; those rules match nothing.
- `slots.input` must stay the host `'input'`. MUI's styled input brings
  `width: 100%` (which beats dashboard's `input {width: 220px}`),
  `box-sizing: content-box` and its own padding and height.
- `display: contents` on the InputBase root is load-bearing for every
  consumer that sizes the input with `width: 100%` against the label.
- Eyes cover sign-up (three pages), the PL landing page in English and
  Farsi (RTL), and manage students. Any width, height or alignment drift
  shows there after merge, far from its cause.
- Lab2 forces `data-theme="Dark"`; the overrides use the legacy semantic
  tokens, so both themes resolve as today. The error text stays white in Dark.
- `dist/` is gitignored and can hold another branch's build. Rebuild before
  any apps or Storybook check.
- The sample paths assume the local seed: section 12 with students on
  `re183.teacher@example.com`. Execute confirms them before capturing.

## Deviations

- `required` reaches the input through `slotProps.input`, not InputBase's
  `required` prop. InputBase also spreads that prop onto its root, which
  rendered `<div required>`. FormControl still never receives it.
- The first legacy defect is not present today. The legacy input computes
  `disabled || props['aria-disabled']`; with `disabled` defaulting to `false`
  and no caller value that is `undefined`, which React omits, so enabled
  inputs carry no `aria-disabled`. The wrapper's rule has the same effect; a
  test pins the attribute's absence.
- No test asserts `Mui-disabled` on the label and helper. Tests assert what
  the user perceives, not class names; the dimming shows in the
  `DisabledTextField` twin, and keys on `.Mui-disabled`, not `:has()`.
- Label and helper share one type pair per size (`--cdo-field-font-size`,
  `--cdo-field-line-height`), since the legacy label and helper mixins share
  their metrics. The medium and black values sit on the FormControl root;
  the `large`, `small` and `white` variants override them.
- `MuiFormHelperText` also sets `letter-spacing: inherit`, part of
  neutralising the caption type: caption carries `0.03333em`.
- The codemod also rewrites `import {default as L}` to
  `import {MuiTextField as L}`, the named form of transform 1.
- `MIGRATION_STATUS.md` names the four override files in the row's Notes; its
  narrow columns read "`FormControl` parts" and
  "`styleOverrides/formControl.ts` et al." so the table keeps its widths. Its
  Style Overrides Reference block now lists every entry in `index.ts`,
  `MuiDivider` and `MuiFooter` included.
- Review fixes. The InputBase rules matched every InputBase, and
  `:read-only` matches a `<div>`: `TablePagination`'s select drew the field
  border, the read-only fill and a not-allowed cursor. Every rule now needs
  `.MuiInputBase-formControl`, and `:read-only` applies to `input` and
  `textarea` only, both inside `:where()`. FormControl's `align-items` and
  `gap` moved from `:where(&)`, which emotion emits at one class, to
  `@layer cdo-field`. The codemod also rewrites `vi.mock` and `doMock`
  factories.

## Outcome

This section records the whole stack: this PR and the five consumer PRs
stacked on it. On this PR alone no consumer has moved, and the status row
reads In Progress.

Consumers: all moved, none left on the legacy export. That is 79 source
files (the two `form` stories, 67 in `apps/src` and 10 in
`frontend/packages/users`) and the 8 enzyme tests that find the component by
reference. After the sweep no file in `apps/` or `frontend/` imports the
default export or `TextFieldProps` from the entry point. The legacy source
and exports still ship, `@deprecated`, until step 4 deletes them.

The chunks ran in a different order from the table above. The two form
stories went first, on their own; the rest were split by path order, not by
the scopes in the table:

| PR  | Scope                                                                                                                                                                          | Files |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| 1   | `component-library/src/form/stories` (Field, Form)                                                                                                                             | 2     |
| 2   | `apps/src/accounts`, `aiDifferentiation`, `ailab`, `applab`, `code-studio/components`, and their tests                                                                         | 23    |
| 3   | `apps/src/code-studio/pd`, `lab2`, `levelbuilder`, `lib`, `p5lab`, `quiz`, `signIn`                                                                                            | 31    |
| 4   | `apps/src/signUpFlow`, `sketchlab`, `storage`, `templates` (autocompleteInput, certificates, codeReviewGroups, manageStudents, sectionProgressV2, sections, the school inputs) | 29    |
| 5   | `apps/src/templates/sectionsRefresh`, `studentSnapshot`, `studioHomepages`, `frontend/packages/users`, and their tests                                                         | 18    |

Codemod: it rewrote the 79 source files and nothing else; each diff changes
only the import line. It left the test files untouched. "No test edits
expected" was wrong: the 8 enzyme tests that import the default export and
call `find(TextField)` (LibraryIdCopier, LibraryPublisher, AddKeyRow,
AddTableListRow, AddTableRow, AddCoteacher, SingleSectionSetUp, JoinSection)
found nothing until their import became `{MuiTextField as TextField}`.

Hand residue:

- In apps, emotion injects the `MuiFormControl-root` rule last, and it sets
  `min-width`, `margin`, `display` and `position`. A one-class consumer rule
  on the field's `className` that sets one of those now loses. Twelve
  stylesheets raise the rule to `label.x`, or, where a non-TextField element
  shares the class (`builder-common`'s `.fullWidthField`), add a rule scoped
  to `:global(.MuiFormControl-root)`.
- `WorkshopForm.module.scss` `.row > * > input` gains a branch through
  `.MuiInputBase-root`, so the registration link input keeps its 2rem
  height. `.row > * input` was not used: it would reach Checkbox inputs in
  the same rows.
- `CreatePersonalLoginTest` cleared `document.head` around each test, which
  deleted emotion's style tags and made its next insert throw. It now adds
  and removes only its own csrf meta tags.
- Dead `& > label` blocks in sketchlab's `.smallInput` and `.altTextField`
  were deleted; the legacy DOM never had that child.
- No snapshot needed updating. Ids used by UI tests (`section_code`, the
  sign-in fields, `uitest-*`) still land on the input, and
  `uitest-add-table-input` stays on the label, which `data_tab.feature`
  reaches with a descendant selector.

Verify: green; no consumer left on legacy and no legacy import found. Every
touched jest and vitest file passes except four that fail for local
environment reasons, the same before and after the change:
`LibraryPublisherTest` (stale generated `sharedConstants`),
`UsersTypeModal.test.tsx` (2 of 14, `email_preference_opt_in`, fails on the
legacy import too), and `UpdateSchoolModal.test.tsx` and
`SchoolInformation.test.tsx` (stale `@code-dot-org/core` dist).

Parity: the thirteen twins are covered by the Execute PR. The two form
stories were checked through their Storybook Vitest play functions and axe,
not by a pixel capture.

Apps parity: not checked. No local studio was reachable during the sweep, so
none of the four samples was captured. A reviewer should look at sign-in,
manage students, the Python Lab new-file prompt, the workshop catalog, and
the restyled fields named above (workshop form rows, move-enrollment dialog,
TutorVideoDialog, spritelab scene name, quiz builder fields).

Legacy source deleted (RE-238, lifecycle step 4): the DSCO `TextField.tsx`,
`textfield.module.scss`, their test and stories are gone, and the wrapper
files took the plain names. `MuiTextField.tsx` is now `TextField.tsx`, and
the same for the test and stories. `muiTextField.module.scss` is now
`textfield.module.scss`, lower-case, the DSCO sheet's path: git on a
case-insensitive checkout would commit a case-only rename under the old
path, and the import would then fail on Linux. `index.ts` exports the
wrapper as `default` and the type `TextFieldProps`, the two names the DSCO
component had, and nothing else; a test pins the runtime list. The policy
named `default`; no named `TextField` export was added, so each component
keeps one exported name. The display name is `TextField` again, as the DSCO
component's was, so Enzyme `find('TextField')` matches it. The codemod,
turned to move `MuiTextField` to the default import and `MuiTextFieldProps`
to `TextFieldProps`, rewrote all 93 consumer files in one run (two form
stories, 73 `apps/src` files, 8 enzyme tests, 10 in `frontend/packages/users`)
and reported nothing; a second run rewrote none. The five files that imported
`{MuiTextField}` unaliased now import `TextField`, their references renamed
by the transform. Hand edits: recast dropped three blank lines between JSX
siblings in `DatasetList.tsx`, which were restored; two comments in
`ailab-dataset-manager` (`CsvEditor.tsx`, `csv-editor.module.scss`) named
`MuiTextField`; prettier wrapped AutocompleteInput's longer import.
`apps/.eslintrc.js` no longer restricts imports from the entry point. The
codemod stays until the last Deferred changes row. Behavior is unchanged:
the DOM, the four shared overrides, the UI-test hooks and the eight Deferred
changes rows are as they were, and the built wrapper sheet is byte for byte
the same (`._inputRoot_s1592_1`). The entry point no longer loads the DSCO
sheet, which also carried the typography module's global `strong`, `em` and
`figcaption` rules; other component sheets carry the same rules. The tests
that compared the wrapper with the DSCO component now compare it with fixed
expectations recorded from the DSCO render before deletion. The twins keep
the DSCO story ids (`designsystem-textfield--default-text-field` and the
rest); `group-of-text-field-colors` draws its white field on a dark surface,
where the DSCO story drew it on the page background, so its Storybook
baseline changes. Eight stories for states the DSCO stories never drew sit
beside them, one per row, each with a play function that asserts computed styles:
`FilledTextFields`, `FocusVisibleTextFields`, `ErrorWithDisabledTextFields`,
`DisabledAndReadOnlyTextFields`, `NoLabelTextField`,
`SizesWithPlaceholderErrorAndIconTextFields`, `NarrowContainerTextField` and
`RequiredTextField`. Verified: the package's 69 test files, typecheck, lint
and build; the textField and form stories in Storybook Vitest with axe; the
apps jest suites for the eight enzyme tests, the dataset manager, sign-in,
sign-up, AutocompleteInput and StandardsField (21 suites, 223 tests); the
users package's 37 test files and typecheck. Apps typecheck reports no error
in a touched file beyond the stale generated `sharedConstants`.
