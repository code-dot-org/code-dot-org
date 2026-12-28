# `componentLibrary/chips`

A group of checkboxes, each drawn as a chip. [Chips](Chips.tsx) is built on
MUI's `Chip` and `FormGroup`. It replaced the DSCO component of the same name
and takes the same props.

```javascript
import {Chips} from '@code-dot-org/component-library/chips';
```

Import `Chips` from this package, not `Chip` from `@mui/material`, for a
checkbox group. The plan, its deferred changes and its deviations are in
[CHIPS_MIGRATION_TO_MUI.md](CHIPS_MIGRATION_TO_MUI.md).

## Form contract

Each chip is a real `<input type="checkbox">` inside a `<label>`. The input
is named `<name>[]` and its value is the option's `value`, so a host form
posts `name[]=value` for every checked chip and Rails reads an array. The
root `div` carries `data-testid="chips-<name>"`.

The component is controlled: `values` lists the checked values, and
`setValues` receives the next list. Checking a chip appends its value;
unchecking removes it.

With `required`, every input is `required` until one is checked, so the
browser blocks an empty submit and shows `requiredMessageText` in its
validation bubble on the first chip. Pass a localized message; without one
the component warns in the console and falls back to the English "Please
choose at least one option".

`label` renders a heading above the chips and names the group: the
`fieldset` points at it through `aria-labelledby`.

## DOM

`div.chips[data-testid="chips-<name>"]` > `fieldset[aria-labelledby]` >
(`label.groupLabel[id]`)? + `div.chipsContainer.MuiFormGroup-root` > `div` >
`label.chip.MuiChip-root` > `span.MuiChip-label` >
`input[type=checkbox][name="<name>[]"][value]` + text.

The class names other than the `Mui` ones are CSS module classes, hashed at
build time; select on `data-testid`, the input's `name`, or the `Mui`
classes. Enzyme finds the component by its display name, `Chips`, which
the wrapper sets so it survives the minified build, or by the imported
component.

## Why the MUI `Chip` is never clickable

Each chip is an MUI `Chip` with `component="label"` and no `onClick`,
`clickable`, `onDelete` or `disabled`. Any of those would make the root an
MUI `ButtonBase`, with `role="button"` and a second Tab stop beside the
checkbox, or would apply MUI's disabled opacity and drop the `not-allowed`
cursor. The native checkbox stays the only control: Tab moves from chip to
chip, Space toggles, and the focus ring is drawn on the chip.

## Props

| Prop                  | Values                      | Default   | Effect                                                                     |
| --------------------- | --------------------------- | --------- | -------------------------------------------------------------------------- |
| `name`                | string                      |           | Input name `<name>[]`; `data-testid="chips-<name>"` on the root            |
| `options`             | `{value, label}[]`          |           | One chip per option, in order                                              |
| `values`              | string[]                    |           | Checked values                                                             |
| `setValues`           | `(values) => void`          |           | Called with the next `values`                                              |
| `label`               | string                      | none      | Group heading and accessible name                                          |
| `required`            | boolean                     | `false`   | Blocks an empty submit                                                     |
| `requiredMessageText` | string                      | English   | Validation message for `required`                                          |
| `disabled`            | boolean                     | `false`   | Disables every checkbox                                                    |
| `size`                | `'xs'`, `'s'`, `'m'`, `'l'` | `'m'`     | Chip padding and text size, and heading size                               |
| `color`               | `'black'`, `'gray'`         | `'black'` | Unchecked border: `--border-neutral-solid` or `--border-neutral-secondary` |
| `textThickness`       | `'thick'`, `'thin'`         | `'thin'`  | Chip text weight: semi-bold or regular                                     |
| `className`           | string                      | none      | Added to the root `div`                                                    |

The styles follow the Figma Chip and Chip Group sets: one-line chips are
48, 40, 32 or 24px tall, and every color is a CADS token, under every brand.
Chips are at least 64px wide, which Figma does not draw, so one-character
labels stay even. A chip wider than its row wraps its text instead of
overflowing. A thin chip
carries a 1em bottom margin (0.5rem for thick), kept from the legacy type
mixins; cancel it from a parent class when chips sit in a tight layout.

For live examples, including the checked, focused, hovered and pressed
states, see DesignSystem / Chips in Storybook.
