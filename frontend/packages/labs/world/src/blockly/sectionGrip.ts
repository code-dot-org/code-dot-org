// The grip at the front of each section's header that says it can be picked
// up and moved (`levelData.sectionGrips`). A picture and not a control: the
// whole header is what is dragged. Not serialized, and put on and taken off as
// the level asks.

import * as Blockly from 'blockly/core';

import {isPinnedRoot} from './pinnedRoots';

const FIELD_NAME = 'SECTION_GRIP';

const WIDTH = 8;
const HEIGHT = 14;

/** Two columns of three dots, in the white of the header's words. */
const GRIP = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" fill="#fff" fill-opacity="0.8">${[
    2, 7, 12,
  ]
    .flatMap(y => [2, 6].map(x => `<circle cx="${x}" cy="${y}" r="1.5"/>`))
    .join('')}</svg>`,
)}`;

/**
 * Put the grip first on every top block that can be moved, or, with `shown`
 * false, take it off them all. A pinned definition stays where it is, so it
 * has none.
 */
export function syncSectionGrips(
  tops: readonly Blockly.Block[],
  shown: boolean,
): void {
  for (const block of tops) {
    const input = block.inputList[0];
    if (!input || block.isShadow() || block.isInsertionMarker()) {
      continue;
    }
    const wanted =
      shown &&
      !isPinnedRoot(block.type) &&
      block.isMovable() &&
      !block.workspace.options.readOnly;
    const field = block.getField(FIELD_NAME);
    const first = input.fieldRow[0] === field;
    if (field && (!wanted || !first)) {
      input.removeField(FIELD_NAME);
    }
    if (wanted && (!field || !first)) {
      const grip = new Blockly.FieldImage(GRIP, WIDTH, HEIGHT, '');
      grip.SERIALIZABLE = false;
      input.insertFieldAt(0, grip, FIELD_NAME);
    }
    if (Boolean(field) !== wanted || (wanted && !first)) {
      (block as Blockly.BlockSvg).queueRender?.();
    }
  }
}
