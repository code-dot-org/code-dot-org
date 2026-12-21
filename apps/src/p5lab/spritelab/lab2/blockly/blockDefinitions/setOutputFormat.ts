import {Order} from 'blockly/javascript';

import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

export const SET_OUTPUT_FORMAT_BLOCK_TYPE = 'spritelab2_setOutputFormat';

const definition: BlockJson = {
  type: SET_OUTPUT_FORMAT_BLOCK_TYPE,
  message0: 'set output format to %1',
  args0: [{type: 'input_value', name: 'FORMAT', check: 'String'}],
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Tell the AI how to shape its answer, like "one short sentence." The ' +
    'last format set before an ask AI block is the one it uses. The AI ' +
    'ignores the format when it is picking from answer choices.',
};

const generator: GeneratorFunction = (block, javascript) => {
  const format = javascript.valueToCode(block, 'FORMAT', Order.NONE) || "''";
  return `setOutputFormat(${format});\n`;
};

export default {definition, generator};
