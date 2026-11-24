# The color picker

One picker chooses every color a learner sets by eye in a block's field
or a side panel (`colorPicker/buildColorPicker`). A block's field opens it
in Blockly's dropdown (`blockly/fields/FieldColorPicker`); a side panel's
color is a swatch that opens it in a popover (`colorPicker/ColorField`).

## Parts

- **Swatches**: the sixteen named colors (`colorPalette`), one radio group.
- **The range**: every hue left to right, lightness from white at the top
  through the pure hue to black, at full saturation (`colorSpectrum`). One
  function gives the color at a place; the canvas is painted from it and a
  pick is read from it.
- **Opacity**: a 0 to 100 slider, for a color that has one.
- **Hex**: a box for an exact color, `#rrggbb`, or `#rrggbbaa` for a color
  with an opacity.

A color with an opacity is `#rrggbbaa`: an effect's `vec4` parameter, and
the `world_color_alpha` block. An `rgb` color is `#rrggbb` and has no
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

The map's and the Main Screen's background, the style editor, a
placement's color property in the map inspector, and the effect editor's
own knobs still use the browser's color input beside a text field.
