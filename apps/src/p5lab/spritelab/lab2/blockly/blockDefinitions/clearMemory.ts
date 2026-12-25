import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

export const CLEAR_MEMORY_BLOCK_TYPE = 'spritelab2_clearMemory';

const definition: BlockJson = {
  type: CLEAR_MEMORY_BLOCK_TYPE,
  message0: 'clear memory',
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Forget the questions and answers so far, so the next ask AI block ' +
    'starts a fresh conversation. Your memory limit does not change.',
};

const generator: GeneratorFunction = () => 'clearMemory();\n';

export default {definition, generator};
