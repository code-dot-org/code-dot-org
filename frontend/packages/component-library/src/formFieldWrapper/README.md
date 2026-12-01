# `componentLibrary/formFieldWrapper`

## Consuming This Component

This package exports one styled React component: [FormFieldWrapper](FormFieldWrapper.tsx). You can import it like this:

```javascript
import FormFieldWrapper from '@code-dot-org/component-library/formFieldWrapper';
```

For guidelines on how to use these components and the features they
offer, [visit Storybook](https://code-dot-org.github.io/dsco_)
(link to be updated once code-dot-org storybook will be public.).
Or run storybook locally and go to [Design System / FormFieldWrapper](http://localhost:9001/?path=/story/designsystem-formfieldwrapper--docs).

## MUI

Its styles now also live in CdoTheme's shared field overrides,
`MuiFormControl`, `MuiFormLabel` and `MuiFormHelperText` in
[styleOverrides](../themes/code.org/styleOverrides), which
[MuiTextField](../textField/MuiTextField.tsx) composes. Its own consumers move
onto those parts in a later `formFieldWrapper` migration; see
[TEXTFIELD_MIGRATION_TO_MUI.md](../textField/TEXTFIELD_MIGRATION_TO_MUI.md).
