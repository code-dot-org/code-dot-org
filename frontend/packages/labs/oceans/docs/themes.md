# Oceans themes

Themes are registered in `src/themes/registry.ts`. The lab resolves the selected ID at initialization and falls back to Oceans for an unknown ID. Theme support is limited to the modes listed by each definition.

## Definition

Each definition supplies an ID, display name, supported modes, semantic color tokens, optional image roles, alt text, terms, and localized message overrides. Missing fields inherit the Oceans defaults. Add images through static imports and a registry entry; runtime file paths are not bundled by Vite.

Image roles are `background`, `yesItems`, `noItems`, and `belongsItems`. Every listed image needs alt text. Message overrides must use keys from `src/i18n/oceans.json`. Colors use six-digit hexadecimal values; text and surface must meet WCAG AA contrast.

Run the validator from a test or a small authoring script with `validateTheme(theme)`. It reports malformed IDs, unsupported modes, invalid colors, low contrast, missing alt text, and unknown message keys.

## Current limits

Rivers and Forests currently exercise color, term, and message overrides in the developer selector. They do not yet provide themed image sets. The classifier still trains on the existing fish art and trash assets. Do not use these definitions as curriculum themes until reviewed image sets are added and checked against their labels.

Fish Short and Fish Long remain Oceans-only. Their models depend on fish-part feature data, not whole-image sets.
