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

// Under the pointer, the part of a chip that is a block to take out wears what
// a block does there in the flyout, Blockly's selected stroke: all of this
// chip and of an event's named value (`worldEventLocal`), and a dropdown
// chip's word but not its box (`worldChipOverWord`, `kindChip`). The box
// alone keeps a dropdown's own white outline, the chip's edge none. Important, since a chip's border is
// stroked inline (`kindChip.applyColour`); registered at import, since a rule
// registered after the first workspace is injected is never read.
Blockly.Css.register(`
.blocklyDraggable:not(.blocklyDisabled) .worldThisActorChip:hover > rect.blocklyFieldRect,
.blocklyDraggable:not(.blocklyDisabled) .worldEventLocal:hover > rect.blocklyFieldRect,
.blocklyDraggable:not(.blocklyDisabled) .worldKindChip.worldChipOverWord > rect.blocklyFieldRect {
  stroke: #fc3 !important;
  stroke-width: 3px !important;
}
.blocklyDraggable:not(.blocklyDisabled) .worldKindChip.worldChipOverWord > rect.worldChipWell {
  stroke: none !important;
}
.blocklyDraggable:not(.blocklyDisabled) .worldKindChip:not(.worldChipOverWord):hover > rect.blocklyFieldRect {
  stroke: none !important;
}
`);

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

/** The grip's dots: two columns of three, this far apart and this big. */
const GRIP_STEP = 3.5;
const GRIP_DOT = 1;
/** The room a grip takes at the front of a chip, its gap after it included. */
const GRIP_ROOM = GRIP_STEP + 2 * GRIP_DOT + GAP;

/** Whether chips wear a grip (`levelData.chipGrips`); set by the editor. */
let chipGrips = false;
/** Whether chips sit on a stack (`levelData.chipStacks`); set by the editor. */
let chipStacks = false;

/** Say whether chips wear a grip. Their fields must be re-rendered after. */
export const setChipGrips = (on: boolean): void => {
  chipGrips = on;
};

/** Say whether chips sit on a stack. Their fields must be re-rendered after. */
export const setChipStacks = (on: boolean): void => {
  chipStacks = on;
};

/** In the flyout a press takes the whole hat, and read-only nothing is taken. */
const takesOut = (block: Blockly.Block | null): boolean =>
  !!block && !block.isInFlyout && !block.workspace.isReadOnly();

/** The room a chip on `block` gives its grip, or 0 where it has none. */
export const chipGripRoom = (block: Blockly.Block | null): number =>
  chipGrips && takesOut(block) ? GRIP_ROOM : 0;

/** The chips drawn under a chip on a stack, and how far down each is. */
const STACK_LAYERS = 2;
const STACK_STEP = 2;

/** How far a chip on `block` reaches below its own edge, or 0 with no stack. */
export const chipStackDepth = (block: Blockly.Block | null): number =>
  chipStacks && takesOut(block) ? STACK_LAYERS * STACK_STEP : 0;

const stacks = new WeakMap<SVGGElement, SVGUseElement[]>();

/**
 * Put copies of a chip's `rect` behind it, each further straight down and
 * darker, and raise the chip so the lowest sits where the chip did; with no
 * stack, take them off. Call after the rect is placed: the copies follow it
 * as it changes.
 */
export function stackChip(
  block: Blockly.Block | null,
  group: SVGGElement | null,
  rect: SVGRectElement | null,
): void {
  if (!group || !rect) {
    return;
  }
  const depth = chipStackDepth(block);
  let layers = stacks.get(group);
  // A property apart from the `transform` the renderer places the field by.
  group.style.translate = depth ? `0 ${-depth}px` : '';
  if (!depth) {
    layers?.forEach(layer => layer.remove());
    stacks.delete(group);
    return;
  }
  if (!rect.id) {
    rect.id = Blockly.utils.idGenerator.getNextUniqueId();
  }
  if (!layers) {
    layers = [];
    for (let layer = STACK_LAYERS; layer > 0; layer--) {
      const copy = Blockly.utils.dom.createSvgElement(
        'use' as unknown as Blockly.utils.Svg<SVGUseElement>,
        {
          class: 'worldChipStack',
          transform: `translate(0, ${layer * STACK_STEP})`,
        },
      );
      copy.style.filter = `brightness(${1 - 0.15 * layer})`;
      layers.push(copy);
    }
    stacks.set(group, layers);
  }
  for (const layer of layers) {
    layer.setAttribute('href', `#${rect.id}`);
    group.insertBefore(layer, rect);
  }
}

const grips = new WeakMap<SVGGElement, SVGGElement>();

/**
 * Draw the grip in a chip's `group`, its first dot column at `x` and its
 * middle row on `middle`; with no room, take it off.
 */
export function drawChipGrip(
  group: SVGGElement,
  room: number,
  x: number,
  middle: number,
): void {
  let grip = grips.get(group);
  if (!room) {
    grip?.remove();
    grips.delete(group);
    return;
  }
  if (!grip) {
    grip = Blockly.utils.dom.createSvgElement(Blockly.utils.Svg.G, {
      class: 'worldChipGrip',
      fill: '#fff',
      'fill-opacity': '0.8',
    });
    grip.style.cursor = 'grab';
    for (const row of [-1, 0, 1]) {
      for (const column of [0, 1]) {
        Blockly.utils.dom.createSvgElement(
          Blockly.utils.Svg.CIRCLE,
          {
            cx: GRIP_DOT + column * GRIP_STEP,
            cy: row * GRIP_STEP,
            r: GRIP_DOT,
          },
          grip,
        );
      }
    }
    grips.set(group, grip);
  }
  // Over the chip's own rectangle, under everything else.
  group.insertBefore(grip, group.firstChild?.nextSibling ?? null);
  grip.setAttribute('transform', `translate(${x}, ${middle})`);
}

/**
 * Make room for the grip at the front of a chip laid out without one: its
 * width grown, and each of `moved` (placed by `x`) put that much further on.
 */
export function gripChip(
  block: Blockly.Block | null,
  group: SVGGElement | null,
  size: Blockly.utils.Size,
  moved: ReadonlyArray<SVGElement | null>,
  pad: number,
): void {
  if (!group) {
    return;
  }
  const room = chipGripRoom(block);
  for (const element of room ? moved : []) {
    element?.setAttribute(
      'x',
      String(Number(element.getAttribute('x') ?? 0) + room),
    );
  }
  size.width += room;
  drawChipGrip(group, room, pad, size.height / 2);
}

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
      this.gripped();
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
    this.gripped();
  }

  /** The grip or stack, when chips wear one, and the chip around it. */
  private gripped(): void {
    const pad = Number(this.textElement_?.getAttribute('x')) || GAP;
    gripChip(
      this.getSourceBlock(),
      this.fieldGroup_,
      this.size_,
      [this.textElement_, this.image],
      pad,
    );
    this.positionBorderRect_();
    stackChip(this.getSourceBlock(), this.fieldGroup_, this.borderRect_);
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
