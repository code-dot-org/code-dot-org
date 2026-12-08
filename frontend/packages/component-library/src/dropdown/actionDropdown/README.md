# `componentLibrary/dropdown/actionDropdown`

[MuiActionDropdown](MuiActionDropdown.tsx) is the MUI version of the deprecated DSCO
[ActionDropdown](ActionDropdown.tsx). It takes the same props, so moving a call site
over changes only its import.

```javascript
import {MuiActionDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiActionDropdown} from '@code-dot-org/component-library/dropdown/actionDropdown';
```

It renders the legacy DOM on `MuiCustomDropdown`: a MUI `FormControl` root
with `id="<name>-dropdown"` and `data-dropdown-root`, the trigger
(`id="<name>-dropdown-button"`), the in-place menu `div`, always mounted, and
the helper or error text in a `FormHelperText`.
The trigger is a MUI `IconButton`, or a `Button` with `useIconButton={false}`,
styled by `triggerButtonProps`. The menu is a `ul` of `li > button` rows, each
with its icon, label and optional DSCO `Tags`; choosing an enabled row calls
its `onClick`, closes the menu and returns focus to the trigger.

The legacy component still resolves until it is deleted:

```javascript
import {ActionDropdown} from '@code-dot-org/component-library/dropdown';
import ActionDropdown from '@code-dot-org/component-library/dropdown/actionDropdown';
```

See [the menu family part](../DROPDOWN_MIGRATION_TO_MUI.md#second-run-the-menu-family-re-260)
of DROPDOWN_MIGRATION_TO_MUI.md for the legacy behaviors kept for now. To move
a legacy call site, use the
[codemod](../../../codemods/README.md#menudropdowns-to-muits). For props and
examples, see DesignSystem / Dropdown / MuiActionDropdown in Storybook, or run it locally
and go to
[MuiActionDropdown](http://localhost:9001/?path=/story/designsystem-dropdown-muiactiondropdown--default-action-dropdown).
