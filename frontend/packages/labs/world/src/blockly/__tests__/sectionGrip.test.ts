// The grips: on a section's header (`sectionGrip`, `levelData.sectionGrips`)
// and on a hat's chips (`fields/thisActorChip`, `levelData.chipGrips`), and
// the stack a chip may sit on instead (`levelData.chipStacks`).

import * as Blockly from 'blockly/core';
import {beforeAll, describe, expect, it} from 'vitest';

import {syncBodyToggles} from '../bodyToggle';
import {
  chipGripRoom,
  chipStackDepth,
  setChipGrips,
  setChipStacks,
} from '../fields/thisActorChip';
import {syncSectionGrips} from '../sectionGrip';

describe('a section’s grip', () => {
  beforeAll(() => {
    Blockly.defineBlocksWithJsonArray([
      {type: 'grip_hat', message0: 'when', nextStatement: null},
      {type: 'grip_row', message0: 'row', previousStatement: null},
      {type: 'world_actor', message0: 'define actor', nextStatement: null},
    ]);
  });

  const workspace = () => {
    const space = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(
      {
        blocks: {
          languageVersion: 0,
          blocks: [
            {type: 'world_actor', id: 'root'},
            {
              type: 'grip_hat',
              id: 'hat',
              next: {block: {type: 'grip_row', id: 'row'}},
            },
          ],
        },
      },
      space,
    );
    return space;
  };
  const firstFields = (space: Blockly.Workspace) =>
    Object.fromEntries(
      space
        .getTopBlocks(false)
        .map(top => [top.id, top.inputList[0].fieldRow[0]?.name ?? '']),
    );

  it('goes first on a section that moves, ahead of its chevron', () => {
    const space = workspace();
    syncSectionGrips(space.getTopBlocks(false), true);
    syncBodyToggles(
      space.getTopBlocks(false),
      () => false,
      () => {},
    );
    syncSectionGrips(space.getTopBlocks(false), true);
    // The definition is pinned in place, so nothing says it can be moved.
    expect(firstFields(space)).toEqual({root: '', hat: 'SECTION_GRIP'});
    expect(space.getBlockById('hat')!.inputList[0].fieldRow[1].name).toBe(
      'BODY_TOGGLE',
    );
  });

  it('is not part of the file, and comes off when the level says', () => {
    const space = workspace();
    const before = Blockly.serialization.workspaces.save(space);
    syncSectionGrips(space.getTopBlocks(false), true);
    expect(Blockly.serialization.workspaces.save(space)).toEqual(before);
    syncSectionGrips(space.getTopBlocks(false), false);
    expect(space.getBlockById('hat')!.getField('SECTION_GRIP')).toBeNull();
  });
});

describe('a chip’s grip', () => {
  it('has room on a chip in the workspace, when the level says', () => {
    const space = new Blockly.Workspace();
    const block = space.newBlock('grip_hat');
    setChipGrips(false);
    expect(chipGripRoom(block)).toBe(0);
    setChipGrips(true);
    expect(chipGripRoom(block)).toBeGreaterThan(0);
    // In the flyout a press takes the whole hat; read-only, nothing.
    block.isInFlyout = true;
    expect(chipGripRoom(block)).toBe(0);
    block.isInFlyout = false;
    space.setIsReadOnly(true);
    expect(chipGripRoom(block)).toBe(0);
    setChipGrips(false);
  });
});

describe('a chip’s stack', () => {
  it('reaches past a chip in the workspace, when the level says', () => {
    const space = new Blockly.Workspace();
    const block = space.newBlock('grip_hat');
    setChipStacks(false);
    expect(chipStackDepth(block)).toBe(0);
    setChipStacks(true);
    expect(chipStackDepth(block)).toBeGreaterThan(0);
    expect(chipGripRoom(block)).toBe(0);
    block.isInFlyout = true;
    expect(chipStackDepth(block)).toBe(0);
    block.isInFlyout = false;
    space.setIsReadOnly(true);
    expect(chipStackDepth(block)).toBe(0);
    setChipStacks(false);
  });
});
