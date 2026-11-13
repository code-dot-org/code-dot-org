// A shadow left at the top of a workspace, which nothing can select or
// delete, is taken away (`useSectionWorkspace.sweepLooseShadows`).

import * as Blockly from 'blockly/core';
import {beforeAll, describe, expect, it} from 'vitest';

import {sweepLooseShadows} from '../useSectionWorkspace';

beforeAll(() => {
  Blockly.defineBlocksWithJsonArray([
    {type: 'test_value', message0: 'value', output: null},
    {
      type: 'test_holder',
      message0: 'hold %1',
      args0: [{type: 'input_value', name: 'IN'}],
    },
  ]);
});

describe('a loose shadow', () => {
  it('is taken away, and a shadow in its socket is kept', () => {
    const workspace = new Blockly.Workspace();
    const holder = workspace.newBlock('test_holder');
    holder.getInput('IN')!.connection!.setShadowState({type: 'test_value'});
    const loose = workspace.newBlock('test_value');
    loose.setShadow(true);

    expect(sweepLooseShadows(workspace)).toBe(true);
    expect(loose.isDeadOrDying()).toBe(true);
    expect(holder.getInputTargetBlock('IN')?.isShadow()).toBe(true);
    expect(workspace.getTopBlocks(false)).toEqual([holder]);
  });

  it('says so when there is none', () => {
    const workspace = new Blockly.Workspace();
    workspace.newBlock('test_holder');
    expect(sweepLooseShadows(workspace)).toBe(false);
  });
});
