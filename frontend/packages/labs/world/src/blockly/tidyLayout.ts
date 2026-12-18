// Where the top blocks of a workspace go (specs/LAZY_WORKSPACE_PLAN.md).
//
// A workspace is its top blocks — the definitions and the event hats — in
// columns, and where each one sits is the layout's to say. Only the ORDER is
// the learner's, read off where they put things: a handler dropped between
// two others goes between them, and the rest move down to make room.
//
// A FILE CANNOT LAY ITSELF OUT. The height of a stack is the renderer's answer
// and nobody else's: it depends on the theme, the font that turned up, how deep
// the values nest inside each row, and which of them a learner has collapsed.
// So the generated actors (`actors/stock/workspace`) give their handlers an
// order — distinct, deliberately overlapping positions — and the editor, which
// is the only place a renderer exists, measures what it has and puts it where
// this says, on load and after every edit.
//
// The arithmetic is here, apart from Blockly, so it can be read and tested as
// arithmetic. `tidyTopBlocks` in the editor asks the renderer for the boxes
// and makes the moves.

/** A top block's bounding box, in workspace units. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where a box is to go. */
export interface Place {
  readonly x: number;
  readonly y: number;
}

/** The top-left corner everything is laid out from. */
const ORIGIN: Place = {x: 20, y: 20};
/** Between one stack and the next down the column. */
const GAP = 32;

/**
 * Whether a block left at the top of a workspace is an orphan.
 *
 * A block that plugs into something — a row with a notch on top, a value with
 * a plug on its left — only does anything attached: on its own the generator
 * skips it and the orphan plugin grays it out. It is kept, beside the column,
 * to be dragged back, clear of the sections (`marginPlaces`). A definition or an event hat has
 * neither connection, and is what a workspace is made of. A shadow or an
 * insertion marker is Blockly's own and is never the learner's to drop.
 */
export const isFreeFloating = (block: {
  previousConnection: unknown;
  outputConnection: unknown;
  isShadow(): boolean;
  isInsertionMarker(): boolean;
}): boolean =>
  !block.isShadow() &&
  !block.isInsertionMarker() &&
  Boolean(block.previousConnection || block.outputConnection);

/**
 * Whether a top block is a section: a place in the column, with a header, a
 * chevron, a grip and a "+" below it. An orphan is not one, and neither is
 * anything of Blockly's own.
 */
export const isSection = (block: {
  previousConnection: unknown;
  outputConnection: unknown;
  isShadow(): boolean;
  isInsertionMarker(): boolean;
}): boolean =>
  !block.isShadow() && !block.isInsertionMarker() && !isFreeFloating(block);

/**
 * Place every box in ONE column, in the order the workspace already reads in.
 *
 * One column, the definition first and the handlers under it, so a file reads
 * top to bottom as one list. It was columns once — the definition alone and
 * the handlers beside it, wrapping when a column ran long — and a file you
 * had to read in two directions was harder to follow than a long one, now
 * that a long one collapses to its headers (`lazyBodies`).
 *
 * Order is taken from the boxes as they arrive, BY COLUMN: left to right, and
 * top to bottom within a column. Inside one column that is plain top to
 * bottom; a file saved when the layout made columns still reads in the order
 * it did, definition first.
 *
 * A generated actor stacks everything at one x, where this is plain
 * top-to-bottom, which is the order such a file is written in.
 *
 * `keys`, when given, IS the order — smallest first — and the positions say
 * nothing about it. The editor passes them once it has laid a file out: a
 * block keeps the place it was given, and only one the learner moved is
 * placed by where it now is (`orderKeys`).
 *
 * Returns one place per box, in the order the boxes were given.
 */
export function arrangeTopBlocks(
  boxes: readonly Box[],
  keys?: readonly number[],
): Place[] {
  const order = boxes
    .map((box, index) => ({box, index}))
    .sort((a, b) =>
      keys
        ? keys[a.index] - keys[b.index]
        : a.box.x - b.box.x || a.box.y - b.box.y,
    );

  const places: Place[] = new Array<Place>(boxes.length);
  let y = ORIGIN.y;
  for (const {box, index} of order) {
    places[index] = {x: ORIGIN.x, y};
    y += box.height + GAP;
  }
  return places;
}

/**
 * Where each orphan goes: where it is, unless a section shares its height, and
 * then just past the right end of the sections beside it.
 *
 * A section that grows or opens would otherwise slide under an orphan, and a
 * paste lands where the block was copied from, which is inside a section.
 * Only the sections beside it, and not the widest in the file: rows run wider
 * than the pane, and an orphan put past all of them was put out of sight.
 *
 * Returns one place per orphan, in the order the orphans were given.
 */
export function marginPlaces(
  sections: readonly Box[],
  orphans: readonly Box[],
): Place[] {
  return orphans.map(box => {
    const beside = sections.filter(
      section =>
        section.y < box.y + box.height && box.y < section.y + section.height,
    );
    if (beside.length === 0) {
      return {x: box.x, y: box.y};
    }
    const edge =
      Math.max(...beside.map(section => section.x + section.width)) + GAP;
    return {x: Math.max(box.x, edge), y: box.y};
  });
}

/**
 * The order to lay top blocks out in, as keys for `arrangeTopBlocks`.
 *
 * A block the layout has placed keeps that place; one it has not — new, or
 * MOVED by the learner since — is placed by where it is now, which is where
 * it was dropped. The keys are the y of each place, so a dropped block
 * compares against the places of the ones around it.
 *
 * Why not just read the positions, as the layout once did: Blockly moves
 * blocks on its own. Expanding a body connects it, and Blockly then nudges
 * apart blocks that overlap — the definition included — so a definition
 * nudged to the right read as last and was laid out at the bottom.
 */
export function orderKeys(
  ids: readonly string[],
  boxes: readonly Box[],
  placed: ReadonlyMap<string, number>,
  moved: ReadonlySet<string>,
  pinned: ReadonlySet<string> = new Set(),
): number[] {
  return ids.map((id, index) => {
    // The definition the file is about is first, whatever else says
    // (`pinnedRoots`).
    if (pinned.has(id)) {
      return -Infinity;
    }
    const held = placed.get(id);
    // A block placed by where it is goes BEFORE a block placed at that same
    // spot: an undone delete comes back at its old position, which is now
    // exactly where the block that closed up behind it sits.
    return held === undefined || moved.has(id) ? boxes[index].y - 0.5 : held;
  });
}

/**
 * The places a document's top blocks are written at, as remembered places:
 * left to right, then top to bottom, numbered — the order a file reads in
 * as it was saved, before anything has moved a block. A top block written
 * without a position is taken in the order the file lists it.
 */
export function placesOfDocument(
  tops: ReadonlyArray<{id?: string; x?: number; y?: number}>,
): Map<string, number> {
  const positioned = tops.every(
    top => typeof top.x === 'number' && typeof top.y === 'number',
  );
  const order = tops
    .map((top, index) => ({top, index}))
    .sort((a, b) =>
      positioned
        ? a.top.x! - b.top.x! || a.top.y! - b.top.y!
        : a.index - b.index,
    );
  const places = new Map<string, number>();
  order.forEach(({top}, rank) => {
    if (top.id) {
      places.set(top.id, rank);
    }
  });
  return places;
}

/**
 * Which gap a dragged header is over, among the headers it is being dragged
 * past: the number of them whose middle is above its middle.
 *
 * While a top block is dragged every section is collapsed to its header
 * (`reorderStart` in the editor), so the choice is between headers, and the
 * middle is what a person aims with — a header half over another has not yet
 * passed it.
 */
export function gapIndexFor(
  headers: ReadonlyArray<{y: number; height: number}>,
  dragged: {y: number; height: number},
): number {
  const middle = dragged.y + dragged.height / 2;
  return headers.filter(header => header.y + header.height / 2 < middle).length;
}

/**
 * Where each header goes while a dragged one is held over gap `gap`: down
 * one column from the origin, with room left at that gap for the dragged
 * header — its height and a gap of its own — so the learner sees where
 * letting go will put it.
 */
export function headerPlaces(
  heights: readonly number[],
  gap: number,
  draggedHeight: number,
): number[] {
  const places: number[] = [];
  let y = ORIGIN.y;
  heights.forEach((height, index) => {
    if (index === gap) {
      y += draggedHeight + GAP;
    }
    places.push(y);
    y += height + GAP;
  });
  return places;
}

/** The column's left edge, for moving headers while a block is dragged. */
export const COLUMN_X = ORIGIN.x;
/** …and the gap between one section and the next down it. */
export const COLUMN_GAP = GAP;

/**
 * Where the "+" between sections goes: the middle of each gap down the
 * column, and one gap's width past the last section — not above the first
 * when the first is the file's own definition, which nothing goes above
 * (`pinnedRoots`).
 *
 * `sections` are the top blocks as they stand, in any order.
 */
export function gapCenters(
  sections: ReadonlyArray<{y: number; height: number}>,
  firstIsPinned: boolean,
): number[] {
  const ordered = [...sections].sort((a, b) => a.y - b.y);
  if (ordered.length === 0) {
    return [ORIGIN.y];
  }
  const centers: number[] = [];
  if (!firstIsPinned) {
    // Half the gap above the first, but never closer to the canvas's top
    // edge than half the margin: the view scrolls no higher than the edge,
    // and a "+" at the top of the column was drawn cut in half.
    centers.push(Math.max(ordered[0].y - GAP / 2, ORIGIN.y / 2));
  }
  ordered.forEach((section, index) => {
    const bottom = section.y + section.height;
    const next = ordered[index + 1];
    centers.push(next ? (bottom + next.y) / 2 : bottom + GAP / 2);
  });
  return centers;
}
