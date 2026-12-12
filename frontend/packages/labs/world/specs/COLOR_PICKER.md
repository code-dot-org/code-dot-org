# The color picker

One picker chooses every color in the lab (`colorPicker/buildColorPicker`).
A block's field opens it in Blockly's dropdown
(`blockly/fields/FieldColorPicker`). Everywhere else a color is a
`ColorField` (`colorPicker/ColorField`): the design system's text field
holding the hex, with a swatch inside its left edge that opens the picker
in a popover. That is the Actor Editor's and the Effects panel's values, a
placement's color property in the scene inspector, the scene's and the Main
Screen's background, and the style editor's color tokens and fields. An
effect node, with no room for a field, has the swatch alone
(`ColorSwatch`).

The field takes a pasted or typed hex when it is left or Enter is
pressed; one that is not a hex is said below the field and changes
nothing. A field whose emptiness means something (a scene's background)
takes empty as no color.

## Parts

- **Swatches**: the sixteen named colors (`colorPalette`), one radio group.
- **The range**: every hue left to right, lightness from white at the top
  through the pure hue to black, at full saturation (`colorSpectrum`). One
  function gives the color at a place; the canvas is painted from it and a
  pick is read from it.
- **Opacity**: a 0 to 100 slider, for a color that has one.
- **Hex**: a box for an exact color, `#rrggbb`, or `#rrggbbaa` for a color
  with an opacity.

A color with an opacity is `#rrggbbaa`: an effect's `vec4` parameter, the
`world_color_alpha` block, and a style's colors. A typed six-digit hex is
kept as typed. An `rgb` color is `#rrggbb` and has no
opacity slider or see-through swatch.

## Simple

A level whose `levelData.simpleColors` is set gets the swatches alone, in
blocks and side panels alike. A color with an opacity adds a see-through
swatch to them, so a simple picker can still choose nothing.

## Choosing

Choosing a color keeps the opacity, unless the color was fully
see-through, when it becomes opaque: a chosen color is one meant to be
seen. The see-through swatch sets the opacity to 0 and keeps the color.

A swatch clicked, or the range let go, ends picking when there is no
opacity to follow; with one, the picker stays open. Enter in the hex box
ends it. Escape or a click outside ends it at any time.

## Keyboard

Tab reaches the swatches, the range, the opacity and the hex box in turn.
Among the swatches the arrows move and choose, up and down by row, Home
and End to the first and the last. On the range, left and right turn the
hue by 5 degrees and up and down the lightness by 5 percent, Shift by 30
degrees and 20 percent. The picker opens with focus on the chosen swatch.

A hex that is not one prints why beside the box and marks the box
invalid; the color is unchanged.

## Not yet

A style token holding a CSS color that is not a hex (`transparent`,
`rgb(…)`) is shown as typed, with an empty swatch, and the field takes
only a hex in its place. No stock theme holds one.
