// Depths, PLAYED: through the door and back, and the other layer's ledges
// out of the way (specs/LAYER_DEPTH_PLAN.md).
//
// Driven through `setInput` and `keyName`, as the driver drives it.

import {beforeEach, describe, expect, it} from 'vitest';

import {PositionProperty, type World} from '../engine';
import {keyName} from '../engine/core/keys';
import {renameThing} from '../files/renameThing';
import {BACK_LAYER, DOOR_COLUMN} from '../fixtures/depths';
import {WORLD_SCENARIOS} from '../fixtures/scenarios';
import {projectFiles} from '../runtime/projectFiles';
import {TILE_SIZE} from '../runtime/viewport';

import {compileProject, type CompiledProject} from './support/compileProject';

let project: CompiledProject;

/** Tick for `seconds` at sixty frames a second, holding `keys` throughout. */
const play = (world: World, seconds: number, keys: string[] = []): void => {
  for (let frame = 0; frame < Math.round(seconds * 60); frame++) {
    world.setInput(keys.map(keyName));
    world.tick(1 / 60);
  }
};

const player = (world: World) =>
  [...world.actors].find(one => one.id === 'Player')!;

const columnOf = (world: World) =>
  Math.round(
    (player(world).get(PositionProperty).x - TILE_SIZE / 2) / TILE_SIZE,
  );

/** Walk until the player's middle is in `column`. */
const walkTo = (world: World, column: number) => {
  for (let step = 0; step < 600 && columnOf(world) !== column; step++) {
    play(world, 1 / 60, [
      columnOf(world) < column ? 'right arrow' : 'left arrow',
    ]);
  }
  play(world, 0.3);
};

/** Press and let go of `key`. */
const press = (world: World, key: string) => {
  play(world, 1 / 60, [key]);
  play(world, 0.3);
};

/** The highest the player's middle gets in a jump from where it stands. */
const jumpTop = (world: World) => {
  let top = player(world).get(PositionProperty).y;
  play(world, 1 / 60, ['space']);
  for (let frame = 0; frame < 90; frame++) {
    play(world, 1 / 60);
    top = Math.min(top, player(world).get(PositionProperty).y);
  }
  return top;
};

beforeEach(async () => {
  project = await compileProject(projectFiles(WORLD_SCENARIOS.depths.source));
}, 60_000);

describe('the depths level', () => {
  it('goes through the door to the layer behind, and back', () => {
    const {world} = project;
    play(world, 0.5);
    const standing = player(world).get(PositionProperty).y;
    walkTo(world, DOOR_COLUMN);

    press(world, 'up arrow');
    expect(player(world).layer).toBe(BACK_LAYER);
    // On the floor of the layer behind, which is where the front's was.
    expect(player(world).get(PositionProperty).y).toBeCloseTo(standing, 0);

    press(world, 'up arrow');
    expect(player(world).layer).toBe('main');
  });

  it('does nothing at up away from a door', () => {
    const {world} = project;
    play(world, 0.5);
    press(world, 'up arrow');
    expect(player(world).layer).toBe('main');
  });

  it('jumps through a ledge that is on the other layer', () => {
    const {world} = project;
    play(world, 0.5);
    walkTo(world, 9);
    const underLedge = jumpTop(world);

    walkTo(world, DOOR_COLUMN);
    press(world, 'up arrow');
    walkTo(world, 9);
    const open = jumpTop(world);

    // The front's ledge stops the head; behind, nothing is there.
    expect(open).toBeLessThan(underLedge - TILE_SIZE / 2);
  });
});

describe('the depths level, its player renamed', () => {
  it('still has the camera follow the player', async () => {
    const source = WORLD_SCENARIOS.depths.source;
    const file = Object.values(source.files).find(
      each => each.name === 'player.actor',
    )!;
    const {source: renamed} = renameThing(source, file, 'Hero');
    const {world} = await compileProject(projectFiles(renamed));
    const viewport = [...world.actors].find(one => one.id === 'Game');
    play(world, 0.5);
    const before = world.cameraOf(viewport)!.position.x;

    walkTo(world, 30);

    expect(world.cameraOf(viewport)!.position.x).toBeGreaterThan(
      before + TILE_SIZE,
    );
  }, 60_000);
});
