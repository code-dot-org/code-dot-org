# `componentLibrary/textField`

[MuiTextField](MuiTextField.tsx) is the MUI version of the deprecated DSCO
[TextField](TextField.tsx). It takes the same props, so moving a call site
over changes only its import.

```javascript
import {MuiTextField} from '@code-dot-org/component-library/textField';
```

It renders the legacy DOM: one `<label>`, which takes `className`, wrapping
the label text, the `<input>` and the helper or error text. Other props,
`ref` included, land on the `<input>`. The look comes from four shared field
overrides in CdoTheme, one per MUI part (`MuiFormControl`, `MuiFormLabel`,
`MuiFormHelperText`, `MuiInputBase` in
[styleOverrides](../themes/code.org/styleOverrides)); `size` s, m, l and
`color` black, gray, white map onto MUI's `small`, `medium`, `large` and
`primary`, `secondary`, `white`.

The legacy component still resolves until it is deleted:

```javascript
import TextField from '@code-dot-org/component-library/textField';
```

See [TEXTFIELD_MIGRATION_TO_MUI.md](TEXTFIELD_MIGRATION_TO_MUI.md) for the
migration and the legacy behaviors kept for now. To move a legacy call site,
use the [codemod](../../codemods/README.md#textfield-to-muits). For props and
examples, see DesignSystem / TextField in Storybook.
