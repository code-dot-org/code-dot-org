import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

import {MAX_REMEMBERED_EXCHANGES} from '../../ai/text/chatMemory';

export const TURN_ON_MEMORY_BLOCK_TYPE = 'spritelab2_turnOnMemory';

const DEFAULT_REMEMBERED_EXCHANGES = 2;

const definition: BlockJson = {
  type: TURN_ON_MEMORY_BLOCK_TYPE,
  message0: 'turn on memory: keep last %1 questions and answers',
  args0: [
    {
      type: 'field_number',
      name: 'EXCHANGES',
      value: DEFAULT_REMEMBERED_EXCHANGES,
      min: 0,
      max: MAX_REMEMBERED_EXCHANGES,
      precision: 1,
    },
  ],
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Let the AI see what was asked and answered before, so a question can ' +
    'build on the one before it. Each question is stored with its answer, ' +
    'and 0 turns memory off.',
};

const generator: GeneratorFunction = block =>
  `turnOnMemory(${Number(block.getFieldValue('EXCHANGES'))});\n`;

export default {definition, generator};
