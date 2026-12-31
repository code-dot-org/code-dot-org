import {generateBlocklyJson} from '@cdo/apps/music/ai/generate/generateBlocklyJson';
import {
  isPremadeValue,
  PREMADE_SONGS,
  premadeSongFor,
  premadeSources,
  premadeValue,
  songMeasures,
  songPseudocode,
} from '@cdo/apps/p5lab/spritelab/lab2/premadeSongs';

// Music Lab's packs that anyone may use.
const UNRESTRICTED_PACKS = [
  'acoustic_arcade',
  'electro',
  'groove',
  'indie',
  'pop',
  'hiphop',
  'rock',
];

describe('SpriteLab2 premadeSongs', () => {
  it('names each song once, in an unrestricted pack', () => {
    expect(PREMADE_SONGS.length).toBeGreaterThan(30);
    expect(new Set(PREMADE_SONGS.map(s => s.id)).size).toBe(
      PREMADE_SONGS.length
    );
    expect(new Set(PREMADE_SONGS.map(s => s.name)).size).toBe(
      PREMADE_SONGS.length
    );
    PREMADE_SONGS.forEach(song => {
      expect(song.id).toMatch(/^[a-z0-9-]+$/);
      expect(UNRESTRICTED_PACKS).toContain(song.pack);
    });
  });

  it('gives every part a count and sounds that differ', () => {
    PREMADE_SONGS.forEach(song =>
      song.parts.forEach(([times, ...sounds]) => {
        expect(times).toBeGreaterThan(0);
        expect(sounds.length).toBeGreaterThan(0);
        expect(new Set(sounds).size).toBe(sounds.length);
      })
    );
  });

  it('tells a ready-made song from a Music Lab project', () => {
    const song = PREMADE_SONGS[0];
    expect(isPremadeValue(premadeValue(song))).toBe(true);
    expect(premadeSongFor(premadeValue(song))).toBe(song);
    expect(isPremadeValue('GX7rXj1dxSGf9oWi56iSsg')).toBe(false);
    expect(premadeSongFor('GX7rXj1dxSGf9oWi56iSsg')).toBeUndefined();
    expect(premadeSongFor('premade:no-such-song')).toBeUndefined();
  });

  it('writes a song as pseudocode Music Lab can turn into blocks', () => {
    const song = {
      id: 'test',
      name: 'Test',
      pack: 'pop',
      parts: [
        [1, 'a'],
        [1, 'a', 'b'],
        [3, 'c'],
        [2, 'a', 'c'],
      ] as [number, ...string[]][],
    };
    expect(songPseudocode(song)).toBe(
      [
        'when_run',
        '  play "pop/a"',
        '  play_together',
        '    play "pop/a"',
        '    play "pop/b"',
        '  repeat 3',
        '    play "pop/c"',
        '  repeat 2',
        '    play_together',
        '      play "pop/a"',
        '      play "pop/c"',
      ].join('\n')
    );
    PREMADE_SONGS.forEach(each =>
      expect(() => generateBlocklyJson(songPseudocode(each))).not.toThrow()
    );
  });

  it('saves a song as a default-pack Music Lab project', () => {
    const sources = premadeSources(PREMADE_SONGS[0]);
    expect(sources.labConfig).toEqual({
      music: {blockMode: 'Simple2', packId: 'default', library: 'launch2024'},
    });
    const workspace = JSON.parse(sources.source as string);
    expect(workspace.blocks.blocks[0].type).toBe('when_run_simple2');
  });

  it('measures a song by the longest sound of each part', () => {
    const song = {
      id: 'test',
      name: 'Test',
      pack: 'pop',
      parts: [
        [2, 'long', 'short'],
        [3, 'short'],
      ] as [number, ...string[]][],
    };
    const lengths: Record<string, number> = {'pop/long': 2, 'pop/short': 0.5};
    expect(songMeasures(song, id => lengths[id])).toBe(2 * 2 + 3 * 0.5);
  });
});
