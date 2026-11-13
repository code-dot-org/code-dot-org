// The word a kind reads as, by the socket it is in.

import * as Blockly from 'blockly/core';
import {beforeAll, describe, expect, it} from 'vitest';

import {kindWordFor, registerEveryActorSocket} from '../kindWord';

const KIND = 'test_kind';

beforeAll(() => {
  Blockly.defineBlocksWithJsonArray([
    {type: KIND, message0: 'kind', output: 'Actor'},
    {
      type: 'test_hide',
      message0: 'hide %1',
      args0: [{type: 'input_value', name: 'ACTOR'}],
      previousConnection: null,
      nextConnection: null,
    },
    {
      type: 'test_set_parent',
      message0: 'set parent of %1 to %2',
      args0: [
        {type: 'input_value', name: 'ACTOR'},
        {type: 'input_value', name: 'VALUE'},
      ],
      previousConnection: null,
    },
    {
      type: 'test_set_targets',
      message0: 'set targets of %1 to %2',
      args0: [
        {type: 'input_value', name: 'ACTOR'},
        {type: 'input_value', name: 'VALUE'},
      ],
      previousConnection: null,
    },
    {
      type: 'test_health_of',
      message0: 'health of %1',
      args0: [{type: 'input_value', name: 'ACTOR'}],
      output: 'Number',
    },
    {
      type: 'test_on_ground',
      message0: 'is %1 on the ground',
      args0: [{type: 'input_value', name: 'ACTOR'}],
      output: 'Boolean',
    },
    {
      type: 'test_is_in',
      message0: 'is %1 in %2',
      args0: [
        {type: 'input_value', name: 'ACTOR'},
        {type: 'input_value', name: 'LIST'},
      ],
      output: 'Boolean',
    },
    {
      type: 'test_for_each',
      message0: 'each actor in %1',
      args0: [{type: 'input_value', name: 'SOURCE'}],
      previousConnection: null,
    },
  ]);
  registerEveryActorSocket('test_set_targets', 'VALUE');
});

/** The word a kind reads as in `input` of a new `parentType`. */
const wordIn = (parentType: string, input: string) => {
  const workspace = new Blockly.Workspace();
  const parent = workspace.newBlock(parentType);
  const kind = workspace.newBlock(KIND);
  parent.getInput(input)!.connection!.connect(kind.outputConnection!);
  return kindWordFor(kind);
};

describe('a kind as a value', () => {
  it('is every, alone', () => {
    expect(kindWordFor(new Blockly.Workspace().newBlock(KIND))).toBe('every');
  });

  it('is every as a statement’s subject, which runs on each', () => {
    expect(wordIn('test_hide', 'ACTOR')).toBe('every');
  });

  it('is every in a socket that takes the whole list', () => {
    expect(wordIn('test_for_each', 'SOURCE')).toBe('every');
    expect(wordIn('test_is_in', 'LIST')).toBe('every');
    expect(wordIn('test_set_targets', 'VALUE')).toBe('every');
  });

  it('is first in a socket that reads one actor', () => {
    expect(wordIn('test_health_of', 'ACTOR')).toBe('first');
    expect(wordIn('test_set_parent', 'VALUE')).toBe('first');
  });

  it('is first in a question, which asks about the first', () => {
    expect(wordIn('test_on_ground', 'ACTOR')).toBe('first');
    expect(wordIn('test_is_in', 'ACTOR')).toBe('first');
  });
});
