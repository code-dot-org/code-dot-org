import {Order} from 'blockly/javascript';

import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

export const SET_PERSONA_BLOCK_TYPE = 'spritelab2_setPersona';

const definition: BlockJson = {
  type: SET_PERSONA_BLOCK_TYPE,
  message0: 'set persona to %1',
  args0: [{type: 'input_value', name: 'PERSONA', check: 'String'}],
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Give the AI a character to answer as, like "a grumpy wizard." The last ' +
    'persona set before an ask AI block is the one it uses.',
};

const generator: GeneratorFunction = (block, javascript) => {
  const persona = javascript.valueToCode(block, 'PERSONA', Order.NONE) || "''";
  return `setPersona(${persona});\n`;
};

export default {definition, generator};
