import * as BlocklyCore from 'blockly/core';

import {getStore} from '@cdo/apps/redux';

import {PREMADE_SONGS, premadeSongFor, premadeValue} from '../premadeSongs';
import {MusicProjectOption, openMusicPicker} from '../redux/spriteLab2Redux';

export const FIELD_MUSIC_TYPE = 'field_spritelab2_music_project';

// Shown for a Music Lab project that is not in the user's list: not loaded
// yet, deleted, or someone else's.
const UNNAMED_SONG = 'song';

export function songName(
  value: string,
  projects: MusicProjectOption[]
): string | undefined {
  return (
    premadeSongFor(value)?.name ?? projects.find(p => p.channel === value)?.name
  );
}

/**
 * The play music block's song: a ready-made song's value or a Music Lab
 * project's channel.
 */
export class MusicField extends BlocklyCore.Field<string> {
  override SERIALIZABLE = true;

  static fromJson(_options: BlocklyCore.FieldConfig) {
    return new MusicField(premadeValue(PREMADE_SONGS[0]));
  }

  protected override doClassValidation_(newValue?: unknown): string | null {
    return typeof newValue === 'string' && newValue ? newValue : null;
  }

  // The picker changes a block in the workspace, not the toolbox's copy.
  override isClickableInFlyout(): boolean {
    return false;
  }

  protected override getText_(): string {
    const projects = getStore().getState().spriteLab2?.musicProjects || [];
    return `♪ ${songName(this.getValue() || '', projects) || UNNAMED_SONG}`;
  }

  protected override showEditor_() {
    const block = this.getSourceBlock();
    if (block) {
      getStore().dispatch(openMusicPicker(block.id));
    }
  }
}
