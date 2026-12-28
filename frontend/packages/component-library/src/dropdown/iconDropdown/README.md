# `componentLibrary/dropdown/iconDropdown`

[IconDropdown](IconDropdown.tsx) is a single-select menu whose trigger shows
the selected option's icon, built on the package's `CustomDropdown`. It
replaced the DSCO component of the same name and takes the same props.

```javascript
import {IconDropdown} from '@code-dot-org/component-library/dropdown';
import {IconDropdown} from '@code-dot-org/component-library/dropdown/iconDropdown';
```

The subpath's default export is the same component. Use it, not MUI's `Menu`
or `Select` directly.

It renders the legacy DOM on `CustomDropdown`: a MUI `FormControl` root
with `id="<name>-dropdown"` and `data-dropdown-root`, the trigger
(`id="<name>-dropdown-button"`), the in-place menu `div`, always mounted, and
the helper or error text in a `FormHelperText`.
The trigger is the `<button>` input of an `InputBase`, whose root draws no
box, showing the selected option's icon. The menu is a `ul` of `li > button`
rows; choosing an enabled row calls `onChange`, closes the menu and returns
focus to the trigger.

See [the menu family part](../DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md for the migration and the legacy behaviors
kept for now. To move an import of the interim `MuiIconDropdown` name, use
the [codemod](../../../codemods/README.md#menudropdowns-to-muits). For props
and examples, see DesignSystem / Dropdown / IconDropdown in Storybook, or
run it locally and go to
[IconDropdown](http://localhost:9001/?path=/story/designsystem-dropdown-icondropdown--default-icon-dropdown).
