# `componentLibrary/dropdown/checkboxDropdown`

[CheckboxDropdown](CheckboxDropdown.tsx) is a multi-select menu of checkbox
rows built on the package's `CustomDropdown`. It replaced the DSCO component
of the same name and takes the same props.

```javascript
import {CheckboxDropdown} from '@code-dot-org/component-library/dropdown';
import {CheckboxDropdown} from '@code-dot-org/component-library/dropdown/checkboxDropdown';
```

The subpath's default export is the same component. Use it, not MUI's `Menu`
or `Select` directly.

It renders the legacy DOM on `CustomDropdown`: a MUI `FormControl` root
with `id="<name>-dropdown"` and `data-dropdown-root`, the trigger
(`id="<name>-dropdown-button"`), the in-place menu `div`, always mounted, and
the helper or error text in a `FormHelperText`.
The trigger is the `<button>` input of an `InputBase`, whose root draws no
box. The menu is a `ul` of DSCO `Checkbox` rows and, unless `hideControls` is
set, a row of Select all or Clear all and Done buttons pinned below them.

See [the menu family part](../DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md for the migration and the legacy behaviors
kept for now. To move an import of the interim `MuiCheckboxDropdown` name, use
the [codemod](../../../codemods/README.md#menudropdowns-to-muits). For props
and examples, see DesignSystem / Dropdown / CheckboxDropdown in Storybook, or
run it locally and go to
[CheckboxDropdown](http://localhost:9001/?path=/story/designsystem-dropdown-checkboxdropdown--default-checkbox-dropdown).
