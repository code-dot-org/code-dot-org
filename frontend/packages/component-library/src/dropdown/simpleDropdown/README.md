# `componentLibrary/dropdown/simpleDropdown`

[SimpleDropdown](SimpleDropdown.tsx) is a native `<select>` built on MUI's
`FormControl`, `FormLabel`, `NativeSelect` and `FormHelperText`. It replaced
the DSCO component of the same name and takes the same props.

```javascript
import {SimpleDropdown} from '@code-dot-org/component-library/dropdown';
import {SimpleDropdown} from '@code-dot-org/component-library/dropdown/simpleDropdown';
```

The subpath's default export is the same component. Use it, not MUI's
`Select` or `NativeSelect` directly.

It renders the legacy DOM: one `<label>`, which takes `className`, wrapping
the label text, a native `<select>` and the helper or error text. Other props
land on the `<select>`. The look comes from CdoTheme: the shared field
overrides `MuiFormControl`, `MuiFormLabel`, `MuiFormHelperText` and
`MuiInputBase`, which TextField also uses, and `MuiNativeSelect` for what
only a select has (in [styleOverrides](../../themes/code.org/styleOverrides)).
`size` xs, s, m, l and `color` black, gray, white map onto MUI's
`extraSmall`, `small`, `medium`, `large` and `primary`, `secondary`, `white`.

See [DROPDOWN_MIGRATION_TO_MUI.md](../DROPDOWN_MIGRATION_TO_MUI.md) for the
migration and the legacy behaviors kept for now. To move an import of the
interim `MuiSimpleDropdown` name, use the
[codemod](../../../codemods/README.md#simpledropdown-to-muits). For props and
examples, see DesignSystem / Dropdown / SimpleDropdown in Storybook.
