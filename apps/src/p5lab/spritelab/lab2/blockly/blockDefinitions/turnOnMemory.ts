import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

import {MAX_REMEMBERED_MESSAGES} from '../../ai/text/chatMemory';

export const TURN_ON_MEMORY_BLOCK_TYPE = 'spritelab2_turnOnMemory';

const DEFAULT_REMEMBERED_MESSAGES = 4;

const definition: BlockJson = {
  type: TURN_ON_MEMORY_BLOCK_TYPE,
  message0: 'turn on memory: keep last %1 messages',
  args0: [
    {
      type: 'field_number',
      name: 'MESSAGES',
      value: DEFAULT_REMEMBERED_MESSAGES,
      min: 0,
      max: MAX_REMEMBERED_MESSAGES,
      precision: 1,
    },
  ],
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Let the AI see what was asked and answered before, so a question can ' +
    'build on the one before it. A question and its answer are two ' +
    'messages, and 0 turns memory off.',
};

const generator: GeneratorFunction = block =>
  `turnOnMemory(${Number(block.getFieldValue('MESSAGES'))});\n`;

export default {definition, generator};
