# `componentLibrary/dialog`

[Dialog](Dialog.tsx) and [CustomDialog](CustomDialog.tsx) are built on MUI's
`Dialog`. They replaced the DSCO components of the same names and take the same
props.

```javascript
import {Dialog, CustomDialog} from '@code-dot-org/component-library/dialog';
```

Import `Dialog` from this package, not from `@mui/material`. Use `Dialog` in
most cases: title, description, buttons, and an optional icon or image. Use
`CustomDialog`, the bare overlay and panel, only when the content needs its
own layout; `Modal` is built on it.

Both render in MUI's portal on `document.body`, and while one is open MUI
aria-hides the rest of the page, dialogs underneath included. Styles that
reached the dialog through an ancestor do not: selectors such as
`.host .dialog`, inherited text styles, an ancestor `data-theme`. Style the
panel through `className`. It takes `data-theme` from the prop, or from the
enclosing `ThemeProvider` when there is none. The content mounts one commit
after the component that renders the dialog, so that component's mount
effects find refs into the content empty; use a ref callback, or an effect in
the content itself. A submit button in the dialog needs the `form` attribute to
reach a form around it.

MUI's focus trap moves focus into the dialog on open (to the first control, or
to the `role="dialog"` panel when nothing takes focus), wraps Tab and Shift+Tab
inside it, and returns focus to the opener on close. It does not pull focus back from outside, so an overlay MUI does not
track (apps' `BaseDialog`, a persistent drawer, a Bootstrap modal) can open over
the dialog and keep focus, as with the legacy dialog. Escape is MUI's as well:
with focus inside the top dialog it calls that dialog's `onClose`, and a
bubbling `document` or `window` listener does not see it; a capture-phase
listener still runs first. When a focused control inside the dialog is
removed, disabled or hidden and focus drops to `body`, the panel takes focus,
so Escape still reaches the dialog; focus that moved to a focusable element
outside is left alone.
Without `onClose`, Escape does nothing and passes through. Scroll lock stays
DSCO until it moves to MUI too; see Deferred changes in
[DIALOG_MIGRATION_TO_MUI.md](DIALOG_MIGRATION_TO_MUI.md).

For props and live examples, see DesignSystem / Dialog in Storybook.
