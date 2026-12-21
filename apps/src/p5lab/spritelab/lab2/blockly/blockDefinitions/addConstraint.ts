import {Order} from 'blockly/javascript';

import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

export const ADD_CONSTRAINT_BLOCK_TYPE = 'spritelab2_addConstraint';

const definition: BlockJson = {
  type: ADD_CONSTRAINT_BLOCK_TYPE,
  message0: 'add constraint %1',
  args0: [{type: 'input_value', name: 'RULE', check: 'String'}],
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Add a rule the AI has to follow, like "Never mention cats." Every rule ' +
    'you add stays until the program runs again.',
};

const generator: GeneratorFunction = (block, javascript) => {
  const rule = javascript.valueToCode(block, 'RULE', Order.NONE) || "''";
  return `addConstraint(${rule});\n`;
};

export default {definition, generator};
