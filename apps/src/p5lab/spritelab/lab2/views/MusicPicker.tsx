import React, {useCallback, useEffect, useState} from 'react';

import {isSignedIn} from '@cdo/apps/templates/currentUserRedux';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';

import {
  PLAY_MUSIC_BLOCK_TYPE,
  SONG_FIELD,
} from '../blockly/blockDefinitions/playMusic';
import {copyPremadeSong, fetchMusicProjects} from '../musicProjects';
import {PremadeSong} from '../premadeSongs';
import {
  addMusicProject,
  closeMusicPicker,
  setMusicProjects,
} from '../redux/spriteLab2Redux';

import MusicDialog, {SongListStatus} from './MusicDialog';

// The picker reuses a list fetched less than this long ago.
const LIST_FRESH_MS = 60 * 1000;
// Coming back to the page with the picker open fetches again, unless the
// list is newer than this.
const RETURN_FRESH_MS = 5 * 1000;

function playMusicBlocks() {
  return (
    Blockly.getMainWorkspace()?.getBlocksByType(PLAY_MUSIC_BLOCK_TYPE, false) ??
    []
  );
}

/** The play music block's song picker, open while a block asks for it. */
const MusicPicker: React.FunctionComponent = () => {
  const dispatch = useAppDispatch();
  const blockId = useAppSelector(state => state.spriteLab2.musicPickerBlockId);
  const songs = useAppSelector(state => state.spriteLab2.musicProjects);
  const fetchedAt = useAppSelector(
    state => state.spriteLab2.musicProjectsFetchedAt
  );
  const signedIn = useAppSelector(state => isSignedIn(state.currentUser));
  const [status, setStatus] = useState<SongListStatus>('ready');
  // The block the effect below has run for. The dialog is not rendered
  // before then, so it never starts with the status from before a new fetch.
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const open = blockId !== null;

  // The blocks name their songs from the list.
  useEffect(() => {
    playMusicBlocks().forEach(block =>
      block.getField(SONG_FIELD)?.forceRerender()
    );
  }, [songs]);

  const refresh = useCallback(() => {
    setStatus('loading');
    fetchMusicProjects()
      .then(projects => {
        dispatch(setMusicProjects(projects));
        setStatus('ready');
      })
      .catch(e => {
        console.warn('music projects unavailable', e);
        setStatus('failed');
      });
  }, [dispatch]);

  useEffect(() => {
    setReadyFor(blockId);
    if (!open || !signedIn) {
      return;
    }
    if (Date.now() - fetchedAt > LIST_FRESH_MS) {
      refresh();
    }
    const onReturn = () => {
      if (!document.hidden && Date.now() - fetchedAt > RETURN_FRESH_MS) {
        refresh();
      }
    };
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [blockId, open, signedIn, fetchedAt, refresh]);

  const close = useCallback(() => dispatch(closeMusicPicker()), [dispatch]);

  const remix = useCallback(
    async (song: PremadeSong) => {
      const copy = await copyPremadeSong(song);
      dispatch(addMusicProject(copy));
      return copy;
    },
    [dispatch]
  );

  const block = blockId
    ? Blockly.getMainWorkspace()?.getBlockById(blockId)
    : null;
  useEffect(() => {
    if (open && !block) {
      close();
    }
  }, [open, block, close]);
  if (!block || readyFor !== blockId) {
    return null;
  }
  return (
    <MusicDialog
      value={block.getFieldValue(SONG_FIELD) || ''}
      signedIn={signedIn}
      songs={songs}
      songsStatus={status}
      onRefresh={refresh}
      onRemix={remix}
      onChoose={value => {
        block.setFieldValue(value, SONG_FIELD);
        close();
      }}
      onClose={close}
    />
  );
};

export default MusicPicker;
