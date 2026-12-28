# `componentLibrary/dropdown - CustomDropdown`

### Status: `Ready for Dev`

## Consuming This Component

This package exports one styled React component: [CustomDropdown](CustomDropdown.tsx). You can import it like this:

```javascript
import {CustomDropdown} from '@code-dot-org/component-library/dropdown';
```

CustomDropdown is a dropdown with a completely customizeable dropdown container that is shown when the button is pressed. You should only use `CustomDropdown` if the other dropdowns in this package do not have the functionality you are looking for.

For guidelines on how to use these components and the features they
offer, [visit Storybook](https://code-dot-org.github.io/dsco_)
(link to be updated once code-dot-org storybook will be public.).
Or run storybook locally and go
to [Design System / Dropdown / CustomDropdown](http://localhost:9001/?path=/story/designsystem-dropdown-customdropdown--default-custom-dropdown).

## Migration to MUI

The entry point moved to MUI in two runs, and every DSCO source in it is
deleted. [SimpleDropdown](simpleDropdown/README.md), `CustomDropdown`,
[ActionDropdown](actionDropdown/README.md),
[CheckboxDropdown](checkboxDropdown/README.md) and
[IconDropdown](iconDropdown/README.md) are the MUI versions under the same
names and props. See [DROPDOWN_MIGRATION_TO_MUI.md](DROPDOWN_MIGRATION_TO_MUI.md)
and the codemods that move imports of the interim `Mui` names,
[simpleDropdown-to-mui.ts](../../codemods/README.md#simpledropdown-to-muits)
and [menuDropdowns-to-mui.ts](../../codemods/README.md#menudropdowns-to-muits).

`CustomDropdown` keeps the legacy ids and menu. The root is a MUI
`FormControl`; the field-style trigger is the `<button>` input of an
`InputBase`, whose root draws no box. Children still read and set the open
state with `useDropdownContext`. The menu sits inside the root's
`FormControl` context, so a MUI form part placed in it (`InputBase`,
`FormControlLabel`, `FormLabel`, `FormHelperText`) takes the dropdown's
error, size and colour; give such a part its own `FormControl`.

See [the menu family part](DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md for the legacy behaviors kept for now.
