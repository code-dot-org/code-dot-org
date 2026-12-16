import {Order} from 'blockly/javascript';

import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

export const SPRITE_SAY_VALUE_BLOCK_TYPE = 'spritelab2_spriteSayValue';

/** Plain say, but SPEECH is a value input rather than a field, so a
    variable like an AI answer plugs in. The bubble lasts as long as plain
    say's. */
const definition: BlockJson = {
  type: SPRITE_SAY_VALUE_BLOCK_TYPE,
  message0: '%1 say %2',
  args0: [
    {type: 'input_value', name: 'SPRITE', check: 'Sprite'},
    {type: 'input_value', name: 'SPEECH'},
  ],
  inputsInline: true,
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip: 'Show a speech bubble holding whatever is plugged in.',
};

const generator: GeneratorFunction = (block, javascript) =>
  `spriteSayValue(${
    javascript.valueToCode(block, 'SPRITE', Order.COMMA) || '{}'
  }, ${javascript.valueToCode(block, 'SPEECH', Order.COMMA) || "''"});\n`;

const helperCode = [
  'function spriteSayValue(sprite, speech) {',
  '  spriteSay(',
  '    sprite,',
  "    speech === undefined || speech === null ? '' : String(speech)",
  '  );',
  '}',
].join('\n');

export default {definition, generator, helperCode};
