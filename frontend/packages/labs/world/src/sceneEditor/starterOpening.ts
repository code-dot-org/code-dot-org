// A starter game's first scene, for the kind of game it was said to be
// (specs/STARTER_OPENING_PLAN.md).
//
// Each kind gets a Hero that moves the kind's way and walls to move among.
// Nothing else is placed: what the Hero collects or is hurt by is asked
// for afterwards, an actor at a time.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorDocument} from '../actors/actorDocument';
import type {EnhanceTarget} from '../actors/enhance/enhancements';
import {withActorFile} from '../actors/importStockActor';
import {importStockSprite} from '../appearance/importStock';
import {STOCK_SPRITES} from '../appearance/stock';
import {tileCenter} from '../constants';
import {referByIds} from '../files/referByIds';
import type {GameKind, StoredGameKind} from '../gameKind';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {fileIdAt} from '../runtime/projectFiles';
import {TILE_SIZE} from '../runtime/viewport';

import {writeGameKind} from './screenProperties';
import {withStarterVerb} from './starterVerbs';

export const OPENING_HERO: EnhanceTarget = {
  kind: 'actor',
  path: 'actors/hero',
  name: 'Hero',
};

const WALL: EnhanceTarget = {kind: 'actor', path: 'actors/wall', name: 'Wall'};

const CAMERA: EnhanceTarget = {
  kind: 'camera',
  path: MAIN_SCREEN_PATH,
  name: 'Camera',
};

const GAME: EnhanceTarget = {
  kind: 'game',
  path: MAIN_SCREEN_PATH,
  name: 'The game',
};

/** A scene with no size of its own is this many tiles each way. */
const SIZE = 10;

type Tile = readonly [column: number, row: number];

const border = (width: number, height: number): Tile[] => [
  ...Array.from({length: width}, (_, column): Tile[] => [
    [column, 0],
    [column, height - 1],
  ]).flat(),
  ...Array.from({length: height - 2}, (_, index): Tile[] => [
    [0, index + 1],
    [width - 1, index + 1],
  ]).flat(),
];

/** A floor, and two platforms a jump apart above it. */
const platforms = (width: number, height: number): Tile[] => [
  ...Array.from({length: width}, (_, column): Tile => [column, height - 1]),
  ...[1, 2, 3].map((column): Tile => [column, height - 4]),
  ...[width - 4, width - 3, width - 2].map(
    (column): Tile => [column, height - 6],
  ),
];

interface Opening {
  walls: (width: number, height: number) => Tile[];
  hero: (width: number, height: number) => Tile;
  /** Abilities by id, given in order. */
  gives: {
    hero: readonly string[];
    wall: readonly string[];
    game: readonly string[];
  };
}

const OPENINGS: Readonly<Record<GameKind, Opening>> = {
  'top-down': {
    walls: border,
    hero: (width, height) => [Math.floor(width / 2), Math.floor(height / 2)],
    gives: {
      hero: ['top-down-controls', 'goes-to-next-scene'],
      wall: ['is-solid'],
      game: [],
    },
  },
  side: {
    walls: platforms,
    hero: (_width, height) => [1, height - 2],
    gives: {
      hero: [
        'platformer-controls',
        'goes-to-next-scene',
        'rides',
        'walks-on-surfaces',
      ],
      wall: ['is-solid', 'holds-things-up'],
      game: ['game-gravity'],
    },
  },
  'turn-based': {
    walls: border,
    hero: (width, height) => [Math.floor(width / 2), Math.floor(height / 2)],
    gives: {
      hero: ['grid-controls', 'goes-to-next-scene'],
      wall: ['is-solid'],
      game: [],
    },
  },
};

const sprite = (source: MultiFileSource, id: string): MultiFileSource => {
  const stock = STOCK_SPRITES.find(entry => entry.id === id);
  return stock ? importStockSprite(source, stock).source : source;
};

const edited = (
  source: MultiFileSource,
  path: string,
  change: (contents: string) => string,
): MultiFileSource => {
  const id = fileIdAt(source, path);
  const file = id ? source.files[id] : undefined;
  return id && file
    ? {
        ...source,
        files: {
          ...source.files,
          [id]: {...file, contents: change(file.contents ?? '')},
        },
      }
    : source;
};

const at = ([column, row]: Tile) => ({
  positional: {position: {x: tileCenter(column), y: tileCenter(row)}},
});

/** The project told what kind it is, and nothing else: the skipped opening. */
export const withGameKind = (
  source: MultiFileSource,
  kind: StoredGameKind,
): MultiFileSource =>
  edited(source, `${MAIN_SCREEN_PATH}.screen`, contents =>
    writeGameKind(contents, kind),
  );

/**
 * The project with the kind's first scene written into `scenePath` (a
 * `.scene` file's path), its Hero and Wall made, and each given what the
 * kind has them do.
 */
export function withOpening(
  source: MultiFileSource,
  kind: GameKind,
  scenePath: string,
): MultiFileSource {
  const opening = OPENINGS[kind];
  let next = sprite(sprite(source, 'player'), 'wall');
  next = withActorFile(
    next,
    'hero',
    actorDocument({name: 'Hero', for: 'game', sprite: 'player.png'}),
  );
  next = withActorFile(
    next,
    'wall',
    actorDocument({name: 'Wall', for: 'game', sprite: 'wall.png'}),
  );
  next = edited(next, scenePath, contents => {
    let scene: Record<string, unknown> = {};
    try {
      scene = JSON.parse(contents) as Record<string, unknown>;
    } catch {
      // A scene that will not parse is written afresh.
    }
    const size = (scene.size as {width?: number; height?: number}) ?? {};
    const width = size.width ?? SIZE;
    const height = size.height ?? SIZE;
    return JSON.stringify(
      {
        ...scene,
        type: 'scene',
        size: {width, height},
        tile: scene.tile ?? {width: TILE_SIZE, height: TILE_SIZE},
        actors: [
          ...opening.walls(width, height).map((tile, index) => ({
            type: WALL.path,
            id: `wall${index + 1}`,
            properties: at(tile),
          })),
          {
            type: OPENING_HERO.path,
            id: 'hero',
            properties: at(opening.hero(width, height)),
          },
        ],
      },
      null,
      2,
    );
  });
  next = referByIds(next);
  for (const id of opening.gives.game) {
    next = withStarterVerb(next, GAME, id);
  }
  for (const id of opening.gives.wall) {
    next = withStarterVerb(next, WALL, id);
  }
  for (const id of opening.gives.hero) {
    next = withStarterVerb(next, OPENING_HERO, id);
  }
  // Seen once the scene is bigger than the view, or the camera zooms in.
  next = withStarterVerb(next, CAMERA, 'camera-follows', OPENING_HERO.path);
  next = withStarterVerb(next, CAMERA, 'camera-confined');
  return withGameKind(next, kind);
}

/** What the player is asked once the scene is made, by ability id. */
export const OPENING_QUESTIONS: Readonly<
  Record<GameKind, ReadonlyArray<{id: string; asks: string}>>
> = {
  'top-down': [
    {id: 'collects', asks: 'Does your Hero collect things?'},
    {id: 'health', asks: 'Can your Hero be hurt?'},
  ],
  side: [
    {id: 'collects', asks: 'Does your Hero collect things?'},
    {id: 'health', asks: 'Can your Hero be hurt?'},
    {id: 'climbs-with-arrows', asks: 'Does your Hero climb ladders?'},
    {id: 'stomps', asks: 'Does your Hero stomp on things?'},
  ],
  'turn-based': [
    {id: 'collects', asks: 'Does your Hero collect things?'},
    {id: 'health', asks: 'Can your Hero be hurt?'},
  ],
};
