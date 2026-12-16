import {Order} from 'blockly/javascript';

import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

export const TEXT_CONTAINS_BLOCK_TYPE = 'spritelab2_textContains';

/** True if the text has the other text in it, exactly as typed. Capital
    letters matter ("Book" doesn't contain "book"), and empty text is in
    every text. */
const definition: BlockJson = {
  type: TEXT_CONTAINS_BLOCK_TYPE,
  message0: '%1 contains %2',
  args0: [
    {type: 'input_value', name: 'TEXT', check: 'String'},
    {type: 'input_value', name: 'PART', check: 'String'},
  ],
  inputsInline: true,
  output: 'Boolean',
  style: BlockStyles.TEXT,
  tooltip:
    'True if the first text has the second text somewhere in it. Capital ' +
    'letters matter.',
};

const generator: GeneratorFunction = (block, javascript) => {
  const text = javascript.valueToCode(block, 'TEXT', Order.COMMA) || "''";
  const part = javascript.valueToCode(block, 'PART', Order.COMMA) || "''";
  return [`textContains(${text}, ${part})`, Order.FUNCTION_CALL];
};

const helperCode = [
  'function textContains(text, part) {',
  "  var whole = text === undefined || text === null ? '' : String(text);",
  "  var piece = part === undefined || part === null ? '' : String(part);",
  '  return whole.indexOf(piece) >= 0;',
  '}',
].join('\n');

export default {definition, generator, helperCode};
