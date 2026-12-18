# `componentLibrary/dropdown/checkboxDropdown`

[MuiCheckboxDropdown](MuiCheckboxDropdown.tsx) is the MUI version of the deprecated DSCO
[CheckboxDropdown](CheckboxDropdown.tsx). It takes the same props, so moving a call site
over changes only its import.

```javascript
import {MuiCheckboxDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiCheckboxDropdown} from '@code-dot-org/component-library/dropdown/checkboxDropdown';
```

It renders the legacy DOM on `MuiCustomDropdown`: a MUI `FormControl` root
with `id="<name>-dropdown"` and `data-dropdown-root`, the trigger
(`id="<name>-dropdown-button"`), the in-place menu `div`, always mounted, and
the helper or error text in a `FormHelperText`.
The trigger is the `<button>` input of an `InputBase`, whose root draws no
box. The menu is a `ul` of DSCO `Checkbox` rows and, unless `hideControls` is
set, a row of Select all or Clear all and Done buttons pinned below them.

The legacy component still resolves until it is deleted:

```javascript
import {CheckboxDropdown} from '@code-dot-org/component-library/dropdown';
import CheckboxDropdown from '@code-dot-org/component-library/dropdown/checkboxDropdown';
```

See [the menu family part](../DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md for the legacy behaviors kept for now. To move
a legacy call site, use the
[codemod](../../../codemods/README.md#menudropdowns-to-muits). For props and
examples, see DesignSystem / Dropdown / MuiCheckboxDropdown in Storybook, or run it locally
and go to
[MuiCheckboxDropdown](http://localhost:9001/?path=/story/designsystem-dropdown-muicheckboxdropdown--default-checkbox-dropdown).
