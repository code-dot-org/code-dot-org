// Kart, compiled and run (specs/KART_PLAN.md).

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {
  IntrinsicSizeProperty,
  PositionProperty,
  RotationProperty,
  ScaleProperty,
} from '../../engine/rules/spatial';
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

  it('stands a picture up for each thing on the track, where the floor shows it', async () => {
    const files = projectFiles(WORLD_SCENARIOS.kart.source);
    const {world} = await compileProject(files);
    const ofKind = (path: string) =>
      [...world.actors].filter(actor => actor.type === refFor(files, path));
    world.tick(1 / 60);
    world.tick(1 / 60);
    expect(ofKind('actors/coinPicture')).toHaveLength(
      ofKind('actors/coin').length,
    );
    expect(
      ofKind('actors/coinPicture').every(coin => coin.layer === 'standing'),
    ).toBe(true);
    expect(ofKind('actors/spikePicture')).toHaveLength(
      ofKind('actors/spike').length,
    );

    // The Driver faces +x at the start. A spot dead ahead is drawn on the
    // view's middle line, above the Driver's own spot, and smaller.
    const [driver] = ofKind('actors/driver');
    const [coin] = ofKind('actors/coin');
    const [picture] = ofKind('actors/coinPicture');
    const at = driver.get(PositionProperty);
    coin.set(PositionProperty, {x: at.x + 320, y: at.y} as never);
    world.tick(1 / 60);
    const view = world.viewSize(driver);
    // Perspective's own arithmetic, at its default knobs and depth 8.
    const far = 1 + (0.56 - (0.5 - 320 / (8 * view.y))) / 0.125;
    const big = 1 / (8 * 0.1 * far);
    const tall = picture.get(IntrinsicSizeProperty).y;
    const down = view.y * (0.3 - 0.5 + 0.7 / far) - (tall * big) / 2;
    const drawn = picture.get(PositionProperty);
    // Down the view is -x for a camera whose top points along +x.
    expect(drawn.x).toBeCloseTo(at.x - down, 3);
    expect(drawn.y).toBeCloseTo(at.y, 3);
    expect(picture.get(ScaleProperty).x).toBeCloseTo(big, 5);
    expect(picture.get(RotationProperty)).toBe(90);

    world.removeActor(coin);
    world.tick(1 / 60);
    world.tick(1 / 60);
    expect(ofKind('actors/coinPicture')).toHaveLength(
      ofKind('actors/coin').length,
    );
    expect([...world.actors]).not.toContain(picture);
  }, 60000);
});
