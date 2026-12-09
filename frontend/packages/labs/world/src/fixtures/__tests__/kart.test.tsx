// Kart, compiled and run (specs/KART_PLAN.md).

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {RotationProperty} from '../../engine/rules/spatial';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {WORLD_SCENARIOS} from '../scenarios';

describe('Kart', () => {
  it('turns its camera with the driver', async () => {
    const files = projectFiles(WORLD_SCENARIOS.kart.source);
    const {world} = await compileProject(files);
    const driver = [...world.actors].find(
      actor => actor.type === refFor(files, 'actors/driver'),
    )!;
    const game = [...world.actors].find(actor => actor.id === 'Game')!;
    const camera = world.cameraOf(game)!;
    world.tick(1 / 60);
    world.tick(1 / 60);
    expect(camera.rotation).toBe(90);
    driver.set(RotationProperty, 200);
    world.tick(1 / 60);
    expect(camera.rotation).toBe(200);
  }, 60000);
});
