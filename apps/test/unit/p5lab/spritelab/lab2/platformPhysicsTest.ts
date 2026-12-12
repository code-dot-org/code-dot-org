import {
  distanceToEdgeAhead,
  distanceToWallAhead,
  hasSupportAhead,
  hasSupportAt,
  isAtEdge,
  isSupported,
  touchesWall,
  wallBox,
  bodiesTouch,
  bodyBox,
  CollisionBox,
  canStartJump,
  jumpSpeedFromBelow,
  LEDGE_FALL_SPEED,
  MAX_GRACE_DROP,
  pushBodyOutOfWalls,
  JUMP_GRACE_FRAMES,
  resolvePlatformPhysics,
  PhysicsBox,
  PhysicsSprite,
  TERMINAL_FALL_SPEED,
  PLATFORM_GRAVITY,
} from '@cdo/apps/p5lab/spritelab/lab2/platformPhysics';

// One test per feel rule, on the lab's real geometry (400x400 view, 50px
// grid).
const VIEW = {width: 400, height: 400};

// Default art box 25x50 at scale 1: body 20x40, feet-anchored (drop 5).
const makeSprite = (x: number, y: number, w = 25, h = 50): PhysicsSprite => ({
  position: {x, y},
  velocity: {x: 0, y: 0},
  width: w,
  height: h,
  scale: 1,
});

const wallAt = (col: number, row: number): PhysicsBox => ({
  position: {x: col * 50 + 25, y: row * 50 + 25},
  width: 50,
  height: 50,
  scale: 1,
});

const feet = (sprite: PhysicsSprite) =>
  sprite.position.y + (sprite.height * sprite.scale) / 2;

// One frame: p5's pre-phase velocity integration, held-key movement (the
// interpreted blocks move sprites imperatively), then the resolver.
const step = (sprite: PhysicsSprite, walls: PhysicsBox[], vx = 0) => {
  sprite.position.y += sprite.velocity.y;
  sprite.position.x += vx;
  resolvePlatformPhysics(
    [{sprite, x: sprite.position.x, y: sprite.position.y}],
    walls,
    VIEW
  );
};

const run = (
  sprite: PhysicsSprite,
  walls: PhysicsBox[],
  frames: number,
  vx = 0,
  onFrame?: (sprite: PhysicsSprite, frame: number) => void
) => {
  for (let i = 0; i < frames; i++) {
    step(sprite, walls, vx);
    if (onFrame) {
      onFrame(sprite, i);
    }
  }
};

describe('platformPhysics', () => {
  it('lands a fall with the feet exactly on the block top, never deeper', () => {
    const walls = [wallAt(0, 6), wallAt(1, 6), wallAt(2, 6)];
    const player = makeSprite(75, 100);
    let deepest = 0;
    run(player, walls, 40, 0, s => (deepest = Math.max(deepest, feet(s))));
    expect(feet(player)).toBe(300);
    expect(deepest).toBe(300);
  });

  it('accrues gravity and caps the fall speed', () => {
    const player = makeSprite(200, 0);
    run(player, [], 30);
    expect(player.velocity.y).toBe(TERMINAL_FALL_SPEED + PLATFORM_GRAVITY);
  });

  it('stops a walker at a wall face', () => {
    const walls = [wallAt(4, 7)];
    const player = makeSprite(100, 375);
    run(player, walls, 30, 6);
    expect(player.position.x).toBe(190);
    expect(feet(player)).toBe(400);
  });

  it('does not teleport a two-row-tall walker onto a head-height block', () => {
    const walls = [wallAt(4, 6)];
    const player = makeSprite(100, 350, 25, 100);
    const feetSeen = new Set<number>();
    run(player, walls, 30, 6, s => feetSeen.add(feet(s)));
    expect(player.position.x).toBe(190);
    expect([...feetSeen]).toEqual([400]);
  });

  it('slides a same-frame lateral graze off the corner instead of landing', () => {
    // One frame of a diagonal fall clipping the block's near corner by 4px:
    // prev is clear of the column, so this is a graze, not an arrival.
    const walls = [wallAt(3, 6)];
    const player = makeSprite(144, 280.75);
    player.velocity.y = 10.75;
    player.__slab2Prev = {x: 138, y: 270};
    resolvePlatformPhysics([{sprite: player, x: 144, y: 280.75}], walls, VIEW);
    expect(player.position.x).toBe(140);
    expect(feet(player)).toBeGreaterThan(300);
  });

  it('lands a body that was already over the column, even off-center', () => {
    const walls = [wallAt(3, 6)];
    const player = makeSprite(148, 280.75);
    player.velocity.y = 10.75;
    player.__slab2Prev = {x: 142, y: 270};
    resolvePlatformPhysics([{sprite: player, x: 148, y: 280.75}], walls, VIEW);
    expect(player.position.x).toBe(148);
    expect(feet(player)).toBe(300);
  });

  it('enters an opening in a face from a pinned slide, at every fall phase', () => {
    // A doorway: blocks above and below an open row in one column. The
    // start positions put the body beside the upper block, so the held
    // right key pins the slide at x=140; entry means feet on the lower
    // block's top, body past the face line.
    const walls = [wallAt(3, 4), wallAt(3, 6)];
    for (const startY of [215, 220, 225, 230]) {
      const player = makeSprite(140, startY);
      let entered = false;
      run(player, walls, 60, 6, s => {
        if (feet(s) === 300 && s.position.x > 150) {
          entered = true;
        }
      });
      expect(entered).toBe(true);
    }
  });

  it('perches a straight-down fall on a corner it is directly over', () => {
    const walls = [wallAt(3, 6)];
    const player = makeSprite(141, 100);
    run(player, walls, 40);
    expect(player.position.x).toBe(141);
    expect(feet(player)).toBe(300);
  });

  it('returns a straight-up jump to its takeoff footing', () => {
    const walls = [wallAt(3, 6)];
    const player = makeSprite(141, 275);
    player.__slab2Prev = {x: 141, y: 275};
    player.velocity.y = -13.5;
    const xs = new Set<number>();
    run(player, walls, 60, 0, s => xs.add(s.position.x));
    expect([...xs]).toEqual([141]);
    expect(feet(player)).toBe(300);
  });

  it('stops a head bonk without any sideways shift', () => {
    // The corner of the block above covers 6px of the 20px body, more than
    // a quarter of it, so the body stops under the block where it is.
    const walls = [wallAt(3, 4)];
    const player = makeSprite(146, 375);
    player.__slab2Prev = {x: 146, y: 375};
    player.velocity.y = -13.5;
    const xs = new Set<number>();
    run(player, walls, 60, 0, s => xs.add(s.position.x));
    expect([...xs]).toEqual([146]);
    expect(feet(player)).toBe(400);
  });

  describe('a jump with a wall overhead', () => {
    // A ceiling in row 4 (y 200 to 250) with an opening at column 3 (x 150
    // to 200). A 62.5px picture has a 50px body, as wide as the opening.
    const ceiling = [wallAt(2, 4), wallAt(4, 4)];
    const underCeilingY = 265;
    const jump = (player: PhysicsSprite, walls: PhysicsBox[]) => {
      player.velocity.y = -16;
      let highestY = player.position.y;
      run(player, walls, 60, 0, s => {
        highestY = Math.min(highestY, s.position.y);
      });
      return highestY;
    };

    it('moves a body into the opening when it is off by less than a quarter of its width', () => {
      [-12, -5, 0, 5, 12].forEach(off => {
        const player = makeSprite(175 + off, 375, 62.5);
        expect(jump(player, ceiling)).toBeLessThan(underCeilingY - 20);
        expect(player.position.x).toBe(175);
        expect(feet(player)).toBe(400);
      });
    });

    it('stops a body where it is when it is off by a quarter of its width', () => {
      [-12.5, 12.5].forEach(off => {
        const player = makeSprite(175 + off, 375, 62.5);
        expect(jump(player, ceiling)).toBe(underCeilingY);
        expect(player.position.x).toBe(175 + off);
      });
    });

    it('stops a body wider than the opening', () => {
      const player = makeSprite(175, 375, 70);
      expect(jump(player, ceiling)).toBe(underCeilingY);
      expect(player.position.x).toBe(175);
    });

    it('stops a body when a wall is in the place it would be moved to', () => {
      // 5px of the body (x 145 to 185) is under the left ceiling block. A
      // wall just under the ceiling has its left side at x 185, level with
      // the body's right side.
      const beside: PhysicsBox = {
        position: {x: 210, y: 275},
        width: 50,
        height: 50,
        scale: 1,
      };
      const player = makeSprite(165, 375, 50);
      expect(jump(player, [wallAt(2, 4), beside])).toBe(underCeilingY);
      expect(player.position.x).toBe(165);
    });

    it('moves a body past the corner of a single block', () => {
      const player = makeSprite(141, 375);
      expect(jump(player, [wallAt(3, 4)])).toBeLessThan(underCeilingY - 20);
      expect(player.position.x).toBe(140);
    });

    it('touches neither side of an opening exactly its width on the way through', () => {
      const player = makeSprite(181, 375, 62.5);
      player.velocity.y = -16;
      let touched = false;
      run(player, ceiling, 60, 0, s => {
        touched = touched || ceiling.some(wall => touchesWall(s, wall));
      });
      expect(player.position.x).toBe(175);
      expect(touched).toBe(false);
    });

    it('touches the side of the opening that it walks into on the way through', () => {
      const player = makeSprite(175, 375, 62.5);
      player.velocity.y = -16;
      while (player.position.y > 240) {
        step(player, ceiling);
      }
      step(player, ceiling, 3);
      expect(player.position.x).toBe(175);
      expect(touchesWall(player, wallAt(4, 4))).toBe(true);
      expect(touchesWall(player, wallAt(2, 4))).toBe(false);
    });

    it('records the sideways move that clears a wall overhead, for one frame', () => {
      const player = makeSprite(181, 375, 62.5);
      player.velocity.y = -16;
      const nudges: number[] = [];
      run(player, ceiling, 20, 0, s => nudges.push(s.__slab2Nudge ?? 0));
      expect(nudges.filter(nudge => nudge !== 0)).toEqual([-6]);
    });

    it('goes into an opening in the side of a wall when the jump is made while walking into it', () => {
      // Blocks in rows 7 and 5 from column 4, with a tunnel in row 6 (y 300
      // to 350) between them. A 50px picture has a 40px body.
      const walls = [4, 5, 6, 7].flatMap(col => [
        wallAt(col, 7),
        wallAt(col, 5),
      ]);
      [1, 2, 3, 4, 5].forEach(speed => {
        const player = makeSprite(150, 375, 50, 50);
        run(player, walls, 30, speed);
        expect(player.position.x).toBe(180);
        player.velocity.y = -16;
        run(player, walls, 40, speed);
        expect(player.position.x).toBeGreaterThan(200);
        expect(feet(player)).toBe(350);
      });
    });

    it('does not move a body back out of an opening it is walking into', () => {
      // A ceiling in row 6 from column 4 leaves a 50px opening over the
      // floor. The body hops as it walks in under the ceiling's corner.
      const walls = [4, 5, 6, 7].map(col => wallAt(col, 6));
      [1, 2, 3, 5].forEach(speed => {
        for (let x = 150; x <= 190; x++) {
          const player = makeSprite(x, 375);
          run(player, walls, 5);
          player.velocity.y = -13.5;
          const nudges: number[] = [];
          run(player, walls, 40, speed, s => nudges.push(s.__slab2Nudge ?? 0));
          expect(nudges.filter(nudge => nudge !== 0)).toEqual([]);
        }
      });
    });

    it('does not move a body off the block it stands on', () => {
      // The body (x 184 to 204) stands with 4px of its width on the block in
      // row 6. The block in row 3 of the same column is above those same 4px,
      // less than a quarter of the 20px body, so the move that clears it would
      // take the body off the block it stands on.
      const walls = [wallAt(4, 6), wallAt(4, 3)];
      const player = makeSprite(194, 275);
      run(player, walls, 2);
      player.velocity.y = -16;
      run(player, walls, 60);
      expect(player.position.x).toBe(194);
      expect(feet(player)).toBe(300);
    });

    it('does not move a rising body off the edge of the view', () => {
      // The picture is against the left edge. 6.25px of its body is under
      // the block, and the body would have to move further left to clear it.
      const player = makeSprite(31.25, 375, 62.5);
      player.velocity.y = -16;
      run(player, [wallAt(1, 4)], 30);
      expect(player.position.x).toBe(31.25);
    });
  });

  describe('a body resting against the side of a wall, at fractional art sizes', () => {
    const jumpSpeed = 12;
    const sizes = [1, 0.83, 1.19].flatMap(scale =>
      [20, 23.7, 31.3].map(width => ({scale, width}))
    );

    // Stands a player on the floor at row 6, against the wall in column 4.
    const standAgainstWall = (
      walls: PhysicsBox[],
      {scale, width}: {scale: number; width: number}
    ) => {
      const sprite = {
        ...makeSprite(165, 300 - (40 * scale) / 2, width, 40),
        scale,
      };
      run(sprite, walls, 30, 3);
      run(sprite, walls, 5);
      return sprite;
    };

    it('jumps past a block on top of the wall', () => {
      const walls = [wallAt(3, 6), wallAt(4, 6), wallAt(4, 5), wallAt(4, 4)];
      sizes.forEach(size => {
        const sprite = standAgainstWall(walls, size);
        const restY = sprite.position.y;
        let highestY = restY;
        sprite.velocity.y = -jumpSpeed;
        run(sprite, walls, 40, 0, s => {
          highestY = Math.min(highestY, s.position.y);
        });
        // Higher than one block: the upper block did not stop it.
        expect(restY - highestY).toBeGreaterThan(50);
      });
    });

    it('comes back down to its footing, not onto the top edge of the wall', () => {
      const walls = [wallAt(3, 6), wallAt(4, 6), wallAt(4, 5)];
      sizes.forEach(size => {
        const sprite = standAgainstWall(walls, size);
        const restY = sprite.position.y;
        sprite.velocity.y = -jumpSpeed;
        run(sprite, walls, 60);
        expect(sprite.position.y).toBeCloseTo(restY);
      });
    });
  });

  it('keeps footing until the body has fully left an edge', () => {
    const walls = [wallAt(0, 6), wallAt(1, 6), wallAt(2, 6)];
    const player = makeSprite(75, 275);
    player.__slab2Prev = {x: 75, y: 275};
    let lastStandingX = 0;
    run(player, walls, 30, 6, s => {
      if (feet(s) === 300) {
        lastStandingX = s.position.x;
      }
    });
    // Right edge at 150, body halfW 10: footing holds past the center-over
    // point and ends only when the body leaves (quantized by the 6px step).
    expect(lastStandingX).toBeGreaterThanOrEqual(150);
    expect(lastStandingX).toBeLessThan(160);
    expect(feet(player)).toBeGreaterThan(300);
  });

  it('falls promptly off an edge — walking never carries across a one-block gap', () => {
    const walls = [
      wallAt(0, 6),
      wallAt(1, 6),
      wallAt(3, 6),
      wallAt(3, 7),
      wallAt(4, 6),
    ];
    // Every default-size costume shape drops in, including the widest
    // possible body (50px art), at every walk-off phase.
    for (const [w, h] of [
      [25, 50],
      [50, 50],
      [50, 32],
    ]) {
      for (const startX of [15, 19, 23, 27, 31, 35]) {
        const player = makeSprite(startX, 300 - h / 2, w, h);
        player.__slab2Prev = {x: startX, y: 300 - h / 2};
        run(player, walls, 60, 6);
        expect(feet(player)).toBe(400);
        expect(player.position.x).toBe(150 - (w * 0.8) / 2);
      }
    }
  });

  it('contains the sides and floor but leaves the top open', () => {
    const player = makeSprite(30, 375);
    run(player, [], 20, -6);
    expect(player.position.x).toBe(12.5);
    expect(feet(player)).toBe(400);
    const flyer = makeSprite(200, 20);
    flyer.velocity.y = -14;
    step(flyer, []);
    step(flyer, []);
    expect(flyer.position.y).toBeLessThan(0);
  });
});

// The set-gravity block's resolver seam: a custom magnitude, and a negative
// value flipping the world vertically.
describe('platformPhysics at zero gravity', () => {
  const walls = [wallAt(1, 6)];

  it('does not drop a player that steps off its block', () => {
    const player = makeSprite(75, 275);
    step(player, walls); // settle __slab2Prev
    for (let i = 0; i < 20; i++) {
      player.position.x += 4;
      resolvePlatformPhysics(
        [{sprite: player, x: player.position.x, y: player.position.y}],
        walls,
        VIEW,
        0
      );
    }
    expect(player.position.x).toBeGreaterThan(120);
    expect(player.position.y).toBe(275);
    expect(player.velocity.y).toBe(0);
  });

  it('steers up into a block and stops under it, and stops at the top edge', () => {
    // Under the block (top 300..350, at row 6), moving up.
    const player = makeSprite(75, 400);
    step(player, walls);
    for (let i = 0; i < 40; i++) {
      player.position.y -= 3;
      resolvePlatformPhysics(
        [{sprite: player, x: player.position.x, y: player.position.y}],
        walls,
        VIEW,
        0
      );
    }
    // Body top against the underside: body centre 370, image centre 5 above.
    expect(player.position.y).toBeCloseTo(350 + 20 - 5, 0);
    const free = makeSprite(300, 100);
    step(free, walls);
    for (let i = 0; i < 60; i++) {
      free.position.y -= 3;
      resolvePlatformPhysics(
        [{sprite: free, x: free.position.x, y: free.position.y}],
        walls,
        VIEW,
        0
      );
    }
    expect(free.position.y).toBeGreaterThan(0);
    expect(free.position.y).toBeLessThan(30);
  });

  it('forgets vertical speed carried in from before', () => {
    const player = makeSprite(200, 200);
    player.velocity.y = -12;
    resolvePlatformPhysics([{sprite: player, x: 200, y: 200}], walls, VIEW, 0);
    expect(player.velocity.y).toBe(0);
  });

  it('does not move a rising body sideways without gravity', () => {
    const walls = [wallAt(2, 4), wallAt(4, 4)];
    const player = makeSprite(181, 300, 62.5);
    for (let i = 0; i < 20; i++) {
      player.position.y -= 5;
      resolvePlatformPhysics(
        [{sprite: player, x: player.position.x, y: player.position.y}],
        walls,
        VIEW,
        0
      );
    }
    expect(player.position.x).toBe(181);
  });
});

describe('platformPhysics with custom gravity', () => {
  const stepWith = (
    sprite: PhysicsSprite,
    walls: PhysicsBox[],
    gravity: number,
    vx = 0
  ) => {
    sprite.position.y += sprite.velocity.y;
    sprite.position.x += vx;
    resolvePlatformPhysics(
      [{sprite, x: sprite.position.x, y: sprite.position.y}],
      walls,
      VIEW,
      gravity
    );
  };

  it('accrues the given magnitude instead of the default', () => {
    const player = makeSprite(200, 100);
    stepWith(player, [], 2);
    expect(player.velocity.y).toBe(2);
  });

  it('negative gravity falls up and rests the art on the view top', () => {
    const player = makeSprite(200, 300);
    for (let i = 0; i < 60; i++) {
      stepWith(player, [], -PLATFORM_GRAVITY);
    }
    // Image top at 0 — the flipped analogue of feet on the floor line.
    expect(player.position.y - 25).toBe(0);
  });

  it('negative gravity lands on a block underside and stays', () => {
    // Wall cell (col 1, row 1): center (75, 75), underside at y=100.
    const walls = [wallAt(1, 1)];
    const player = makeSprite(75, 300);
    for (let i = 0; i < 60; i++) {
      stepWith(player, walls, -PLATFORM_GRAVITY);
    }
    // Body top (feet-anchor flipped to a head anchor) on the underside:
    // body center 120, image center 5 below it.
    expect(player.position.y).toBe(125);
  });

  it('touchesWall meets a block from any side, and not across a gap', () => {
    // Cell (col 1, row 6): center (75, 325), 25px to each edge. The body
    // is 20x40, centered 5px below the art's center.
    const wall = wallAt(1, 6);
    // Standing on it: body bottom on the top edge.
    expect(touchesWall(makeSprite(75, 275), wall)).toBe(true);
    // Pressed against its right side: body edge on the wall's edge.
    expect(touchesWall(makeSprite(110, 325), wall)).toBe(true);
    // Head under it: body top on the underside.
    expect(touchesWall(makeSprite(75, 365), wall)).toBe(true);
    // Well inside it.
    expect(touchesWall(makeSprite(75, 320), wall)).toBe(true);
    // Two pixels clear of it: above it, then to its right.
    expect(touchesWall(makeSprite(75, 273), wall)).toBe(false);
    expect(touchesWall(makeSprite(112, 325), wall)).toBe(false);
  });

  it('touchesWall: a sprite the resolver moves touches a wall beside it only when a wall on that side stopped it', () => {
    // Cell (col 4, row 7): x 200 to 250, y 350 to 400. The body is 40x40
    // with its right side on the wall's left side.
    const wall = wallAt(4, 7);
    const beside = (stopped?: number) => ({
      ...makeSprite(180, 375, 50),
      __slab2Stopped: stopped,
    });
    expect(touchesWall(beside(), wall)).toBe(true);
    expect(touchesWall(beside(1), wall)).toBe(true);
    expect(touchesWall(beside(0), wall)).toBe(false);
    expect(touchesWall(beside(-1), wall)).toBe(false);
    // Standing on the wall is a touch whatever `__slab2Stopped` is.
    const onTop = {...makeSprite(225, 325, 50), __slab2Stopped: 0};
    expect(touchesWall(onTop, wall)).toBe(true);
  });

  it('a walk into the side of a wall touches it for as long as the body stays there', () => {
    const wall = wallAt(4, 7);
    const player = makeSprite(150, 375, 50);
    run(player, [wall], 10, 5);
    expect(player.position.x).toBe(180);
    expect(touchesWall(player, wall)).toBe(true);
    run(player, [wall], 3);
    expect(touchesWall(player, wall)).toBe(true);
    // A jump straight up ends the touch, and the body does not touch the
    // wall when it lands beside it.
    player.velocity.y = -6;
    run(player, [wall], 1);
    expect(touchesWall(player, wall)).toBe(false);
    run(player, [wall], 30);
    expect(feet(player)).toBe(400);
    expect(touchesWall(player, wall)).toBe(false);
    run(player, [wall], 1, 5);
    expect(touchesWall(player, wall)).toBe(true);
    run(player, [wall], 1, -5);
    expect(touchesWall(player, wall)).toBe(false);
  });

  it('a jump up a shaft touches the walls on a side only while the body pushes toward them', () => {
    // A shaft one block wide at column 3, with walls in rows 3 to 7 on both
    // sides. A 62.5px picture has a 50px body, as wide as the shaft.
    const rows = [3, 4, 5, 6, 7];
    const right = rows.map(row => wallAt(4, row));
    const walls = [...rows.map(row => wallAt(2, row)), ...right];
    const touchedOnTheWayUp = (vx: number) => {
      const player = makeSprite(175, 375, 62.5);
      run(player, walls, 3, 5);
      run(player, walls, 3);
      const touched = new Set<PhysicsBox>();
      player.velocity.y = -20;
      run(player, walls, 12, vx, s =>
        walls.filter(wall => touchesWall(s, wall)).forEach(w => touched.add(w))
      );
      return touched;
    };
    expect(touchedOnTheWayUp(0).size).toBe(0);
    const pushing = touchedOnTheWayUp(5);
    expect(right.filter(wall => pushing.has(wall)).length).toBeGreaterThan(2);
    expect(pushing.size).toBe(right.filter(wall => pushing.has(wall)).length);
  });

  it('a walk into a wall that overlaps only the top 7px of a short body touches it', () => {
    // A 30px-tall picture has a 24px-tall body (y 376 to 400). The wall's bottom is
    // at y 383, 7px below the body's top.
    const wall: PhysicsBox = {
      position: {x: 225, y: 358},
      width: 50,
      height: 50,
      scale: 1,
    };
    const player = makeSprite(150, 385, 25, 30);
    run(player, [wall], 12, 5);
    expect(player.position.x).toBe(190);
    expect(touchesWall(player, wall)).toBe(true);
  });

  it("a fall past a wall, with the body's side level with the wall's side, does not touch it", () => {
    const wall = wallAt(4, 6);
    const player = makeSprite(180, 200, 50);
    let touched = false;
    run(player, [wall], 40, 0, s => {
      touched = touched || touchesWall(s, wall);
    });
    expect(feet(player)).toBe(400);
    expect(touched).toBe(false);
  });

  it('under upward gravity, moves a body that jumps down toward a row of blocks into an opening in the row', () => {
    // A row of blocks in row 3 (y 150 to 200) with an opening at column 3.
    const walls = [wallAt(2, 3), wallAt(4, 3)];
    const player = makeSprite(181, 25, 62.5);
    stepWith(player, walls, -PLATFORM_GRAVITY);
    player.velocity.y = 16;
    let lowestY = player.position.y;
    for (let i = 0; i < 60; i++) {
      stepWith(player, walls, -PLATFORM_GRAVITY);
      lowestY = Math.max(lowestY, player.position.y);
    }
    expect(lowestY).toBeGreaterThan(155);
    expect(player.position.x).toBe(175);
  });

  it("touchesWall needs a quarter of the body along a block's side, and along its top when another box is firmly under the body", () => {
    // Cell (col 1, row 6): its left edge is at x 50, its top at y 300. The
    // body is 20 wide, so a quarter of it is 5px.
    const wall = wallAt(1, 6);
    // The block to its left is level with it, so a body standing across
    // the two has both under its feet: 3px over this block, then 5px.
    const withFloor = () => [wallBox(wallAt(0, 6))];
    expect(
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, withFloor)
    ).toBe(false);
    expect(
      touchesWall(makeSprite(45, 275), wall, PLATFORM_GRAVITY, withFloor)
    ).toBe(true);
    // Against the right side with 3px of the body's 40px height beside it,
    // then 10px.
    expect(touchesWall(makeSprite(110, 278), wall)).toBe(false);
    expect(touchesWall(makeSprite(110, 285), wall)).toBe(true);
    // Corner to corner, and a corner 3px inside on both axes.
    expect(touchesWall(makeSprite(40, 275), wall)).toBe(false);
    expect(touchesWall(makeSprite(43, 278), wall)).toBe(false);
  });

  it('touchesWall counts a block under the body, however little of it, when nothing else is firmly under the body', () => {
    const wall = wallAt(1, 6);
    const alone = () => [];
    expect(
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, alone)
    ).toBe(true);
    // Without `others`, the 3px of the block under the body is not a touch.
    expect(touchesWall(makeSprite(43, 275), wall)).toBe(false);
    // A box that meets the top of the body is not under it.
    const overhead = () => [{x: 43, y: 235, halfW: 25, halfH: 25}];
    expect(
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, overhead)
    ).toBe(true);
    // A second box that also has only 3px under the body, at the body's
    // other side. The body spans x 33 to 53.
    const otherLip = () => [{x: 11, y: 325, halfW: 25, halfH: 25}];
    expect(
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, otherLip)
    ).toBe(true);
  });

  it('touchesWall counts a block over the body, however little of it, when nothing else is firmly over the body', () => {
    // The block's underside is at y 350, and the body's top is there when
    // the sprite's center is at y 365.
    const wall = wallAt(1, 6);
    expect(
      touchesWall(makeSprite(43, 365), wall, PLATFORM_GRAVITY, () => [])
    ).toBe(true);
    const withCeiling = () => [wallBox(wallAt(0, 6))];
    expect(
      touchesWall(makeSprite(43, 365), wall, PLATFORM_GRAVITY, withCeiling)
    ).toBe(false);
  });

  it('touchesWall treats a sprite firmly under the body the same as a wall there', () => {
    const wall = wallAt(1, 6);
    // A sprite's body whose top is level with the block's top.
    const withSprite = () => [{x: 25, y: 320, halfW: 20, halfH: 20}];
    expect(
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, withSprite)
    ).toBe(false);
    expect(
      touchesWall(makeSprite(45, 275), wall, PLATFORM_GRAVITY, withSprite)
    ).toBe(true);
    // A sprite's body that overlaps the bottom 5px of the body.
    const overlapping = () => [{x: 38, y: 315, halfW: 10, halfH: 20}];
    expect(
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, overlapping)
    ).toBe(false);
    // A box 8px wide with 3px under the body: a quarter of the narrower of
    // the two is 2px.
    const narrow = () => [{x: 32, y: 325, halfW: 4, halfH: 25}];
    expect(
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, narrow)
    ).toBe(false);
  });

  it('touchesWall counts the block when another box ends no lower than the body, or is below the body without reaching it', () => {
    const wall = wallAt(1, 6);
    const lipTouch = (other: CollisionBox) =>
      touchesWall(makeSprite(43, 275), wall, PLATFORM_GRAVITY, () => [other]);
    // The body spans y 260 to 300. A box inside it that ends 3px above its
    // bottom, then a box that overlaps it and ends level with its bottom.
    expect(lipTouch({x: 43, y: 292, halfW: 5, halfH: 5})).toBe(true);
    expect(lipTouch({x: 38, y: 280, halfW: 10, halfH: 20})).toBe(true);
    // A block one row down, 50px below the body.
    expect(lipTouch(wallBox(wallAt(0, 7)))).toBe(true);
  });

  it('touchesWall is false across a gap of a pixel', () => {
    const wall = wallAt(1, 6);
    // Standing on the block, a twentieth of a pixel above it, then 1px
    // above it.
    expect(touchesWall(makeSprite(75, 275), wall)).toBe(true);
    expect(touchesWall(makeSprite(75, 274.95), wall)).toBe(true);
    expect(touchesWall(makeSprite(75, 274), wall)).toBe(false);
    // Flush against its right side, then 1px away.
    expect(touchesWall(makeSprite(110, 300), wall)).toBe(true);
    expect(touchesWall(makeSprite(111, 300), wall)).toBe(false);
  });

  it('touchesWall is false for a corner that overlaps by rounding error alone', () => {
    const wall = wallAt(1, 6);
    expect(
      touchesWall(makeSprite(40 + 1e-13, 275), wall, PLATFORM_GRAVITY, () => [])
    ).toBe(false);
  });

  it('touchesWall measures a body anchored at the top of the picture under upward gravity', () => {
    // Cell (col 1, row 6): its underside is at y 350. A sprite resting
    // under it has its picture's top there, so its centre is at y 375.
    const wall = wallAt(1, 6);
    const resting = makeSprite(75, 375);
    expect(touchesWall(resting, wall, -PLATFORM_GRAVITY)).toBe(true);
    expect(bodyBox(resting, -PLATFORM_GRAVITY).y).toBe(370);
    // Measured as if gravity were down, the body is 10px below the block.
    expect(touchesWall(resting, wall)).toBe(false);
  });

  describe('pushBodyOutOfWalls', () => {
    // Cell (col 1, row 6): x 50 to 100, y 300 to 350. The sprite's body is
    // 20x40, centred 5px below the picture's centre.
    const wall = wallAt(1, 6);

    it('pushes a body that entered a side back out of it, and drops its speed into the wall', () => {
      // Body from x 34 to 54: 4px inside the left side.
      const sprite = makeSprite(44, 325);
      sprite.velocity.x = 5;
      sprite.velocity.y = 2;
      pushBodyOutOfWalls(sprite, [wall]);
      expect(sprite.position).toEqual({x: 40, y: 325});
      expect(sprite.velocity).toEqual({x: 0, y: 2});
    });

    it('pushes a body that entered from above up onto the top', () => {
      // Body bottom at y 303: 3px inside the top.
      const sprite = makeSprite(75, 278);
      sprite.velocity.y = 3;
      pushBodyOutOfWalls(sprite, [wall]);
      expect(sprite.position).toEqual({x: 75, y: 275});
      expect(sprite.velocity.y).toBe(0);
    });

    it('keeps the speed of a body that is moving away from the wall', () => {
      const sprite = makeSprite(44, 325);
      sprite.velocity.x = -5;
      pushBodyOutOfWalls(sprite, [wall]);
      expect(sprite.velocity.x).toBe(-5);
    });

    it('does not move a body that rests on a wall, or whose picture alone overlaps it', () => {
      const resting = makeSprite(75, 275);
      pushBodyOutOfWalls(resting, [wall]);
      expect(resting.position).toEqual({x: 75, y: 275});
      // The 25px picture reaches x 51.5, the 20px body only x 49.
      const beside = makeSprite(39, 325);
      pushBodyOutOfWalls(beside, [wall]);
      expect(beside.position).toEqual({x: 39, y: 325});
    });
  });

  it('bodiesTouch is true for bodies that overlap or rest firmly against each other', () => {
    const at = (x: number, y: number) => ({x, y, halfW: 10, halfH: 20});
    expect(bodiesTouch(at(0, 0), at(19, 0))).toBe(true);
    expect(bodiesTouch(at(0, 0), at(0, 39))).toBe(true);
    // Edge to edge on each axis, along the whole face.
    expect(bodiesTouch(at(0, 0), at(20, 0))).toBe(true);
    expect(bodiesTouch(at(0, 0), at(0, 40))).toBe(true);
    // Edge to edge along a quarter of the 20px face, then along less.
    expect(bodiesTouch(at(0, 0), at(15, 40))).toBe(true);
    expect(bodiesTouch(at(0, 0), at(17, 40))).toBe(false);
    // Apart on one axis, whatever the other.
    expect(bodiesTouch(at(0, 0), at(25, 0))).toBe(false);
    expect(bodiesTouch(at(0, 0), at(5, 45))).toBe(false);
  });

  it('MAX_GRACE_DROP covers a fall at full speed for the whole grace period', () => {
    // A falling player's step is capped at TERMINAL_FALL_SPEED, plus the
    // gravity added after the cap.
    let fallen = 0;
    let speed = LEDGE_FALL_SPEED;
    for (let frame = 0; frame < JUMP_GRACE_FRAMES; frame++) {
      speed = Math.min(speed, TERMINAL_FALL_SPEED) + PLATFORM_GRAVITY;
      fallen += speed;
    }
    expect(MAX_GRACE_DROP).toBeGreaterThanOrEqual(fallen);
    expect(MAX_GRACE_DROP).toBeLessThan(fallen + TERMINAL_FALL_SPEED);
  });

  it('canStartJump allows a jump with footing, or just after losing it while falling', () => {
    expect(canStartJump(true, 0, 0.75)).toBe(true);
    expect(canStartJump(false, 1, 8.75)).toBe(true);
    expect(canStartJump(false, JUMP_GRACE_FRAMES, 10)).toBe(true);
    expect(canStartJump(false, JUMP_GRACE_FRAMES + 1, 10)).toBe(false);
    // Moving against gravity: a jump is under way.
    expect(canStartJump(false, 1, -12)).toBe(false);
    // Never stood on anything.
    expect(canStartJump(false, Infinity, 5)).toBe(false);
  });

  it('jumpSpeedFromBelow adds the speed that covers the drop', () => {
    // A jump at speed v under gravity g rises v * v / (2 * g).
    const rise = (speed: number) => (speed * speed) / (2 * PLATFORM_GRAVITY);
    const speed = 14;
    expect(jumpSpeedFromBelow(speed, 0, PLATFORM_GRAVITY)).toBe(speed);
    const fromBelow = jumpSpeedFromBelow(speed, 19, PLATFORM_GRAVITY);
    expect(rise(fromBelow)).toBeCloseTo(rise(speed) + 19);
    // Upward gravity is the same jump mirrored.
    expect(jumpSpeedFromBelow(speed, 19, -PLATFORM_GRAVITY)).toBe(fromBelow);
    // A start above the footing takes no speed away.
    expect(jumpSpeedFromBelow(speed, -5, PLATFORM_GRAVITY)).toBe(speed);
  });

  it('isSupported sees floor, block tops, and flipped undersides', () => {
    const walls = [wallAt(1, 6)];
    const onFloor = makeSprite(300, 375);
    expect(isSupported(onFloor, walls, VIEW)).toBe(true);
    const onBlock = makeSprite(75, 275);
    expect(isSupported(onBlock, walls, VIEW)).toBe(true);
    const hovering = makeSprite(75, 200);
    expect(isSupported(hovering, walls, VIEW)).toBe(false);
    // Under flipped gravity the head-anchored body rests against block
    // undersides: image top on the underside (cell row 6: y=350) counts,
    // a gap below it doesn't.
    const underBlock = makeSprite(75, 375);
    expect(isSupported(underBlock, walls, VIEW, -PLATFORM_GRAVITY)).toBe(true);
    const nearBlock = makeSprite(75, 360);
    expect(isSupported(nearBlock, walls, VIEW, -PLATFORM_GRAVITY)).toBe(false);
  });

  it('isAtEdge sees toes past the footing on the side faced', () => {
    // Block 50..100 at row 6; a 20px body at x=95 spans 85..105.
    const walls = [wallAt(1, 6)];
    const toesOver = makeSprite(95, 275);
    expect(isAtEdge(toesOver, walls, VIEW, 1)).toBe(true);
    expect(isAtEdge(toesOver, walls, VIEW, -1)).toBe(false);
    // Toes exactly on the edge are on the block.
    expect(isAtEdge(makeSprite(90, 275), walls, VIEW, 1)).toBe(false);
    // A neighbouring block carries the toes; the floor has no edge; in the
    // air there is no footing to be at the edge of.
    expect(isAtEdge(toesOver, [...walls, wallAt(2, 6)], VIEW, 1)).toBe(false);
    expect(isAtEdge(makeSprite(395, 375), walls, VIEW, 1)).toBe(false);
    expect(isAtEdge(makeSprite(95, 200), walls, VIEW, 1)).toBe(false);
    // Under flipped gravity, against the block's underside.
    const underEdge = makeSprite(95, 375);
    expect(isAtEdge(underEdge, walls, VIEW, 1, -PLATFORM_GRAVITY)).toBe(true);
    expect(isAtEdge(underEdge, walls, VIEW, -1, -PLATFORM_GRAVITY)).toBe(false);
  });

  it('hasSupportAhead looks under the body edge on the side faced', () => {
    // Block 50..100; the 20px body of a sprite at x=95 reaches 105.
    const walls = [wallAt(1, 6)];
    expect(hasSupportAhead(makeSprite(95, 275), 1, walls, VIEW)).toBe(false);
    expect(hasSupportAhead(makeSprite(95, 275), -1, walls, VIEW)).toBe(true);
    expect(hasSupportAhead(makeSprite(90, 275), 1, walls, VIEW)).toBe(true);
  });

  it('hasSupportAt probes a point at foot level, in the gravity direction', () => {
    // Block 50..100 at row 6; the sprite stands on it at x=75.
    const walls = [wallAt(1, 6)];
    const onBlock = makeSprite(75, 275);
    expect(hasSupportAt(onBlock, 20, walls, VIEW)).toBe(true);
    expect(hasSupportAt(onBlock, 30, walls, VIEW)).toBe(false);
    expect(hasSupportAt(onBlock, -30, walls, VIEW)).toBe(false);
    // The floor always counts; in the air nothing does.
    expect(hasSupportAt(makeSprite(300, 375), 100, walls, VIEW)).toBe(true);
    expect(hasSupportAt(makeSprite(75, 200), 0, walls, VIEW)).toBe(false);
    // Under flipped gravity, against the block's underside.
    const underBlock = makeSprite(75, 375);
    expect(hasSupportAt(underBlock, 20, walls, VIEW, -PLATFORM_GRAVITY)).toBe(
      true
    );
    expect(hasSupportAt(underBlock, 30, walls, VIEW, -PLATFORM_GRAVITY)).toBe(
      false
    );
  });
});

// Generated block art rarely crops perfectly square (a real example: a
// 455x450 block image, so a 50 x 49.45 sprite in its 50px cell). Collision
// treats such walls as full cells.
describe('platformPhysics with undersized block art', () => {
  const shortWall = (col: number): PhysicsBox => ({
    position: {x: col * 50 + 25, y: 5 * 50 + 25},
    width: 50,
    height: (450 / 455) * 50,
    scale: 1,
  });

  it('lands on the cell top, not the art top, and walks flush', () => {
    const walls = [shortWall(2), shortWall(3), shortWall(4), shortWall(5)];
    // The reporting scene's player: 520x512 art at cell size.
    const player = makeSprite(175, 75, 50, (512 / 520) * 50);
    run(player, walls, 30);
    // Feet on the cell top (y=250), centered landing without drift.
    expect(feet(player)).toBeCloseTo(250, 6);
    expect(player.position.x).toBe(175);
    // Walking right across all three seams stays flush and monotonic.
    const positions: number[] = [];
    run(player, walls, 30, 3, s => positions.push(s.position.x));
    positions.reduce((a, b) => {
      expect(b).toBeGreaterThanOrEqual(a);
      return b;
    });
    expect(feet(player)).toBeCloseTo(250, 6);
  });
});

// The production warp: real sprites carry trimmed art dimensions and
// fractional scales (a 288x376 costume at scale 50/376, 455x450 blocks at
// 50/455), whose flush-contact arithmetic leaves ±1e-14 residues. The
// push-out's zero test read those as overlap and corner-pushed a centered
// landing sideways (175 -> 184.68 via a two-wall ping-pong).
describe('platformPhysics with trimmed-art dimensions', () => {
  it('keeps footing after landing art with non-round dims (jump gate)', () => {
    // From a live report: trimmed generated art (raccoon, 814x729 at
    // max-dim 50) lands with ~1e-14 float noise on its image bottom, so
    // any exact-equality footing gate silently disables jumping for such
    // costumes. isSupported, which the jump command asks, must hold.
    const player = makeSprite(175, 225, 814, 729);
    player.scale = 50 / 814;
    const walls = [wallAt(0, 5), wallAt(1, 5), wallAt(2, 5), wallAt(3, 5)];
    run(player, walls, 60);
    expect(feet(player)).toBeCloseTo(250, 6);
    expect(isSupported(player, walls, VIEW)).toBe(true);
  });

  it('lands a centered drop without sideways displacement', () => {
    const walls: PhysicsBox[] = [2, 3, 4, 5].map(col => ({
      position: {x: col * 50 + 25, y: 275},
      width: 455,
      height: 450,
      scale: 0.5 * (100 / 455),
    }));
    const player: PhysicsSprite = {
      position: {x: 175, y: 75},
      velocity: {x: 0, y: 0},
      width: 288,
      height: 376,
      scale: 0.5 * (100 / 376),
    };
    const xs = new Set<number>();
    run(player, walls, 40, 0, s => xs.add(s.position.x));
    expect([...xs]).toEqual([175]);
  });
});

// Body halfW 10, imgHalfW 12.5; standing on row 5 puts the feet at y=250.
describe('platformPhysics hazard distances', () => {
  // Standing on the row-5 platform, at the grid's own scale.
  const standing = (x: number) => makeSprite(x, 225);

  it('measures the gap to the wall face ahead', () => {
    // Wall at column 3 presents its left face at x=150; the body's leading
    // edge is at 110.
    expect(
      distanceToWallAhead(standing(100), 1, [wallAt(3, 4)], VIEW)
    ).toBeCloseTo(40);
  });

  it('mirrors the world when gravity is flipped', () => {
    // The body hangs below the player one way up and above it the other,
    // so this wall 40px overhead is in reach from a ceiling and out of
    // reach from a floor, where only the screen edge is left to hit.
    const wall = {
      position: {x: 175, y: 185},
      width: 50,
      height: 50,
      scale: 1,
    };
    const player = standing(100);
    expect(
      distanceToWallAhead(player, 1, [wall], VIEW, -PLATFORM_GRAVITY)
    ).toBeCloseTo(40);
    expect(
      distanceToWallAhead(player, 1, [wall], VIEW, PLATFORM_GRAVITY)
    ).toBeCloseTo(287.5);
  });

  it('measures leftward the same way', () => {
    // Column 1's right face is at x=100; the trailing edge is at 190.
    expect(
      distanceToWallAhead(standing(200), -1, [wallAt(1, 4)], VIEW)
    ).toBeCloseTo(90);
  });

  it('reads zero when already against the wall', () => {
    expect(
      distanceToWallAhead(standing(140), 1, [wallAt(3, 4)], VIEW)
    ).toBeCloseTo(0);
  });

  it('ignores a wall the body would pass under', () => {
    // Row 0 is four rows above the feet: no overlap, so not an obstacle.
    // What is left is the view's own right edge, measured on the image box.
    expect(
      distanceToWallAhead(standing(100), 1, [wallAt(3, 0)], VIEW)
    ).toBeCloseTo(287.5);
  });

  it('treats the view edge as the obstacle in open ground', () => {
    expect(distanceToWallAhead(standing(100), 1, [], VIEW)).toBeCloseTo(287.5);
    expect(distanceToWallAhead(standing(100), -1, [], VIEW)).toBeCloseTo(87.5);
  });

  it('measures the gap to the lip of the platform underfoot', () => {
    // Columns 2 and 3 pave x=100..200; the leading edge is at 130.
    const platform = [wallAt(2, 5), wallAt(3, 5)];
    expect(distanceToEdgeAhead(standing(120), 1, platform, VIEW)).toBeCloseTo(
      70
    );
  });

  it('reads zero at the lip', () => {
    const platform = [wallAt(2, 5), wallAt(3, 5)];
    expect(distanceToEdgeAhead(standing(190), 1, platform, VIEW)).toBeCloseTo(
      0
    );
  });

  it('measures to the near lip going the other way', () => {
    const platform = [wallAt(2, 5), wallAt(3, 5)];
    expect(distanceToEdgeAhead(standing(180), -1, platform, VIEW)).toBeCloseTo(
      70
    );
  });

  it('stops the run at a hole rather than paving over it', () => {
    // Column 3 is missing, so the platform underfoot ends at x=150.
    const gapped = [wallAt(2, 5), wallAt(4, 5)];
    expect(distanceToEdgeAhead(standing(120), 1, gapped, VIEW)).toBeCloseTo(20);
  });

  it('finds no edge on the view floor', () => {
    // Feet on the floor line: it runs the whole width, so there is no lip.
    expect(distanceToEdgeAhead(makeSprite(100, 375), 1, [], VIEW)).toBe(
      Infinity
    );
  });

  it('finds no edge while off its footing', () => {
    // Mid-air over the hole between columns 2 and 4.
    expect(
      distanceToEdgeAhead(makeSprite(175, 180), 1, [wallAt(2, 5)], VIEW)
    ).toBe(Infinity);
  });
});
