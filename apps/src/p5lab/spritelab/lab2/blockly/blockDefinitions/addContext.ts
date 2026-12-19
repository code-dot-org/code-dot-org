import {Order} from 'blockly/javascript';

import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

export const ADD_CONTEXT_BLOCK_TYPE = 'spritelab2_addContext';

const definition: BlockJson = {
  type: ADD_CONTEXT_BLOCK_TYPE,
  message0: 'add context %1 %2',
  args0: [
    {type: 'field_input', name: 'LABEL'},
    {type: 'input_value', name: 'VALUE'},
  ],
  inputsInline: true,
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Tell the AI a fact about your game, such as the score. Fill in both ' +
    'the label and the value. Using a label again replaces what you told ' +
    'it before.',
};

const generator: GeneratorFunction = (block, javascript) => {
  const label = JSON.stringify(block.getFieldValue('LABEL'));
  const value = javascript.valueToCode(block, 'VALUE', Order.COMMA) || "''";
  return `addContext(${label}, ${value});\n`;
};

export default {definition, generator};
