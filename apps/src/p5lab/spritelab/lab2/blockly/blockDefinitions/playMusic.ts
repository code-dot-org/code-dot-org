import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

import {FIELD_MUSIC_TYPE} from '../musicField';

export const PLAY_MUSIC_BLOCK_TYPE = 'spritelab2_playMusic';
export const SONG_FIELD = 'SONG';

const definition: BlockJson = {
  type: PLAY_MUSIC_BLOCK_TYPE,
  message0: 'play music %1',
  args0: [{type: FIELD_MUSIC_TYPE, name: SONG_FIELD}],
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Play a song, repeating, while the game plays. ' +
    'A song that is already playing keeps playing.',
};

const generator: GeneratorFunction = block =>
  `playMusic(${JSON.stringify(block.getFieldValue(SONG_FIELD))});\n`;

export default {definition, generator};
