// An actor that leaves the world takes its drawing with it.
//
// The engine can remove an actor mid-game (`World.removeActor` — "when the
// player touches a coin, remove the coin"), and the binding keeps one Phaser
// object per actor. Without a sweep the object stays on screen, still filtered
// and still lit, belonging to nothing.
//
// Phaser is a fake here, as in the backdrop tests: what matters is what is left
// in the scene, not what WebGL did.

import {beforeEach, describe, expect, it, vi} from 'vitest';

interface FakeObject {
  key: string;
  destroyed: boolean;
}
let objects: FakeObject[] = [];
let released = 0;
let scene: {update(time: number, delta: number): void} | null = null;

vi.mock('phaser', () => {
  /** A pointer at rest with nothing held — the binding reads one every frame. */
  const pointer = () => ({
    x: 0,
    y: 0,
    leftButtonDown: () => false,
    middleButtonDown: () => false,
    rightButtonDown: () => false,
  });
  class Image {
    record: FakeObject;
    constructor(record: FakeObject) {
      this.record = record;
    }
    setDepth() {
      return this;
    }
    setTexture() {
      return this;
    }
    setDisplaySize() {
      return this;
    }
    setPosition() {
      return this;
    }
    setScale() {
      return this;
    }
    setRotation() {
      return this;
    }
    setAlpha() {
      return this;
    }
    destroy() {
      this.record.destroyed = true;
    }
  }
  const fakeScene = {
    cameras: {
      main: {
        setBackgroundColor: () => {},
        setZoom: () => {},
        centerOn: () => {},
      },
    },
    textures: {exists: () => false},
    input: {mouse: {disableContextMenu() {}}, activePointer: pointer()},
    add: {
      image: () => new Image({key: 'image', destroyed: false}),
      rectangle: (x: number, y: number) => {
        const record: FakeObject = {key: `rect@${x},${y}`, destroyed: false};
        objects.push(record);
        return new Image(record);
      },
      // The per-layer container actors are parented into.
      container: () => ({
        setDepth() {
          return this;
        },
        setPosition() {
          return this;
        },
        setScale() {
          return this;
        },
        sort() {
          return this;
        },
        add() {
          return this;
        },
        destroy() {},
      }),
    },
  };
  class Game {
    canvas: HTMLCanvasElement;
    constructor(config: {
      parent: HTMLElement;
      scene: {create(): void; update(time: number, delta: number): void};
    }) {
      // A real Game exposes the canvas it made; the driver styles it
      // (`imageRendering`), so this fake has to hand one over too.
      this.canvas = document.createElement('canvas');
      config.parent.appendChild(this.canvas);
      config.scene.create.call(fakeScene);
      scene = {
        update: (time, delta) =>
          config.scene.update.call(fakeScene, time, delta),
      };
    }
    destroy(): void {}
  }
  const Phaser = {
    WEBGL: 2,
    Scale: {FIT: 3},
    Game,
    Display: {Color: {GetColor32: () => 0}},
    GameObjects: {Components: {TransformMatrix: class {}}, Image},
  };
  return {default: Phaser, ...Phaser};
});

vi.mock('../effects', () => ({
  EffectRegistry: class {
    reconcile() {}
    reconcileCamera() {}
    appliedOn() {
      return [];
    }
    release() {
      released++;
    }
  },
}));

import {PhaserBinding} from '../PhaserBinding';

/** A world whose actor list a test can shorten. */
const world = (actors: string[]) => {
  const live = [...actors];
  return {
    stub: {
      // A real World is lent one of these at set-up so a caret can be placed
      // after the last letter (`World.useTextMetrics`); a stub takes it and
      // ignores it, as it does the keyboard.
      useTextMetrics: () => {},
      setInput: () => {},
      setPointer: () => {},
      tick: () => {},
      effects: () => [],
      screenEffects: () => [],
      screenBackdropSnapshot: () => [
        {effects: [], offset: {x: 0, y: 0}, repeat: false},
      ],
      screenColor: () => [0, 0, 0, 1],
      // Only the backdrop code reads them; one viewport is a world with no
      // scene, seen through the standard window.
      sceneBounds: () => ({x: 320, y: 320}),
      viewSize: () => ({x: 320, y: 320}),
      screenSize: () => ({x: 320, y: 320}),
      screenLayerSnapshot: () => [{id: 'main', effects: [], depth: 1}],
      cameraSnapshot: () => [
        {id: 'main', position: {x: 0, y: 0}, active: true},
      ],
      spaceSnapshot: () => [],
      renderSnapshot: () =>
        live.map((id, index) => ({
          actor: id,
          x: index * 10,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          skew: 0,
          effects: [],
        })),
      // Silent, but ASKED: the binding drains the queue and reads the track
      // after every tick (specs/SOUND.md), so a fake without these throws
      // inside the frame guard and nothing after the tick runs.
      drainSounds: () => [],
      // Asked after every tick, for the button prompts.
      actionOffers: () => [],
      worldSceneName: () => '',
      runCounts: () => [],
      runCountsVersion: 0,
      ruleValue: () => undefined,
      music: () => undefined,
      snapshot: () => ({world: {}}),
      // The clock the binding lends at set-up (specs/CLOCK_PLAN.md).
      useClock: () => {},
    } as never,
    remove: (id: string) => live.splice(live.indexOf(id), 1),
  };
};

const pane = () => {
  const element = document.createElement('div');
  document.body.appendChild(element);
  return element;
};

describe('an actor that leaves the world', () => {
  beforeEach(() => {
    objects = [];
    released = 0;
    scene = null;
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = (() => ({
      getExtension: () => ({loseContext: () => {}}),
    })) as never;
  });

  it('takes its drawing with it', () => {
    const {stub, remove} = world(['player', 'coin']);
    new PhaserBinding(stub, pane());
    expect(objects.filter(object => !object.destroyed)).toHaveLength(2);

    remove('coin');
    scene?.update(0, 16);

    expect(objects.filter(object => !object.destroyed)).toHaveLength(1);
    // And its filters are let go, not left attached to a destroyed object.
    expect(released).toBe(1);
  });

  it('leaves the others alone', () => {
    const {stub, remove} = world(['player', 'coin', 'gem']);
    new PhaserBinding(stub, pane());
    const player = objects[0];

    remove('coin');
    scene?.update(0, 16);

    expect(player.destroyed).toBe(false);
    expect(objects.filter(object => !object.destroyed)).toHaveLength(2);
  });

  it('draws nothing new when nothing left', () => {
    // The sweep costs a Set of every actor; it should not be built every frame
    // for a world where nothing has changed.
    const {stub} = world(['player']);
    new PhaserBinding(stub, pane());
    const before = objects.length;

    scene?.update(0, 16);
    scene?.update(0, 16);

    expect(objects).toHaveLength(before);
    expect(objects.filter(object => object.destroyed)).toHaveLength(0);
  });
});
