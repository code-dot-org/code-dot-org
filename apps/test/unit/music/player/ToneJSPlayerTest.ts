import LabMetricsReporter from '@cdo/apps/lab2/Lab2MetricsReporter';
import SoundCache from '@cdo/apps/music/player/SoundCache';
import ToneJSPlayer from '@cdo/apps/music/player/ToneJSPlayer';

jest.mock('tone', () => {
  const node = () => ({
    connect: jest.fn(),
    toDestination: jest.fn(),
    dispose: jest.fn(),
    wet: {value: 0},
  });
  return {
    Filter: jest.fn(node),
    PingPongDelay: jest.fn(node),
    Transport: {
      bpm: {value: 120},
      start: jest.fn(),
      stop: jest.fn(),
      cancel: jest.fn(),
    },
    getContext: () => ({state: 'suspended'}),
    start: jest.fn(() => Promise.resolve()),
  };
});

describe('ToneJSPlayer', () => {
  let audioSession: {type: string};
  let player: ToneJSPlayer;

  beforeEach(() => {
    audioSession = {type: 'auto'};
    Object.defineProperty(navigator, 'audioSession', {
      value: audioSession,
      configurable: true,
    });
    player = new ToneJSPlayer(120, {} as SoundCache, {} as LabMetricsReporter);
  });

  afterEach(() => {
    delete (navigator as {audioSession?: unknown}).audioSession;
  });

  it('leaves the audio session type alone until audio starts', () => {
    expect(audioSession.type).toBe('auto');
  });

  it('uses the playback audio session type while a song plays', async () => {
    await player.start();
    expect(audioSession.type).toBe('playback');

    player.stop();
    expect(audioSession.type).toBe('auto');
  });

  it('sets the playback type as soon as the context is asked to start', () => {
    player.startContextIfNeeded();
    expect(audioSession.type).toBe('playback');
  });

  it('plays where the browser has no audio session', async () => {
    delete (navigator as {audioSession?: unknown}).audioSession;
    await expect(player.start()).resolves.toBeUndefined();
  });
});
