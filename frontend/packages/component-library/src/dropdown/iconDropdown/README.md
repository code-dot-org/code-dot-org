# `componentLibrary/dropdown/iconDropdown`

[MuiIconDropdown](MuiIconDropdown.tsx) is the MUI version of the deprecated DSCO
[IconDropdown](IconDropdown.tsx). It takes the same props, so moving a call site
over changes only its import.

```javascript
import {MuiIconDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiIconDropdown} from '@code-dot-org/component-library/dropdown/iconDropdown';
```

It renders the legacy DOM on `MuiCustomDropdown`: a MUI `FormControl` root
with `id="<name>-dropdown"` and `data-dropdown-root`, the trigger
(`id="<name>-dropdown-button"`), the in-place menu `div`, always mounted, and
the helper or error text in a `FormHelperText`.
The trigger is the `<button>` input of an `InputBase`, whose root draws no
box, showing the selected option's icon. The menu is a `ul` of `li > button`
rows; choosing an enabled row calls `onChange`, closes the menu and returns
focus to the trigger.

The legacy component still resolves until it is deleted:

```javascript
import {IconDropdown} from '@code-dot-org/component-library/dropdown';
import IconDropdown from '@code-dot-org/component-library/dropdown/iconDropdown';
```

See [the menu family part](../DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md for the legacy behaviors kept for now. To move
a legacy call site, use the
[codemod](../../../codemods/README.md#menudropdowns-to-muits). For props and
examples, see DesignSystem / Dropdown / MuiIconDropdown in Storybook, or run it locally
and go to
[MuiIconDropdown](http://localhost:9001/?path=/story/designsystem-dropdown-muiicondropdown--default-icon-dropdown).
