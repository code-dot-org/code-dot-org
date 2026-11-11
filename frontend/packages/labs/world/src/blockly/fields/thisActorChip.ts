// `this actor` in an actor's event hat, drawn as the `this actor` block is:
// the actor colour, white words, and the actor's picture where there is one
// (`actorAbout`). The hat says whose event it hears in words, not a socket
// (`eventSubject`); this makes those words look like the value they stand
// for, without taking one.
//
// Not saved: what it shows follows from the file the hat is in. Pressing it
// and moving takes out a `this actor` block, as a value's chip takes out its
// getter (`eventLocal`).

import * as Blockly from 'blockly/core';

import {beginBlockDrag} from './dragGetterOut';

/** The block a press takes out. */
const THIS_ACTOR_BLOCK = 'world_this_actor';

/** How big the picture is drawn, square, as on the block. */
const PICTURE = 20;
/** The room between the words and the picture, and after the picture. */
const GAP = 4;
/** How tall every chip on a hat is, picture or not, so a row's chips match. */
export const CHIP_HEIGHT = PICTURE + 2 * GAP;

/** Make a chip `CHIP_HEIGHT` tall, its words on the new middle line. */
export const heightenChip = (
  size: Blockly.utils.Size,
  text: SVGTextElement | null,
): number => {
  size.height = Math.max(size.height, CHIP_HEIGHT);
  const middle = size.height / 2;
  text?.setAttribute('y', String(middle));
  return middle;
};

/** The kind's picture and name, when the chip has one to show. */
export type ChipPicture = (
  block: Blockly.Block,
) => {src: string; name: string} | undefined;

let pictureOf: ChipPicture = () => undefined;

/** Where the picture comes from; set by `actorAbout`, which knows. */
export const setChipPicture = (lookup: ChipPicture): void => {
  pictureOf = lookup;
};

interface Config extends Blockly.FieldConfig {
  /** The block style the chip is painted in. */
  chipStyle?: string;
}

export class ThisActorChip extends Blockly.Field<string> {
  override SERIALIZABLE = false;
  override EDITABLE = false;

  private readonly chipStyle: string;
  private image: SVGImageElement | null = null;
  private shown: string | undefined;

  constructor(config: Config = {}) {
    super('this actor', null, config);
    this.chipStyle = config.chipStyle ?? 'sprite_blocks';
  }

  static override fromJson(options: Config): ThisActorChip {
    return new ThisActorChip(options);
  }

  private picture() {
    const block = this.getSourceBlock();
    return block ? pictureOf(block) : undefined;
  }

  /** `this` beside the picture, as on the block; else the words it holds. */
  protected override getText_(): string {
    return this.picture() ? 'this' : (this.getValue() ?? '');
  }

  override initView(): void {
    super.initView();
    const block = this.getSourceBlock() as Blockly.BlockSvg | null;
    const group = this.fieldGroup_;
    if (!block || !group) {
      return;
    }
    group.classList.add('worldThisActorChip');
    group.style.cursor = 'grab';
    // Before the block's own listener: a press here is a block taken out,
    // not the hat dragged. In the flyout the hat itself is what is taken.
    group.addEventListener('pointerdown', event => {
      if (block.isInFlyout || block.workspace.isReadOnly()) {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      beginBlockDrag({
        workspace: block.workspace,
        make: workspace =>
          workspace.newBlock(THIS_ACTOR_BLOCK) as Blockly.BlockSvg,
        event,
      });
    });
  }

  protected override render_(): void {
    super.render_();
    const group = this.fieldGroup_;
    const picture = this.picture();
    if (!group) {
      return;
    }
    if (!picture) {
      this.image?.remove();
      this.image = null;
      this.shown = undefined;
      heightenChip(this.size_, this.textElement_);
      this.positionBorderRect_();
      return;
    }
    if (!this.image) {
      this.image = Blockly.utils.dom.createSvgElement(
        Blockly.utils.Svg.IMAGE,
        {height: PICTURE, width: PICTURE},
        group,
      );
    }
    if (this.shown !== picture.src) {
      this.image.setAttributeNS(
        Blockly.utils.dom.XLINK_NS,
        'xlink:href',
        picture.src,
      );
      this.shown = picture.src;
    }
    // The padding either side of the words, which the picture keeps after it.
    const pad = Number(this.textElement_?.getAttribute('x')) || GAP;
    const wordsEnd = this.size_.width - pad;
    this.size_.width = wordsEnd + GAP + PICTURE + pad;
    const middle = heightenChip(this.size_, this.textElement_);
    this.image.setAttribute('x', String(wordsEnd + GAP));
    this.image.setAttribute('y', String(middle - PICTURE / 2));
    this.positionBorderRect_();
  }

  /** Painted as the block is: its style's colour, its words white. */
  override applyColour(): void {
    const block = this.getSourceBlock() as Blockly.BlockSvg | null;
    const style = block?.workspace.getTheme().blockStyles[this.chipStyle];
    if (this.borderRect_ && style) {
      this.borderRect_.setAttribute('fill', style.colourPrimary);
      this.borderRect_.setAttribute('stroke', style.colourTertiary);
      this.borderRect_.style.fillOpacity = '1';
    }
    if (this.textElement_) {
      this.textElement_.style.fill = '#fff';
    }
  }

  protected override doClassValidation_(value?: unknown): string | null {
    return typeof value === 'string' ? value : null;
  }
}

/** The name a block's JSON asks for this field by. */
export const THIS_ACTOR_CHIP = 'field_this_actor_chip';

let registered = false;

/** Register the field, once. */
export function registerThisActorChip(): void {
  if (registered) {
    return;
  }
  registered = true;
  Blockly.fieldRegistry.register(THIS_ACTOR_CHIP, ThisActorChip as never);
}
