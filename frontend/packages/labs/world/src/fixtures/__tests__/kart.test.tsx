// Kart, compiled and run (specs/KART_PLAN.md).

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {AnimationProperty} from '../../engine/rules/animation';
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

  // Its poses are cells of a sheet, which only a browser measures; they are
  // checked there.
  it('shows the Driver as a kart standing where the Driver is', async () => {
    const files = projectFiles(WORLD_SCENARIOS.kart.source);
    const {world} = await compileProject(files);
    const ofKind = (path: string) =>
      [...world.actors].filter(actor => actor.type === refFor(files, path));
    const run = (seconds: number) => {
      for (let tick = 0; tick < Math.round(seconds * 60); tick++) {
        world.tick(1 / 60);
      }
    };
    run(0.1);
    const [kart] = ofKind('actors/kart');
    const [driver] = ofKind('actors/driver');
    expect(ofKind('actors/kart')).toHaveLength(1);
    expect(kart.layer).toBe('standing');
    // The Driver's own spot is 1.48 rows away, and the kart is half again
    // the floor's size there.
    const big = 1.5 / (8 * 0.1 * (1 + 0.06 / 0.125));
    expect(kart.get(ScaleProperty).x).toBeCloseTo(big, 5);
    // It stays under the camera as the Driver drives and drifts.
    const apart = () => {
      const a = kart.get(PositionProperty);
      const b = driver.get(PositionProperty);
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const resting = apart();
    world.setInput(['up arrow']);
    run(1);
    expect(apart()).toBeCloseTo(resting, 3);
    // A drift starts with a hop: up the view, toward its middle, then back.
    world.setInput(['up arrow', 'left arrow', 'space']);
    run(4 / 60);
    expect(apart()).toBeLessThan(resting - 3);
    run(0.5);
    expect(apart()).toBeCloseTo(resting, 3);
  }, 60000);

  it('poses the kart by animations and glows it from an event, with no step of its own', async () => {
    const files = projectFiles(WORLD_SCENARIOS.kart.source);
    const {world} = await compileProject(files);
    const ofKind = (path: string) =>
      [...world.actors].filter(actor => actor.type === refFor(files, path));
    const run = (seconds: number) => {
      for (let tick = 0; tick < Math.round(seconds * 60); tick++) {
        world.tick(1 / 60);
      }
    };
    run(0.1);
    const [kart] = ofKind('actors/kart');
    const look = () => kart.get(AnimationProperty);
    const brightness = () => Number(kart.effects()[0].values?.brightness ?? 0);
    expect(look()).toBe('Main');
    // An arrow down leans it, and up again straightens it.
    world.setInput(['up arrow', 'left arrow']);
    run(0.1);
    expect(look()).toBe('Left');
    world.setInput(['up arrow']);
    run(0.1);
    expect(look()).toBe('Main');
    // A drift leans it further and brightens it while it lasts.
    run(1);
    world.setInput(['up arrow', 'right arrow', 'space']);
    run(0.75);
    expect(look()).toBe('Hard Right');
    expect(brightness()).toBeGreaterThan(20);
    world.setInput(['up arrow', 'right arrow']);
    run(0.1);
    expect(look()).toBe('Right');
    expect(brightness()).toBe(0);
  }, 60000);

  it('counts the Driver\u2019s coins on the screen', async () => {
    const files = projectFiles(WORLD_SCENARIOS.kart.source);
    const {world, modules} = await compileProject(files);
    const score = [...world.actors].find(actor => actor.id === 'Score')!;
    const text = () => score.get(modules['actors/label'].TextProperty as never);
    const coins = () =>
      [...world.actors].filter(
        actor => actor.type === refFor(files, 'actors/coin'),
      ).length;
    world.tick(1 / 60);
    expect(text()).toBe('COINS 0');
    const laid = coins();
    world.setInput(['up arrow']);
    for (let tick = 0; tick < 120 && coins() > laid - 2; tick++) {
      world.tick(1 / 60);
    }
    expect(coins()).toBe(laid - 2);
    expect(text()).toBe('COINS 2');
  }, 60000);

  it('holds its sky level over the top of the view, and slides it as the Driver turns', async () => {
    const files = projectFiles(WORLD_SCENARIOS.kart.source);
    const {world} = await compileProject(files);
    const ofKind = (path: string) =>
      [...world.actors].filter(actor => actor.type === refFor(files, path));
    world.tick(1 / 60);
    world.tick(1 / 60);
    const [driver] = ofKind('actors/driver');
    const [sky] = ofKind('actors/sky');
    expect(sky.layer).toBe('sky');
    const view = world.viewSize(driver);
    // Nothing measures a picture here, and the rule waits for a size.
    sky.set(IntrinsicSizeProperty, {x: 256, y: 32} as never);
    const drawn = sky.get(IntrinsicSizeProperty);
    // Big enough to reach 0.445 of the way down the view.
    const big = (0.445 * view.y) / drawn.y;
    const loop = (drawn.x * big) / 2;
    // One loop of it covers the view, so half a loop's slide leaves no gap.
    expect(loop).toBeGreaterThanOrEqual(view.x);
    /** Where the sky is on the screen, from the view's middle. */
    const seen = () => {
      const turn = (-driver.get(RotationProperty) * Math.PI) / 180;
      const at = sky.get(PositionProperty);
      const from = driver.get(PositionProperty);
      const x = at.x - from.x;
      const y = at.y - from.y;
      return {
        across: x * Math.cos(turn) - y * Math.sin(turn),
        down: x * Math.sin(turn) + y * Math.cos(turn),
      };
    };
    for (const facing of [90, 100, 200, -30, 359]) {
      driver.set(RotationProperty, facing);
      world.tick(1 / 60);
      // Turned as the camera is, so level on the screen.
      expect(sky.get(RotationProperty)).toBe(driver.get(RotationProperty));
      expect(sky.get(ScaleProperty).x).toBeCloseTo(big, 5);
      const {across, down} = seen();
      expect(down).toBeCloseTo(view.y * (0.445 / 2 - 0.5), 3);
      // Two loops to a turn, a right turn sliding it left, within half a loop.
      const through = (((((facing * 2) / 360 + 0.5) % 1) + 1) % 1) - 0.5;
      expect(across).toBeCloseTo(-through * loop, 3);
      expect(Math.abs(across)).toBeLessThanOrEqual(loop / 2);
    }
  }, 60000);
});
