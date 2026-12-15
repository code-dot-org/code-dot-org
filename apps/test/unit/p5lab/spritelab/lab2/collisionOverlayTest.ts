import {queryParams} from '@cdo/apps/code-studio/utils';
import {
  collisionOverlayBoxes,
  isCollisionBoxesShortcut,
} from '@cdo/apps/p5lab/spritelab/lab2/collisionOverlay';
import {
  bodyBox,
  CollisionBox,
} from '@cdo/apps/p5lab/spritelab/lab2/platformPhysics';

jest.mock('@cdo/apps/code-studio/utils', () => ({queryParams: jest.fn()}));

const box = (x: number, y: number, width: number, height: number) => ({
  position: {x, y},
  width,
  height,
  scale: 1,
});

describe('collisionOverlay', () => {
  it("gives each block's cell and each sprite's body, marking the ones that touch", () => {
    // A 50px block at (75, 325), a 25x50 sprite standing on it, and a
    // second sprite well away from it.
    const walls = [box(75, 325, 50, 50)];
    const sprites = [box(75, 275, 25, 50), box(300, 100, 25, 50)];
    expect(collisionOverlayBoxes(sprites, walls)).toEqual([
      {kind: 'wall', touching: true, x: 75, y: 325, halfW: 25, halfH: 25},
      {kind: 'body', touching: true, x: 75, y: 280, halfW: 10, halfH: 20},
      {kind: 'body', touching: false, x: 300, y: 105, halfW: 10, halfH: 20},
    ]);
  });

  it('marks two sprites whose bodies overlap, and neither when only their pictures overlap', () => {
    // 25x50 sprites have 20x40 bodies. 24px apart, the pictures overlap by
    // 1px and the bodies are 4px apart; 19px apart, the bodies overlap.
    const touching = (dx: number) =>
      collisionOverlayBoxes(
        [box(100, 100, 25, 50), box(100 + dx, 100, 25, 50)],
        []
      ).map(b => b.touching);
    expect(touching(24)).toEqual([false, false]);
    expect(touching(19)).toEqual([true, true]);
  });

  it('marks two sprites whose bodies rest against each other', () => {
    // 40px apart, one over the other, the 40px bodies meet edge to edge.
    const boxes = collisionOverlayBoxes(
      [box(100, 100, 25, 50), box(100, 140, 25, 50)],
      []
    );
    expect(boxes.map(b => b.touching)).toEqual([true, true]);
  });

  it('marks two sprites by the bodies spriteTouchBody gives', () => {
    // The first sprite's body is anchored at the top of its picture and
    // ends at y 175. The second's is anchored at the bottom of its picture
    // and starts at y 185; anchored at the top, it starts at y 175.
    const first = box(100, 160, 25, 50);
    const second = box(100, 200, 25, 50);
    const marks = (
      spriteTouchBody?: (sprite: ReturnType<typeof box>) => CollisionBox
    ) =>
      collisionOverlayBoxes(
        [first, second],
        [],
        sprite => (sprite === first ? -0.75 : 0.75),
        undefined,
        spriteTouchBody
      ).map(b => b.touching);
    expect(marks()).toEqual([false, false]);
    // The first sprite's body, the second's body, then the second's
    // spriteTouchBody box.
    expect(marks(sprite => bodyBox(sprite, -0.75))).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("gives a spriteTouchBody box only when it differs from the sprite's body", () => {
    // A 25x50 sprite whose body is at the bottom of its picture, from y 185
    // to 225, and whose spriteTouchBody box is at the top, from y 175 to 215.
    const sprite = box(100, 200, 25, 50);
    expect(
      collisionOverlayBoxes([sprite], [], undefined, undefined, each =>
        bodyBox(each, -0.75)
      )
    ).toEqual([
      {kind: 'body', touching: false, x: 100, y: 205, halfW: 10, halfH: 20},
      {
        kind: 'spriteTouchBody',
        touching: false,
        x: 100,
        y: 195,
        halfW: 10,
        halfH: 20,
      },
    ]);
    expect(collisionOverlayBoxes([sprite], [])).toHaveLength(1);
  });

  it("leaves a block unmarked for a sprite with 3px over it when another sprite's spriteTouchBody box is firmly under that sprite, and ignores the sprite's own spriteTouchBody box", () => {
    // The first sprite stands with 3px of its body over the block. Anchored
    // at the top of its picture, the second sprite's body has its top level
    // with the block's top and is under 7px of the first; anchored at the
    // bottom, it is 10px lower.
    const walls = [box(75, 325, 50, 50)];
    const sprites = [box(43, 275, 25, 50), box(30, 325, 25, 50)];
    const marks = (
      spriteTouchBody?: (sprite: ReturnType<typeof box>) => CollisionBox
    ) =>
      collisionOverlayBoxes(
        sprites,
        walls,
        undefined,
        undefined,
        spriteTouchBody
      ).map(b => b.touching);
    expect(marks()).toEqual([true, true, false]);
    // The block, the first sprite's body, the second's body, then the
    // second's spriteTouchBody box.
    expect(
      marks(sprite => bodyBox(sprite, sprite === sprites[1] ? -0.75 : 0.75))
    ).toEqual([false, true, false, true]);
    // A sprite with 3px of its body under the block, whose spriteTouchBody
    // box extends 10px above its body.
    expect(
      collisionOverlayBoxes(
        [box(43, 365, 25, 50)],
        walls,
        undefined,
        undefined,
        sprite => bodyBox(sprite, -0.75)
      ).map(b => b.touching)
    ).toEqual([true, true, false]);
  });

  it('leaves a block unmarked for a sprite with 3px over it and most of its body over the block beside it', () => {
    // The body spans x 33 to 53. The first block starts at x 50, and the
    // second ends there.
    const sprite = box(43, 275, 25, 50);
    const marks = (walls: ReturnType<typeof box>[]) =>
      collisionOverlayBoxes([sprite], walls).map(b => b.touching);
    expect(marks([box(75, 325, 50, 50)])).toEqual([true, true]);
    expect(marks([box(75, 325, 50, 50), box(25, 325, 50, 50)])).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('leaves an object unmarked for the block it rests on when ignoresFooting is true for it', () => {
    const walls = [box(75, 325, 50, 50)];
    const object = box(75, 275, 25, 50);
    const marks = (sprites: ReturnType<typeof box>[]) =>
      collisionOverlayBoxes(
        sprites,
        walls,
        undefined,
        sprite => sprite === object
      ).map(b => b.touching);
    // The block, then the object.
    expect(marks([object])).toEqual([false, false]);
    // A second sprite standing on the block and overlapping the object marks
    // all three.
    expect(marks([object, box(85, 275, 25, 50)])).toEqual([true, true, true]);
  });

  it('still marks a sprite pressed against the side of a block when ignoresFooting is true for it', () => {
    // The block's right edge is at x 100; the body is 20px wide.
    const boxes = collisionOverlayBoxes(
      [box(110, 325, 25, 50)],
      [box(75, 325, 50, 50)],
      undefined,
      () => true
    );
    expect(boxes.map(b => b.touching)).toEqual([true, true]);
  });

  it('marks nothing when a sprite only brushes a corner', () => {
    const walls = [box(75, 325, 50, 50)];
    // 3px of the body over the block's top-left corner on both axes.
    const boxes = collisionOverlayBoxes([box(43, 278, 25, 50)], walls);
    expect(boxes.map(b => b.touching)).toEqual([false, false]);
  });

  it('measures a sprite under upward gravity by a body anchored at its top', () => {
    // The sprite rests under the block: picture top on the underside (350).
    const walls = [box(75, 325, 50, 50)];
    const sprites = [box(75, 375, 25, 50)];
    expect(collisionOverlayBoxes(sprites, walls, () => -0.75)).toEqual([
      {kind: 'wall', touching: true, x: 75, y: 325, halfW: 25, halfH: 25},
      {kind: 'body', touching: true, x: 75, y: 370, halfW: 10, halfH: 20},
    ]);
    // Measured as if gravity were down, the body is 10px below the block.
    expect(collisionOverlayBoxes(sprites, walls)[1].touching).toBe(false);
  });

  // Whether the overlay is shown is module state, so each case loads the
  // module afresh.
  const freshOverlay = (param: string | undefined) => {
    (queryParams as jest.Mock).mockImplementation((name: string) =>
      name === 'collision-boxes' ? param : undefined
    );
    let overlay!: typeof import('@cdo/apps/p5lab/spritelab/lab2/collisionOverlay');
    jest.isolateModules(() => {
      overlay = require('@cdo/apps/p5lab/spritelab/lab2/collisionOverlay');
    });
    return overlay;
  };

  it('starts shown with ?collision-boxes=true, and hidden without it', () => {
    expect(freshOverlay(undefined).collisionBoxesShown()).toBe(false);
    expect(freshOverlay('true').collisionBoxesShown()).toBe(true);
  });

  it('toggles from either start', () => {
    const hidden = freshOverlay(undefined);
    hidden.toggleCollisionBoxes();
    expect(hidden.collisionBoxesShown()).toBe(true);
    hidden.toggleCollisionBoxes();
    expect(hidden.collisionBoxesShown()).toBe(false);
    const shown = freshOverlay('true');
    shown.toggleCollisionBoxes();
    expect(shown.collisionBoxesShown()).toBe(false);
  });

  it('takes Alt+Shift+T as its shortcut, by the physical key', () => {
    const key = {
      altKey: true,
      shiftKey: true,
      ctrlKey: false,
      metaKey: false,
      code: 'KeyT',
    };
    expect(isCollisionBoxesShortcut(key)).toBe(true);
    expect(isCollisionBoxesShortcut({...key, shiftKey: false})).toBe(false);
    expect(isCollisionBoxesShortcut({...key, altKey: false})).toBe(false);
    expect(isCollisionBoxesShortcut({...key, ctrlKey: true})).toBe(false);
    expect(isCollisionBoxesShortcut({...key, code: 'KeyB'})).toBe(false);
  });
});
