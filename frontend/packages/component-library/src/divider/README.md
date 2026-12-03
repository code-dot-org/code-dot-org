# `componentLibrary/divider`

Use `Divider` from `@mui/material`. CdoTheme's `MuiDivider` entry
([styleOverrides/divider.ts](../themes/code.org/styleOverrides/divider.ts))
colors it `--background-neutral-quaternary`, the legacy `primary` color, and
changes nothing else, so vertical and `flexItem` dividers keep MUI's layout.

```javascript
import {Divider} from '@mui/material';
```

The override is global: it colors every MUI `Divider` rendered under
CdoTheme, labelled ones included. MUI's deprecated `light` prop no longer
lightens the line.

The DSCO `Divider` is gone, and the package no longer exports
`@code-dot-org/component-library/divider`.

See [DIVIDER_MIGRATION_TO_MUI.md](DIVIDER_MIGRATION_TO_MUI.md) for the
migration, and DesignSystem / Divider in Storybook for examples.
