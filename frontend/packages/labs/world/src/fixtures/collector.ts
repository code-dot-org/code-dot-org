// Collector — a project written for the starter mode
// (specs/STARTER_MODE_PLAN.md, "Several game types, several paths").
//
// A room seen from above: a Hero, three Gems, a Bat and a wall round the
// edge. NOTHING IN IT DOES ANYTHING YET. The Hero has no verbs, so it does
// not move; the Bat has none, so it does not chase. Making it a game is the
// learner's work, a tick at a time on each actor's card:
//
//   Hero   Moves with the arrow keys, Collects things, Has health
//   Gem    Can be picked up
//   Bat    Chases ⟨Hero⟩, Hurts what it touches
//
// ONE THING IS WRITTEN IN: a Wall is a wall or a floor, the card's verb,
// held from the start. Solid alone stops a Hero and is not ground, and a
// Hero that walks and jumps cannot jump from what is not ground.
//
// NO CODE IN ANY ACTOR, and no interface actor in the project, so the card
// shows the whole of every actor and the palette lists only what goes on the
// stage.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorDocument} from '../actors/actorDocument';
import {importRules} from '../actors/enhance/actorPatch';
import {importStockActor} from '../actors/importStockActor';
import {stockActorById} from '../actors/stock';
import {
  buildProject,
  gameScreen,
  starterSprites,
  tileCenter,
  type ProjectSpec,
} from '../constants';
import {TILE_SIZE} from '../runtime/viewport';

/** The room, in tiles: as big as the window, so nothing scrolls. */
const SIZE = 10;

const at = (column: number, row: number) => ({
  positional: {position: {x: tileCenter(column), y: tileCenter(row)}},
});

/** The wall, all the way round. */
const WALLS = Array.from({length: SIZE}, (_, index) => index).flatMap(index => [
  [index, 0],
  [index, SIZE - 1],
  ...(index > 0 && index < SIZE - 1
    ? [
        [0, index],
        [SIZE - 1, index],
      ]
    : []),
]);

const MAP = JSON.stringify(
  {
    type: 'map',
    size: {width: SIZE, height: SIZE},
    tile: {width: TILE_SIZE, height: TILE_SIZE},
    actors: [
      ...WALLS.map(([column, row], index) => ({
        type: 'actors/wall',
        id: `wall${index + 1}`,
        properties: at(column, row),
      })),
      {type: 'actors/hero', id: 'hero', properties: at(2, 7)},
      {type: 'actors/gem', id: 'gem1', properties: at(4, 2)},
      {type: 'actors/gem', id: 'gem2', properties: at(7, 4)},
      {type: 'actors/gem', id: 'gem3', properties: at(5, 7)},
      {type: 'actors/bat', id: 'bat', properties: at(7, 2)},
    ],
  },
  null,
  2,
);

const actorFile = (name: string, contents: string) => ({
  name: `${name}.actor`,
  language: 'actor',
  contents,
  folderId: 'actors',
});

export const COLLECTOR_SPEC: ProjectSpec = {
  folders: ['actors', 'rules', 'screens', 'maps', 'sprites'],
  files: {
    main: {
      name: 'main.screen',
      language: 'screen',
      contents: gameScreen('Collector'),
      folderId: 'screens',
      active: true,
      open: true,
    },
    level: {
      name: 'main.map',
      language: 'map',
      contents: MAP,
      folderId: 'maps',
    },
    hero: actorFile(
      'hero',
      actorDocument({name: 'Hero', for: 'game', sprite: 'player.png'}),
    ),
    gem: actorFile(
      'gem',
      actorDocument({name: 'Gem', for: 'game', sprite: 'gem.png'}),
    ),
    bat: actorFile(
      'bat',
      actorDocument({name: 'Bat', for: 'game', sprite: 'bat.png'}),
    ),
    wall: actorFile(
      'wall',
      actorDocument({
        name: 'Wall',
        for: 'game',
        sprite: 'wall.png',
        traits: ['Gravity#ActsAsGroundTrait', 'Solid Bodies#SolidTrait'],
      }),
    ),
    ...starterSprites(['player', 'gem', 'bat', 'wall']),
  },
  open: ['main'],
};

/** The project: the spec, the rules the Wall's traits come from, and the Viewport. */
export const COLLECTOR_SOURCE: MultiFileSource = importStockActor(
  importRules(buildProject(COLLECTOR_SPEC).source, [
    'Gravity',
    'Solid Bodies',
    // For the workspace's `add ⟨n⟩ to the score`, before a scoreboard is asked for.
    'Scoring',
  ]),
  stockActorById('viewport')!,
).source;
