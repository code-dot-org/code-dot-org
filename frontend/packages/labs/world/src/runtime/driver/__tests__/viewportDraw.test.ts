// The World, drawn through a Viewport (specs/ONE_WORLD_PLAN.md): a container
// at the top of the scene holding the World's actors and layers, drawn by
// each Viewport's Phaser camera into that Viewport's rectangle on the canvas
// and by no other; the main camera looks past it. Against a stand-in Phaser
// that records containers, their parents and each camera's viewport, zoom,
// centre, visibility and ignore list, and nothing else.

import {beforeEach, describe, expect, it, vi} from 'vitest';

interface FakeCamera {
  /** The bit a game object's `cameraFilter` carries to be passed over. */
  id: number;
  visible: boolean;
  viewport: number[];
  zoom: number;
  turn: number;
  center: number[];
  ignored: FakeNode[];
  removed: boolean;
}
let cameras: FakeCamera[] = [];
let mainIgnored: FakeNode[] = [];
/** The scene's camera list, in the order it would draw them. */
let drawOrder: Array<{id: number; record?: FakeCamera}> = [];
/** The main camera's bit; a `const` would not exist yet inside the mock. */
const MAIN_ID = 1;

interface FakeNode {
  kind: 'image' | 'container' | 'graphics';
  x: number;
  y: number;
  depth: number;
  children: FakeNode[];
  parent: FakeNode | null;
  destroyed: boolean;
  masked?: boolean;
  visible: boolean;
  /** The cameras that pass it over, as Phaser keeps them: a bit each. */
  filter: number;
  /** What it was last scaled by, both ways. */
  scale?: number;
  /** For a graphics: the rectangles filled since the last clear. */
  rects: number[][];
  /** For a slot image: its texture and the size it was stretched to. */
  key?: string;
  size?: number[];
}
let nodes: FakeNode[] = [];
let lastScene: {
  config: {scene: {update(time: number, delta: number): void}};
  scene: unknown;
} | null = null;
export const runFrame = () =>
  lastScene?.config.scene.update.call(lastScene.scene, 0, 16);

vi.mock('phaser', () => {
  const node = (kind: FakeNode['kind'], x = 0, y = 0): FakeNode => {
    const made: FakeNode = {
      kind,
      x,
      y,
      depth: 0,
      children: [],
      parent: null,
      destroyed: false,
      visible: true,
      filter: 0,
      rects: [],
    };
    nodes.push(made);
    return made;
  };
  /** What every game object answers; the record is the assertion surface. */
  class Base {
    record: FakeNode;
    parentContainer: Base | null = null;
    constructor(record: FakeNode) {
      this.record = record;
    }
    set cameraFilter(filter: number) {
      this.record.filter = filter;
    }
    get x() {
      return this.record.x;
    }
    get y() {
      return this.record.y;
    }
    setDepth(depth: number) {
      this.record.depth = depth;
      return this;
    }
    setPosition(x: number, y: number) {
      this.record.x = x;
      this.record.y = y;
      return this;
    }
    setScale(scale: number) {
      this.record.scale = scale;
      return this;
    }
    setRotation() {
      return this;
    }
    setAlpha() {
      return this;
    }
    setVisible(visible: boolean) {
      this.record.visible = visible;
      return this;
    }
    setTexture(key: string) {
      this.record.key = key;
      return this;
    }
    // No picture of its own: a slot covers its box exactly (`coverSize`).
    frame = {realWidth: 0, realHeight: 0};
    setDisplaySize(width: number, height: number) {
      this.record.size = [width, height];
      return this;
    }
    destroy() {
      this.record.destroyed = true;
      for (const child of this.record.children) {
        child.destroyed = true;
      }
    }
  }
  class Image extends Base {}
  class TileSprite extends Image {
    setSize() {
      return this;
    }
    setTilePosition() {
      return this;
    }
  }
  class Rectangle extends Base {
    setSize(width: number, height: number) {
      this.record.size = [width, height];
      return this;
    }
    setFillStyle() {
      return this;
    }
  }
  class Container extends Base {
    list: Base[] = [];
    add(child: Base) {
      child.parentContainer = this;
      child.record.parent = this.record;
      this.record.children.push(child.record);
      this.list.push(child);
      return this;
    }
    addAt(child: Base, index: number) {
      child.parentContainer = this;
      child.record.parent = this.record;
      this.record.children.splice(index, 0, child.record);
      this.list.splice(index, 0, child);
      return this;
    }
    remove(child: Base) {
      child.parentContainer = null;
      child.record.parent = null;
      this.list = this.list.filter(held => held !== child);
      this.record.children = this.record.children.filter(
        held => held !== child.record,
      );
      return this;
    }
    sort() {
      return this;
    }
    getIndex(child: Base) {
      return this.list.indexOf(child);
    }
    setMask() {
      this.record.masked = true;
      return this;
    }
    /** The sum of positions up the chain, at scale 1: what a mask reads. */
    getWorldTransformMatrix() {
      let tx = 0;
      let ty = 0;
      for (let at: FakeNode | null = this.record; at; at = at.parent) {
        tx += at.x;
        ty += at.y;
      }
      return {tx, ty, scaleX: 1, scaleY: 1};
    }
  }
  class Graphics extends Base {
    clear() {
      this.record.rects = [];
      return this;
    }
    fillStyle() {
      return this;
    }
    fillRect(x: number, y: number, w: number, h: number) {
      this.record.rects.push([x, y, w, h]);
      return this;
    }
    createGeometryMask() {
      return {};
    }
  }
  const pointer = () => ({
    x: 0,
    y: 0,
    leftButtonDown: () => false,
    middleButtonDown: () => false,
    rightButtonDown: () => false,
  });
  const fakeCamera = () => {
    const record: FakeCamera = {
      id: 1 << (cameras.length + 1),
      visible: true,
      viewport: [],
      zoom: 1,
      turn: 0,
      center: [],
      ignored: [],
      removed: false,
    };
    cameras.push(record);
    return {
      record,
      id: record.id,
      setViewport(x: number, y: number, w: number, h: number) {
        record.viewport = [x, y, w, h];
        return this;
      },
      setZoom(zoom: number) {
        record.zoom = zoom;
        return this;
      },
      centerOn(x: number, y: number) {
        record.center = [x, y];
        return this;
      },
      setRotation(turn: number) {
        record.turn = turn;
        return this;
      },
      setBackgroundColor() {
        return this;
      },
      setVisible(visible: boolean) {
        record.visible = visible;
        return this;
      },
      ignore(entry: Base) {
        record.ignored.push(entry.record);
        return this;
      },
    };
  };
  const main = {
    id: 1,
    setBackgroundColor() {},
    setZoom() {
      return this;
    },
    centerOn() {
      return this;
    },
    ignore(entry: Base) {
      mainIgnored.push(entry.record);
      return this;
    },
  };
  const scene = {
    cameras: {
      get cameras() {
        if (!drawOrder.length) {
          drawOrder.push(main);
        }
        return drawOrder;
      },
      main,
      add() {
        const made = fakeCamera();
        this.cameras.push(made);
        return made;
      },
      remove(camera: {record: FakeCamera}) {
        camera.record.removed = true;
        drawOrder = drawOrder.filter(held => held !== camera);
      },
    },
    scale: {
      displaySize: {setAspectRatio() {}},
      resize() {},
      refresh() {},
    },
    textures: {exists: (key: string) => key === 'sky.png'},
    input: {mouse: {disableContextMenu() {}}, activePointer: pointer()},
    add: {
      image: (x: number, y: number, key?: string) => {
        const made = new Image(node('image', x, y));
        made.record.key = key;
        return made;
      },
      tileSprite: (x: number, y: number) => new TileSprite(node('image', x, y)),
      rectangle: (x: number, y: number) => new Rectangle(node('image', x, y)),
      container: (x: number, y: number) =>
        new Container(node('container', x, y)),
      graphics: () => new Graphics(node('graphics')),
    },
  };
  class Game {
    canvas: HTMLCanvasElement;
    constructor(config: {
      parent: HTMLElement;
      scene: {create(): void; update(time: number, delta: number): void};
    }) {
      this.canvas = document.createElement('canvas');
      config.parent.appendChild(this.canvas);
      config.scene.create.call(scene);
      lastScene = {config, scene};
    }
    destroy(): void {}
  }
  const Phaser = {
    WEBGL: 2,
    Scale: {FIT: 3},
    Game,
    Display: {Color: {GetColor32: () => 0}},
    GameObjects: {
      Components: {TransformMatrix: class {}},
      Image,
      TileSprite,
      Rectangle,
      Container,
      Graphics,
    },
  };
  return {default: Phaser, ...Phaser};
});

/** Each camera a world effect was put on, with what was put on it. */
let cameraEffects: Array<[unknown, readonly unknown[]]> = [];
/** Each object effects were reconciled on, with them. */
let objectEffects: Array<[unknown, readonly unknown[]]> = [];

vi.mock('../effects', () => ({
  EffectRegistry: class {
    reconcile(_scene: unknown, object: unknown, effects: unknown[]) {
      objectEffects.push([object, effects]);
    }
    reconcileCamera(_scene: unknown, camera: unknown, effects: unknown[]) {
      cameraEffects.push([camera, effects]);
    }
    appliedOn() {
      return [];
    }
    release() {}
  },
}));

import {PhaserBinding} from '../PhaserBinding';

const WINDOW = {id: 'win'};
/** A second Viewport onto the same World. */
const MINI = {id: 'mini'};
/** A Viewport placed in the World, between the coin and the gem. */
const INSET = {id: 'inset'};
const GEM = {id: 'gem'};
const COIN = {id: 'a'};
/** Root actors either side of the Viewport in the draw order. */
const FLOOR = {id: 'floor'};
const SCORE = {id: 'score'};
/** Carried by the floor, and placed last. */
const BADGE = {id: 'badge'};
const state = (actor: object, x: number, y: number, more = {}) => ({
  actor,
  x,
  y,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  skew: 0,
  opacity: 1,
  effects: [],
  layer: 0,
  ...more,
});

const slot = (sprite?: string) => ({
  ...(sprite ? {sprite} : {}),
  effects: [],
  offset: {x: 0, y: 0},
  repeat: false,
});

/** The World's layers: a `sky` at depth 2 with a backdrop, and `main`. */
const layersOf = () => [
  {
    id: 'sky',
    depth: 2,
    background: slot('sky.png'),
    effects: [],
  },
  {
    id: 'main',
    depth: 1,
    background: slot(),
    effects: [],
  },
];

/**
 * A world with one Viewport at (160,160), 100 by 80, onto a World with a coin
 * on its `main` layer in front of a `sky` at depth 2 with a backdrop.
 */
const world = (held: {
  spaces: boolean;
  /** Whether the Viewport is there; the World stays without it. */
  window?: boolean;
  around?: boolean;
  carried?: boolean;
  /** A second Viewport at (60,60), onto the same World. */
  mini?: boolean;
  /** The box's camera's zoom. */
  zoom?: number;
  /** The box's camera's rotation, in degrees. */
  rotation?: number;
  /** The coin's order on a `view` layer. */
  coinOrder?: number;
  /** A half-clear screen over the game, whose first actor is the Score. */
  screen?: boolean;
  /** Effects on the Viewport actor itself. */
  windowEffects?: unknown[];
  /** A Viewport in the World after the coin, and a gem after it. */
  inset?: boolean;
}) => {
  const shown = () => held.window !== false;
  const camera = () => ({
    x: 320,
    y: 160,
    zoom: held.zoom ?? 1,
    rotation: held.rotation ?? 0,
  });
  return {
    useTextMetrics: () => {},
    setInput: () => {},
    setPointer: () => {},
    tick: () => {},
    effects: () => [],
    screenEffects: () => [],
    drainSounds: () => [],
    // Asked after every tick, for the button prompts.
    actionOffers: () => [],
    worldSceneName: () => '',
    runCounts: () => [],
    runCountsVersion: 0,
    ruleValue: () => undefined,
    music: () => undefined,
    screenBackdropSnapshot: () => [
      {effects: [], offset: {x: 0, y: 0}, repeat: false},
    ],
    screenColor: () => [0, 0, 0, 1],
    screenColors: () =>
      held.screen ? [{id: 7, color: [0, 0, 0, 0.5], first: SCORE.id}] : [],
    sceneBounds: () => ({x: 320, y: 320}),
    viewSize: () => ({x: 320, y: 320}),
    screenSize: () => ({x: 320, y: 320}),
    screenLayerSnapshot: () => [
      {
        id: 'main',
        effects: [],
        depth: 1,
      },
    ],
    cameraSnapshot: () => [
      {id: 'main', position: {x: 160, y: 160}, active: true},
    ],
    snapshot: () => ({world: {}}),
    // The clock the binding lends at set-up (specs/CLOCK_PLAN.md).
    useClock: () => {},
    renderSnapshot: () => [
      ...(held.around ? [state(FLOOR, 10, 10)] : []),
      ...(shown()
        ? [state(WINDOW, 160, 160, {effects: held.windowEffects ?? []})]
        : []),
      ...(held.mini ? [state(MINI, 60, 60)] : []),
      ...(held.spaces
        ? [
            state(COIN, 48, 48, {
              space: 'world',
              layer: 1,
              order: held.coinOrder,
            }),
          ]
        : []),
      ...(held.inset
        ? [
            state(INSET, 300, 150, {space: 'world', layer: 1}),
            state(GEM, 310, 155, {space: 'world', layer: 1}),
          ]
        : []),
      ...(held.around ? [state(SCORE, 160, 20)] : []),
      ...(held.carried
        ? [
            state(BADGE, 12, 12, {
              parent: FLOOR,
              local: {x: 2, y: 2, scaleX: 1, scaleY: 1, rotation: 0},
            }),
          ]
        : []),
    ],
    spaceSnapshot: () =>
      held.spaces
        ? [
            {
              id: 'world',
              owner: '',
              mirrors: undefined,
              camera: camera(),
              view: {x: 100, y: 80},
              bounds: {x: 640, y: 320},
              layers: layersOf(),
            },
            ...(shown()
              ? [
                  {
                    id: 'main/win',
                    owner: 'win',
                    mirrors: 'world',
                    camera: camera(),
                    view: {x: 100, y: 80},
                    bounds: {x: 640, y: 320},
                    layers: [],
                  },
                ]
              : []),
            ...(held.inset
              ? [
                  {
                    id: 'main/inset',
                    owner: 'inset',
                    mirrors: 'world',
                    camera: {x: 50, y: 40, zoom: 1, rotation: 0},
                    view: {x: 40, y: 30},
                    bounds: {x: 640, y: 320},
                    layers: [],
                  },
                ]
              : []),
            ...(held.mini
              ? [
                  {
                    id: 'main/mini',
                    owner: 'mini',
                    mirrors: 'world',
                    camera: {x: 50, y: 40, zoom: 1, rotation: 0},
                    view: {x: 100, y: 80},
                    bounds: {x: 640, y: 320},
                    layers: [],
                  },
                ]
              : []),
          ]
        : [],
  } as never;
};

const pane = (): HTMLElement => {
  const element = document.createElement('div');
  document.body.appendChild(element);
  return element;
};

describe('drawing the World through a Viewport', () => {
  beforeEach(() => {
    nodes = [];
    cameras = [];
    mainIgnored = [];
    drawOrder = [];
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = (() => ({
      getExtension: () => ({loseContext: () => {}}),
    })) as never;
  });

  /** The World's container, which the main camera was told to skip first. */
  const inner = () => cameras[0] && mainIgnored[0];
  /** The Viewport's camera: after the World's two, which draw nothing. */
  const box = () => cameras[2];

  it('draws the World with the Viewport’s camera, into the Viewport’s box', () => {
    new PhaserBinding(world({spaces: true}), pane());
    runFrame();

    // The World's two, which draw nothing; the Viewport's, and the one that
    // draws what is in front of it.
    expect(cameras).toHaveLength(4);
    expect(cameras.map(camera => camera.visible)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    const camera = box();
    // The Viewport is at (160,160), 100 by 80: its corner is (110,120), and
    // the canvas is the world at the render scale.
    expect(camera.viewport).toEqual([110 * 3, 120 * 3, 100 * 3, 80 * 3]);
    expect(camera.zoom).toBe(3);
    expect(camera.center).toEqual([320, 160]);
  });

  it('puts a world effect on the Viewport’s camera, drawing a margin', () => {
    // The main camera skips the World's actors when a Viewport draws them,
    // so the effect is the Viewport camera's; that camera draws 16 world
    // pixels past the box, at its zoom of 3, for the filter to read.
    const ripple = {path: 'effects/ripple', document: {}};
    const held = world({spaces: true});
    (held as {effects: () => unknown[]}).effects = () => [ripple];
    new PhaserBinding(held, pane());
    runFrame();
    cameraEffects = [];
    runFrame();

    // The main camera, the Viewport's, and the one drawing over it.
    const [[main, onMain], [viewport, onViewport], [, onOver]] = cameraEffects;
    expect(cameraEffects).toHaveLength(3);
    expect(onOver).toEqual([]);
    expect(onMain).toEqual([]);
    expect(onViewport).toEqual([ripple]);
    expect(viewport).not.toBe(main);
    const margin = 16 * 3;
    expect(box().viewport).toEqual([
      110 * 3 - margin,
      120 * 3 - margin,
      100 * 3 + margin * 2,
      80 * 3 + margin * 2,
    ]);
  });

  it('puts a Viewport’s own effects on its camera, after the world’s', () => {
    // The view is drawn by the camera, not by the Viewport's group, so an
    // effect on the group would filter nothing of it.
    const ripple = {path: 'effects/ripple', document: {}};
    const tint = {path: 'effects/tint', document: {}};
    const held = world({spaces: true, windowEffects: [tint]});
    (held as {effects: () => unknown[]}).effects = () => [ripple];
    new PhaserBinding(held, pane());
    runFrame();
    cameraEffects = [];
    objectEffects = [];
    runFrame();

    const [, [, onViewport]] = cameraEffects;
    expect(onViewport).toEqual([ripple, tint]);
    expect(
      objectEffects.some(([, effects]) => effects.includes(tint as never)),
    ).toBe(false);
  });

  it('puts a screen effect last on every camera that draws', () => {
    // The main camera, which draws the HUD; the Viewport's, after the world's;
    // and the one drawing over the Viewport. Not the World's own, which draw
    // nothing.
    const ripple = {path: 'effects/ripple', document: {}};
    const flash = {path: 'effects/flash', document: {}};
    const held = world({spaces: true});
    Object.assign(held as object, {
      effects: () => [ripple],
      screenEffects: () => [flash],
    });
    new PhaserBinding(held, pane());
    runFrame();
    cameraEffects = [];
    runFrame();

    expect(cameraEffects.map(([, effects]) => effects)).toEqual([
      [flash],
      [ripple, flash],
      [flash],
    ]);
  });

  it('zooms the box’s camera, and scales a deep layer about where it looks', () => {
    // The camera at (320,160) is the middle of the view at any zoom, so a
    // layer at depth 2 is halved about it and the zoom applies on top.
    new PhaserBinding(world({spaces: true, zoom: 2}), pane());
    runFrame();

    expect(box().zoom).toBe(3 * 2);
    const [sky, main] = inner()!.children;
    expect([main.x, main.y, main.scale]).toEqual([0, 0, 1]);
    expect([sky.x, sky.y, sky.scale]).toEqual([160, 80, 0.5]);
  });

  it('turns the box’s camera the other way from the way its top points', () => {
    new PhaserBinding(world({spaces: true, rotation: 90}), pane());
    runFrame();

    expect(box().turn).toBeCloseTo(-Math.PI / 2);
  });

  it('draws an actor on a `view` layer further forward the lower it is', () => {
    const depthAt = (coinOrder: number | undefined) => {
      nodes = [];
      cameras = [];
      mainIgnored = [];
      new PhaserBinding(world({spaces: true, coinOrder}), pane());
      runFrame();
      const [, main] = inner()!.children;
      return main.children.find(child => child.kind === 'image')!.depth;
    };
    expect(depthAt(undefined)).toBe(1);
    expect(depthAt(100)).toBeGreaterThan(depthAt(-100));
    expect(depthAt(-100000)).toBeGreaterThan(1);
    expect(depthAt(100000)).toBeLessThan(2);
  });

  it('holds the World’s actors in a container the main camera ignores', () => {
    new PhaserBinding(world({spaces: true}), pane());
    runFrame();

    const container = inner()!;
    expect(container.kind).toBe('container');
    expect(container.parent).toBeNull();
    // In the scene's `main` layer, the second of the space's two.
    const [, main] = container.children;
    const coin = main.children.find(child => child.kind === 'image')!;
    expect(coin.x).toBe(48);
    expect(coin.y).toBe(48);
    // …and nowhere else: the layer's container holds the Viewport's group,
    // not the coin.
    const layer = nodes.find(
      n =>
        n.kind === 'container' &&
        n.depth === 0 &&
        n.parent === null &&
        n !== container,
    )!;
    expect(layer.children.filter(child => child.kind === 'image')).toEqual([]);
    // The Viewport's camera looks past the root's layers…
    expect(box().ignored).toContain(layer);
    // …and its own empty container…
    expect(box().ignored).toContain(mainIgnored[1]);
    // …and draws the World's, which is the whole of what it is for.
    expect(box().ignored).not.toContain(container);
  });

  it('gives the space its scene’s layers, each scaled for its depth', () => {
    new PhaserBinding(world({spaces: true}), pane());
    runFrame();

    const [sky, main] = inner()!.children;
    expect([sky.depth, main.depth]).toEqual([0, 1]);
    // The space camera scrolls itself, so a layer at depth 1 is left where it
    // is; one at depth 2 is halved about the point the camera looks at,
    // (320,160), which puts its origin at (160,80).
    expect([main.x, main.y, main.scale]).toEqual([0, 0, 1]);
    expect([sky.x, sky.y, sky.scale]).toEqual([160, 80, 0.5]);
  });

  it('draws a layer’s background inside it, stretched over the scene', () => {
    new PhaserBinding(world({spaces: true}), pane());
    runFrame();

    const [sky] = inner()!.children;
    const backdrop = sky.children.find(child => child.key === 'sky.png')!;
    expect(backdrop.depth).toBe(0);
    // `stretchedPlacement`: what the camera can travel, (540,240), plus two
    // views, since at depth 2 the view takes in twice as much of the layer.
    expect(backdrop.size).toEqual([540 + 2 * 100, 240 + 2 * 80]);
    expect([backdrop.x, backdrop.y]).toEqual([(100 + 540) / 2, (80 + 240) / 2]);
  });

  it('takes a Viewport’s cameras down with it, and leaves the World', () => {
    const held = {spaces: true, window: true};
    new PhaserBinding(world(held), pane());
    runFrame();
    const container = inner()!;

    held.window = false;
    runFrame();

    expect(cameras.map(camera => camera.removed)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(container.destroyed).toBe(false);
  });
});

describe('what the root holds around a Viewport', () => {
  beforeEach(() => {
    nodes = [];
    cameras = [];
    mainIgnored = [];
    drawOrder = [];
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = (() => ({
      getExtension: () => ({loseContext: () => {}}),
    })) as never;
  });

  /** The world layer's children, in the order they were placed. */
  const rootChildren = () =>
    nodes.find(
      n =>
        n.kind === 'container' && n.parent === null && !mainIgnored.includes(n),
    )!.children;

  it('is drawn by the main camera up to the Viewport, and by its `over` camera after', () => {
    new PhaserBinding(world({spaces: true, around: true}), pane());
    runFrame();

    const [, , , over] = cameras;
    const [floor, viewport, score] = rootChildren();
    // A filter names the cameras that pass a thing over. Behind the
    // Viewport, and the Viewport's own face: the main camera's, so `over`
    // passes. In front: the other way about.
    expect(floor.filter).toBe(over.id);
    expect(viewport.filter).toBe(over.id);
    expect(score.filter).toBe(MAIN_ID);
  });

  it('paints a screen’s color just before its first actor, over the World', () => {
    // specs/SCREEN_STACK_PLAN.md, step 2: a half-clear screen over the game
    // dims the Viewport's window too, so its color is drawn by `over`.
    const held = {spaces: true, around: true, screen: true};
    new PhaserBinding(world(held), pane());
    runFrame();

    const [, , , over] = cameras;
    const [, viewport, fill, score] = rootChildren();
    expect(fill.size).toEqual([320, 320]);
    expect([fill.x, fill.y]).toEqual([160, 160]);
    expect(viewport.filter).toBe(over.id);
    expect(fill.filter).toBe(MAIN_ID);
    expect(score.filter).toBe(MAIN_ID);

    // …and it goes with the screen.
    held.screen = false;
    runFrame();
    expect(fill.destroyed).toBe(true);
  });

  it('draws the cameras in band order: main, the space, then what is over it', () => {
    new PhaserBinding(world({spaces: true, around: true}), pane());
    runFrame();

    const [worldCamera, worldOver, space, over] = cameras;
    // …and the World's two after, which draw nothing.
    expect(drawOrder.map(camera => camera.id)).toEqual([
      MAIN_ID,
      space.id,
      over.id,
      worldCamera.id,
      worldOver.id,
    ]);
    // The `over` camera is the main camera again: the whole canvas, fitted
    // to the view, and blind to the World and to the Viewport's container.
    expect(over.viewport).toEqual([0, 0, 320 * 3, 320 * 3]);
    expect(over.zoom).toBe(3);
    expect(over.center).toEqual([160, 160]);
    expect(new Set(over.ignored)).toEqual(
      new Set([mainIgnored[0], mainIgnored[1]]),
    );
  });

  it('keeps a parent where it was when its first child makes it a group', () => {
    const held = {spaces: true, around: true, carried: false};
    new PhaserBinding(world(held), pane());
    runFrame();
    const [floor] = rootChildren();
    expect(floor.kind).toBe('image');

    // The floor gains a child: it is drawn through a group from here on,
    // and the group is where the floor was — behind the Viewport, and so
    // still the main camera's.
    held.carried = true;
    runFrame();
    const [group, , score] = rootChildren();
    expect(group.kind).toBe('container');
    expect(group.children).toContain(floor);
    expect(group.filter).toBe(cameras[3].id);
    expect(score.filter).toBe(MAIN_ID);
  });

  it('hands everything back to the main camera once the Viewport is gone', () => {
    const held = {spaces: true, around: true};
    new PhaserBinding(world(held), pane());
    runFrame();
    held.spaces = false;
    runFrame();

    expect(rootChildren().map(child => child.filter)).toEqual([0, 0, 0]);
    expect(drawOrder.map(camera => camera.id)).toEqual([MAIN_ID]);
  });
});

describe('two Viewports onto one World', () => {
  // A minimap, or split screen: each Viewport's camera draws the World's
  // container, and neither draws the other's (specs/ONE_WORLD_PLAN.md).
  beforeEach(() => {
    nodes = [];
    cameras = [];
    mainIgnored = [];
    drawOrder = [];
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = (() => ({
      getExtension: () => ({loseContext: () => {}}),
    })) as never;
  });

  it('draws the World in both, each through its own camera', () => {
    new PhaserBinding(world({spaces: true, mini: true}), pane());
    runFrame();

    expect(cameras).toHaveLength(6);
    const [, , box, , mini] = cameras;
    const [worldInner, boxInner, miniInner] = mainIgnored;
    for (const camera of [box, mini]) {
      expect(camera.ignored).not.toContain(worldInner);
      expect(camera.ignored).toContain(boxInner);
      expect(camera.ignored).toContain(miniInner);
    }
    // Placed like any box: at (60,60), 100 by 80, looking through its camera.
    expect(mini.viewport).toEqual([10 * 3, 20 * 3, 100 * 3, 80 * 3]);
    expect(mini.center).toEqual([50, 40]);
    expect(box.center).toEqual([320, 160]);
  });
});

describe('a Viewport placed in the World', () => {
  // Drawn where it is in the World's order, as one on the screen is where
  // it is in the root's: the outer view is cut at it, and what the World
  // holds after it is drawn again over it.
  beforeEach(() => {
    nodes = [];
    cameras = [];
    mainIgnored = [];
    drawOrder = [];
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = (() => ({
      getExtension: () => ({loseContext: () => {}}),
    })) as never;
  });

  /** The World's actors on its `main` layer, in the order they are drawn. */
  const worldMain = () => {
    const [, main] = mainIgnored[0].children;
    return main.children.filter(
      child => child.kind !== 'graphics' && !child.destroyed,
    );
  };

  it('is drawn where the outer view shows it, not at its place on the scene', () => {
    new PhaserBinding(world({spaces: true, inset: true}), pane());
    runFrame();

    const [, , outer, , inset] = cameras;
    const group = worldMain().find(child => child.kind === 'container')!;
    let tx = 0;
    let ty = 0;
    for (let at: FakeNode | null = group; at; at = at.parent) {
      tx += at.x;
      ty += at.y;
    }
    // The outer view: its middle at (160,160) times 3, showing (320,160).
    const middle = [480 + (tx - 320) * 3, 480 + (ty - 160) * 3];
    expect(outer.zoom).toBe(3);
    expect(inset.viewport).toEqual([
      middle[0] - 60,
      middle[1] - 45,
      40 * 3,
      30 * 3,
    ]);
  });

  it('cuts the outer view: what is behind it is the outer camera’s, what is in front its `after` camera’s', () => {
    new PhaserBinding(world({spaces: true, inset: true}), pane());
    runFrame();

    const [, , outer, , , , after] = cameras;
    const [coin, group, gem] = worldMain();
    expect(group.kind).toBe('container');
    expect(coin.filter).toBe(after.id);
    expect(group.filter).toBe(after.id);
    expect(gem.filter).toBe(outer.id);
    // The outer view again: the same rectangle, zoom and point.
    expect(after.viewport).toEqual(outer.viewport);
    expect(after.zoom).toBe(outer.zoom);
    expect(after.turn).toBe(outer.turn);
    expect(after.center).toEqual(outer.center);
    expect(after.visible).toBe(true);
  });

  it('draws the cameras in that order, before the screen’s `over`', () => {
    new PhaserBinding(world({spaces: true, inset: true}), pane());
    runFrame();

    const [worldCamera, worldOver, outer, outerOver, inset, insetOver, after] =
      cameras;
    expect(drawOrder.map(camera => camera.id)).toEqual([
      MAIN_ID,
      outer.id,
      inset.id,
      after.id,
      outerOver.id,
      worldCamera.id,
      worldOver.id,
      insetOver.id,
    ]);
  });

  it('hands the World back to the outer camera once it is gone', () => {
    const held = {spaces: true, inset: true};
    new PhaserBinding(world(held), pane());
    runFrame();
    held.inset = false;
    runFrame();

    expect(worldMain().map(child => child.filter)).toEqual([0]);
    expect(cameras[6].removed).toBe(true);
  });
});
