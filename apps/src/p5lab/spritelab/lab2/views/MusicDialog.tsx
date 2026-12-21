import {CustomDialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';
import {Button as MuiButton, IconButton as MuiIconButton} from '@mui/material';
import classNames from 'classnames';
import React, {useCallback, useEffect, useRef, useState} from 'react';

import MusicLibrary from '@cdo/apps/music/player/MusicLibrary';

import {musicProjectEditUrl, savedDate} from '../musicProjects';
import {
  isPremadeValue,
  PREMADE_LIBRARY,
  PREMADE_SONGS,
  PremadeSong,
  premadeSongFor,
  premadeValue,
  songMeasures,
} from '../premadeSongs';
import {MusicProjectOption} from '../redux/spriteLab2Redux';
import SceneMusic from '../sceneMusic';

import moduleStyles from './music-dialog.module.scss';

const TITLE = 'Pick music';
const NEW_SONG_URL = '/projects/music/new';
const MUSIC_JAM_URL = '/s/music-jam-2024';
const BEATS_PER_MEASURE = 4;
const PICTURED_PACKS = ['acoustic_arcade', 'pop', 'electro', 'rock', 'indie'];

type Tab = 'mine' | 'premade';

export type SongListStatus = 'ready' | 'loading' | 'failed';

interface MusicDialogProps {
  /** The song on the block. */
  value: string;
  signedIn: boolean;
  songs: MusicProjectOption[];
  songsStatus: SongListStatus;
  onRefresh: () => void;
  /** Saves a ready-made song as the user's own Music Lab project. */
  onRemix: (song: PremadeSong) => Promise<MusicProjectOption>;
  onChoose: (value: string) => void;
  onClose: () => void;
}

interface Preview {
  value: string;
  loading: boolean;
}

function signInUrl() {
  const here = window.location.pathname + window.location.search;
  return `/users/sign_in?user_return_to=${encodeURIComponent(here)}`;
}

function usePremadeLibrary(): MusicLibrary | null {
  const [library, setLibrary] = useState<MusicLibrary | null>(null);
  useEffect(() => {
    let canceled = false;
    MusicLibrary.loadLibrary(PREMADE_LIBRARY)
      .then(loaded => !canceled && setLibrary(loaded))
      .catch(e => console.warn('music library unavailable', e));
    return () => {
      canceled = true;
    };
  }, []);
  return library;
}

function usePreview() {
  const musicRef = useRef<SceneMusic | null>(null);
  const requestRef = useRef(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [problems, setProblems] = useState<ReadonlyMap<string, string>>(
    new Map()
  );

  const stop = useCallback(() => {
    requestRef.current++;
    musicRef.current?.stop();
    setPreview(null);
  }, []);
  useEffect(() => () => musicRef.current?.stop(), []);

  const play = useCallback((value: string) => {
    const music = (musicRef.current ||= new SceneMusic());
    if (music.playing === value) {
      return;
    }
    // SceneMusic refuses a song that failed until it is stopped.
    music.stop();
    setProblems(before => {
      const after = new Map(before);
      after.delete(value);
      return after;
    });
    const request = ++requestRef.current;
    const settle = (started: boolean) => {
      if (request !== requestRef.current) {
        return;
      }
      setPreview(started ? {value, loading: false} : null);
      if (!started) {
        const problem =
          music.emptySong === value
            ? 'This song has no sounds yet'
            : 'This song can’t play right now';
        setProblems(before => new Map(before).set(value, problem));
      }
    };
    setPreview({value, loading: true});
    music
      .play(value)
      .then(settle)
      .catch(e => {
        console.warn('song preview could not play', e);
        settle(false);
      });
  }, []);

  return {preview, problems, play, stop};
}

function duration(measures: number, bpm: number): string {
  const seconds = Math.round((measures * BEATS_PER_MEASURE * 60) / bpm);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

interface SongRowProps {
  name: string;
  detail?: string;
  imageSrc?: string;
  editUrl?: string;
  selected: boolean;
  preview: Preview | null;
  value: string;
  problem?: string;
  onSelect: (value: string) => void;
  onTogglePreview: (value: string) => void;
}

const SongRow: React.FunctionComponent<SongRowProps> = ({
  name,
  detail,
  imageSrc,
  editUrl,
  selected,
  preview,
  value,
  problem,
  onSelect,
  onTogglePreview,
}) => {
  const previewing = preview?.value === value;
  const loading = previewing && preview.loading;
  return (
    <li
      className={classNames(
        moduleStyles.song,
        selected && moduleStyles.songSelected
      )}
    >
      <button
        type="button"
        className={moduleStyles.songMain}
        aria-pressed={selected}
        onClick={() => onSelect(value)}
      >
        {imageSrc ? (
          <img className={moduleStyles.thumb} src={imageSrc} alt="" />
        ) : (
          <span
            className={classNames(moduleStyles.thumb, moduleStyles.thumbPlain)}
            aria-hidden="true"
          >
            <FontAwesomeV6Icon iconName="music" />
          </span>
        )}
        <span className={moduleStyles.songText}>
          <span className={moduleStyles.songName}>{name}</span>
          <span className={moduleStyles.songDetail}>{problem ?? detail}</span>
        </span>
      </button>
      {editUrl && (
        <MuiIconButton
          className={moduleStyles.rowButton}
          component="a"
          href={editUrl}
          target="_blank"
          rel="noopener"
          size="small"
          aria-label={`Edit ${name} in Music Lab`}
          title="Edit in Music Lab"
        >
          <FontAwesomeV6Icon iconName="pen" />
        </MuiIconButton>
      )}
      <MuiIconButton
        className={moduleStyles.rowButton}
        size="small"
        aria-label={previewing ? `Stop ${name}` : `Play ${name}`}
        onClick={() => onTogglePreview(value)}
      >
        <FontAwesomeV6Icon
          iconName={loading ? 'spinner' : previewing ? 'stop' : 'play'}
          animationType={loading ? 'spin' : undefined}
        />
      </MuiIconButton>
    </li>
  );
};

/**
 * The play music block's song picker: the user's Music Lab songs and the
 * ready-made songs, each with a preview. Always dark, as Music Lab is.
 */
const MusicDialog: React.FunctionComponent<MusicDialogProps> = ({
  value,
  signedIn,
  songs,
  songsStatus,
  onRefresh,
  onRemix,
  onChoose,
  onClose,
}) => {
  const library = usePremadeLibrary();
  const {preview, problems, play, stop} = usePreview();
  const [selected, setSelected] = useState(value);
  // null until the song list has loaded, since the first tab depends on it.
  const [tab, setTab] = useState<Tab | null>(signedIn ? null : 'premade');
  useEffect(() => {
    if (tab === null && songsStatus !== 'loading') {
      const mine = songs.length > 0 || !isPremadeValue(value);
      setTab(mine ? 'mine' : 'premade');
    }
  }, [tab, songsStatus, songs.length, value]);

  const [remix, setRemix] = useState<{
    status: 'working' | 'failed' | 'done';
    copy?: MusicProjectOption;
  } | null>(null);

  const select = useCallback(
    (song: string) => {
      setSelected(song);
      play(song);
    },
    [play]
  );
  const togglePreview = useCallback(
    (song: string) => (preview?.value === song ? stop() : play(song)),
    [preview, play, stop]
  );

  const selectedPremade = premadeSongFor(selected);
  const startRemix = useCallback(() => {
    if (!selectedPremade) {
      return;
    }
    stop();
    setRemix({status: 'working'});
    onRemix(selectedPremade)
      .then(copy => {
        setRemix({status: 'done', copy});
        setSelected(copy.channel);
        setTab('mine');
      })
      .catch(e => {
        console.warn('song could not be copied', e);
        setRemix({status: 'failed'});
      });
  }, [selectedPremade, onRemix, stop]);

  const bpm = library?.getBPM();
  const rowProps = (song: string) => ({
    value: song,
    selected: selected === song,
    preview,
    problem: problems.get(song),
    onSelect: select,
    onTogglePreview: togglePreview,
  });
  const listed = songs.some(song => song.channel === value);
  const missing = !isPremadeValue(value) && !!value && !listed;

  return (
    <div className={moduleStyles.themeScope} data-theme="Dark">
      <div className={moduleStyles.dialogHost}>
        <CustomDialog
          aria-label={TITLE}
          onClose={onClose}
          mode="dark"
          className={moduleStyles.dialog}
        >
          <div className={moduleStyles.header}>
            <h2>{TITLE}</h2>
            {tab && (
              <SegmentedButtons
                selectedButtonValue={tab}
                buttons={[
                  {label: 'My music', value: 'mine'},
                  {label: 'Ready-made music', value: 'premade'},
                ]}
                onChange={next => setTab(next as Tab)}
                size="s"
              />
            )}
          </div>
          {tab === 'mine' && remix?.status === 'done' && remix.copy && (
            <p className={moduleStyles.notice} role="status">
              Your remix of {remix.copy.name} is ready.{' '}
              <a
                href={musicProjectEditUrl(remix.copy.channel)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Edit it in Music Lab
              </a>
            </p>
          )}
          {tab === 'mine' && missing && songsStatus === 'ready' && (
            <p className={moduleStyles.notice}>
              The song on this block is not in your projects. It may be deleted,
              or it may be someone else’s. Pick a song to change it.
            </p>
          )}
          {tab === 'mine' && songs.length > 0 && (
            <div className={moduleStyles.listHeader}>
              <span>Your Music Lab projects</span>
              <MuiButton
                size="small"
                variant="text"
                disabled={songsStatus === 'loading'}
                startIcon={
                  <FontAwesomeV6Icon
                    iconName="arrows-rotate"
                    animationType={
                      songsStatus === 'loading' ? 'spin' : undefined
                    }
                  />
                }
                onClick={onRefresh}
              >
                Refresh
              </MuiButton>
            </div>
          )}
          {/* A different key per tab starts each list scrolled to its top. */}
          <div className={moduleStyles.body} key={tab ?? 'loading'}>
            {tab === null && (
              <p className={moduleStyles.status} role="status">
                Getting your projects…
              </p>
            )}
            {tab === 'premade' && (
              <ul className={moduleStyles.songs} aria-label="Ready-made music">
                {PREMADE_SONGS.map(song => {
                  const pack = library?.getFolderForFolderId(song.pack);
                  const measures =
                    library &&
                    songMeasures(song, id => library.getSoundForId(id)?.length);
                  const detail = [
                    pack?.name,
                    measures && bpm ? duration(measures, bpm) : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <SongRow
                      key={song.id}
                      name={song.name}
                      detail={detail}
                      imageSrc={library?.getPackImageUrl(song.pack)}
                      {...rowProps(premadeValue(song))}
                    />
                  );
                })}
              </ul>
            )}
            {tab === 'mine' && (
              <>
                {songs.length > 0 ? (
                  <>
                    <ul
                      className={moduleStyles.songs}
                      aria-label="Your Music Lab projects"
                    >
                      {songs.map(song => {
                        const saved = savedDate(song);
                        return (
                          <SongRow
                            key={song.channel}
                            name={song.name}
                            detail={saved && `Last edited ${saved}`}
                            editUrl={musicProjectEditUrl(song.channel)}
                            {...rowProps(song.channel)}
                          />
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <div className={moduleStyles.invite}>
                    <div className={moduleStyles.inviteArt} aria-hidden="true">
                      {PICTURED_PACKS.map(pack => {
                        const src = library?.getPackImageUrl(pack);
                        return src ? <img key={pack} src={src} alt="" /> : null;
                      })}
                    </div>
                    <h3>Make your own music</h3>
                    <p>Build a song in Music Lab. Then play it in your game.</p>
                    <div className={moduleStyles.inviteActions}>
                      {signedIn ? (
                        <MuiButton
                          variant="contained"
                          href={NEW_SONG_URL}
                          target="_blank"
                          rel="noopener"
                        >
                          Start a song
                        </MuiButton>
                      ) : (
                        <MuiButton variant="contained" href={signInUrl()}>
                          Sign in
                        </MuiButton>
                      )}
                      <MuiButton
                        variant="outlined"
                        href={MUSIC_JAM_URL}
                        target="_blank"
                        rel="noopener"
                      >
                        Try Music Jam
                      </MuiButton>
                    </div>
                    <p className={moduleStyles.hint}>
                      Or pick a{' '}
                      <button
                        type="button"
                        className={moduleStyles.linkButton}
                        onClick={() => setTab('premade')}
                      >
                        ready-made song
                      </button>
                      {signedIn && ' and remix it'}.
                    </p>
                    {signedIn ? (
                      <p className={moduleStyles.hint}>
                        {songsStatus === 'failed'
                          ? 'We couldn’t get your projects. '
                          : 'Made a song? '}
                        <button
                          type="button"
                          className={moduleStyles.linkButton}
                          disabled={songsStatus === 'loading'}
                          onClick={onRefresh}
                        >
                          {songsStatus === 'loading'
                            ? 'Looking…'
                            : 'Look again'}
                        </button>
                      </p>
                    ) : (
                      <p className={moduleStyles.hint}>
                        Sign in to keep your projects and use them here.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          <div className={moduleStyles.footer}>
            {tab === 'premade' && signedIn && selectedPremade && (
              <span className={moduleStyles.remix}>
                <MuiButton
                  variant="outlined"
                  disabled={remix?.status === 'working'}
                  onClick={startRemix}
                  title="Make your own copy to change in Music Lab"
                >
                  {remix?.status === 'working' ? 'Making your copy…' : 'Remix'}
                </MuiButton>
                {remix?.status === 'failed' && (
                  <span role="alert">That didn’t work. Try again.</span>
                )}
              </span>
            )}
            <MuiButton variant="outlined" onClick={onClose}>
              Cancel
            </MuiButton>
            <MuiButton
              variant="contained"
              disabled={!selected}
              onClick={() => onChoose(selected)}
            >
              Use this song
            </MuiButton>
          </div>
        </CustomDialog>
      </div>
    </div>
  );
};

export default MusicDialog;
