// A choice on a hat, drawn as the block it stands for: `this ⟨▾⟩`, `any
// ⟨Coin▾⟩`, `some ⟨Coin▾⟩`, `key ⟨space▾⟩`. A dropdown still — the menu
// opens on a click and the value is the one the plain dropdown held —
// painted in the block's colour, with a word in front. Pressing it and
// moving takes out the block the choice names.
//
// For whose event it is and the actor it carries, the word, the block and
// the picture shown for `this actor` follow from where the hat is
// (`actorAbout`, which knows). For a value the event carries and the hat
// filters, the word is the value's name and the block its getter, reading
// the hat's own variable, which a hidden `eventLocal` field keeps.

import * as Blockly from 'blockly/core';

import {beginBlockDrag, beginGetterDrag} from './dragGetterOut';
import {
  CHIP_HEIGHT,
  chipGripRoom,
  drawChipGrip,
  stackChip,
} from './thisActorChip';

/**
 * What the chip names: whose event it is, the one actor it carries, or a
 * value it carries.
 */
export type ChipRole = 'subject' | 'object' | 'value';

/** How a chip on this hat reads, and what a press takes out. */
export interface ChipReading {
  /** The word before the choice — `this`, `any`, `some` — or none. */
  word: string;
  /** A picture drawn in place of the choice's own words. */
  picture?: {src: string; name: string};
  /** The block type a press takes out. */
  takes: string;
}

type Reader = (
  hat: Blockly.Block,
  role: Exclude<ChipRole, 'value'>,
) => ChipReading;
type Stander = (block: Blockly.BlockSvg, hat: Blockly.Block) => void;

let readingOf: Reader = (_hat, role) => ({
  word: '',
  takes: role === 'object' ? 'world_object_actor' : 'world_this_actor',
});
let standIn: Stander = () => {};

/**
 * Where the reading comes from, and how a block taken out is told which hat
 * it came from while it has no parent; set by `actorAbout`.
 */
export const setKindChipReading = (read: Reader, stand: Stander): void => {
  readingOf = read;
  standIn = stand;
};

/** How big the picture is drawn, square, as on the block. */
const PICTURE = 20;
/** The room between the word and the choice. */
const GAP = 4;
/** The room between the choice's box and the chip's edge. */
const EDGE = 2;
/** The room inside the choice's box, either side. */
const WELL_PAD = 4;
/** The choice's box, as Blockly draws a dropdown on a block. */
const WELL_CORNER = 4;
const WELL_OPACITY = 0.6;

interface Config extends Blockly.FieldDropdownConfig {
  role?: ChipRole;
  /** The block style the chip is painted in. */
  chipStyle?: string;
  /** For a value: the field holding the hat's variable for it… */
  local?: string;
  /** …the value's name, until that variable exists… */
  localName?: string;
  /** …and the getter a press takes out. */
  getterType?: string;
  /** The word after the choice rather than before it: `⟨(any)⟩ edge`. */
  wordAfter?: boolean;
}

export class KindChip extends Blockly.FieldDropdown {
  private readonly role: ChipRole;
  private readonly chipStyle: string;
  private readonly local: string;
  private readonly localName: string;
  private readonly getterType: string;
  private readonly wordAfter: boolean;
  private wordElement: SVGTextElement | null = null;
  private image: SVGImageElement | null = null;
  /** The box the choice sits in, so it reads as a dropdown. */
  private well: SVGRectElement | null = null;
  /** Where the box starts and ends, in the chip; off it a press takes a block. */
  private wellStart = 0;
  private wellEnd = Infinity;

  constructor(options: Blockly.MenuGenerator, config: Config = {}) {
    super(options, undefined, config);
    this.role = config.role ?? 'subject';
    this.chipStyle = config.chipStyle ?? 'sprite_blocks';
    this.local = config.local ?? '';
    this.localName = config.localName ?? '';
    this.getterType = config.getterType ?? '';
    this.wordAfter = config.wordAfter ?? false;
  }

  static override fromJson(
    options: Blockly.FieldDropdownFromJsonConfig & Config,
  ): KindChip {
    return new KindChip(options.options ?? [['', '']], options);
  }

  private reading(): ChipReading | undefined {
    const block = this.getSourceBlock();
    if (!block) {
      return undefined;
    }
    if (this.role === 'value') {
      const word = block.getField(this.local)?.getText() || this.localName;
      return {word, takes: this.getterType};
    }
    return readingOf(block, this.role);
  }

  override initView(): void {
    super.initView();
    const block = this.getSourceBlock() as Blockly.BlockSvg | null;
    const group = this.fieldGroup_;
    if (!block || !group) {
      return;
    }
    group.classList.add('worldKindChip');
    // Which surface is under the pointer: ahead of the box is a block to take
    // out, and wears a block's highlight (`thisActorChip`'s stylesheet).
    const overWord = (on: boolean) =>
      group.classList.toggle('worldChipOverWord', on);
    group.addEventListener('pointermove', event =>
      overWord(
        !block.isInFlyout &&
          !block.workspace.isReadOnly() &&
          !this.onWell(event),
      ),
    );
    group.addEventListener('pointerleave', () => overWord(false));
    // Captured, and ahead of the dropdown's own listener, which `init` binds
    // after this. Ahead of the box (the grip, the word) a press that moves
    // takes out a block and one that does not does nothing; on the box it is
    // the dropdown's.
    group.addEventListener(
      'pointerdown',
      event => {
        if (
          block.isInFlyout ||
          block.workspace.isReadOnly() ||
          this.onWell(event)
        ) {
          return;
        }
        if (this.role === 'value') {
          const id = block.getFieldValue(this.local) as string | null;
          if (!id || !this.getterType) {
            return;
          }
          event.stopImmediatePropagation();
          event.preventDefault();
          beginGetterDrag({
            workspace: block.workspace,
            variableId: id,
            getterType: this.getterType,
            event,
          });
          return;
        }
        event.stopImmediatePropagation();
        event.preventDefault();
        beginBlockDrag({
          workspace: block.workspace,
          make: workspace => {
            const taken = workspace.newBlock(
              this.reading()?.takes ?? 'world_this_actor',
            ) as Blockly.BlockSvg;
            standIn(taken, block);
            return taken;
          },
          event,
        });
      },
      {capture: true},
    );
  }

  /** Whether a press is on the box, in the chip's own units. */
  private onWell(event: PointerEvent): boolean {
    const matrix = this.fieldGroup_?.getScreenCTM();
    if (!matrix) {
      return false;
    }
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    return point.x >= this.wellStart && point.x <= this.wellEnd;
  }

  protected override render_(): void {
    super.render_();
    const group = this.fieldGroup_;
    const text = this.textElement_;
    const reading = this.reading();
    if (!group || !text || !reading) {
      return;
    }
    const constants = this.getConstants()!;
    const measure = (element: SVGTextElement) =>
      Blockly.utils.dom.getFastTextWidth(
        element,
        constants.FIELD_TEXT_FONTSIZE,
        constants.FIELD_TEXT_FONTWEIGHT,
        constants.FIELD_TEXT_FONTFAMILY,
      );
    const pad = this.borderRect_ ? constants.FIELD_BORDER_RECT_X_PADDING : 0;
    // The dropdown's own content, as it laid it out from `pad`.
    let own = this.size_.width - 2 * pad;
    const oldHeight = this.size_.height;
    const height = CHIP_HEIGHT;
    const middle = height / 2;
    // The grip, when chips wear one, ahead of everything else.
    const room = chipGripRoom(this.getSourceBlock());
    drawChipGrip(group, room, pad, middle);

    let wellX = EDGE + room;
    if (reading.word) {
      if (!this.wordElement) {
        this.wordElement = Blockly.utils.dom.createSvgElement(
          Blockly.utils.Svg.TEXT,
          {class: 'blocklyText'},
        );
        group.insertBefore(this.wordElement, text);
      }
      this.wordElement.textContent = reading.word;
      if (!this.wordAfter) {
        this.wordElement.setAttribute('x', String(pad + room));
        wellX = pad + room + measure(this.wordElement) + GAP;
      }
    } else {
      this.wordElement?.remove();
      this.wordElement = null;
    }
    if (!this.well) {
      this.well = Blockly.utils.dom.createSvgElement(Blockly.utils.Svg.RECT, {
        class: 'worldChipWell',
        rx: WELL_CORNER,
        ry: WELL_CORNER,
      });
      group.insertBefore(this.well, this.wordElement ?? text);
    }

    let x = wellX + WELL_PAD;
    if (reading.picture) {
      // The choice's own words give way to the picture; the arrow stays.
      // Laid out as Blockly lays out a picture option's arrow: anchored at
      // its end, which leaves room either side of the glyph.
      this.getTextContent().nodeValue = '';
      own = measure(text);
      text.setAttribute('text-anchor', 'end');
      text.setAttribute('x', String(pad + own));
      if (!this.image) {
        this.image = Blockly.utils.dom.createSvgElement(
          Blockly.utils.Svg.IMAGE,
          {height: PICTURE, width: PICTURE},
          group,
        );
      }
      this.image.setAttributeNS(
        Blockly.utils.dom.XLINK_NS,
        'xlink:href',
        reading.picture.src,
      );
      this.image.setAttribute('x', String(x));
      this.image.setAttribute('y', String(middle - PICTURE / 2));
      x += PICTURE;
    } else {
      this.image?.remove();
      this.image = null;
    }

    const shift = x - pad;
    const theirs = this as unknown as {
      imageElement?: SVGImageElement | null;
      svgArrow?: SVGElement | null;
    };
    // A kind's picture is drawn as the option's size, which is larger than
    // the chip's; drawn at the chip's instead, the words after it move up.
    let shrink = 0;
    const option = theirs.imageElement;
    if (option && option.style.display !== 'none') {
      shrink = Math.max(0, Number(option.getAttribute('width')) - PICTURE);
      option.setAttribute('width', String(PICTURE));
      option.setAttribute('height', String(PICTURE));
      option.setAttribute('y', String(middle - PICTURE / 2));
      option.setAttribute('transform', `translate(${shift}, 0)`);
      own -= shrink;
    }
    text.setAttribute('transform', `translate(${shift - shrink}, 0)`);
    if (theirs.svgArrow) {
      theirs.svgArrow.setAttribute(
        'transform',
        `translate(${shift}, ${middle - oldHeight / 2}) ${
          theirs.svgArrow.getAttribute('transform') ?? ''
        }`,
      );
    }
    text.setAttribute('y', String(middle));
    if (this.wordElement) {
      this.wordElement.setAttribute('y', String(middle));
      const baseline = text.getAttribute('dominant-baseline');
      if (baseline) {
        this.wordElement.setAttribute('dominant-baseline', baseline);
      }
    }

    const wellWidth = x + own + WELL_PAD - wellX;
    this.wellStart = wellX;
    // What is ahead of the box is a block's to drag, and says so as one does.
    for (const element of [this.borderRect_, this.wordElement]) {
      if (element) {
        element.style.cursor = 'grab';
      }
    }
    this.wellEnd = wellX + wellWidth;
    this.well.setAttribute('x', String(wellX));
    this.well.setAttribute('y', String(EDGE));
    this.well.setAttribute('width', String(wellWidth));
    this.well.setAttribute('height', String(height - 2 * EDGE));
    this.size_.width = wellX + wellWidth + EDGE;
    // …and a word after the box, where the chip goes on to hold it.
    if (this.wordAfter && this.wordElement) {
      this.wordElement.setAttribute('x', String(this.wellEnd + GAP));
      this.size_.width = this.wellEnd + GAP + measure(this.wordElement) + pad;
    }
    this.size_.height = height;
    this.positionBorderRect_();
    stackChip(this.getSourceBlock(), this.fieldGroup_, this.borderRect_);
    this.applyColour();
  }

  /**
   * Painted as the block it names, the actor colour with its word white,
   * around the choice painted as any dropdown on a block is.
   */
  override applyColour(): void {
    const block = this.getSourceBlock() as Blockly.BlockSvg | null;
    const style = block?.workspace.getTheme().blockStyles[this.chipStyle];
    if (this.borderRect_ && style) {
      // As styles: an editable field's rect is painted white by stylesheet,
      // which outranks an attribute.
      this.borderRect_.style.fill = style.colourPrimary;
      this.borderRect_.style.stroke = style.colourTertiary;
      this.borderRect_.style.fillOpacity = '1';
    }
    if (this.well) {
      this.well.style.fill = '#fff';
      this.well.style.fillOpacity = String(WELL_OPACITY);
    }
    if (this.wordElement) {
      this.wordElement.style.fill = '#fff';
    }
  }
}

/** The name a block's JSON asks for this field by. */
export const KIND_CHIP = 'field_kind_chip';

let registered = false;

/** Register the field, once. */
export function registerKindChip(): void {
  if (registered) {
    return;
  }
  registered = true;
  Blockly.fieldRegistry.register(KIND_CHIP, KindChip as never);
}
