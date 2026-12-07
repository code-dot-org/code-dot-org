# `componentLibrary/dropdown/simpleDropdown`

[MuiSimpleDropdown](MuiSimpleDropdown.tsx) is the MUI version of the
deprecated DSCO [SimpleDropdown](SimpleDropdown.tsx). It takes the same props,
so moving a call site over changes only its import.

```javascript
import {MuiSimpleDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiSimpleDropdown} from '@code-dot-org/component-library/dropdown/simpleDropdown';
```

It renders the legacy DOM: one `<label>`, which takes `className`, wrapping
the label text, a native `<select>` and the helper or error text. Other props
land on the `<select>`. The look comes from CdoTheme: the shared field
overrides `MuiFormControl`, `MuiFormLabel`, `MuiFormHelperText` and
`MuiInputBase`, which TextField also uses, and `MuiNativeSelect` for what
only a select has (in [styleOverrides](../../themes/code.org/styleOverrides)).
`size` xs, s, m, l and `color` black, gray, white map onto MUI's
`extraSmall`, `small`, `medium`, `large` and `primary`, `secondary`, `white`.

The legacy component still resolves until it is deleted:

```javascript
import {SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
```

See [DROPDOWN_MIGRATION_TO_MUI.md](../DROPDOWN_MIGRATION_TO_MUI.md) for the
migration and the legacy behaviors kept for now. To move a legacy call site,
use the [codemod](../../../codemods/README.md#simpledropdown-to-muits). For
props and examples, see DesignSystem / Dropdown / MuiSimpleDropdown in
Storybook.
