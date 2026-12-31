import {useCallback, useEffect, useRef, useState} from 'react';

import {songName} from '../blockly/musicField';
import {MusicProjectOption} from '../redux/spriteLab2Redux';
import SceneMusic from '../sceneMusic';

interface NowPlaying {
  channel: string;
  /** Loading until the song is heard. */
  loading: boolean;
}

interface NamedNowPlaying extends NowPlaying {
  /** Display name; "Music" when the list cannot name the song. */
  title: string;
}

/**
 * The game's background music: plays only while `playing`, and stops when
 * that ends or the lab unmounts. A song that cannot play is skipped
 * silently.
 */
export default function useSceneMusic(
  playing: boolean,
  songs: MusicProjectOption[]
) {
  const musicRef = useRef<SceneMusic | null>(null);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  // Read through a ref so the callback identity stays stable.
  const playingRef = useRef(playing);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    if (!playing) {
      musicRef.current?.stop();
      setNowPlaying(null);
    }
  }, [playing]);
  useEffect(() => () => musicRef.current?.stop(), []);

  const playMusic = useCallback((channel: string) => {
    if (!playingRef.current || !channel) {
      return;
    }
    const music = (musicRef.current ||= new SceneMusic());
    if (music.playing === channel) {
      return;
    }
    setNowPlaying({channel, loading: true});
    music
      .play(channel)
      .then(started => {
        setNowPlaying(current => {
          if (current?.channel !== channel) {
            return current;
          }
          return started ? {channel, loading: false} : null;
        });
      })
      .catch(e => {
        console.warn('music could not play', e);
        setNowPlaying(current =>
          current?.channel === channel ? null : current
        );
      });
  }, []);

  let named: NamedNowPlaying | null = null;
  if (nowPlaying) {
    const name = songName(nowPlaying.channel, songs);
    named = {...nowPlaying, title: name || 'Music'};
  }
  return {nowPlaying: named, playMusic};
}
