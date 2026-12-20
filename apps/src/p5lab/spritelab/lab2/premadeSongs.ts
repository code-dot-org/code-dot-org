// Ready-made songs for the play music block, written with Music Lab's
// unrestricted sound packs.

import {ProjectSources} from '@cdo/apps/lab2/types';
import {generateBlocklyJson} from '@cdo/apps/music/ai/generate/generateBlocklyJson';
import {BlockMode, DEFAULT_PACK} from '@cdo/apps/music/constants';

/** How many times, then the sounds that play together each time. */
export type SongPart = [times: number, ...sounds: string[]];

export interface PremadeSong {
  /** Saved in blocks, so it must never change. */
  id: string;
  name: string;
  /** The library pack every sound comes from. */
  pack: string;
  parts: SongPart[];
}

/** The sound library the songs were written for. */
export const PREMADE_LIBRARY = 'launch2024';

// Channel ids never contain a colon, so none starts with this.
const PREMADE_PREFIX = 'premade:';

export const premadeValue = (song: PremadeSong) => PREMADE_PREFIX + song.id;

export const isPremadeValue = (value: string) =>
  value.startsWith(PREMADE_PREFIX);

export function premadeSongFor(value: string): PremadeSong | undefined {
  if (!isPremadeValue(value)) {
    return undefined;
  }
  const id = value.slice(PREMADE_PREFIX.length);
  return PREMADE_SONGS.find(song => song.id === id);
}

/** The song as Music Lab's song pseudocode (see generateBlocklyJson). */
export function songPseudocode(song: PremadeSong): string {
  const lines = ['when_run'];
  song.parts.forEach(([times, ...sounds]) => {
    let indent = '  ';
    if (times > 1) {
      lines.push(`${indent}repeat ${times}`);
      indent += '  ';
    }
    if (sounds.length > 1) {
      lines.push(`${indent}play_together`);
      indent += '  ';
    }
    sounds.forEach(sound =>
      lines.push(`${indent}play "${song.pack}/${sound}"`)
    );
  });
  return lines.join('\n');
}

/** The song as a Music Lab project would save it. */
export function premadeSources(song: PremadeSong): ProjectSources {
  return {
    source: generateBlocklyJson(songPseudocode(song)),
    labConfig: {
      music: {
        blockMode: BlockMode.SIMPLE2,
        packId: DEFAULT_PACK,
        library: PREMADE_LIBRARY,
      },
    },
  };
}

/** The song's length in measures, given each sound's length. */
export function songMeasures(
  song: PremadeSong,
  lengthOf: (soundId: string) => number | undefined
): number {
  return song.parts.reduce(
    (total, [times, ...sounds]) =>
      total +
      times *
        Math.max(0, ...sounds.map(s => lengthOf(`${song.pack}/${s}`) ?? 0)),
    0
  );
}

export const PREMADE_SONGS: readonly PremadeSong[] = [
  // Acoustic Arcade: one-measure sounds.
  {
    id: 'sunny-start',
    name: 'Sunny Start',
    pack: 'acoustic_arcade',
    parts: [
      [4, 'drum_beat_cabana', 'ukulele_shine'],
      [4, 'drum_beat_cabana', 'bass_float', 'ukulele_shine'],
      [4, 'drum_beat_cabana', 'bass_float', 'ukulele_knot', 'synth_round'],
      [2, 'drum_beat_cabana', 'bass_bounce', 'ukulele_slide'],
      [2, 'drum_beat_cabana', 'bass_bounce', 'ukulele_slide', 'chimes'],
      [4, 'drum_beat_hands', 'bass_float', 'ukulele_shine', 'guitar_flower'],
      [4, 'drum_beat_hands', 'bass_bounce', 'ukulele_knock', 'synth_round'],
      [4, 'bass_float', 'ukulele_knot'],
      [4, 'drum_beat_cabana', 'bass_float', 'ukulele_shine', 'synth_round'],
      [3, 'drum_beat_cabana', 'ukulele_slide'],
      [1, 'drum_beat_cabana', 'ukulele_slide', 'bongo_roll'],
    ],
  },
  {
    id: 'castle-quest',
    name: 'Castle Quest',
    pack: 'acoustic_arcade',
    parts: [
      [4, 'synth_castle'],
      [4, 'drum_beat_trees', 'synth_castle'],
      [4, 'drum_beat_trees', 'bass_giant', 'synth_castle'],
      [4, 'drum_beat_trees', 'bass_giant', 'lead_violins'],
      [2, 'drum_beat_trees', 'bass_stamp', 'synth_castle', 'lead_violins'],
      [2, 'drum_beat_trees', 'bass_stamp', 'synth_castle', 'sleigh_bells'],
      [4, 'bass_giant', 'lead_violins'],
      [4, 'drum_beat_conga', 'bass_giant', 'synth_castle', 'guitar_path'],
      [4, 'drum_beat_conga', 'bass_stamp', 'lead_violins', 'guitar_path'],
      [3, 'drum_beat_trees', 'bass_giant', 'synth_castle'],
      [1, 'bass_giant', 'synth_castle', 'vibra_verb'],
    ],
  },
  {
    id: 'cloud-hop',
    name: 'Cloud Hop',
    pack: 'acoustic_arcade',
    parts: [
      [2, 'drum_beat_hands'],
      [2, 'drum_beat_hands', 'bass_bounce'],
      [4, 'drum_beat_hands', 'bass_bounce', 'synth_cloud'],
      [4, 'drum_beat_hands', 'bass_bounce', 'synth_round'],
      [4, 'drum_beat_wobble', 'bass_seesaw', 'synth_cloud', 'ukulele_knock'],
      [2, 'bass_seesaw', 'synth_cloud'],
      [2, 'bass_seesaw', 'synth_cloud', 'chimes'],
      [4, 'drum_beat_hands', 'bass_bounce', 'synth_round', 'lead_swoop'],
      [4, 'drum_beat_wobble', 'bass_bounce', 'synth_cloud', 'ukulele_knock'],
      [4, 'drum_beat_hands', 'bass_seesaw', 'synth_round'],
      [3, 'drum_beat_hands', 'bass_bounce'],
      [1, 'drum_beat_hands', 'bongo_roll'],
    ],
  },
  {
    id: 'space-garden',
    name: 'Space Garden',
    pack: 'acoustic_arcade',
    parts: [
      [4, 'synth_cosmic'],
      [4, 'drum_beat_sweep', 'synth_cosmic'],
      [4, 'drum_beat_sweep', 'bass_elevator', 'synth_cosmic'],
      [4, 'drum_beat_sweep', 'bass_elevator', 'lead_zaps'],
      [4, 'drum_beat_sweep', 'bass_float', 'synth_cosmic', 'synth_tines'],
      [2, 'bass_elevator', 'synth_tines'],
      [2, 'bass_elevator', 'synth_tines', 'wheel_spoke'],
      [4, 'drum_beat_wobble', 'bass_elevator', 'synth_cosmic', 'lead_zaps'],
      [4, 'drum_beat_wobble', 'bass_float', 'synth_tines', 'lead_swoop'],
      [4, 'drum_beat_sweep', 'bass_elevator', 'synth_cosmic'],
      [4, 'drum_beat_sweep', 'synth_cosmic'],
    ],
  },
  {
    id: 'rubber-road',
    name: 'Rubber Road',
    pack: 'acoustic_arcade',
    parts: [
      [2, 'drum_beat_wobble'],
      [2, 'drum_beat_wobble', 'bass_seesaw'],
      [4, 'drum_beat_wobble', 'bass_seesaw', 'synth_rubber'],
      [4, 'drum_beat_wobble', 'bass_seesaw', 'guitar_path'],
      [4, 'drum_beat_conga', 'bass_stamp', 'synth_rubber', 'guitar_path'],
      [4, 'drum_beat_conga', 'bass_stamp', 'guitar_window'],
      [2, 'synth_rubber'],
      [2, 'synth_rubber', 'bass_seesaw', 'vibra_verb'],
      [4, 'drum_beat_wobble', 'bass_seesaw', 'synth_rubber', 'guitar_window'],
      [4, 'drum_beat_conga', 'bass_stamp', 'guitar_path', 'ukulele_knock'],
      [3, 'drum_beat_wobble', 'bass_seesaw', 'synth_rubber'],
      [1, 'drum_beat_wobble', 'bass_seesaw', 'bongo_roll'],
    ],
  },
  {
    id: 'treasure-trail',
    name: 'Treasure Trail',
    pack: 'acoustic_arcade',
    parts: [
      [4, 'guitar_handle'],
      [4, 'drum_beat_conga', 'guitar_handle'],
      [4, 'drum_beat_conga', 'bass_stamp', 'guitar_handle'],
      [4, 'drum_beat_conga', 'bass_stamp', 'guitar_window'],
      [4, 'drum_beat_conga', 'bass_bounce', 'guitar_flower', 'ukulele_knot'],
      [4, 'drum_beat_cabana', 'bass_bounce', 'guitar_handle', 'lead_violins'],
      [2, 'guitar_flower', 'ukulele_knot'],
      [2, 'guitar_flower', 'ukulele_knot', 'sleigh_bells'],
      [4, 'drum_beat_conga', 'bass_stamp', 'guitar_window', 'ukulele_shine'],
      [4, 'drum_beat_cabana', 'bass_stamp', 'guitar_handle', 'lead_violins'],
      [4, 'drum_beat_conga', 'guitar_handle'],
    ],
  },
  {
    id: 'tiny-robots',
    name: 'Tiny Robots',
    pack: 'acoustic_arcade',
    parts: [
      [2, 'synth_tines'],
      [2, 'synth_tines', 'wheel_spoke'],
      [4, 'drum_beat_wobble', 'synth_tines'],
      [4, 'drum_beat_wobble', 'bass_bounce', 'synth_tines'],
      [4, 'drum_beat_wobble', 'bass_bounce', 'lead_zaps'],
      [4, 'drum_beat_sweep', 'bass_elevator', 'synth_tines', 'lead_swoop'],
      [4, 'drum_beat_sweep', 'bass_elevator', 'synth_rubber', 'lead_zaps'],
      [4, 'bass_bounce', 'synth_tines'],
      [4, 'drum_beat_wobble', 'bass_bounce', 'synth_tines', 'lead_zaps'],
      [4, 'drum_beat_sweep', 'bass_elevator', 'synth_rubber', 'lead_swoop'],
      [3, 'drum_beat_wobble', 'synth_tines'],
      [1, 'synth_tines', 'vibra_verb'],
    ],
  },
  {
    id: 'count-to-win',
    name: 'Count to Win',
    pack: 'acoustic_arcade',
    parts: [
      [4, 'drum_beat_hands'],
      [1, 'drum_beat_hands', 'bass_bounce', 'vocal_12345'],
      [1, 'drum_beat_hands', 'bass_bounce', 'vocal_67'],
      [2, 'drum_beat_hands', 'bass_bounce', 'ukulele_knock'],
      [4, 'drum_beat_hands', 'bass_bounce', 'ukulele_knock', 'synth_round'],
      [1, 'drum_beat_cabana', 'bass_float', 'vocal_12345'],
      [1, 'drum_beat_cabana', 'bass_float', 'vocal_67'],
      [2, 'drum_beat_cabana', 'bass_float', 'ukulele_shine'],
      [4, 'drum_beat_cabana', 'bass_float', 'ukulele_shine', 'lead_swoop'],
      [4, 'bass_bounce', 'synth_round'],
      [1, 'drum_beat_hands', 'bass_bounce', 'synth_round', 'vocal_12345'],
      [1, 'drum_beat_hands', 'bass_bounce', 'synth_round', 'vocal_67'],
      [2, 'drum_beat_hands', 'bass_bounce', 'synth_round', 'ukulele_knock'],
      [4, 'drum_beat_cabana', 'bass_float', 'ukulele_knock', 'lead_swoop'],
      [3, 'drum_beat_hands', 'bass_bounce'],
      [1, 'drum_beat_hands', 'bongo_roll'],
    ],
  },
  {
    id: 'waterfall-cave',
    name: 'Waterfall Cave',
    pack: 'acoustic_arcade',
    parts: [
      [1, 'waterfall', 'synth_cloud'],
      [3, 'synth_cloud'],
      [4, 'bass_giant', 'synth_cloud'],
      [4, 'drum_beat_trees', 'bass_giant', 'synth_cloud'],
      [4, 'drum_beat_trees', 'bass_giant', 'lead_violins'],
      [4, 'drum_beat_trees', 'bass_elevator', 'synth_cloud', 'guitar_flower'],
      [1, 'waterfall', 'bass_giant', 'guitar_flower'],
      [3, 'bass_giant', 'guitar_flower'],
      [4, 'drum_beat_sweep', 'bass_giant', 'lead_violins', 'synth_cosmic'],
      [4, 'drum_beat_sweep', 'bass_elevator', 'synth_cloud', 'guitar_flower'],
      [4, 'drum_beat_trees', 'bass_giant', 'synth_cloud'],
      [3, 'synth_cloud'],
      [1, 'synth_cloud', 'chimes'],
    ],
  },
  {
    id: 'victory-lap',
    name: 'Victory Lap',
    pack: 'acoustic_arcade',
    parts: [
      [2, 'drum_beat_conga', 'bongo_roll'],
      [2, 'drum_beat_conga', 'bass_stamp'],
      [4, 'drum_beat_conga', 'bass_stamp', 'ukulele_knock', 'lead_swoop'],
      [4, 'drum_beat_conga', 'bass_stamp', 'ukulele_slide', 'synth_castle'],
      [4, 'drum_beat_cabana', 'bass_bounce', 'guitar_window', 'lead_swoop'],
      [4, 'drum_beat_cabana', 'bass_bounce', 'ukulele_knock', 'lead_violins'],
      [2, 'drum_beat_hands', 'ukulele_slide'],
      [2, 'drum_beat_hands', 'ukulele_slide', 'sleigh_bells'],
      [4, 'drum_beat_conga', 'bass_stamp', 'ukulele_knock', 'synth_castle'],
      [4, 'drum_beat_cabana', 'bass_bounce', 'guitar_window', 'lead_violins'],
      [3, 'drum_beat_conga', 'bass_stamp', 'lead_swoop'],
      [1, 'drum_beat_conga', 'bass_stamp', 'chimes'],
    ],
  },

  // The other packs: two-measure sounds.
  {
    id: 'neon-runner',
    name: 'Neon Runner',
    pack: 'electro',
    parts: [
      [2, 'drum_beat_club'],
      [2, 'drum_beat_club', 'bass_synth_blocks'],
      [4, 'drum_beat_club', 'bass_synth_blocks', 'synth_sleek'],
      [2, 'drum_beat_edm', 'bass_synth_blocks', 'guitar_code'],
      [2, 'drum_beat_edm', 'bass_synth_candy', 'guitar_code', 'synth_sleek'],
      [2, 'bass_synth_candy', 'synth_sleek'],
      [4, 'drum_beat_edm', 'bass_synth_blocks', 'synth_sleek', 'guitar_shine'],
      [2, 'drum_beat_club', 'bass_synth_blocks'],
    ],
  },
  {
    id: 'laser-maze',
    name: 'Laser Maze',
    pack: 'electro',
    parts: [
      [1, 'alien'],
      [2, 'drum_beat_sharp', 'synth_wiggle'],
      [4, 'drum_beat_sharp', 'bass_synth_chips', 'synth_wiggle'],
      [2, 'drum_beat_strobe', 'bass_synth_chips', 'guitar_shimmy'],
      [2, 'drum_beat_strobe', 'bass_synth_nails', 'guitar_shimmy'],
      [2, 'bass_synth_nails', 'synth_cave'],
      [4, 'drum_beat_sharp', 'bass_synth_chips', 'synth_wiggle', 'synth_cave'],
      [2, 'drum_beat_strobe', 'bass_synth_nails', 'guitar_shimmy'],
      [1, 'drum_beat_sharp', 'synth_wiggle'],
    ],
  },
  {
    id: 'pixel-party',
    name: 'Pixel Party',
    pack: 'electro',
    parts: [
      [2, 'drum_beat_cowbell'],
      [2, 'drum_beat_cowbell', 'bass_synth_soda_pop'],
      [4, 'drum_beat_cowbell', 'bass_synth_soda_pop', 'guitar_melody'],
      [4, 'drum_beat_shake', 'bass_synth_pop_rocks', 'guitar_moment'],
      [2, 'drum_beat_tom', 'guitar_melody'],
      [4, 'drum_beat_cowbell', 'bass_synth_soda_pop', 'guitar_melody'],
      [2, 'drum_beat_shake', 'bass_synth_pop_rocks', 'guitar_moment'],
      [2, 'drum_beat_cowbell', 'bass_synth_soda_pop'],
    ],
  },
  {
    id: 'robot-factory',
    name: 'Robot Factory',
    pack: 'electro',
    parts: [
      [2, 'drum_beat_noise'],
      [2, 'drum_beat_noise', 'bass_synth_hammer'],
      [4, 'drum_beat_noise', 'bass_synth_hammer', 'synth_cave'],
      [4, 'drum_beat_sync', 'bass_synth_duct_tape', 'guitar_reveal'],
      [2, 'drum_beat_pause', 'bass_synth_hammer'],
      [
        4,
        'drum_beat_noise',
        'bass_synth_hammer',
        'synth_cave',
        'guitar_reveal',
      ],
      [2, 'drum_beat_sync', 'bass_synth_duct_tape'],
      [1, 'drum_beat_noise'],
      [1, 'boom_impact'],
    ],
  },
  {
    id: 'star-glider',
    name: 'Star Glider',
    pack: 'electro',
    parts: [
      [2, 'guitar_shine'],
      [2, 'drum_beat_swirl', 'guitar_shine'],
      [4, 'drum_beat_swirl', 'bass_synth_glitter', 'guitar_shine'],
      [4, 'drum_beat_fashion', 'bass_synth_foam', 'synth_sleek'],
      [2, 'bass_synth_glitter', 'guitar_shine'],
      [
        4,
        'drum_beat_swirl',
        'bass_synth_glitter',
        'guitar_shine',
        'synth_sleek',
      ],
      [2, 'drum_beat_fashion', 'bass_synth_sand', 'guitar_melody'],
      [2, 'drum_beat_swirl', 'guitar_shine'],
    ],
  },
  {
    id: 'funky-forest',
    name: 'Funky Forest',
    pack: 'groove',
    parts: [
      [2, 'drum_beat_congas'],
      [2, 'drum_beat_congas', 'funky_bass'],
      [4, 'groovy_beat', 'funky_bass', 'clav_bounce'],
      [4, 'groovy_alternate_beat', 'funky_bass', 'guitar_bird'],
      [2, 'drum_beat_congas', 'rhodes_bounce'],
      [4, 'groovy_beat', 'funky_bass', 'clav_bounce', 'rhodes_bounce'],
      [2, 'groovy_alternate_beat', 'funky_bass', 'guitar_bird'],
      [2, 'drum_beat_congas', 'funky_bass'],
    ],
  },
  {
    id: 'disco-dash',
    name: 'Disco Dash',
    pack: 'groove',
    parts: [
      [2, 'drum_kit_disco'],
      [2, 'drum_kit_disco', 'boom_bass'],
      [4, 'drum_kit_disco', 'boom_bass', 'guitar_high_riff'],
      [4, 'drum_kit_disco', 'boom_bass', 'synth_funk'],
      [1, 'boom_bass', 'guitar_rainbow'],
      [1, 'boom_bass', 'guitar_rainbow', 'crash_reverse'],
      [4, 'drum_kit_disco', 'boom_bass', 'guitar_high_riff', 'synth_funk'],
      [2, 'drum_kit_disco', 'boom_bass', 'guitar_rainbow'],
      [2, 'drum_kit_disco'],
    ],
  },
  {
    id: 'beach-walk',
    name: 'Beach Walk',
    pack: 'groove',
    parts: [
      [2, 'reggaeton_beat'],
      [2, 'reggaeton_beat', 'reggaeton_bass'],
      [4, 'reggaeton_beat', 'reggaeton_bass', 'guitar_cloud'],
      [
        4,
        'reggaeton_alternate_beat',
        'reggaeton_alternate_bass',
        'rhodes_chipper',
      ],
      [2, 'reggaeton_bass', 'guitar_cloud'],
      [4, 'reggaeton_beat', 'reggaeton_bass', 'guitar_cloud', 'rhodes_chipper'],
      [2, 'reggaeton_alternate_beat', 'reggaeton_alternate_bass'],
      [2, 'reggaeton_beat'],
    ],
  },
  {
    id: 'city-stroll',
    name: 'City Stroll',
    pack: 'groove',
    parts: [
      [2, 'organ_walker'],
      [2, 'drum_beat_patter', 'organ_walker'],
      [4, 'drum_beat_patter', 'bass_sub_stroll', 'organ_walker'],
      [4, 'drum_beat_knock', 'bass_sub_saunter', 'rhodes_startup'],
      [2, 'bass_sub_stroll', 'rhodes_surprise'],
      [
        4,
        'drum_beat_patter',
        'bass_sub_stroll',
        'organ_walker',
        'guitar_thread',
      ],
      [2, 'drum_beat_knock', 'bass_sub_saunter', 'rhodes_startup'],
      [2, 'drum_beat_patter', 'organ_walker'],
    ],
  },
  {
    id: 'bubble-machine',
    name: 'Bubble Machine',
    pack: 'groove',
    parts: [
      [2, 'drum_beat_machine'],
      [2, 'drum_beat_machine', 'bass_sub_pogo'],
      [4, 'drum_beat_machine', 'bass_sub_pogo', 'guitar_funnel'],
      [4, 'syncopated_beat', 'bass_sub_bike', 'rhodes_bounce'],
      [1, 'drum_beat_flam', 'bass_sub_pogo'],
      [1, 'drum_beat_flam', 'bass_sub_pogo', 'laser'],
      [
        4,
        'drum_beat_machine',
        'bass_sub_pogo',
        'guitar_funnel',
        'rhodes_bounce',
      ],
      [2, 'syncopated_beat', 'bass_sub_bike'],
      [2, 'drum_beat_machine'],
    ],
  },
  {
    id: 'morning-bike-ride',
    name: 'Morning Bike Ride',
    pack: 'indie',
    parts: [
      [2, 'guitar_clean_strum'],
      [2, 'drum_beat_tap', 'guitar_clean_strum'],
      [4, 'drum_beat_straight', 'acoustic_bass', 'guitar_clean_strum'],
      [4, 'drum_beat_straight', 'acoustic_bass', 'guitar_clean_arp'],
      [2, 'acoustic_alternate_bass', 'guitar_clean_phrase'],
      [
        4,
        'drum_beat_straight',
        'acoustic_bass',
        'guitar_clean_strum',
        'synth_hope',
      ],
      [2, 'drum_beat_tap', 'acoustic_alternate_bass', 'guitar_clean_arp'],
      [2, 'guitar_clean_strum'],
    ],
  },
  {
    id: 'paper-planes',
    name: 'Paper Planes',
    pack: 'indie',
    parts: [
      [2, 'synth_story'],
      [2, 'drum_beat_nod', 'synth_story'],
      [4, 'drum_beat_nod', 'bass_home_coast', 'synth_story'],
      [4, 'drum_beat_jangle', 'bass_home_sway_down', 'guitar_octave_line'],
      [2, 'bass_lifted_coast_down', 'synth_theme'],
      [
        4,
        'drum_beat_nod',
        'bass_home_coast',
        'synth_story',
        'guitar_octave_line',
      ],
      [2, 'drum_beat_jangle', 'bass_home_sway_down', 'synth_theme'],
      [2, 'drum_beat_nod', 'synth_story'],
    ],
  },
  {
    id: 'backyard-heroes',
    name: 'Backyard Heroes',
    pack: 'indie',
    parts: [
      [2, 'bold_beat'],
      [2, 'bold_beat', 'guitar_indie_riff'],
      [4, 'bold_beat', 'acoustic_bass', 'guitar_indie_riff'],
      [4, 'bold_alternate_beat', 'acoustic_alternate_bass', 'guitar_low_riff'],
      [1, 'rhythm_guitar'],
      [1, 'rhythm_guitar', 'crash_build'],
      [4, 'bold_beat', 'acoustic_bass', 'guitar_indie_riff', 'synth_hook'],
      [2, 'bold_alternate_beat', 'acoustic_alternate_bass', 'guitar_low_riff'],
      [2, 'bold_beat', 'rhythm_guitar'],
    ],
  },
  {
    id: 'lantern-night',
    name: 'Lantern Night',
    pack: 'indie',
    parts: [
      [2, 'guitar_tremolo_line'],
      [2, 'drum_beat_swish', 'guitar_tremolo_line'],
      [4, 'drum_beat_swish', 'bass_home_coast', 'guitar_tremolo_line'],
      [4, 'drum_beat_lid', 'bass_home_sway_down', 'synth_faucet'],
      [2, 'bass_home_coast', 'synth_call'],
      [
        4,
        'drum_beat_swish',
        'bass_home_coast',
        'guitar_tremolo_line',
        'synth_call',
      ],
      [2, 'drum_beat_lid', 'bass_lifted_coast_down', 'synth_faucet'],
      [2, 'guitar_tremolo_line'],
    ],
  },
  {
    id: 'road-trip',
    name: 'Road Trip',
    pack: 'indie',
    parts: [
      [2, 'drum_kit_indie'],
      [2, 'drum_kit_indie', 'guitar_slap_line'],
      [4, 'drum_kit_indie', 'acoustic_bass', 'guitar_slap_line'],
      [4, 'drum_kit_northern', 'acoustic_bass', 'guitar_chord_change'],
      [2, 'drum_beat_fan', 'guitar_lick'],
      [4, 'drum_kit_indie', 'acoustic_bass', 'guitar_slap_line', 'synth_theme'],
      [
        2,
        'drum_kit_northern',
        'acoustic_alternate_bass',
        'guitar_chord_change',
      ],
      [2, 'drum_kit_indie', 'guitar_lick'],
    ],
  },
  {
    id: 'candy-rush',
    name: 'Candy Rush',
    pack: 'pop',
    parts: [
      [2, 'sugar_beat'],
      [2, 'sugar_beat', 'bass_home_steady'],
      [4, 'sugar_beat', 'bass_home_steady', 'piano_plink'],
      [2, 'sugar_alternate_beat', 'bass_lifted_steady_1', 'piano_run'],
      [2, 'sugar_alternate_beat', 'bass_lifted_steady_2', 'piano_run'],
      [2, 'bass_home_steady', 'piano_greeting'],
      [4, 'sugar_beat', 'bass_home_steady', 'piano_plink', 'guitar_stabs'],
      [2, 'sugar_alternate_beat', 'bass_raised_steady', 'piano_run'],
      [2, 'sugar_beat', 'piano_plink'],
    ],
  },
  {
    id: 'ocean-friends',
    name: 'Ocean Friends',
    pack: 'pop',
    parts: [
      [2, 'drum_beat_relax'],
      [2, 'drum_beat_relax', 'bass_whale'],
      [4, 'drum_beat_relax', 'bass_whale', 'guitar_clean_line'],
      [4, 'drum_kit_surf', 'bass_glider', 'piano_ascot'],
      [1, 'bass_whale', 'piano_greeting'],
      [1, 'bass_whale', 'piano_greeting', 'rainstick'],
      [4, 'drum_beat_relax', 'bass_whale', 'guitar_clean_line', 'piano_ascot'],
      [2, 'drum_kit_surf', 'bass_glider', 'guitar_short_phrase'],
      [2, 'drum_beat_relax', 'guitar_clean_line'],
    ],
  },
  {
    id: 'rocket-skates',
    name: 'Rocket Skates',
    pack: 'pop',
    parts: [
      [2, 'drum_beat_action'],
      [2, 'drum_beat_action', 'bass_runner'],
      [4, 'drum_beat_action', 'bass_runner', 'guitar_drive_line'],
      [4, 'drum_beat_pump', 'bass_shake', 'guitar_funky_wah'],
      [1, 'drum_kit_jumpy', 'bass_runner'],
      [1, 'drum_kit_jumpy', 'bass_runner', 'swoosh'],
      [
        4,
        'drum_beat_action',
        'bass_runner',
        'guitar_drive_line',
        'piano_darts',
      ],
      [2, 'drum_beat_pump', 'bass_shake', 'guitar_funky_wah'],
      [2, 'drum_beat_action', 'bass_runner'],
    ],
  },
  {
    id: 'star-show',
    name: 'Star Show',
    pack: 'pop',
    parts: [
      [2, 'piano_announcement'],
      [2, 'drum_kit_pop', 'piano_announcement'],
      [4, 'drum_kit_pop', 'bass_jelly', 'piano_announcement'],
      [4, 'drum_beat_cosmos', 'sub_bass_wave', 'guitar_plastic_line'],
      [2, 'bass_jelly', 'guitar_slap_phrase'],
      [
        4,
        'drum_kit_pop',
        'bass_jelly',
        'piano_announcement',
        'guitar_plastic_line',
      ],
      [2, 'drum_beat_cosmos', 'sub_bass_wave', 'guitar_slap_phrase'],
      [2, 'drum_kit_pop', 'piano_announcement'],
    ],
  },
  {
    id: 'lemonade-stand',
    name: 'Lemonade Stand',
    pack: 'pop',
    parts: [
      [2, 'shake_beat'],
      [2, 'shake_beat', 'bass_flounder'],
      [4, 'shake_beat', 'bass_flounder', 'guitar_short_phrase'],
      [4, 'drum_beat_salt', 'bass_eel', 'piano_darts'],
      [2, 'drum_kit_dizzy', 'guitar_stabs'],
      [4, 'shake_beat', 'bass_flounder', 'guitar_short_phrase', 'piano_plink'],
      [2, 'drum_beat_salt', 'bass_eel', 'piano_darts'],
      [2, 'shake_beat', 'bass_flounder'],
    ],
  },
  {
    id: 'slow-street',
    name: 'Slow Street',
    pack: 'hiphop',
    parts: [
      [2, 'relaxed_beat'],
      [2, 'relaxed_beat', 'bass_flow'],
      [4, 'relaxed_beat', 'bass_flow', 'piano_chords'],
      [4, 'relaxed_alternate_beat', 'bass_flow', 'piano_round'],
      [2, 'bass_flow', 'guitar_pocket'],
      [4, 'relaxed_beat', 'bass_flow', 'piano_chords', 'guitar_pocket'],
      [2, 'relaxed_alternate_beat', 'bass_fly', 'piano_round'],
      [2, 'relaxed_beat', 'piano_chords'],
    ],
  },
  {
    id: 'big-entrance',
    name: 'Big Entrance',
    pack: 'hiphop',
    parts: [
      [1, 'kick_impact'],
      [2, 'drum_beat_808', 'horns'],
      [4, 'drum_beat_808', 'bass_sub_jacket', 'horns'],
      [4, 'drum_beat_trap', 'bass_sub_hoodie', 'synth_brass'],
      [2, 'drum_beat_cuts', 'string_burst'],
      [4, 'drum_beat_808', 'bass_sub_jacket', 'horns', 'string_burst'],
      [2, 'drum_beat_trap', 'bass_sub_hoodie', 'synth_brass'],
      [1, 'drum_beat_808', 'horns'],
    ],
  },
  {
    id: 'rainy-window',
    name: 'Rainy Window',
    pack: 'hiphop',
    parts: [
      [2, 'vinyl_beat'],
      [2, 'vinyl_beat', 'piano_warble'],
      [4, 'drum_beat_lofi', 'bass_sub_bathrobe', 'piano_warble'],
      [4, 'drum_beat_lofi', 'bass_sub_bathrobe', 'piano_fresh'],
      [2, 'vinyl_beat', 'guitar_fit'],
      [4, 'drum_beat_lofi', 'bass_sub_bathrobe', 'piano_warble', 'guitar_fit'],
      [2, 'drum_beat_slow', 'bass_sub_tank', 'piano_fresh'],
      [2, 'vinyl_beat', 'piano_warble'],
    ],
  },
  {
    id: 'bounce-house',
    name: 'Bounce House',
    pack: 'hiphop',
    parts: [
      [2, 'drum_beat_bounce'],
      [2, 'drum_beat_bounce', 'bass_trip'],
      [4, 'drum_beat_bounce', 'bass_trip', 'synth_whistle'],
      [4, 'drum_beat_knock', 'bass_sub_jogger', 'piano_clout'],
      [1, 'hats_beat', 'bass_trip'],
      [1, 'hats_beat', 'bass_trip', 'dive'],
      [4, 'drum_beat_bounce', 'bass_trip', 'synth_whistle', 'piano_slice'],
      [2, 'drum_beat_knock', 'bass_sub_jogger', 'piano_clout'],
      [2, 'drum_beat_bounce', 'bass_trip'],
    ],
  },
  {
    id: 'secret-agent',
    name: 'Secret Agent',
    pack: 'hiphop',
    parts: [
      [2, 'sub_beat'],
      [2, 'sub_beat', 'bass_stress'],
      [4, 'sub_beat', 'bass_stress', 'piano_slice'],
      [4, 'drum_beat_cuts', 'bass_sub_button_down', 'guitar_pocket'],
      [2, 'bass_stress', 'synth_whistle'],
      [4, 'sub_beat', 'bass_stress', 'piano_slice', 'synth_whistle'],
      [2, 'drum_beat_cuts', 'bass_sub_bracelet', 'guitar_pocket'],
      [1, 'sub_beat', 'bass_stress'],
      [1, 'dark_sweep_crash'],
    ],
  },
  {
    id: 'boss-battle',
    name: 'Boss Battle',
    pack: 'rock',
    parts: [
      [1, 'feedback'],
      [2, 'arena_beat', 'power_guitar'],
      [4, 'arena_beat', 'amped_bass', 'power_guitar'],
      [4, 'arena_alternate_beat', 'amped_alternate_bass', 'riff_guitar'],
      [2, 'drum_kit_roll', 'guitar_fast_chop'],
      [4, 'arena_beat', 'amped_bass', 'power_guitar', 'shredded_guitar'],
      [2, 'arena_alternate_beat', 'amped_alternate_bass', 'riff_guitar'],
      [1, 'arena_beat', 'power_guitar'],
    ],
  },
  {
    id: 'skate-park',
    name: 'Skate Park',
    pack: 'rock',
    parts: [
      [2, 'punk_beat'],
      [2, 'punk_beat', 'bass_jam'],
      [4, 'punk_beat', 'bass_jam', 'guitar_buzz_riff'],
      [4, 'punk_alternate_beat', 'bass_hook', 'guitar_high_riff'],
      [2, 'drum_kit_hands', 'guitar_tag'],
      [4, 'punk_beat', 'bass_jam', 'guitar_buzz_riff', 'guitar_high_riff'],
      [2, 'punk_alternate_beat', 'bass_hook', 'guitar_tag'],
      [2, 'punk_beat', 'bass_jam'],
    ],
  },
  {
    id: 'haunted-hall',
    name: 'Haunted Hall',
    pack: 'rock',
    parts: [
      [2, 'ghost_choir'],
      [2, 'drum_kit_basement', 'ghost_choir'],
      [4, 'drum_kit_basement', 'bass_freeze', 'ghost_choir'],
      [4, 'gutter_beat', 'bass_fuzz_drop', 'organ_grind'],
      [2, 'bass_freeze', 'ghost_choir'],
      [4, 'drum_kit_basement', 'bass_freeze', 'organ_grind', 'ghost_choir'],
      [2, 'gutter_beat', 'bass_fuzz_drop', 'piano_fuzz'],
      [2, 'ghost_choir'],
    ],
  },
  {
    id: 'monster-truck',
    name: 'Monster Truck',
    pack: 'rock',
    parts: [
      [2, 'drum_kit_crusher'],
      [2, 'drum_kit_crusher', 'bass_chonk'],
      [4, 'drum_kit_crusher', 'bass_chonk', 'synth_drive'],
      [4, 'drum_kit_can', 'bass_fuzz_wave', 'guitar_punctuation'],
      [1, 'drum_kit_interlude', 'bass_chonk'],
      [1, 'drum_kit_interlude', 'bass_chonk', 'trashy_crash'],
      [
        4,
        'drum_kit_crusher',
        'bass_chonk',
        'synth_drive',
        'guitar_punctuation',
      ],
      [2, 'drum_kit_can', 'bass_fuzz_wave', 'synth_fuzz_blip'],
      [2, 'drum_kit_crusher', 'bass_chonk'],
    ],
  },
  {
    id: 'mountain-climb',
    name: 'Mountain Climb',
    pack: 'rock',
    parts: [
      [2, 'drum_kit_crash'],
      [2, 'drum_kit_crash', 'bass_fuzz_climb'],
      [4, 'drum_kit_crash', 'bass_fuzz_climb', 'guitar_high_riff'],
      [4, 'arena_beat', 'bass_lifted_steady_up', 'power_guitar'],
      [2, 'bass_down_steady_up', 'organ_grind'],
      [
        4,
        'drum_kit_crash',
        'bass_fuzz_climb',
        'guitar_high_riff',
        'organ_grind',
      ],
      [2, 'arena_beat', 'bass_lifted_steady_up', 'power_guitar'],
      [1, 'drum_kit_crash', 'bass_fuzz_slide'],
      [1, 'crash'],
    ],
  },
];
