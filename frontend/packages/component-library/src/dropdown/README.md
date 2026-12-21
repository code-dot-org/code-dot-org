# `componentLibrary/dropdown - CustomDropdown`

### Status: `Ready for Dev`

## Consuming This Component

This package exports one styled React component: [CustomDropdown](CustomDropdown.tsx). You can import it like this:

```javascript
import {CustomDropdown} from '@code-dot-org/component-library/dropdown';
```

CustomDropdown is a dropdown with a completely customizeable dropdown container that is shown when the button is pressed. You should only use `CustomDropdown` if all other DSCO dropdowns do not have the functionality you are looking for.

For guidelines on how to use these components and the features they
offer, [visit Storybook](https://code-dot-org.github.io/dsco_)
(link to be updated once code-dot-org storybook will be public.).
Or run storybook locally and go
to [Design System / Action Dropdown](http://localhost:9001/?path=/story/designsystem-dropdown-icon-dropdown--default-icon-dropdown).

## Migration to MUI

The entry point moved to MUI in two runs. `SimpleDropdown` has moved: its
DSCO source is deleted, and [SimpleDropdown](simpleDropdown/README.md) is the
MUI version under the same name and props. Use `MuiCustomDropdown`,
`MuiActionDropdown`, `MuiCheckboxDropdown` and `MuiIconDropdown` for the menu
family; each takes the legacy props unchanged. See
[DROPDOWN_MIGRATION_TO_MUI.md](DROPDOWN_MIGRATION_TO_MUI.md) and the codemods,
[simpleDropdown-to-mui.ts](../../codemods/README.md#simpledropdown-to-muits)
and [menuDropdowns-to-mui.ts](../../codemods/README.md#menudropdowns-to-muits).
The legacy menu names are deprecated and banned in apps by ESLint; they still
resolve until they are deleted.

```javascript
import {MuiCustomDropdown} from '@code-dot-org/component-library/dropdown';
```

`MuiCustomDropdown` keeps the legacy ids and menu. The root is a MUI
`FormControl`; the field-style trigger is the `<button>` input of an
`InputBase`, whose root draws no box. Children still read and set the open
state with `useDropdownContext`. The menu sits inside the root's
`FormControl` context, so a MUI form part placed in it (`InputBase`,
`FormControlLabel`, `FormLabel`, `FormHelperText`) takes the dropdown's
error, size and colour; give such a part its own `FormControl`.

See [the menu family part](DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md and the
[codemod](../../codemods/README.md#menudropdowns-to-muits).
