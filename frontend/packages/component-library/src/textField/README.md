# `componentLibrary/textField`

[TextField](TextField.tsx) is a single-line text input built from MUI form
parts. It replaced the DSCO component of the same name and takes the same
props.

```javascript
import TextField from '@code-dot-org/component-library/textField';
```

Import it from this package, not `TextField` from `@mui/material`; the types
are `TextFieldProps` from the same path.

It renders the DSCO DOM: one `<label>`, which takes `className`, wrapping
the label text, the `<input>` and the helper or error text. Other props,
`ref` included, land on the `<input>`. Enzyme finds the component by its
display name, `TextField`, or by the imported component. The look comes from
four shared field overrides in CdoTheme, one per MUI part (`MuiFormControl`,
`MuiFormLabel`, `MuiFormHelperText`, `MuiInputBase` in
[styleOverrides](../themes/code.org/styleOverrides)); `size` s, m, l and
`color` black, gray, white map onto MUI's `small`, `medium`, `large` and
`primary`, `secondary`, `white`. Black and gray follow the Figma Text Input
and Field Wrapper sets; white has no Figma value and keeps its DSCO colours.
Width, start icon, the extra-small size, the textarea type and the success and
warning helpers are not carried over; see Deferred changes in the migration
doc.

See [TEXTFIELD_MIGRATION_TO_MUI.md](TEXTFIELD_MIGRATION_TO_MUI.md) for the
migration and the DSCO behaviors kept for now. For props and examples,
including the filled, focused, disabled, read-only and error states in each
color, see DesignSystem / TextField in Storybook.
