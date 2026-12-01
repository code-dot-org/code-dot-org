import PlatformFeature from '@cdo/apps/p5lab/spritelab/lab2/platform/PlatformFeature';
import {PLATFORM_GRAVITY} from '@cdo/apps/p5lab/spritelab/lab2/platform/platformPhysics';
import {PLAYER_GROUP} from '@cdo/apps/p5lab/spritelab/lab2/platform/playerGroups';

jest.mock('@cdo/apps/code-studio/utils', () => ({queryParams: jest.fn()}));

// A 25x50 picture, so a 20x40 body at the bottom of it.
const makeSprite = (x, y, group = '') => ({
  position: {x, y},
  velocity: {x: 0, y: 0},
  width: 25,
  height: 50,
  scale: 1,
  group,
});

// A 50px block: column 1, row 6 spans x 50 to 100 and y 300 to 350.
const wallAt = (col, row) => ({
  position: {x: col * 50 + 25, y: row * 50 + 25},
  width: 50,
  height: 50,
  scale: 1,
  group: 'walls',
});

const PLATFORM_LEVEL = {helperLibraries: ['NativeSpriteLab', 'zGameDev']};

// The parts of the engine a feature uses, with the sprites of one scene.
const makeEngine = sprites => {
  const library = {
    commands: {},
    nativeSpriteMap: {...sprites},
    getSpriteArray: ({group}) => sprites.filter(each => each.group === group),
    addEvent: jest.fn(),
    getCallbackArgListForEvent: () => [],
  };
  return {
    library,
    p5Wrapper: {p5: {frameCount: 1, width: 400, height: 400}},
    onControlsChange: jest.fn(),
    onPlayerProgress: null,
    captureFrameIfDue: jest.fn(),
  };
};

const features = [];

// A feature in a scene with these sprites, after a run has started.
const startFeature = (sprites, level = PLATFORM_LEVEL) => {
  const engine = makeEngine(sprites);
  const feature = new PlatformFeature(engine);
  features.push(feature);
  feature.initForLevel(level);
  feature.startRun(engine.library);
  return {engine, feature, commands: engine.library.commands};
};

describe('PlatformFeature', () => {
  afterEach(() => {
    features.splice(0).forEach(feature => feature.destroy());
  });

  it('is on only for a level that names the platform library', () => {
    expect(startFeature([]).feature.backgroundDim()).toBe(0.25);
    expect(startFeature([], {}).feature.backgroundDim()).toBeUndefined();
    expect(
      startFeature([], {
        helperLibraries: ['NativeSpriteLab'],
      }).feature.backgroundDim()
    ).toBeUndefined();
  });

  it('owns the platform library name and no other', () => {
    const {feature} = startFeature([]);
    expect(feature.ownsHelperLibrary('zGameDev')).toBe(true);
    expect(feature.ownsHelperLibrary('NativeSpriteLab')).toBeUndefined();
  });

  it('starts each run at downward gravity and reports it', () => {
    const {engine, feature, commands} = startFeature([]);
    expect(feature.gravity()).toBe(PLATFORM_GRAVITY);
    expect(engine.onControlsChange).toHaveBeenLastCalledWith({
      platformer: true,
      gravity: PLATFORM_GRAVITY,
    });
    commands.setPlatformGravityDirection('up');
    expect(feature.gravity()).toBe(-PLATFORM_GRAVITY);
    expect(engine.onControlsChange).toHaveBeenLastCalledWith({
      platformer: true,
      gravity: -PLATFORM_GRAVITY,
    });
    feature.startRun(engine.library);
    expect(feature.gravity()).toBe(PLATFORM_GRAVITY);
    expect(engine.onControlsChange).toHaveBeenLastCalledWith({
      platformer: true,
      gravity: PLATFORM_GRAVITY,
    });
  });

  it('gives the default gravity outside a platform scene', () => {
    const {feature, commands} = startFeature([], {});
    commands.setPlatformGravityDirection('up');
    expect(feature.gravity()).toBe(PLATFORM_GRAVITY);
  });

  it('decides a touch between a sprite and a block by the body in a platform scene', () => {
    const wall = wallAt(1, 6);
    const standing = makeSprite(75, 275);
    // 3px of the body inside the block's corner on both axes.
    const brushing = makeSprite(43, 278);
    const {feature} = startFeature([wall, standing, brushing]);
    expect(feature.spritesTouch(standing, wall)).toBe(true);
    expect(feature.spritesTouch(wall, standing)).toBe(true);
    expect(feature.spritesTouch(brushing, wall)).toBe(false);
  });

  it('outside a platform scene, leaves the stock test to decide when the body does not touch the block', () => {
    const wall = wallAt(1, 6);
    const standing = makeSprite(75, 275);
    const brushing = makeSprite(43, 278);
    const {feature} = startFeature([wall, standing, brushing], {});
    expect(feature.spritesTouch(standing, wall)).toBe(true);
    expect(feature.spritesTouch(brushing, wall)).toBeUndefined();
  });

  it('decides a touch between two sprites by their bodies, in a platform scene only', () => {
    // 24px apart the pictures overlap and the bodies do not; 19px apart the
    // bodies overlap.
    const first = makeSprite(100, 100);
    const near = makeSprite(119, 100);
    const far = makeSprite(124, 100);
    const inPlatformScene = startFeature([first, near, far]).feature;
    expect(inPlatformScene.spritesTouch(first, near)).toBe(true);
    expect(inPlatformScene.spritesTouch(first, far)).toBe(false);
    const outside = startFeature([first, near, far], {}).feature;
    expect(outside.spritesTouch(first, near)).toBeUndefined();
  });

  it('says whether a player is airborne, and nothing for other sprites', () => {
    const wall = wallAt(1, 6);
    const standing = makeSprite(75, 275, PLAYER_GROUP);
    const falling = makeSprite(75, 100, PLAYER_GROUP);
    const object = makeSprite(75, 100);
    const sprites = [wall, standing, falling, object];
    const {feature} = startFeature(sprites);
    expect(feature.airborne(standing)).toBe(false);
    expect(feature.airborne(falling)).toBe(true);
    expect(feature.airborne(object)).toBeUndefined();
    expect(startFeature(sprites, {}).feature.airborne(falling)).toBeUndefined();
  });

  it('says whether a player stands with its toes over a drop on the left or the right, and nothing for other sprites', () => {
    // The block ends at x 100, and the body spans x 85 to 105.
    const wall = wallAt(1, 6);
    const player = makeSprite(95, 275, PLAYER_GROUP);
    const {feature} = startFeature([wall, player]);
    expect(feature.atEdge(player, 1)).toBe(true);
    expect(feature.atEdge(player, -1)).toBe(false);
    expect(feature.atEdge(makeSprite(95, 275), 1)).toBeUndefined();
  });

  it("tells the audio's observer of the player to forget the player when a run starts", () => {
    const {engine, feature} = startFeature([]);
    const observer = {forget: jest.fn(), observe: jest.fn()};
    feature.setPlayerObserver(observer);
    feature.startRun(engine.library);
    expect(observer.forget).toHaveBeenCalledTimes(1);
  });

  it('stops listening for the collision boxes shortcut when destroyed', () => {
    const remove = jest.spyOn(window, 'removeEventListener');
    const {feature} = startFeature([]);
    feature.destroy();
    expect(remove).toHaveBeenCalledWith(
      'keydown',
      feature.onCollisionBoxesKey_
    );
    remove.mockRestore();
  });

  it('jumps a standing player and not one in the air', () => {
    const wall = wallAt(1, 6);
    const standing = makeSprite(75, 275, PLAYER_GROUP);
    const {commands} = startFeature([wall, standing]);
    commands.platformJump();
    expect(standing.velocity.y).toBeLessThan(0);

    const falling = makeSprite(75, 100, PLAYER_GROUP);
    startFeature([wall, falling]).commands.platformJump();
    expect(falling.velocity.y).toBe(0);
  });

  it('gives the blocks, and the bodies of the other sprites that are not removed, as what the weather lands on', () => {
    const removed = {...makeSprite(200, 100), removed: true};
    const {feature} = startFeature([
      wallAt(1, 6),
      makeSprite(75, 275),
      removed,
    ]);
    expect(feature.solids()).toEqual({
      walls: [{x: 75, y: 325, halfW: 25, halfH: 25}],
      bodies: [{x: 75, y: 280, halfW: 10, halfH: 20}],
    });
  });
});
