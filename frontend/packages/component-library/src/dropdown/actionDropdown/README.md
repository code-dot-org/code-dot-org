# `componentLibrary/dropdown/actionDropdown`

[ActionDropdown](ActionDropdown.tsx) is a menu of actions built on MUI's
`IconButton` or `Button` and the package's `CustomDropdown`. It replaced the
DSCO component of the same name and takes the same props.

```javascript
import {ActionDropdown} from '@code-dot-org/component-library/dropdown';
import {ActionDropdown} from '@code-dot-org/component-library/dropdown/actionDropdown';
```

The subpath's default export is the same component. Use it, not MUI's `Menu`
directly.

It renders the legacy DOM on `CustomDropdown`: a MUI `FormControl` root
with `id="<name>-dropdown"` and `data-dropdown-root`, the trigger
(`id="<name>-dropdown-button"`) and the in-place menu `div`, always
mounted. It takes no helper or error text.
The trigger is a MUI `IconButton`, or a `Button` with `useIconButton={false}`,
styled by `triggerButtonProps`. The menu is a `ul` of `li > button` rows, each
with its icon, label and optional DSCO `Tags`; choosing an enabled row calls
its `onClick`, closes the menu and returns focus to the trigger.

See [the menu family part](../DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md for the migration and the legacy behaviors
kept for now. To move an import of the interim `MuiActionDropdown` name, use
the [codemod](../../../codemods/README.md#menudropdowns-to-muits). For props
and examples, see DesignSystem / Dropdown / ActionDropdown in Storybook, or
run it locally and go to
[ActionDropdown](http://localhost:9001/?path=/story/designsystem-dropdown-actiondropdown--default-action-dropdown).
