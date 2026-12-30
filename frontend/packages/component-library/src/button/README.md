# `componentLibrary/button`

There is one button: MUI's. The DSCO components (`Button`, `LinkButton`,
`GenericButton`) are gone, and this directory ships no code.

Import `Button` and `IconButton` straight from `@mui/material`.
[`styleOverrides/button.tsx`](../themes/code.org/styleOverrides/button.tsx) and
[`styleOverrides/iconButton.tsx`](../themes/code.org/styleOverrides/iconButton.tsx)
style them on `CdoTheme`, which every brand theme extends through
`createBrandTheme`, and [`muiAugmentation.ts`](../themes/code.org/muiAugmentation.ts)
adds the `extraSmall` size and the `tertiary`, `white` and `orange` colors.
Orange is drawn only by `contained`; outlined and text orange look like primary.
An icon-only button is square: 24, 32, 40 or 48px from `extraSmall` to `large`,
the outline included.

```tsx
import {Button} from '@mui/material';

<Button variant="contained" onClick={save}>
  Save
</Button>;
```

A link is a `Button` with `href`. For props and live examples, see
DesignSystem / Button / MuiButton in Storybook.
