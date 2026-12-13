// The small game each kind's preview is a recording of
// (specs/STARTER_OPENING_PLAN.md).
//
// Each is the kind's own first scene (`starterOpening.withOpening`) with a
// few gems and a Bat put in, given abilities the way a learner's card gives
// them, and played by a script of keys. Nothing here moves an actor.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorDocument} from '../../actors/actorDocument';
import type {EnhanceTarget} from '../../actors/enhance/enhancements';
import {withActorFile} from '../../actors/importStockActor';
import {importStockSprite} from '../../appearance/importStock';
import {STOCK_SPRITES} from '../../appearance/stock';
import {tileCenter} from '../../constants';
import {referByIds} from '../../files/referByIds';
import {WORLD_SCENARIOS} from '../../fixtures/scenarios';
import type {GameKind} from '../../gameKind';
import {fileIdAt} from '../../runtime/projectFiles';
import {OPENING_PREVIEW_SECONDS} from '../openingPreviews';
import {OPENING_HERO, withOpening} from '../starterOpening';
import {starterVerbsFor, withStarterVerb} from '../starterVerbs';

const SCENE = 'scenes/main.scene';

const GEM: EnhanceTarget = {kind: 'actor', path: 'actors/gem', name: 'Gem'};
const BAT: EnhanceTarget = {kind: 'actor', path: 'actors/bat', name: 'Bat'};

type Tile = readonly [column: number, row: number];

export interface OpeningDemo {
  seconds: number;
  gems: readonly Tile[];
  bat: Tile;
  /** What the Bat is given, told the Hero where it asks whom. */
  batDoes: readonly string[];
  /** The keys held at a moment of the recording. */
  keys(seconds: number): string[];
}

/** A key held from `from` for `length` seconds. */
const held = (seconds: number, from: number, length: number): boolean =>
  seconds >= from && seconds < from + length;

/** One step on the grid: a key down for a moment. */
const tap = (seconds: number, at: number): boolean => held(seconds, at, 0.1);

export const OPENING_DEMOS: Readonly<Record<GameKind, OpeningDemo>> = {
  'top-down': {
    seconds: OPENING_PREVIEW_SECONDS['top-down'],
    gems: [
      [7, 5],
      [7, 2],
      [3, 2],
    ],
    bat: [2, 7],
    batDoes: ['chases'],
    keys: seconds => [
      ...(held(seconds, 0.3, 0.5) ? ['right arrow'] : []),
      ...(held(seconds, 1.0, 0.7) ? ['up arrow'] : []),
      ...(held(seconds, 1.9, 0.9) ? ['left arrow'] : []),
      ...(held(seconds, 3.0, 0.6) ? ['down arrow'] : []),
    ],
  },
  side: {
    seconds: OPENING_PREVIEW_SECONDS.side,
    gems: [
      [4, 8],
      [2, 5],
      [7, 8],
    ],
    bat: [8, 3],
    batDoes: ['patrols'],
    keys: seconds => [
      ...(held(seconds, 0.3, 0.75) ? ['right arrow'] : []),
      ...(held(seconds, 1.2, 0.12) ? ['space'] : []),
      ...(held(seconds, 1.25, 0.55) ? ['left arrow'] : []),
      ...(held(seconds, 2.4, 1.1) ? ['right arrow'] : []),
      ...(held(seconds, 3.0, 0.12) ? ['space'] : []),
    ],
  },
  'turn-based': {
    seconds: OPENING_PREVIEW_SECONDS['turn-based'],
    gems: [
      [7, 5],
      [7, 3],
    ],
    bat: [2, 2],
    batDoes: ['steps-toward'],
    keys: seconds => [
      ...(tap(seconds, 0.4) || tap(seconds, 0.9) ? ['right arrow'] : []),
      ...(tap(seconds, 1.6) || tap(seconds, 2.1) ? ['up arrow'] : []),
      ...(tap(seconds, 2.8) || tap(seconds, 3.3) ? ['left arrow'] : []),
    ],
  },
};

const sprite = (source: MultiFileSource, id: string): MultiFileSource => {
  const stock = STOCK_SPRITES.find(entry => entry.id === id);
  return stock ? importStockSprite(source, stock).source : source;
};

/** Give `id`, told the Hero if it asks whom. */
const give = (
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
): MultiFileSource => {
  const verb = starterVerbsFor(source, target).find(one => one.id === id);
  if (!verb) {
    throw new Error(`opening demo: "${id}" is not offered to ${target.name}`);
  }
  const hero = verb.choices?.find(choice => choice.name === OPENING_HERO.name);
  return withStarterVerb(source, target, id, hero?.value);
};

/** The kind's demo game, as a project. */
export function openingDemoSource(kind: GameKind): MultiFileSource {
  const demo = OPENING_DEMOS[kind];
  let source = withOpening(WORLD_SCENARIOS.starterNew.source, kind, SCENE);
  source = sprite(sprite(source, 'gem'), 'bat');
  source = withActorFile(
    source,
    'gem',
    actorDocument({name: 'Gem', for: 'game', sprite: 'gem.png'}),
  );
  source = withActorFile(
    source,
    'bat',
    actorDocument({name: 'Bat', for: 'game', sprite: 'bat.png'}),
  );
  const id = fileIdAt(source, SCENE)!;
  const scene = JSON.parse(source.files[id].contents ?? '{}') as {
    actors: unknown[];
  };
  const at = ([column, row]: Tile) => ({
    positional: {position: {x: tileCenter(column), y: tileCenter(row)}},
  });
  scene.actors.push(
    ...demo.gems.map((tile, index) => ({
      type: GEM.path,
      id: `gem${index + 1}`,
      properties: at(tile),
    })),
    {type: BAT.path, id: 'bat', properties: at(demo.bat)},
  );
  source = referByIds({
    ...source,
    files: {
      ...source.files,
      [id]: {...source.files[id], contents: JSON.stringify(scene, null, 2)},
    },
  });
  source = give(source, GEM, 'can-be-collected');
  source = give(source, OPENING_HERO, 'collects');
  for (const does of demo.batDoes) {
    source = give(source, BAT, does);
  }
  return source;
}
