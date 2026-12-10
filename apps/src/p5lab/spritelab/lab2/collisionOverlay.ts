// The collision boxes overlay: a way to see what the platform physics and
// the "when touches" block measure. It is off unless the page's URL has
// ?collision-boxes=true or Alt+Shift+T turns it on.

import {queryParams} from '@cdo/apps/code-studio/utils';

import {
  bodyBox,
  bodiesTouch,
  CollisionBox,
  CONTACT_EPSILON,
  PhysicsBox,
  PLATFORM_GRAVITY,
  touchesWall,
  wallBox,
} from './platformPhysics';

export interface OverlayBox extends CollisionBox {
  /** A `spriteTouchBody` box is a sprite's box for touches with other
      sprites, given only when it differs from the sprite's body. */
  kind: 'wall' | 'body' | 'spriteTouchBody';
  /** Two sprites touch when bodiesTouch holds for their `spriteTouchBody`
      boxes. A body and a block touch when touchesWall holds, unless the
      sprite only rests on the block and `ignoresFooting` is true for it.
      When a sprite's `spriteTouchBody` box differs from its body, the body
      is marked only when it touches a block. */
  touching: boolean;
}

/**
 * Each block's cell, then each sprite's body, then the `spriteTouchBody`
 * box of each sprite for which it differs from the body, each marked with
 * whether it touches anything. A sprite for which `ignoresFooting` is true
 * is not marked for the block it rests on, nor that block for it: an object
 * placed on a block would keep both marked the whole game.
 */
export function collisionOverlayBoxes<Sprite extends PhysicsBox>(
  sprites: Sprite[],
  walls: PhysicsBox[],
  gravityOf: (sprite: Sprite) => number = () => PLATFORM_GRAVITY,
  ignoresFooting: (sprite: Sprite) => boolean = () => false,
  spriteTouchBody: (sprite: Sprite) => CollisionBox = sprite =>
    bodyBox(sprite, gravityOf(sprite))
): OverlayBox[] {
  const bodies = sprites.map(sprite => bodyBox(sprite, gravityOf(sprite)));
  const touchBodies = sprites.map(spriteTouchBody);
  const restsOn = (body: CollisionBox, wall: PhysicsBox) => {
    const box = wallBox(wall);
    return (
      Math.abs(body.y + body.halfH - (box.y - box.halfH)) <= CONTACT_EPSILON
    );
  };
  const touchesBlock = (sprite: Sprite, wall: PhysicsBox) =>
    touchesWall(sprite, wall, gravityOf(sprite), () => [
      ...walls.filter(other => other !== wall).map(wallBox),
      ...touchBodies.filter((_, i) => sprites[i] !== sprite),
    ]) &&
    !(ignoresFooting(sprite) && restsOn(bodies[sprites.indexOf(sprite)], wall));
  const touchesSprite = (i: number) =>
    touchBodies.some(
      (other, j) => j !== i && bodiesTouch(touchBodies[i], other)
    );
  const hasTwoBoxes = sprites.map(
    (_, i) =>
      bodies[i].x !== touchBodies[i].x ||
      bodies[i].y !== touchBodies[i].y ||
      bodies[i].halfW !== touchBodies[i].halfW ||
      bodies[i].halfH !== touchBodies[i].halfH
  );
  return [
    ...walls.map(wall => ({
      ...wallBox(wall),
      kind: 'wall' as const,
      touching: sprites.some(sprite => touchesBlock(sprite, wall)),
    })),
    ...sprites.map((sprite, i) => ({
      ...bodies[i],
      kind: 'body' as const,
      touching:
        walls.some(wall => touchesBlock(sprite, wall)) ||
        (!hasTwoBoxes[i] && touchesSprite(i)),
    })),
    ...sprites.flatMap((_, i) =>
      hasTwoBoxes[i]
        ? [
            {
              ...touchBodies[i],
              kind: 'spriteTouchBody' as const,
              touching: touchesSprite(i),
            },
          ]
        : []
    ),
  ];
}

// Whether the overlay is shown. It is module state so that it outlasts the
// game engine: the page makes a new engine for each level.
let shown: boolean | undefined;

export function collisionBoxesShown(): boolean {
  if (shown === undefined) {
    shown = queryParams('collision-boxes') === 'true';
  }
  return shown;
}

export function toggleCollisionBoxes(): void {
  shown = !collisionBoxesShown();
}

/** Alt+Shift+T. `code` is the physical key: with Alt held, some keyboards
    report another character as the key. */
export function isCollisionBoxesShortcut(event: {
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  code: string;
}): boolean {
  return (
    event.altKey &&
    event.shiftKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    event.code === 'KeyT'
  );
}
