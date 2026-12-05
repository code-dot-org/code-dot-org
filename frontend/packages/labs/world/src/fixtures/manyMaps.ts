// Depths with fifty levels: what a large project costs to build and start
// (specs/LAZY_MAPS_PLAN.md, "Measure first"). Each extra level is Depths'
// own, less the player, with a field of coins to make 200 placements.

import type {ProjectSpec} from '../constants';
import {TILE_SIZE} from '../runtime/viewport';

import {DEPTHS_ACTORS, DEPTHS_SPEC, MAP_COLUMNS, MAP_ROWS} from './depths';

/** How many levels the project holds, the Depths level among them. */
export const MANY_MAPS_COUNT = 50;

/** How many actors each extra level places. */
export const MANY_MAPS_PLACEMENTS = 200;

const at = (index: number) => index * TILE_SIZE + TILE_SIZE / 2;

/** One extra level. */
function level(): string {
  const scenery = DEPTHS_ACTORS.filter(actor => actor.type !== 'actors/player');
  const coins = Array.from(
    {length: MANY_MAPS_PLACEMENTS - scenery.length},
    (_, n) => ({
      type: 'actors/coin',
      id: `Field${n}`,
      properties: {
        positional: {
          position: {
            x: at(1 + (n % (MAP_COLUMNS - 2))),
            y: at(1 + (Math.floor(n / (MAP_COLUMNS - 2)) % (MAP_ROWS - 3))),
          },
        },
      },
    }),
  );
  return JSON.stringify(
    {
      type: 'map',
      size: {width: MAP_COLUMNS, height: MAP_ROWS},
      tile: {width: TILE_SIZE, height: TILE_SIZE},
      actors: [...scenery, ...coins],
    },
    null,
    2,
  );
}

const contents = level();

export const MANY_MAPS_SPEC: ProjectSpec = {
  ...DEPTHS_SPEC,
  files: {
    ...DEPTHS_SPEC.files,
    ...Object.fromEntries(
      Array.from({length: MANY_MAPS_COUNT - 1}, (_, n) => {
        const name = `level${String(n + 2).padStart(2, '0')}`;
        return [
          name,
          {name: `${name}.map`, language: 'map', contents, folderId: 'maps'},
        ];
      }),
    ),
  },
};
