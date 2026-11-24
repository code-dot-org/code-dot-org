// The lab's color field: Blockly's swatch, with a picker of our own behind it.
//
// It subclasses `@blockly/field-colour`'s `FieldColour` and replaces what opens
// when you click it (`colorPicker/buildColorPicker`, which the side panel opens
// too). Everything else about an opaque color field is
// already right and worth keeping: a `colour_picker` block IS its color, painted
// edge to edge, and the same field on a statement row draws a small swatch. That
// behaviour is a hundred lines of renderer agreement (`isFullBlockField`,
// `applyColour`, `updateSize_`) that nothing here should be re-deriving.
//
// WHAT OPENS IS THE ARGUMENT. The stock grid is about seventy preset swatches,
// which is both too many to choose from and too few to choose WITH: the stock
// rules already start from colors that are not on it (`#e0484a`, `#4da3ff`), so
// it could not reproduce the value it was showing. What opens now is sixteen
// colors that have names (`colorPalette`) above the whole color range in one
// rectangle (`colorSpectrum`), with a box for a hex somebody was given. The
// swatches are the friendly path and come first; the spectrum is the escape
// hatch, not the greeting.
//
// A LEVEL MAY ASK FOR THE SWATCHES ALONE. A first lesson about color is not a
// lesson about picking one exactly, and `simpleColors` in the level data says so
// — see `setSimpleColors` below, which is how a React setting reaches a Blockly
// field in this lab (the same shape as `setModuleOpener` and friends).
//
// A FIELD MAY CARRY AN OPACITY (`alpha` in its JSON), and its value is then
// `#rrggbbaa`. It is drawn as a swatch over a checkerboard on its block rather
// than as the whole block, which a see-through color would make vanish.

import {FieldColour} from '@blockly/field-colour';
import * as Blockly from 'blockly/core';

import {buildColorPicker} from '../../colorPicker/buildColorPicker';

/** White, for a color nothing has chosen yet. */
export const DEFAULT_COLOR = '#ffffff';

const HEX = /^#[0-9a-fA-F]{6}$/;

let simpleColors = false;

/**
 * Whether the picker offers the swatches alone.
 *
 * Installed by the editor from the level's data, and read when a dropdown is
 * built rather than when a field is made — so it applies to the next click, and
 * a field built before the level was known does not have to be rebuilt.
 */
export function setSimpleColors(simple: boolean): void {
  simpleColors = simple;
}

/** What the picker is currently offering. Exported for tests. */
export const offersSpectrum = (): boolean => !simpleColors;

const HEX_ALPHA = /^#[0-9a-fA-F]{8}$/;
const SVG_NS = 'http://www.w3.org/2000/svg';
let checkers = 0;

export class FieldColorPicker extends FieldColour {
  /** The color carries an opacity, and the value is `#rrggbbaa`. */
  readonly alpha: boolean;
  /** A checkerboard under the swatch, so a see-through color shows as one. */
  private checker: SVGRectElement | null = null;

  constructor(value?: string, alpha = false) {
    // Before the base validates the value, which reads it.
    super(Blockly.Field.SKIP_SETUP);
    this.alpha = alpha;
    if (value !== undefined || alpha) {
      this.setValue(value ?? DEFAULT_COLOR);
    }
  }

  /**
   * Built by the field registry from a block's JSON, which is how every color
   * field in the lab is made — `colour_picker`'s own, the `r g b a` block's
   * preview swatch, and `world_color_alpha`'s. The base class's `fromJson`
   * would hand back a base-class field, so the registry would get the stock
   * grid however this was registered.
   */
  static override fromJson(
    options: Blockly.FieldConfig & {
      colour?: string;
      color?: string;
      alpha?: boolean;
    },
  ): FieldColorPicker {
    // Both spellings: the stock `colour_picker` JSON says `colour` and the
    // lab's own swatch helper says `color` (`domainBlocks.swatchArg`).
    const value = options.colour ?? options.color;
    const alpha = options.alpha === true;
    const valid =
      HEX.test(String(value)) || (alpha && HEX_ALPHA.test(String(value)));
    return new FieldColorPicker(valid ? value : undefined, alpha);
  }

  protected override doClassValidation_(
    newValue: string,
  ): string | null | undefined;
  protected override doClassValidation_(newValue?: string): string | null;
  protected override doClassValidation_(
    newValue?: string,
  ): string | null | undefined {
    if (!this.alpha) {
      return super.doClassValidation_(newValue);
    }
    if (typeof newValue !== 'string') {
      return null;
    }
    if (HEX_ALPHA.test(newValue)) {
      return newValue.toLowerCase();
    }
    const opaque = super.doClassValidation_(newValue);
    return opaque ? `${opaque}ff` : null;
  }

  /** A color with an opacity is a swatch on its block, never the whole block. */
  override isFullBlockField(): boolean {
    return this.alpha ? false : super.isFullBlockField();
  }

  override applyColour(): void {
    super.applyColour();
    if (!this.alpha || !this.fieldGroup_ || !this.borderRect_) {
      return;
    }
    if (!this.checker) {
      const id = `world-color-checker-${++checkers}`;
      const defs = document.createElementNS(SVG_NS, 'defs');
      const pattern = document.createElementNS(SVG_NS, 'pattern');
      pattern.setAttribute('id', id);
      pattern.setAttribute('width', '8');
      pattern.setAttribute('height', '8');
      pattern.setAttribute('patternUnits', 'userSpaceOnUse');
      for (const [x, y, fill] of [
        [0, 0, '#ffffff'],
        [4, 0, '#c8c8c8'],
        [0, 4, '#c8c8c8'],
        [4, 4, '#ffffff'],
      ] as const) {
        const cell = document.createElementNS(SVG_NS, 'rect');
        cell.setAttribute('x', String(x));
        cell.setAttribute('y', String(y));
        cell.setAttribute('width', '4');
        cell.setAttribute('height', '4');
        cell.setAttribute('fill', fill);
        pattern.appendChild(cell);
      }
      defs.appendChild(pattern);
      this.checker = document.createElementNS(SVG_NS, 'rect');
      this.checker.setAttribute('fill', `url(#${id})`);
      this.fieldGroup_.insertBefore(defs, this.borderRect_);
      this.fieldGroup_.insertBefore(this.checker, this.borderRect_);
    }
    for (const name of ['x', 'y', 'width', 'height', 'rx', 'ry']) {
      const value = this.borderRect_.getAttribute(name);
      if (value !== null) {
        this.checker.setAttribute(name, value);
      }
    }
  }

  /**
   * Open the picker under the field.
   *
   * In `DropDownDiv`, which is what every other field's editor in this lab opens
   * in: positioned under the field, arrow pointing at it, closing when you click
   * away. White, rather than the block's colors, so the picker's words are
   * legible on any block. A native `<input type="color">` was tried first and
   * cannot be placed — the browser opens its dialog wherever it likes, which in
   * Chrome is the corner of the screen.
   */
  protected override showEditor_(): void {
    const block = this.getSourceBlock() as Blockly.BlockSvg | null;
    if (!block) {
      return;
    }
    const close = () => Blockly.DropDownDiv.hideIfOwner(this);
    const picker = buildColorPicker({
      value: this.getValue() ?? DEFAULT_COLOR,
      alpha: this.alpha,
      simple: !offersSpectrum(),
      label: 'Block',
      onChange: value => this.setValue(value),
      onDone: close,
    });
    picker.element.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    });
    Blockly.DropDownDiv.getContentDiv().appendChild(picker.element);
    Blockly.DropDownDiv.setColour('#ffffff', '#c8c8c8');
    Blockly.DropDownDiv.showPositionedByField(this);
    picker.focus();
  }

  override dispose(): void {
    Blockly.DropDownDiv.hideIfOwner(this);
    super.dispose();
  }
}

/** The field type name every color field in the lab is declared under. */
export const FIELD_COLOUR_NAME = 'field_colour';

/**
 * Put this field where the stock one was.
 *
 * Registered over `field_colour` rather than added beside it, so that ONE
 * change reaches every color in the lab: the `colour_picker` block, the `r g b a`
 * block's preview swatch, and the `with default` slot on a color property. A
 * block that declares `field_colour` gets this without knowing it exists, which
 * is the point — a learner meeting sixteen colors on one block and seventy on
 * the next would be meeting two labs.
 */
export function installColorPickerField(): void {
  if (Blockly.fieldRegistry.unregister) {
    Blockly.fieldRegistry.unregister(FIELD_COLOUR_NAME);
  }
  Blockly.fieldRegistry.register(FIELD_COLOUR_NAME, FieldColorPicker);
}
