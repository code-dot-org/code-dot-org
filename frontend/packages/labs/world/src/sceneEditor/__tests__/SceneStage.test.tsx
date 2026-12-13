// The scene stage, driven the way a person drives it.
//
// This file did not exist because it could not: jsdom gives a canvas no size
// and no drawing context, so the stage's camera never initialised and every
// gesture returned before doing anything. Two stubs change that. A
// `ResizeObserver` that reports a size the moment it is asked to observe
// gives the stage a pane, so the camera fits and a screen point means
// something; and a recording `getContext` gives it a context whose calls can
// be read back, so what the stage DRAWS can be asserted rather than what it
// computes on the way. Pointer events are `MouseEvent`s wearing pointer
// names, since jsdom has no `PointerEvent` and React routes by the name.
//
// Where a test says "at a's point" it has asked `stageGeometry` for the
// screen point of a world position through the camera `fitView` would give
// this pane — the same functions the stage uses, so a test and the stage
// cannot disagree about where anything is.

import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {setRulesConfigHandler} from '../../blockly/rulesConfig';
import {reveal} from '../../callouts/reveal';
import type {ActorSchema} from '../../runtime/messages';
import {fitLayout} from '../docking';
import {handlePoint, rotationPoint} from '../rotatedResize';
import type {SceneDoc, Vec} from '../sceneModel';
import {extentOf} from '../sceneModel';
import {SceneStage, type SceneStageProps} from '../SceneStage';
import {fitView, worldToScreen} from '../stageGeometry';

const PANE = {w: 800, h: 600};

/** The stage's own colors, for reading an outline's purpose back. */
const SELECT = '#4d9fff';
const REFERENCE = '#ffb454';

/** One recorded canvas call, with the stroke color in force at the time. */
interface Call {
  method: string;
  args: unknown[];
  strokeStyle: unknown;
  fillStyle: unknown;
}

let calls: Call[] = [];

/** A 2D context that remembers what was asked of it, and nothing else. */
const recordingContext = () => {
  const state: Record<string, unknown> = {};
  return new Proxy(
    {},
    {
      get: (_, prop: string) =>
        prop in state
          ? state[prop]
          : (...args: unknown[]) => {
              calls.push({
                method: prop,
                args,
                strokeStyle: state.strokeStyle,
                fillStyle: state.fillStyle,
              });
              return undefined;
            },
      set: (_, prop: string, value) => {
        state[prop] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
};

const originals = {
  ResizeObserver: globalThis.ResizeObserver,
  getContext: HTMLCanvasElement.prototype.getContext,
  setPointerCapture: HTMLElement.prototype.setPointerCapture,
  releasePointerCapture: HTMLElement.prototype.releasePointerCapture,
};

beforeAll(() => {
  // A pane, the moment the stage asks how big it is.
  globalThis.ResizeObserver = class {
    private readonly callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe(): void {
      this.callback(
        [
          {
            contentRect: {width: PANE.w, height: PANE.h},
          } as unknown as ResizeObserverEntry,
        ],
        this as unknown as ResizeObserver,
      );
    }
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  HTMLCanvasElement.prototype.getContext = (() =>
    recordingContext()) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
});

afterAll(() => {
  globalThis.ResizeObserver = originals.ResizeObserver;
  HTMLCanvasElement.prototype.getContext = originals.getContext;
  HTMLElement.prototype.setPointerCapture = originals.setPointerCapture;
  HTMLElement.prototype.releasePointerCapture = originals.releasePointerCapture;
});

beforeEach(() => {
  calls = [];
});

/**
 * The calls of the most recent frame.
 *
 * The stage redraws on every render, and a click is several renders — the
 * selection, then the inspector's fields seeding, then the gesture ending —
 * so the log holds several frames by the time a test reads it. A frame opens
 * by resetting the transform, which is the one call that means "from the
 * top", and only the last one is what is on screen.
 */
const lastFrame = (): Call[] => {
  const opens = calls
    .map((call, index) => ({call, index}))
    .filter(
      ({call}) =>
        call.method === 'setTransform' && call.args.join(',') === '1,0,0,1,0,0',
    );
  const start = opens.at(-1)?.index ?? 0;
  return calls.slice(start);
};

/** Ten tiles square, with a coin in cell (1,1) and another in cell (4,1). */
const doc = (): SceneDoc => ({
  type: 'scene',
  size: {width: 10, height: 10},
  tile: {width: 32, height: 32},
  actors: [
    {
      type: 'actors/coin',
      id: 'a',
      properties: {positional: {position: {x: 48, y: 48}}},
    },
    {
      type: 'actors/coin',
      id: 'b',
      properties: {positional: {position: {x: 144, y: 48}}},
    },
  ],
});

/** The camera the stage will have fitted, and a world point through it. */
const camera = (scene: SceneDoc) => fitView(PANE.w, PANE.h, extentOf(scene));
const screenPoint = (scene: SceneDoc, pos: Vec) =>
  worldToScreen(camera(scene), pos);

/** A pointer event, as a mouse event of that name. */
const pointer = (
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  at: Vec,
  init: MouseEventInit = {},
) =>
  fireEvent(
    target,
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: at.x,
      clientY: at.y,
      button: 0,
      ...init,
    }),
  );

/** The stage's props with the defaults filled, for a `render` or a `rerender`. */
const stageProps = (
  scene: SceneDoc,
  more: Partial<Parameters<typeof SceneStage>[0]> = {},
  onDocChange = vi.fn(),
): Parameters<typeof SceneStage>[0] => ({
  doc: scene,
  onDocChange,
  placing: null,
  thumbnails: {},
  schemas: {},
  isReadOnly: false,
  ...more,
});

const mount = (
  scene: SceneDoc,
  more: Partial<Parameters<typeof SceneStage>[0]> = {},
) => {
  const onDocChange = vi.fn();
  const view = render(<SceneStage {...stageProps(scene, more, onDocChange)} />);
  const canvas = view.container.querySelector('canvas')!;
  /** The inspector's id field, or null when nothing is selected. */
  const selectedId = () =>
    (
      view.container.querySelector(
        'input[name="actor-id"]',
      ) as HTMLInputElement | null
    )?.value ?? null;
  /** The last document written back. */
  const written = () => onDocChange.mock.calls.at(-1)?.[0] as SceneDoc;
  return {canvas, onDocChange, selectedId, written, ...view};
};

describe('selecting', () => {
  it('selects the actor under a click and shows it in the inspector', () => {
    const scene = doc();
    const {canvas, selectedId, onDocChange} = mount(scene);
    expect(selectedId()).toBeNull();

    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));

    expect(selectedId()).toBe('a');
    // A bare select writes nothing: writing the scene recompiles the game.
    expect(onDocChange).not.toHaveBeenCalled();
  });

  it('deselects on a click at nothing', () => {
    const scene = doc();
    const {canvas, selectedId} = mount(scene);
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    expect(selectedId()).toBe('a');

    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 240, y: 240}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 240, y: 240}));
    expect(selectedId()).toBeNull();
  });

  it('cycles the selection with the arrow keys, wrapping round', () => {
    const scene = doc();
    const {canvas, selectedId} = mount(scene);
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('a');
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('b');
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('a');
    fireEvent.keyDown(canvas, {key: 'ArrowLeft'});
    expect(selectedId()).toBe('b');
  });
});

describe('moving', () => {
  it('drags an actor to the cell it is dropped in, and writes once', () => {
    const scene = doc();
    const {canvas, onDocChange, written} = mount(scene);
    const from = screenPoint(scene, {x: 48, y: 48});
    // Two tiles to the right, in screen pixels through the camera.
    const to = screenPoint(scene, {x: 48 + 64, y: 48});

    pointer(canvas, 'pointerdown', from);
    pointer(canvas, 'pointermove', {x: (from.x + to.x) / 2, y: from.y});
    pointer(canvas, 'pointermove', to);
    expect(onDocChange).not.toHaveBeenCalled(); // live, not yet committed
    pointer(canvas, 'pointerup', to);

    expect(onDocChange).toHaveBeenCalledTimes(1);
    const moved = written().actors.find(actor => actor.id === 'a')!;
    expect(moved.properties?.positional?.position).toEqual({x: 112, y: 48});
  });

  it('drops freely, to the pixel, with Alt held', () => {
    const scene = doc();
    const {canvas, written} = mount(scene);
    const from = screenPoint(scene, {x: 48, y: 48});
    const to = screenPoint(scene, {x: 53, y: 41});

    pointer(canvas, 'pointerdown', from);
    pointer(canvas, 'pointermove', to, {altKey: true});
    pointer(canvas, 'pointerup', to, {altKey: true});

    const moved = written().actors.find(actor => actor.id === 'a')!;
    expect(moved.properties?.positional?.position).toEqual({x: 53, y: 41});
  });

  it('nudges the selection a tile with Shift and an arrow', () => {
    // The keyboard's half of dragging: a canvas click is not reachable from a
    // keyboard, so an actor that could only be moved by one could only be
    // moved by some people.
    const scene = doc();
    const {canvas, onDocChange, written} = mount(scene);
    fireEvent.keyDown(canvas, {key: 'ArrowRight'}); // select a

    fireEvent.keyDown(canvas, {key: 'ArrowRight', shiftKey: true});
    expect(onDocChange).toHaveBeenCalledTimes(1);
    expect(
      written().actors.find(actor => actor.id === 'a')!.properties?.positional
        ?.position,
    ).toEqual({x: 80, y: 48});

    fireEvent.keyDown(canvas, {key: 'ArrowUp', shiftKey: true});
    expect(
      written().actors.find(actor => actor.id === 'a')!.properties?.positional
        ?.position,
    ).toEqual({x: 80, y: 16});
  });

  it('nudges a pixel with Alt as well', () => {
    const scene = doc();
    const {canvas, written} = mount(scene);
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});

    fireEvent.keyDown(canvas, {key: 'ArrowDown', shiftKey: true, altKey: true});
    expect(
      written().actors.find(actor => actor.id === 'a')!.properties?.positional
        ?.position,
    ).toEqual({x: 48, y: 49});
  });

  it('still cycles on a bare arrow, so the two do not collide', () => {
    const scene = doc();
    const {canvas, onDocChange, selectedId} = mount(scene);
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('b');
    expect(onDocChange).not.toHaveBeenCalled();
  });
});

describe('removing and placing', () => {
  it('deletes the selection on Delete', () => {
    const scene = doc();
    const {canvas, written, selectedId} = mount(scene);
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('a');

    fireEvent.keyDown(canvas, {key: 'Delete'});

    expect(written().actors.map(actor => actor.id)).toEqual(['b']);
    expect(selectedId()).toBeNull();
  });

  it('changes what the selection is drawn in front of, by button and by key', () => {
    const scene = doc();
    // b laid over a, so each is drawn in front of or behind the other.
    scene.actors[1].properties = {positional: {position: {x: 56, y: 48}}};
    const {canvas, written, ...view} = mount(scene);
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    const order = within(view.getByRole('group', {name: 'Order'}));
    expect(order.getByText('Behind the one it overlaps')).toBeInTheDocument();

    fireEvent.click(order.getByRole('button', {name: 'Bring to Front'}));

    expect(written().actors.map(actor => actor.id)).toEqual(['b', 'a']);
    expect(
      order.getByText('In front of the one it overlaps'),
    ).toBeInTheDocument();
    expect(view.getByTestId('stage-announcer')).toHaveTextContent(
      'a: In front of the one it overlaps',
    );
    expect(order.getByRole('button', {name: 'Send to Back'})).toHaveAttribute(
      'aria-keyshortcuts',
      'End',
    );

    fireEvent.keyDown(canvas, {key: 'End'});

    expect(written().actors.map(actor => actor.id)).toEqual(['a', 'b']);
  });

  it('says a selection overlapping nothing on its layer has nothing to be ordered against', () => {
    const {canvas, ...view} = mount(doc());
    expect(view.queryByRole('group', {name: 'Order'})).toBeNull();
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    const order = within(view.getByRole('group', {name: 'Order'}));
    expect(
      order.getByText('Overlaps nothing on its layer'),
    ).toBeInTheDocument();
  });

  it('asks for undo and redo by the usual keys, in either mode', () => {
    const scene = doc();
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const {canvas} = mount(scene, {onUndo, onRedo, placing: 'actors/coin'});
    fireEvent.keyDown(canvas, {key: 'z', ctrlKey: true});
    fireEvent.keyDown(canvas, {key: 'Z', metaKey: true, shiftKey: true});
    fireEvent.keyDown(canvas, {key: 'y', ctrlKey: true});
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onRedo).toHaveBeenCalledTimes(2);
  });

  describe('the brush', () => {
    // specs/SHELL_PLAN.md, step 3. Cell (column, row) of a 32-tile scene, at
    // its center.
    const cell = (column: number, row: number) => ({
      x: column * 32 + 16,
      y: row * 32 + 16,
    });
    const click = (canvas: Element, point: Vec, init: MouseEventInit = {}) =>
      fireEvent.click(canvas, {clientX: point.x, clientY: point.y, ...init});
    const stroke = (canvas: Element, scene: SceneDoc, from: Vec, to: Vec) => {
      pointer(canvas, 'pointerdown', screenPoint(scene, from));
      pointer(canvas, 'pointermove', screenPoint(scene, to));
      pointer(canvas, 'pointerup', screenPoint(scene, to));
      // …and the click a press and a release make, which the stroke has
      // already acted on.
      click(canvas, screenPoint(scene, to));
    };
    const at = (scene: SceneDoc) =>
      scene.actors.map(actor => actor.properties?.positional?.position);

    it('paints one in each cell a drag crosses, and writes once', () => {
      const scene = doc();
      const {canvas, written, onDocChange} = mount(scene, {
        placing: 'actors/coin',
      });
      stroke(canvas, scene, cell(3, 5), cell(6, 5));

      expect(onDocChange).toHaveBeenCalledTimes(1);
      expect(at(written()).slice(2)).toEqual([
        cell(3, 5),
        cell(4, 5),
        cell(5, 5),
        cell(6, 5),
      ]);
    });

    it('paints nothing over one of its own kind', () => {
      const scene = doc(); // coins at cells (1, 1) and (4, 1)
      const {canvas, written} = mount(scene, {placing: 'actors/coin'});
      stroke(canvas, scene, cell(0, 1), cell(5, 1));

      expect(at(written()).slice(2)).toEqual([
        cell(0, 1),
        cell(2, 1),
        cell(3, 1),
        cell(5, 1),
      ]);
    });

    it('takes them away along a drag that began on one', () => {
      const scene = doc();
      const {canvas, written} = mount(scene, {placing: 'actors/coin'});
      stroke(canvas, scene, cell(1, 1), cell(4, 1));

      expect(written().actors).toEqual([]);
    });

    it('takes one away with a click, as a stroke of one cell', () => {
      const scene = doc();
      const {canvas, written} = mount(scene, {placing: 'actors/coin'});
      click(canvas, screenPoint(scene, cell(1, 1)));

      expect(written().actors.map(actor => actor.id)).toEqual(['b']);
    });

    it('places one over its own kind on another layer, and takes nothing away', () => {
      // `b` is behind, on the Sky; new coins go on Main.
      const scene = doc();
      scene.actors[1].layer = 'sky';
      const {canvas, written} = mount(scene, {
        placing: 'actors/coin',
        worldLayers: [{id: 'sky'}, {id: 'main'}],
      });
      click(canvas, screenPoint(scene, cell(4, 1)));

      expect(written().actors.map(actor => actor.id)).toEqual(
        expect.arrayContaining(['a', 'b']),
      );
      expect(written().actors).toHaveLength(3);
      expect(written().actors[2].layer ?? 'main').toBe('main');
      expect(at(written())[2]).toEqual(cell(4, 1));
    });

    it('places one with Alt wherever it is put, and paints nothing on a press', () => {
      const scene = doc();
      const {canvas, written, onDocChange} = mount(scene, {
        placing: 'actors/coin',
      });
      const on = screenPoint(scene, {x: 50, y: 47});
      pointer(canvas, 'pointerdown', on, {altKey: true});
      pointer(canvas, 'pointerup', on, {altKey: true});
      expect(onDocChange).not.toHaveBeenCalled();
      click(canvas, on, {altKey: true});

      expect(at(written())).toEqual([
        {x: 48, y: 48},
        {x: 144, y: 48},
        {x: 50, y: 47},
      ]);
    });
  });

  describe('the brush from the keyboard', () => {
    // specs/PURPOSE_PLAN.md, step 5. The scene is ten cells square; the cursor
    // starts in its middle, cell (5, 5) from zero.
    const said = () => screen.getByTestId('stage-announcer').textContent;

    it('moves a cursor a cell at a time, and Enter places one there', () => {
      const scene = doc();
      const {canvas, written} = mount(scene, {placing: 'actors/coin'});
      fireEvent.keyDown(canvas, {key: 'ArrowRight'});
      expect(said()).toBe('column 6, row 6');
      fireEvent.keyDown(canvas, {key: 'ArrowRight'});
      fireEvent.keyDown(canvas, {key: 'ArrowUp'});
      expect(said()).toBe('column 7, row 5');
      fireEvent.keyDown(canvas, {key: 'Enter'});

      const placed = written().actors;
      expect(placed[2].properties?.positional?.position).toEqual({
        x: 6 * 32 + 16,
        y: 4 * 32 + 16,
      });
      expect(said()).toMatch(/^Placed a .* at column 7, row 5$/);
    });

    it('puts one down as a starter level’s bar says: size, facing and turn', () => {
      const {canvas, written, ...view} = mount(doc(), {
        placing: 'actors/coin',
        starter: true,
      });
      const bar = within(view.getByTestId('starter-choices'));
      // What is being drawn, and nothing about one already there.
      expect(bar.getByRole('button', {name: 'Medium'})).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(bar.queryByRole('button', {name: 'To front'})).toBeNull();
      expect(bar.queryByRole('button', {name: 'Remove'})).toBeNull();

      fireEvent.click(bar.getByRole('button', {name: 'Large'}));
      fireEvent.click(bar.getByRole('button', {name: 'Left'}));
      fireEvent.click(bar.getByRole('button', {name: 'Turn'}));
      fireEvent.keyDown(canvas, {key: 'ArrowRight'});
      fireEvent.keyDown(canvas, {key: 'Enter'});

      expect(written().actors[2].properties?.positional).toEqual(
        expect.objectContaining({scale: {x: -2, y: 2}, rotation: 90}),
      );
    });

    it('puts one down as its kind is, the bar untouched', () => {
      const {canvas, written} = mount(doc(), {
        placing: 'actors/coin',
        starter: true,
      });
      fireEvent.keyDown(canvas, {key: 'ArrowRight'});
      fireEvent.keyDown(canvas, {key: 'Enter'});
      const made = written().actors[2].properties?.positional ?? {};
      expect(made).not.toHaveProperty('scale');
      expect(made).not.toHaveProperty('rotation');
    });

    it('takes away the one already there with Space, and says it is there', () => {
      const scene = doc(); // coins at cells (1, 1) and (4, 1)
      const {canvas, written} = mount(scene, {placing: 'actors/coin'});
      fireEvent.keyDown(canvas, {key: 'ArrowUp'}); // (5, 5)
      for (let at = 0; at < 4; at++) {
        fireEvent.keyDown(canvas, {key: 'ArrowUp'});
      }
      fireEvent.keyDown(canvas, {key: 'ArrowLeft'});
      expect(said()).toMatch(/^column 5, row 2, a .* is here$/);
      fireEvent.keyDown(canvas, {key: ' '});

      expect(written().actors.map(actor => actor.id)).toEqual(['a']);
      expect(said()).toMatch(/^Took away a .* at column 5, row 2$/);
    });

    it('puts the kind in hand down on Escape, and says so', () => {
      const scene = doc();
      const onPutDown = vi.fn();
      const {canvas, onDocChange} = mount(scene, {
        placing: 'actors/coin',
        onPutDown,
      });
      fireEvent.keyDown(canvas, {key: 'Escape'});
      expect(onPutDown).toHaveBeenCalledTimes(1);
      expect(said()).toMatch(/^Put down /);
      expect(onDocChange).not.toHaveBeenCalled();
    });

    it('goes back to the tile first when the kind was taken by a key', () => {
      const scene = doc();
      const onPutDown = vi.fn();
      const onBackToTile = vi.fn();
      const {canvas} = mount(scene, {
        placing: 'actors/coin',
        onPutDown,
        onBackToTile,
      });
      fireEvent.keyDown(canvas, {key: 'Escape'});
      expect(onBackToTile).toHaveBeenCalledTimes(1);
      expect(onPutDown).not.toHaveBeenCalled();
      expect(said()).toMatch(/ still in hand\. Escape again puts it down\.$/);
    });

    it('shows the cursor on an Enter before it is anywhere, placing nothing', () => {
      const scene = doc();
      const {canvas, onDocChange} = mount(scene, {placing: 'actors/coin'});
      fireEvent.keyDown(canvas, {key: 'Enter'});
      expect(onDocChange).not.toHaveBeenCalled();
      expect(said()).toMatch(/^Cursor at column 6, row 6\. Enter or Space /);
      fireEvent.keyDown(canvas, {key: 'Enter'});
      expect(said()).toMatch(/^Placed a .* at column 6, row 6$/);
    });

    it('starts the cursor when the keyboard reaches the stage', () => {
      const scene = doc();
      const {canvas} = mount(scene, {placing: 'actors/coin'});
      fireEvent.focus(canvas);
      expect(said()).toMatch(/^Cursor at column 6, row 6\./);
      fireEvent.keyDown(canvas, {key: 'ArrowRight'});
      expect(said()).toBe('column 7, row 6');
    });

    it('leaves the cursor to the pointer when a press focuses the stage', () => {
      const scene = doc();
      const {canvas} = mount(scene, {placing: 'actors/coin'});
      fireEvent.pointerDown(canvas, {button: 0, clientX: 1, clientY: 1});
      fireEvent.focus(canvas);
      expect(said()).not.toMatch(/^Cursor/);
    });
  });

  it('places the chosen kind at the clicked cell’s center', () => {
    const scene = doc();
    const {canvas, written} = mount(scene, {placing: 'actors/coin'});
    // Somewhere inside cell (6, 7): the actor lands on its center.
    const at = screenPoint(scene, {x: 6 * 32 + 5, y: 7 * 32 + 20});
    fireEvent.click(canvas, {clientX: at.x, clientY: at.y});

    const placed = written().actors;
    expect(placed).toHaveLength(3);
    expect(placed[2].type).toBe('actors/coin');
    expect(placed[2].id).toMatch(/^coin-/);
    expect(placed[2].properties?.positional?.position).toEqual({
      x: 6 * 32 + 16,
      y: 7 * 32 + 16,
    });
  });

  it('does nothing to a read-only scene', () => {
    const scene = doc();
    const {canvas, onDocChange, selectedId} = mount(scene, {isReadOnly: true});
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    expect(selectedId()).toBeNull();
    fireEvent.keyDown(canvas, {key: 'Delete'});
    expect(onDocChange).not.toHaveBeenCalled();
  });
});

describe('what it draws', () => {
  /** A guard whose `targets` name two other placements. */
  const withTargets = (): {
    scene: SceneDoc;
    schemas: Record<string, ActorSchema>;
  } => {
    const scene = doc();
    scene.actors = [
      {
        type: 'actors/guard',
        id: 'g',
        properties: {
          positional: {position: {x: 48, y: 144}},
          patrol: {targets: ['a', 'b']},
        },
      },
      ...scene.actors,
    ];
    const schemas: Record<string, ActorSchema> = {
      'actors/guard': [
        {
          trait: 'patrol',
          traitName: 'Patrols',
          traitDescription: 'Walks between the places it is given.',
          props: [
            {
              ownerId: 'patrol',
              propId: 'targets',
              name: 'targets',
              type: 'actors',
              default: [],
            },
          ],
        },
      ],
    };
    return {scene, schemas};
  };

  it('outlines the selection, and every actor a set of its names', () => {
    // THE OUTLINING, which had never once been rendered under a test. A
    // reference is otherwise invisible — a name in a panel, pointing at
    // something that may be scrolled off the canvas — so drawing it is the
    // whole reason a scene can hold one.
    const {scene, schemas} = withTargets();
    const {canvas} = mount(scene, {schemas});
    calls = [];

    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 144}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 144}));

    const frame = lastFrame();
    const outlines = frame.filter(call => call.method === 'strokeRect');
    expect(outlines.filter(call => call.strokeStyle === SELECT)).toHaveLength(
      1,
    );
    expect(
      outlines.filter(call => call.strokeStyle === REFERENCE),
    ).toHaveLength(2);
    // …and a labeled line to each, saying which property names it.
    const labels = frame
      .filter(call => call.method === 'fillText')
      .map(call => call.args[0]);
    expect(labels).toEqual(['targets', 'targets']);
  });

  it('lists the set in the inspector, and lets go of one', () => {
    const {scene, schemas} = withTargets();
    const {canvas, getByLabelText, written} = mount(scene, {schemas});
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 144}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 144}));

    fireEvent.click(getByLabelText('Remove a'));

    expect(
      written().actors.find(actor => actor.id === 'g')!.properties?.patrol
        ?.targets,
    ).toEqual(['b']);
  });

  it('says what each trait is for, above its settings', () => {
    const {scene, schemas} = withTargets();
    const {canvas, getByText} = mount(scene, {schemas});
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 144}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 144}));

    expect(
      getByText('Walks between the places it is given.'),
    ).toBeInTheDocument();
  });

  it('edits a list of words in the inspector: add, type, remove', () => {
    // A Dropdown's `choices` is the first list a placement wanted to hold
    // (specs/LISTS.md). One field per row, with a way to add and remove.
    const scene = doc();
    scene.actors = [
      {
        type: 'actors/menu',
        id: 'm',
        properties: {
          positional: {position: {x: 48, y: 144}},
          Dropdown: {choices: ['ONE']},
        },
      },
    ];
    const schemas: Record<string, ActorSchema> = {
      'actors/menu': [
        {
          trait: 'actors/menu',
          traitName: 'Dropdown',
          props: [
            {
              ownerId: 'Dropdown',
              propId: 'choices',
              name: 'choices',
              type: 'words',
              default: [],
            },
          ],
        },
      ],
    };
    const {canvas, getByLabelText, written} = mount(scene, {schemas});
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 144}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 144}));

    const choices = () =>
      written().actors[0].properties?.Dropdown?.choices as unknown[];

    fireEvent.click(getByLabelText('Add to choices'));
    expect(choices()).toEqual(['ONE', '']);

    const second = getByLabelText('Choices 2') as HTMLInputElement;
    fireEvent.change(second, {target: {value: 'TWO'}});
    fireEvent.blur(second);
    expect(choices()).toEqual(['ONE', 'TWO']);

    fireEvent.click(getByLabelText('Remove choices 1'));
    expect(choices()).toEqual(['TWO']);
  });

  it('draws nothing of the sort with nothing selected', () => {
    const {scene, schemas} = withTargets();
    mount(scene, {schemas});
    expect(
      lastFrame().filter(
        call =>
          call.method === 'strokeRect' &&
          (call.strokeStyle === SELECT || call.strokeStyle === REFERENCE),
      ),
    ).toHaveLength(0);
  });
});

describe('a placement with a script', () => {
  /** The corner mark's color (`SceneStage.SCRIPT`). */
  const SCRIPT = '#7c4dff';
  const scripted = (): SceneDoc => {
    const scene = doc();
    scene.actors[0].blocks = {blocks: {blocks: [{type: 'world_resume_game'}]}};
    return scene;
  };
  /** The discs filled in the script color in the last frame. */
  const marks = () =>
    lastFrame().filter(
      call => call.method === 'fill' && call.fillStyle === SCRIPT,
    );

  it('wears a mark at its corner, and one that says nothing does not', () => {
    mount(scripted());
    expect(marks()).toHaveLength(1);
    // The mark is an arc: the disc, before the fill.
    const frame = lastFrame();
    const at = frame.findIndex(
      call => call.method === 'fill' && call.fillStyle === SCRIPT,
    );
    expect(frame.slice(0, at).some(call => call.method === 'arc')).toBe(true);
  });

  it('takes the marks off when the toolbar says so, and back on', () => {
    // With a way into scripts: the toggle is about their marks, and a stage
    // that offers no scripts offers no toggle.
    const view = mount(scripted(), {onEditScript: vi.fn()});
    const toggle = view.getByRole('button', {name: 'Code marks'});
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(marks()).toHaveLength(0);

    fireEvent.click(toggle);
    expect(marks()).toHaveLength(1);
  });

  it('opens its workspace from the inspector, and the scene’s from the toolbar', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas, ...view} = mount(scene, {onEditScript});
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));

    fireEvent.click(view.getByRole('button', {name: 'Code'}));
    expect(onEditScript).toHaveBeenLastCalledWith('a');

    fireEvent.click(view.getByRole('button', {name: 'Scene code'}));
    expect(onEditScript).toHaveBeenLastCalledWith(undefined);
  });

  it('offers no way in when nobody is listening', () => {
    const scene = doc();
    const {canvas, ...view} = mount(scene);
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));

    expect(view.queryByRole('button', {name: 'Code'})).toBeNull();
    expect(view.queryByRole('button', {name: 'Scene code'})).toBeNull();
  });

  it('renames what the other placements call it, when its id changes', () => {
    const scene = doc();
    scene.actors[1].blocks = {
      blocks: {
        blocks: [
          {
            type: 'world_remove_actor',
            inputs: {
              ACTOR: {block: {type: 'world_placement', fields: {NAME: 'a'}}},
            },
          },
        ],
      },
    };
    const {canvas, written, ...view} = mount(scene);
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    const field = view.container.querySelector(
      'input[name="actor-id"]',
    ) as HTMLInputElement;

    fireEvent.change(field, {target: {value: 'coin'}});
    fireEvent.blur(field);

    const next = written();
    expect(next.actors.map(actor => actor.id)).toEqual(['coin', 'b']);
    expect(JSON.stringify(next.actors[1].blocks)).toContain('"NAME":"coin"');
    expect(JSON.stringify(next.actors[1].blocks)).not.toContain('"NAME":"a"');
  });
});

describe('the world, with nothing selected', () => {
  const header = {
    name: 'Tapper',
    properties: [
      {name: 'score', type: 'number', value: '0'},
      {name: 'hard', type: 'boolean', value: 'false'},
    ],
  };

  it('offers the game’s enhancements where it is given a way to', () => {
    // The Main Screen's: a camera that follows, a scoreboard. A world's
    // `define world` offered them from its wand, and a screen has no such row.
    const onEnhance = vi.fn();
    const view = mount(doc(), {
      world: {
        header,
        title: 'Main Screen',
        onRename: vi.fn(),
        onSetDefault: vi.fn(),
        onEnhance,
      },
    });
    fireEvent.click(view.getByRole('button', {name: 'Enhance Main Screen'}));
    expect(onEnhance).toHaveBeenCalled();
  });

  it('offers none without one', () => {
    const view = mount(doc(), {
      world: {header, onRename: vi.fn(), onSetDefault: vi.fn()},
    });
    expect(view.queryByRole('button', {name: /Enhance/})).toBeNull();
  });

  it('offers the project’s scenes for the World to start with, and says which', () => {
    // On the Main Screen, not on a Viewport: every Viewport shows the one
    // World (specs/ONE_WORLD_PLAN.md).
    const onWorldScene = vi.fn();
    const view = mount(doc(), {
      world: {
        header: {...header, worldScene: 'scenes/level1'},
        onRename: vi.fn(),
        onSetDefault: vi.fn(),
        sceneChoices: [
          ['Level1', 'scenes/level1'],
          ['Menu', 'scenes/menu'],
        ],
        onWorldScene,
      },
    });
    const select = view.container.querySelector(
      'select[name="world-scene"]',
    ) as HTMLSelectElement;
    expect([...select.options].map(option => option.text)).toEqual([
      '(nothing)',
      'Level1',
      'Menu',
    ]);
    expect(select.value).toBe('scenes/level1');
    fireEvent.change(select, {target: {value: 'scenes/menu'}});
    expect(onWorldScene).toHaveBeenCalledWith('scenes/menu');
    fireEvent.change(select, {target: {value: ''}});
    expect(onWorldScene).toHaveBeenLastCalledWith(undefined);
  });

  it('is shown until a placement is, and edits go back by name', () => {
    const scene = doc();
    const onRename = vi.fn();
    const onSetDefault = vi.fn();
    const {canvas, ...view} = mount(scene, {
      world: {header, onRename, onSetDefault},
    });
    expect(view.getByTestId('world-inspector')).toBeInTheDocument();

    const name = view.container.querySelector(
      'input[name="world-name"]',
    ) as HTMLInputElement;
    expect(name.value).toBe('Tapper');
    fireEvent.change(name, {target: {value: 'Clicker'}});
    fireEvent.blur(name);
    expect(onRename).toHaveBeenCalledWith('Clicker');

    const score = view.container.querySelector(
      'input[name="world-score"]',
    ) as HTMLInputElement;
    fireEvent.change(score, {target: {value: '30'}});
    fireEvent.keyDown(score, {key: 'Enter'});
    fireEvent.blur(score);
    // The PROPERTY, not its name: what setting one means differs by where
    // it came from (`WorldInspector`, specs/WORLD_RULE_FIELDS_PLAN.md).
    expect(onSetDefault).toHaveBeenCalledWith(
      expect.objectContaining({name: 'score'}),
      '30',
    );

    const hard = view.container.querySelector(
      'input[name="world-hard"]',
    ) as HTMLInputElement;
    fireEvent.click(hard);
    expect(onSetDefault).toHaveBeenCalledWith(
      expect.objectContaining({name: 'hard'}),
      'true',
    );

    // A placement selected takes its place.
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    expect(view.queryByTestId('world-inspector')).toBeNull();
  });

  it('lists a rule’s world properties too, grouped under the rule', () => {
    // The world's own first, loose, then each rule's under its name, as a
    // placement's traits are (specs/WORLD_RULE_FIELDS_PLAN.md).
    const onSetDefault = vi.fn();
    const target = {
      name: 'target score',
      type: 'number',
      value: '30',
      setter: 'world_set_Scoring_TargetScoreProperty',
      rule: 'Scoring',
    };
    const view = mount(doc(), {
      world: {
        header: {...header, properties: [...header.properties, target]},
        onRename: vi.fn(),
        onSetDefault,
      },
    });

    // Named for the setter, since two rules may both have a `strength`.
    const field = view.container.querySelector(
      'input[name="world-world_set_Scoring_TargetScoreProperty"]',
    ) as HTMLInputElement;
    expect(field.value).toBe('30');
    // The group says whose it is; the field itself does not.
    const group = field.closest('details') as HTMLElement;
    expect(group.querySelector('summary')).toHaveTextContent('Scoring');
    expect(view.getByText('Target score')).toBeInTheDocument();
    expect(view.queryByText(/\(Scoring\)/)).toBeNull();
    // The world's own are outside any group.
    expect(
      view.container
        .querySelector('input[name="world-score"]')
        ?.closest('details'),
    ).toBeNull();

    fireEvent.change(field, {target: {value: '45'}});
    fireEvent.blur(field);
    expect(onSetDefault).toHaveBeenCalledWith(target, '45');
  });

  it('shows a vector as the block’s dial, with the grid behind a click', () => {
    // The dial the block face draws and the grid the block field opens
    // (`VectorInput`); a change on the grid is written at once.
    const onSetDefault = vi.fn();
    const direction = {
      name: 'direction of gravity',
      type: 'vector',
      value: '0,1',
      setter: 'world_set_Gravity_DirectionOfGravityProperty',
      rule: 'Gravity',
    };
    const view = mount(doc(), {
      world: {
        header: {...header, properties: [direction]},
        onRename: vi.fn(),
        onSetDefault,
      },
    });
    const dial = view.container.querySelector(
      'button[name="world-world_set_Gravity_DirectionOfGravityProperty"]',
    ) as HTMLButtonElement;
    expect(dial).toHaveAttribute(
      'aria-label',
      'Direction of gravity: x 0, y 1',
    );
    expect(dial.querySelector('svg text')).toHaveTextContent('1');
    expect(dial).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(dial);
    expect(dial).toHaveAttribute('aria-expanded', 'true');
    // The grid's own exact fields, in the popover.
    const x = screen.getByLabelText('x') as HTMLInputElement;
    expect(x.value).toBe('0');
    fireEvent.change(x, {target: {value: '3'}});
    expect(onSetDefault).toHaveBeenCalledWith(direction, '3,1');
  });

  it('keeps the grid open across the commits a drag makes', () => {
    // A commit rewrites the file, and the header the stage hands down
    // changes; the inspector must follow it without remounting, or the
    // popover and the rule group close under the pointer.
    const onSetDefault = vi.fn();
    const direction = {
      name: 'direction of gravity',
      type: 'vector',
      value: '0,1',
      setter: 'world_set_Gravity_DirectionOfGravityProperty',
      rule: 'Gravity',
    };
    const world = (value: string) => ({
      header: {...header, properties: [{...direction, value}]},
      onRename: vi.fn(),
      onSetDefault,
    });
    const scene = doc();
    const view = mount(scene, {world: world('0,1')});
    const dial = () =>
      view.container.querySelector(
        'button[name="world-world_set_Gravity_DirectionOfGravityProperty"]',
      ) as HTMLButtonElement;
    const group = dial().closest('details') as HTMLDetailsElement;
    group.open = true;
    fireEvent.click(dial());
    fireEvent.change(screen.getByLabelText('x'), {target: {value: '3'}});
    expect(onSetDefault).toHaveBeenCalledWith(direction, '3,1');

    // What the parent does next: hand down the header the file now says.
    view.rerender(<SceneStage {...stageProps(scene, {world: world('3,1')})} />);
    expect(dial().closest('details')).toBe(group);
    expect(group.open).toBe(true);
    expect(dial()).toHaveAttribute('aria-expanded', 'true');
    expect((screen.getByLabelText('x') as HTMLInputElement).value).toBe('3');

    // …and a change from outside, which the fields must show all the same.
    view.rerender(
      <SceneStage {...stageProps(scene, {world: world('-1,0')})} />,
    );
    expect(dial()).toHaveAttribute(
      'aria-label',
      'Direction of gravity: x -1, y 0',
    );
  });

  it('shows an angle as the block’s dial, with the ring behind a click', () => {
    const onSetDefault = vi.fn();
    const heading = {name: 'heading', type: 'angle', value: '45'};
    const view = mount(doc(), {
      world: {
        header: {...header, properties: [heading]},
        onRename: vi.fn(),
        onSetDefault,
      },
    });
    const dial = view.container.querySelector(
      'button[name="world-heading"]',
    ) as HTMLButtonElement;
    expect(dial).toHaveAttribute('aria-label', 'Heading: 45 degrees');
    expect(dial.querySelector('svg text')).toHaveTextContent('45°');

    fireEvent.click(dial);
    const box = screen.getByRole('textbox', {
      name: 'angle in degrees',
    }) as HTMLInputElement;
    expect(box.value).toBe('45');
    fireEvent.change(box, {target: {value: '270'}});
    expect(onSetDefault).toHaveBeenCalledWith(heading, '270');
  });

  it('shows a point as two number fields, as a placement’s position is', () => {
    const onSetDefault = vi.fn();
    const spawn = {name: 'spawn', type: 'point', value: '3,4'};
    const view = mount(doc(), {
      world: {
        header: {...header, properties: [spawn]},
        onRename: vi.fn(),
        onSetDefault,
      },
    });
    const y = view.container.querySelector(
      'input[name="world-spawn-y"]',
    ) as HTMLInputElement;
    expect(y.value).toBe('4');
    expect(view.getByText('Spawn X')).toBeInTheDocument();
    fireEvent.change(y, {target: {value: '7'}});
    fireEvent.blur(y);
    expect(onSetDefault).toHaveBeenCalledWith(spawn, '3,7');
  });

  it('is absent for a scene that is no world', () => {
    const view = mount(doc());
    expect(view.queryByTestId('world-inspector')).toBeNull();
  });
});

describe('the camera list', () => {
  it('offers no cameras in App Builder, and no layers either', () => {
    // Left out rather than withheld: no lesson grants either to an app.
    const view = mount(doc(), {
      appBuilder: true,
      onEditScript: vi.fn(),
      world: {
        header: {name: 'W', properties: []},
        onRename: vi.fn(),
        onSetDefault: vi.fn(),
      },
    });
    expect(view.queryByTestId('camera-list')).toBeNull();
    expect(view.queryByRole('button', {name: 'Layers'})).toBeNull();
    // A lesson pointing at the strip finds nothing to open.
    let answer: unknown;
    act(() => {
      answer = reveal({kind: 'scenePanel', panel: 'layers'});
    });
    expect(answer).toBe(false);
    expect(view.queryByTestId('layer-panel')).toBeNull();
  });

  it('shows nothing on a level scene with nothing selected, which has none', () => {
    const view = mount(doc(), {onEditScript: vi.fn()});
    expect(view.queryByTestId('camera-list')).toBeNull();
  });
});

describe('trait groups that have not arrived', () => {
  it('says they are coming, and says when they come', () => {
    const scene = doc();
    const view = mount(scene);
    pointer(view.canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(view.canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    expect(view.getByText('Loading its traits…')).toBeInTheDocument();

    const schemas: Record<string, ActorSchema> = {
      'actors/coin': [
        {
          trait: 'spin',
          traitName: 'Spins',
          props: [
            {
              ownerId: 'spin',
              propId: 'speed',
              name: 'speed',
              type: 'number',
              default: 1,
            },
          ],
        },
      ],
    };
    view.rerender(<SceneStage {...stageProps(scene, {schemas})} />);
    expect(view.queryByText('Loading its traits…')).toBeNull();
    expect(view.getByTestId('stage-announcer').textContent).toBe(
      'Its traits have loaded, below its other properties.',
    );
  });
});

describe('the properties column (specs/PROPERTIES_PANEL_PLAN.md)', () => {
  const WORLD = {
    header: {name: 'Tapper', properties: []},
    title: 'World',
    onSetDefault: vi.fn(),
  };
  const inColumn = (scene: SceneDoc, more: Partial<SceneStageProps> = {}) => {
    const slot = document.createElement('div');
    document.body.appendChild(slot);
    const onSelection = vi.fn();
    const view = mount(scene, {propertiesSlot: slot, onSelection, ...more});
    const select = () => {
      pointer(view.canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
      pointer(view.canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    };
    return {slot, onSelection, select, ...view};
  };
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('holds the page’s properties, and a selection’s in their place', () => {
    const view = inColumn(doc());
    expect(
      view.slot.querySelector('[data-testid="scene-inspector"]'),
    ).not.toBeNull();
    expect(
      view.container.querySelector('[data-testid="scene-inspector"]'),
    ).toBeNull();
    view.select();
    expect(view.slot.querySelector('input[name="actor-id"]')).not.toBeNull();
    expect(
      view.slot.querySelector('[data-testid="scene-inspector"]'),
    ).toBeNull();
    expect(view.container.querySelector('input[name="actor-id"]')).toBeNull();
    expect(view.onSelection.mock.lastCall?.[0]).toBe('Coin');
  });

  it('shows the World or the scene, as the page says', () => {
    const view = inColumn(doc(), {world: WORLD});
    expect(
      view.slot.querySelector('[data-testid="world-inspector"]'),
    ).not.toBeNull();
    view.rerender(
      <SceneStage
        {...stageProps(doc(), {
          propertiesSlot: view.slot,
          world: WORLD,
          page: 'scene',
        })}
      />,
    );
    expect(
      view.slot.querySelector('[data-testid="scene-inspector"]'),
    ).not.toBeNull();
  });

  it('says so, both ways', () => {
    const view = inColumn(doc());
    view.select();
    const said = () => screen.getByTestId('stage-announcer').textContent;
    expect(said()).toMatch(/Its properties are in the column beside the scene/);
    fireEvent.keyDown(view.canvas, {key: 'Escape'});
    expect(said()).toBe(
      'The Scene properties are back in the column beside the scene.',
    );
    expect(view.onSelection.mock.lastCall?.[0]).toBeNull();
  });

  it('is reached by I, and let go of when the column asks', () => {
    const view = inColumn(doc());
    view.select();
    fireEvent.keyDown(view.canvas, {key: 'i'});
    expect(view.slot.contains(document.activeElement)).toBe(true);
    view.rerender(
      <SceneStage
        {...stageProps(doc(), {
          propertiesSlot: view.slot,
          onSelection: view.onSelection,
          letGoAsked: 1,
        })}
      />,
    );
    expect(view.onSelection.mock.lastCall?.[0]).toBeNull();
  });

  it('is let go of, and the toolbox shown, by a lesson pointing at the palette', () => {
    const onShowToolbox = vi.fn();
    const view = inColumn(doc(), {onShowToolbox});
    view.select();
    let answer: unknown;
    act(() => {
      answer = reveal({kind: 'scenePanel', panel: 'palette'});
    });
    expect(answer).toBe(true);
    expect(view.onSelection.mock.lastCall?.[0]).toBeNull();
    expect(onShowToolbox).toHaveBeenCalled();
  });

  it('shows the World when a lesson points at the game’s properties', () => {
    const onShowProperties = vi.fn();
    inColumn(doc(), {onShowProperties, world: WORLD});
    let answer: unknown;
    act(() => {
      answer = reveal({kind: 'scenePanel', panel: 'inspector'});
    });
    expect(answer).toBe(true);
    expect(onShowProperties).toHaveBeenCalledWith('world');
  });

  it('names the Main Screen, which is the game', () => {
    const onRename = vi.fn();
    const view = inColumn(doc(), {screenName: {name: 'Tapper', onRename}});
    const field = view.getByRole('textbox', {name: 'Name'});
    fireEvent.change(field, {target: {value: 'Tapper 2'}});
    fireEvent.blur(field);
    expect(onRename).toHaveBeenCalledWith('Tapper 2');
  });
});

describe('a level, with nothing selected', () => {
  it('says nothing about a camera, because a scene does not decide that', () => {
    // The field was "Camera follows", a dropdown of this scene's placements. It is
    // gone: a scene is data and where the view looks is logic, so a Viewport
    // decides — the world being the main Viewport — and its camera elects
    // `Follows` as the world's always has (specs/SPACE_CAMERAS_PLAN.md).
    //
    // A level in a hundred-level game should not have to configure a camera,
    // which is the argument that took a scene's own events off it too
    // (specs/SCENE_EVENTS_PLAN.md).
    const view = mount(doc());
    expect(view.getByTestId('scene-inspector')).toBeInTheDocument();
    expect(
      view.container.querySelector('select[name="scene-camera-follows"]'),
    ).toBeNull();
    expect(view.queryByLabelText('Camera follows')).toBeNull();
  });

  it('sets the background of the layer at the back', () => {
    // The scene's background is its back layer's, the one `set background to`
    // sets — offered here so a scene has one without the Layers panel.
    const {written, ...view} = mount(doc(), {
      backgroundChoices: ['sky.png', 'hills.png'],
    });
    const select = view.container.querySelector(
      'select[name="scene-background"]',
    ) as HTMLSelectElement;
    fireEvent.change(select, {target: {value: 'sky.png'}});
    expect(written().layers?.[0]).toEqual({
      id: 'main',
      background: {sprite: 'sky.png'},
    });
  });

  it('keeps the background off the World, on the scene’s own page', () => {
    const world = {header: {name: 'W', properties: []}, onSetDefault: vi.fn()};
    const main = mount(doc(), {world});
    expect(main.getByTestId('world-inspector')).toBeInTheDocument();
    expect(
      main.container.querySelector('select[name="scene-background"]'),
    ).toBeNull();
    main.unmount();
    const {written, ...page} = mount(doc(), {world, page: 'scene'});
    expect(
      page.container.querySelector('select[name="scene-background"]'),
    ).not.toBeNull();
    const field = page.getByLabelText('Background color');
    fireEvent.change(field, {target: {value: '#7ec8e3'}});
    fireEvent.blur(field);
    expect(written().backgroundColor).toBe('#7ec8e3');
  });

  it('opens the rules a world holds, as its block’s button does', () => {
    const asked = vi.fn(() => Promise.resolve());
    setRulesConfigHandler(asked);
    const main = mount(doc(), {
      world: {
        header: {name: 'W', properties: []},
        onRename: vi.fn(),
        onSetDefault: vi.fn(),
        ruleCount: 11,
      },
    });
    fireEvent.click(main.getByRole('button', {name: /Rules: 11 rules/}));
    expect(asked).toHaveBeenCalledWith({editable: true});
    setRulesConfigHandler(null);
  });

  it('edits a selected Viewport’s camera as scene data, not code', () => {
    const scene = doc();
    scene.actors[0] = {...scene.actors[0], type: 'actors/viewport'};
    const schemas: Record<string, ActorSchema> = {
      'actors/viewport': [
        {trait: 'showsScene', traitName: 'Shows a Scene', props: []},
      ],
    };
    const {canvas, written, ...view} = mount(scene, {
      schemas,
      cameraChoices: [],
      onEditScript: vi.fn(),
    });
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    // In the Viewport's own inspector: its one camera.
    fireEvent.click(view.getByRole('button', {name: /^Camera/}));
    expect(view.getByTestId('camera-inspector')).toBeInTheDocument();
    // The row pressed is gone, so focus goes to what took its place.
    expect(document.activeElement).toHaveTextContent(/^Camera$/);
    // How much it takes in, kept on the placement; a zoom that is no zoom at
    // all is not taken.
    const zoom = view.getByLabelText('Zoom');
    fireEvent.change(zoom, {target: {value: '0.5'}});
    fireEvent.blur(zoom);
    expect(written().actors[0].camera?.zoom).toBe(0.5);
    fireEvent.change(zoom, {target: {value: '0'}});
    fireEvent.blur(zoom);
    expect(written().actors[0].camera?.zoom).toBe(0.5);
    expect(zoom).toHaveValue(0.5);
    // Which way up, kept the same way; nothing typed is not taken.
    const rotation = view.container.querySelector(
      'input[name="camera-rotation"]',
    ) as HTMLInputElement;
    fireEvent.change(rotation, {target: {value: '90'}});
    fireEvent.blur(rotation);
    expect(written().actors[0].camera?.rotation).toBe(90);
    fireEvent.change(rotation, {target: {value: ''}});
    fireEvent.blur(rotation);
    expect(written().actors[0].camera?.rotation).toBe(90);
    // …and nothing written into its code.
    expect(written().actors[0].blocks).toBeUndefined();
    // Closed, the Viewport's inspector again.
    fireEvent.click(view.getByRole('button', {name: 'Close'}));
    expect(view.queryByTestId('camera-inspector')).toBeNull();
    expect(view.getByTestId('camera-row')).toBeInTheDocument();
    expect(document.activeElement).toBe(
      view.getByRole('button', {name: /^Camera/}),
    );
  });

  it('gives a placement that is not a Viewport no camera section', () => {
    const {canvas, ...view} = mount(doc(), {
      cameraChoices: [],
      onEditScript: vi.fn(),
    });
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(view.getByRole('textbox', {name: 'ID'})).toBeInTheDocument();
    expect(view.queryByTestId('camera-list')).toBeNull();
  });

  it('never offers that on a world’s main scene, which has nothing under it', () => {
    // A main scene lives inside the screen, so `start scene` cannot name it
    // and nothing can ever be loaded over it — the flag could only ever be a
    // field nothing reads. It is absent by being in the SCENE inspector: a main
    // scene shows the world's instead.
    const main = mount(doc(), {
      world: {
        header: {name: 'W', properties: []},
        onRename: vi.fn(),
        onSetDefault: vi.fn(),
      },
    });
    expect(main.getByTestId('world-inspector')).toBeInTheDocument();
    expect(main.queryByLabelText('Covers what is under it')).toBeNull();
  });

  it('offers the theme on a scene’s own page', () => {
    const options = [['Neon', 'styles/neon'] as const];
    const {written, ...view} = mount(doc(), {themeOptions: options});
    const theme = () =>
      view.container.querySelector(
        'select[name="scene-theme"]',
      ) as HTMLSelectElement;
    expect([...theme().options].map(option => option.text)).toEqual([
      '(the world’s)',
      'Neon',
      '(import…)',
    ]);

    fireEvent.change(theme(), {target: {value: 'styles/neon'}});
    expect(written().theme).toBe('styles/neon');

    // The World's page has none: a scene's theme is the scene's.
    const main = mount(doc(), {
      themeOptions: options,
      world: {header: {name: 'W', properties: []}, onSetDefault: vi.fn()},
    });
    expect(
      main.container.querySelector('select[name="scene-theme"]'),
    ).toBeNull();
  });

  it('gives way to a placement, and to the world on a main scene', () => {
    const scene = doc();
    const {canvas, ...view} = mount(scene);
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    expect(view.queryByTestId('scene-inspector')).toBeNull();

    const main = mount(doc(), {
      world: {
        header: {name: 'W', properties: []},
        onRename: vi.fn(),
        onSetDefault: vi.fn(),
      },
    });
    expect(main.queryByTestId('scene-inspector')).toBeNull();
  });
});

describe('editing one layer', () => {
  // SIMPLE_INTERFACE.md, "Scene Layers": only the selected layer's placements
  // can be clicked, unless the other layers are shown.
  const fronted = (): SceneDoc => {
    const scene = doc();
    return {
      ...scene,
      actors: scene.actors.map(actor =>
        actor.id === 'b' ? {...actor, layer: 'front'} : actor,
      ),
    };
  };
  const press = (canvas: Element, scene: SceneDoc, at: Vec) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, at));
    pointer(canvas, 'pointerup', screenPoint(scene, at));
  };

  it('clicks only the selected layer, until the other layers are shown', () => {
    const scene = fronted();
    const view = mount(scene, {worldLayers: [{id: 'main'}, {id: 'front'}]});
    press(view.canvas, scene, {x: 144, y: 48});
    expect(view.selectedId()).toBeNull();
    press(view.canvas, scene, {x: 48, y: 48});
    expect(view.selectedId()).toBe('a');
    press(view.canvas, scene, {x: 300, y: 300});

    // Main is behind Front: selecting Front leaves Main's out of reach.
    fireEvent.click(view.getByRole('button', {name: 'Layers'}));
    fireEvent.click(view.getByRole('button', {name: 'front'}));
    press(view.canvas, scene, {x: 48, y: 48});
    expect(view.selectedId()).toBeNull();
    press(view.canvas, scene, {x: 144, y: 48});
    expect(view.selectedId()).toBe('b');
    press(view.canvas, scene, {x: 300, y: 300});

    // Dimmed, then hidden, then shown: only the last lets Main's be clicked.
    const view3 = () => view.getByRole('button', {name: /^Other layers: /});
    expect(view3()).toHaveAccessibleName('Other layers: dimmed');
    fireEvent.click(view3());
    expect(view3()).toHaveAccessibleName('Other layers: hidden');
    expect(view.getByTestId('stage-announcer')).toHaveTextContent(
      'Other layers hidden',
    );
    press(view.canvas, scene, {x: 48, y: 48});
    expect(view.selectedId()).toBeNull();
    fireEvent.click(view3());
    expect(view3()).toHaveAccessibleName('Other layers: shown');
    press(view.canvas, scene, {x: 48, y: 48});
    expect(view.selectedId()).toBe('a');
    press(view.canvas, scene, {x: 300, y: 300});
    fireEvent.click(view3());
    expect(view3()).toHaveAccessibleName('Other layers: dimmed');
    press(view.canvas, scene, {x: 48, y: 48});
    expect(view.selectedId()).toBeNull();
  });

  it('offers the layer view only with more than one layer', () => {
    const view = mount(doc());
    expect(view.queryByRole('button', {name: /^Other layers: /})).toBeNull();
  });

  it('says a kind in hand is on another layer under the cursor', () => {
    const scene = fronted(); // `b`, a coin at cell (4, 1), is on Front
    const {canvas} = mount(scene, {
      placing: 'actors/coin',
      worldLayers: [{id: 'main'}, {id: 'front', name: 'Front'}],
    });
    fireEvent.keyDown(canvas, {key: 'ArrowUp'}); // (5, 5)
    for (let at = 0; at < 4; at++) {
      fireEvent.keyDown(canvas, {key: 'ArrowUp'});
    }
    expect(screen.getByTestId('stage-announcer').textContent).toMatch(
      /^column 6, row 2$/,
    );
    fireEvent.keyDown(canvas, {key: 'ArrowLeft'});
    expect(screen.getByTestId('stage-announcer').textContent).toMatch(
      /^column 5, row 2, a .* is here on Front$/,
    );
  });

  it('offers no layers on a Screen', () => {
    const scene = fronted();
    const view = mount(scene, {canDock: true});
    expect(view.queryByRole('button', {name: 'Layers'})).toBeNull();
  });
});

describe('what a gated lab withholds', () => {
  const layered = (): SceneDoc => doc();
  const WORLD_LAYERS = [{id: 'sky'}, {id: 'main'}];
  const select = (canvas: HTMLCanvasElement, scene: SceneDoc) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
  };

  it('offers no way into a script without `onEditScript`, nor the marks’ toggle', () => {
    const scene = doc();
    const {canvas, ...view} = mount(scene);
    select(canvas, scene);
    expect(view.queryByRole('button', {name: 'Code'})).toBeNull();
    expect(view.queryByRole('button', {name: 'Code marks'})).toBeNull();
  });

  /** Focusable, inert, and described by a note that is really there. */
  const expectWithheld = (
    view: {container: HTMLElement},
    button: HTMLElement,
  ) => {
    expect(button).toHaveAttribute('aria-disabled', 'true');
    // NOT `disabled`: that would take it out of the tab order, and a
    // keyboard would have no way to reach it and hear why.
    expect(button).not.toBeDisabled();
    const described = button.getAttribute('aria-describedby')!;
    expect(view.container.querySelector(`#${described}`)).toHaveTextContent(
      'Not unlocked yet',
    );
  };

  it('draws a withheld Script where it was, focusable and saying why', () => {
    // A learner looking round can tell what is not theirs yet from what does
    // not exist (specs/KINDS_FROM_THE_SCENE_PLAN.md).
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas, ...view} = mount(scene, {
      onEditScript,
      sceneScriptLabel: 'Scene code',
      withheld: new Set(['scene-scripts'] as const),
    });
    select(canvas, scene);
    const script = view.getByRole('button', {name: 'Code'});
    const sceneScript = view.getByRole('button', {name: 'Scene code'});
    expectWithheld(view, script);
    expectWithheld(view, sceneScript);
    // Two ways in, two notes: an id names one element.
    expect(script.getAttribute('aria-describedby')).not.toBe(
      sceneScript.getAttribute('aria-describedby'),
    );
    // A press explains rather than acts.
    for (const button of [script, sceneScript]) {
      fireEvent.click(button);
      expect(view.getByRole('dialog', {name: 'Locked'})).toHaveTextContent(
        'Not unlocked yet',
      );
      fireEvent.keyDown(view.getByRole('dialog'), {key: 'Escape'});
    }
    expect(onEditScript).not.toHaveBeenCalled();
    // The marks are drawn either way, so their toggle still works.
    expect(view.getByRole('button', {name: 'Code marks'})).toBeInTheDocument();
  });

  it('offers a placement no Layer in App Builder', () => {
    const scene = layered();
    const {canvas, ...view} = mount(scene, {
      appBuilder: true,
      worldLayers: WORLD_LAYERS,
    });
    select(canvas, scene);
    expect(
      view.container.querySelector('select[name="actor-layer"]'),
    ).toBeNull();
  });

  it('shows the layer strip and a placement’s Layer unless withheld', () => {
    const scene = layered();
    const {canvas, ...view} = mount(scene, {worldLayers: WORLD_LAYERS});
    // Behind its toolbar button until asked for; the placement's own Layer
    // field needs no strip open.
    expect(view.queryByTestId('layer-panel')).toBeNull();
    fireEvent.click(view.getByRole('button', {name: 'Layers'}));
    expect(view.getByTestId('layer-panel')).toBeInTheDocument();
    select(canvas, scene);
    expect(
      view.container.querySelector('select[name="actor-layer"]'),
    ).not.toBeNull();
  });

  it('offers where a placement holds on, and writes the choice', () => {
    // On a screen, which may be another size than it was arranged at
    // (specs/ANCHORS_PLAN.md). Holding on to nothing is said by saying
    // nothing, so the field goes rather than being written empty.
    const scene = layered();
    const {canvas, onDocChange, ...view} = mount(scene, {canDock: true});
    select(canvas, scene);
    const anchor = () =>
      view.container.querySelector(
        'select[name="actor-anchor"]',
      ) as HTMLSelectElement;

    expect([...anchor().options].map(option => option.value)).toContain(
      'bottom right',
    );

    fireEvent.change(anchor(), {target: {value: 'bottom right'}});
    const written = onDocChange.mock.calls.at(-1)?.[0] as SceneDoc;
    expect(written.actors[0].anchor).toBe('bottom right');

    fireEvent.change(anchor(), {target: {value: ''}});
    const cleared = onDocChange.mock.calls.at(-1)?.[0] as SceneDoc;
    expect('anchor' in cleared.actors[0]).toBe(false);
  });

  it('offers no anchor on a child, which its parent carries', () => {
    const scene = layered();
    const [parent, child] = scene.actors;
    const view = mount(
      {
        ...scene,
        actors: [
          parent,
          {
            ...child,
            properties: {
              ...child.properties,
              positional: {
                ...child.properties?.positional,
                parent: parent.id,
              },
            },
          },
        ],
      },
      {canDock: true},
    );
    act(() => {
      void reveal({kind: 'placement', named: child.id});
    });
    expect(view.container.querySelector('input[name="actor-id"]')).toHaveValue(
      child.id,
    );
    expect(
      view.container.querySelector('select[name="actor-anchor"]'),
    ).toBeNull();
  });

  it('offers no anchor on a level, where a corner of the window is no place', () => {
    const scene = layered();
    const {canvas, ...view} = mount(scene);
    select(canvas, scene);
    expect(
      view.container.querySelector('select[name="actor-anchor"]'),
    ).toBeNull();
  });

  it('keeps the strip’s place when layers are withheld, and leaves the scene as it is', () => {
    const scene = layered();
    const {canvas, onDocChange, ...view} = mount(scene, {
      withheld: new Set(['scene-layers'] as const),
      worldLayers: WORLD_LAYERS,
    });
    fireEvent.click(view.getByRole('button', {name: 'Layers'}));
    expect(view.queryByTestId('layer-panel')).toBeNull();
    expect(view.getByTestId('layer-panel-locked')).toHaveTextContent(
      'LayersNot unlocked yet',
    );
    select(canvas, scene);
    expect(
      view.container.querySelector('select[name="actor-layer"]'),
    ).toBeNull();
    expect(onDocChange).not.toHaveBeenCalled();
  });
});

describe('from a placement to its kind', () => {
  const kinds = {'actors/coin': {name: 'Coin'}};
  const select = (canvas: HTMLCanvasElement, scene: SceneDoc) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
  };

  it('offers Enhance and Open, named for the kind, and says which kind', () => {
    const scene = doc();
    const onEnhanceKind = vi.fn();
    const onOpenKind = vi.fn();
    const {canvas, ...view} = mount(scene, {kinds, onEnhanceKind, onOpenKind});
    select(canvas, scene);

    fireEvent.click(view.getByRole('button', {name: 'Enhance Coin…'}));
    expect(onEnhanceKind).toHaveBeenCalledWith(scene.actors[0].type);
    fireEvent.click(view.getByRole('button', {name: 'Open Coin'}));
    expect(onOpenKind).toHaveBeenCalledWith(scene.actors[0].type);
  });

  it('offers neither for a kind with no file of its own', () => {
    const scene = doc();
    const {canvas, ...view} = mount(scene, {
      kinds: {},
      onEnhanceKind: vi.fn(),
      onOpenKind: vi.fn(),
    });
    select(canvas, scene);
    expect(view.queryByRole('button', {name: /Enhance/})).toBeNull();
    expect(view.queryByRole('button', {name: /^Open/})).toBeNull();
  });

  it('keeps each where it was when withheld, inert, with a note of its own', () => {
    const scene = doc();
    const onEnhanceKind = vi.fn();
    const onOpenKind = vi.fn();
    const {canvas, ...view} = mount(scene, {
      kinds,
      onEnhanceKind,
      onOpenKind,
      withheld: new Set(['scene-enhance', 'scene-open-kind'] as const),
    });
    select(canvas, scene);
    const enhance = view.getByRole('button', {name: 'Enhance Coin…'});
    const openKind = view.getByRole('button', {name: 'Open Coin'});
    for (const button of [enhance, openKind]) {
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).not.toBeDisabled();
      fireEvent.click(button);
      fireEvent.keyDown(view.getByRole('dialog'), {key: 'Escape'});
    }
    expect(onEnhanceKind).not.toHaveBeenCalled();
    expect(onOpenKind).not.toHaveBeenCalled();
    // Each button names its OWN note, so two lessons cannot be confused.
    const notes = [enhance, openKind].map(
      button => button.getAttribute('aria-describedby')!,
    );
    expect(new Set(notes).size).toBe(2);
    for (const id of notes) {
      expect(view.container.querySelector(`#${id}`)).not.toBeNull();
    }
  });

  it('really disables Enhance on a read-only scene, which is not a lesson’s doing', () => {
    const scene = doc();
    const {canvas, ...view} = mount(scene, {
      kinds,
      onEnhanceKind: vi.fn(),
      onOpenKind: vi.fn(),
      isReadOnly: true,
    });
    // Read-only refuses the click that selects, so say which is selected.
    select(canvas, scene);
    expect(view.queryByRole('button', {name: 'Enhance Coin…'})).toBeNull();
  });
});

describe('Show me, on the stage', () => {
  const kinds = {'actors/coin': {name: 'Coin'}};
  const handlers = {kinds, onEnhanceKind: vi.fn(), onOpenKind: vi.fn()};

  it('selects a placement of the kind it names, so its properties exist', () => {
    const {selectedId, ...view} = mount(doc(), handlers);
    expect(selectedId()).toBeNull();
    let answer: unknown;
    act(() => {
      answer = reveal({kind: 'placement', named: 'Coin'});
    });
    expect(answer).toBe(true);
    expect(selectedId()).toBe('a');
    // …and what it selected for is there, marked as the place it is.
    expect(view.getByRole('button', {name: 'Enhance Coin…'})).toHaveAttribute(
      'data-callout',
      'scene.enhance',
    );
    expect(view.getByRole('button', {name: 'Open Coin'})).toHaveAttribute(
      'data-callout',
      'scene.openKind',
    );
  });

  it('keeps a selection that already answers to the name', () => {
    const {canvas, selectedId} = mount(doc(), handlers);
    // The second Coin, by the keyboard: right, then right again.
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    const chosen = selectedId();
    act(() => {
      reveal({kind: 'placement', named: 'Coin'});
    });
    expect(selectedId()).toBe(chosen);
  });

  it('opens the layer strip for a lesson that points at it', () => {
    // `scene.layers` in a lesson: the strip starts hidden behind its button,
    // and "show me" opens it rather than ringing nothing.
    const view = mount(doc());
    expect(view.queryByTestId('layer-panel')).toBeNull();
    let answer: unknown;
    act(() => {
      answer = reveal({kind: 'scenePanel', panel: 'layers'});
    });
    expect(answer).toBe(true);
    expect(view.getByTestId('layer-panel')).toHaveAttribute(
      'data-callout',
      'scene.layers',
    );
    expect(view.getByRole('button', {name: 'Layers'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('says no when the scene has nothing by that name', () => {
    mount(doc(), handlers);
    let answer: unknown;
    act(() => {
      answer = reveal({kind: 'placement', named: 'Dragon'});
    });
    expect(answer).toBe(false);
  });

  it('stops answering when it is gone', () => {
    const view = mount(doc(), handlers);
    view.unmount();
    expect(reveal({kind: 'placement'})).toBeUndefined();
  });
});

describe('a Viewport on the scene', () => {
  /** A 100 by 80 window at (160,160) showing `scenes/level1`, and its schema. */
  const withViewport = (): {
    scene: SceneDoc;
    schemas: Record<string, ActorSchema>;
  } => {
    const scene = doc();
    scene.actors = [
      {
        type: 'actors/viewport',
        id: 'Game',
        properties: {
          positional: {
            position: {x: 160, y: 160},
            intrinsicSize: {x: 100, y: 80},
          },
          showsScene: {scene: 'scenes/level1'},
        },
      },
      ...scene.actors,
    ];
    const schemas: Record<string, ActorSchema> = {
      'actors/viewport': [
        {
          trait: 'showsScene',
          traitName: 'Shows a Scene',
          props: [
            {
              ownerId: 'showsScene',
              propId: 'scene',
              name: 'scene',
              type: 'string',
              default: '',
            },
          ],
        },
      ],
    };
    return {scene, schemas};
  };
  const level = (): SceneDoc => ({
    type: 'scene',
    size: {width: 20, height: 10},
    tile: {width: 32, height: 32},
    actors: [
      {
        type: 'actors/coin',
        id: 'inside',
        properties: {positional: {position: {x: 30, y: 20}}},
      },
    ],
  });

  it('draws what it holds inside its box, dimmed and clipped', () => {
    const {scene, schemas} = withViewport();
    mount(scene, {
      schemas,
      heldScenes: {Game: level()},
      sizes: {'actors/viewport': {width: 100, height: 80}},
    });

    const frame = lastFrame();
    // A clip the size of the box, then the held coin drawn at less than full
    // alpha. The recording context keeps no globalAlpha, so the clip and the
    // draw inside it are what say the level was drawn there.
    const clip = frame.findIndex(call => call.method === 'clip');
    expect(clip).toBeGreaterThan(0);
    const rect = frame
      .slice(0, clip)
      .reverse()
      .find(call => call.method === 'rect');
    expect(rect?.args).toEqual([-50, -40, 100, 80]);
    // …and something is drawn after the clip and before it is restored.
    const restore = frame.findIndex(
      (call, index) => index > clip && call.method === 'restore',
    );
    expect(
      frame
        .slice(clip, restore)
        .some(
          call => call.method === 'fillRect' || call.method === 'drawImage',
        ),
    ).toBe(true);
  });
});

describe('the World’s layers on a scene', () => {
  // The layers are the World's; the scene says what is on each and what each
  // looks like here (specs/WORLD_LAYERS_PLAN.md).
  const LAYERS = [{id: 'layer1', name: 'Sky'}, {id: 'main'}];

  /** Mounted with the strip open, as a learner who wants it would have it. */
  const mountOpen = (
    scene: SceneDoc,
    more: Partial<Parameters<typeof SceneStage>[0]> = {},
  ) => {
    const onWorldLayers = vi.fn();
    const onRemoveLayer = vi.fn();
    const onShowProperties = vi.fn();
    const mounted = mount(scene, {
      worldLayers: LAYERS,
      onWorldLayers,
      onRemoveLayer,
      onShowProperties,
      ...more,
    });
    fireEvent.click(mounted.getByRole('button', {name: 'Layers'}));
    return {...mounted, onWorldLayers, onRemoveLayer, onShowProperties};
  };

  /** `a` on the default, `b` on the Sky behind it. */
  const layered = (): SceneDoc => {
    const scene = doc();
    scene.actors[1].layer = 'layer1';
    return scene;
  };

  it('lists them front first, and adds one in front of the World’s', () => {
    const view = mountOpen(layered());
    const rows = () =>
      [
        ...view
          .getByRole('list', {name: 'Layers, front first'})
          .querySelectorAll('button'),
      ].map(button => button.textContent);
    expect(rows()).toEqual(['Main', 'Sky']);

    fireEvent.click(view.getByRole('button', {name: 'Add layer'}));

    expect(
      view.onWorldLayers.mock.calls[0][0].map(
        (layer: {id: string}) => layer.id,
      ),
    ).toEqual(['layer1', 'main', 'layer2']);
  });

  it('opens a layer’s page from the strip’s Properties button', () => {
    const view = mountOpen(layered());
    fireEvent.click(view.getByRole('button', {name: 'Sky'}));
    fireEvent.click(view.getByRole('button', {name: 'Layer properties'}));
    expect(view.onShowProperties).toHaveBeenCalledWith('layer:layer1');
    // …Main's too, beside another layer, for effects on it alone.
    fireEvent.click(view.getByRole('button', {name: 'Main'}));
    fireEvent.click(view.getByRole('button', {name: 'Layer properties'}));
    expect(view.onShowProperties).toHaveBeenLastCalledWith('layer:main');
  });

  it('opens the Scene page for Main when Main is the only layer', () => {
    const view = mountOpen(doc(), {worldLayers: [{id: 'main'}]});
    fireEvent.click(view.getByRole('button', {name: 'Layer properties'}));
    expect(view.onShowProperties).toHaveBeenCalledWith('scene');
  });

  it('shows a layer’s page, writing the background to the scene and the rest to the World', () => {
    const {written, onWorldLayers, ...view} = mountOpen(layered(), {
      page: 'layer:layer1',
      backgroundChoices: ['sky.png', 'hills.png'],
    });
    expect(view.getByTestId('layer-inspector')).toBeInTheDocument();

    const background = view.container.querySelector(
      'select[name="layer-background"]',
    ) as HTMLSelectElement;
    fireEvent.change(background, {target: {value: 'sky.png'}});
    expect(written().layers).toEqual([
      {id: 'layer1', background: {sprite: 'sky.png'}},
    ]);

    const depth = view.container.querySelector(
      'input[name="layer-depth"]',
    ) as HTMLInputElement;
    fireEvent.change(depth, {target: {value: '3'}});
    fireEvent.blur(depth);
    expect(onWorldLayers).toHaveBeenLastCalledWith([
      {id: 'layer1', name: 'Sky', depth: 3},
      {id: 'main'},
    ]);
    // Zero cannot be drawn, so the layer keeps the depth it had.
    fireEvent.change(depth, {target: {value: '0'}});
    fireEvent.blur(depth);
    expect(depth.value).toBe('1');

    fireEvent.click(
      view.container.querySelector('input[name="layer-order"]') as HTMLElement,
    );
    expect(onWorldLayers).toHaveBeenLastCalledWith([
      {id: 'layer1', name: 'Sky', order: 'view'},
      {id: 'main'},
    ]);
  });

  it('asks for the selected one to go, and never the default', () => {
    const view = mountOpen(layered());
    expect(view.getByRole('button', {name: 'Remove layer'})).toBeDisabled();

    fireEvent.click(view.getByRole('button', {name: 'Sky'}));
    fireEvent.click(view.getByRole('button', {name: 'Remove layer'}));

    expect(view.onRemoveLayer).toHaveBeenCalledWith('layer1');
  });

  it('moves the selected one forward in the World', () => {
    const view = mountOpen(layered());
    fireEvent.click(view.getByRole('button', {name: 'Sky'}));
    fireEvent.click(view.getByRole('button', {name: 'Move layer forward'}));
    expect(view.onWorldLayers).toHaveBeenCalledWith([
      {id: 'main'},
      {id: 'layer1', name: 'Sky'},
    ]);
  });

  it('cannot change the World where nothing can write it', () => {
    const view = mountOpen(layered(), {onWorldLayers: undefined});
    expect(view.getByRole('button', {name: 'Add layer'})).toBeDisabled();
  });

  it('places a new actor on the selected layer', () => {
    const scene = layered();
    const {canvas, written, ...view} = mountOpen(scene, {
      placing: 'actors/coin',
    });
    fireEvent.click(view.getByRole('button', {name: 'Sky'}));

    const at = screenPoint(scene, {x: 6 * 32 + 5, y: 7 * 32 + 20});
    fireEvent.click(canvas, {clientX: at.x, clientY: at.y});

    expect(written().actors.at(-1)!.layer).toBe('layer1');
  });

  it('moves a placement to another layer from its inspector', () => {
    const scene = layered();
    const {canvas, written, ...view} = mountOpen(scene);
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));

    const select = view.container.querySelector(
      'select[name="actor-layer"]',
    ) as HTMLSelectElement;
    expect(select.value).toBe('main');
    fireEvent.change(select, {target: {value: 'layer1'}});

    expect(written().actors.find(actor => actor.id === 'a')!.layer).toBe(
      'layer1',
    );
  });

  it('offers no layer for a placement in a World with only the default', () => {
    const scene = doc();
    const {canvas, ...view} = mountOpen(scene, {worldLayers: [{id: 'main'}]});
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
    expect(
      view.container.querySelector('select[name="actor-layer"]'),
    ).toBeNull();
  });

  it('draws the scene’s background for a layer before what is on it, back to front', () => {
    const scene = layered();
    scene.layers = [{id: 'layer1', background: {sprite: 'sky.png'}}];
    const sky = {width: 64, height: 64} as HTMLImageElement;
    mount(scene, {worldLayers: LAYERS, backgroundImages: {'sky.png': sky}});

    const frame = lastFrame();
    const backdrop = frame.findIndex(
      call => call.method === 'drawImage' && call.args[0] === sky,
    );
    expect(backdrop).toBeGreaterThan(-1);
    // Stretched over the scene's rectangle, which is 320 square here.
    expect(frame[backdrop].args.slice(1)).toEqual([0, 0, 320, 320]);
    // `b` is on the Sky and `a` on the default in front of it: two
    // placeholders — the stage's green stand-in for a kind with no picture —
    // both after the backdrop.
    const sprites = frame
      .map((call, index) => ({call, index}))
      .filter(
        ({call}) => call.method === 'fillRect' && call.fillStyle === '#33cc66',
      );
    expect(sprites).toHaveLength(2);
    expect(sprites.every(({index}) => index > backdrop)).toBe(true);
    // The Sky is behind the layer edited, so it is darkened: drawn apart
    // and put on the stage in one draw, not through a filter per sprite.
    const darkened = frame.findIndex(
      call =>
        call.method === 'drawImage' &&
        call.args[0] instanceof HTMLCanvasElement,
    );
    expect(darkened).toBeGreaterThan(sprites[0].index);
    expect(darkened).toBeLessThan(sprites[1].index);
  });
});

describe('a placement’s angle', () => {
  /** A kind with a heading, as the sandbox would introspect one. */
  const HEADED_SCHEMA = {
    'actors/coin': [
      {
        name: 'Faces',
        props: [
          {
            ownerId: 'faces',
            propId: 'heading',
            name: 'heading',
            type: 'angle',
            default: 90,
          },
        ],
      },
    ],
  } as never;

  it('shows a vector as the dial too, and a point as two fields', () => {
    // A Viewport's scroll is a direction and a distance; a position is a
    // place, typed rather than pointed.
    const schemas = {
      'actors/coin': [
        {
          name: 'Viewport',
          props: [
            {
              ownerId: 'viewport',
              propId: 'scroll',
              name: 'scroll',
              type: 'vector',
              default: {x: 0, y: 0},
            },
            {
              ownerId: 'positional',
              propId: 'position',
              name: 'position',
              type: 'point',
              default: {x: 0, y: 0},
            },
          ],
        },
      ],
    } as never;
    const {canvas, written} = mount(doc(), {schemas});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'}); // select a
    expect(
      document.querySelector('input[name="prop-positional.position.x"]'),
    ).not.toBeNull();
    const dial = document.querySelector(
      'button[name="prop-viewport.scroll"]',
    ) as HTMLButtonElement;
    expect(dial).toHaveAttribute('aria-label', 'Scroll: x 0, y 0');

    fireEvent.click(dial);
    fireEvent.change(screen.getByLabelText('y'), {target: {value: '40'}});
    expect(
      written().actors.find(one => one.id === 'a')?.properties?.viewport,
    ).toEqual({scroll: {x: 0, y: 40}});
    expect(dial).toHaveAttribute('aria-label', 'Scroll: x 0, y 40');
  });

  it('is the block’s dial, and a turn of it is stored as a number', () => {
    // An angle came through the sandbox's schema as its own type and fell
    // to the plain text field, which stored what was typed as a string.
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: HEADED_SCHEMA});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'}); // select a
    const dial = document.querySelector(
      'button[name="prop-faces.heading"]',
    ) as HTMLButtonElement;
    expect(dial).toHaveAttribute('aria-label', 'Heading: 90 degrees');

    fireEvent.click(dial);
    const box = screen.getByRole('textbox', {
      name: 'angle in degrees',
    }) as HTMLInputElement;
    fireEvent.change(box, {target: {value: '180'}});
    expect(
      written().actors.find(one => one.id === 'a')?.properties?.faces,
    ).toEqual({heading: 180});
  });
});

// Resizing and turning, from the keyboard.
//
// THE KEYBOARD IS NOT A SHORTCUT FOR THE HANDLES, it is the other half of the
// same feature: the stage is a canvas, a canvas has no accessibility tree, and
// a drawn handle is reachable by a pointer and by nothing else. So these are
// the tests that say the feature is usable at all by somebody who cannot use
// one (specs/BOXES_PLAN.md).
describe('resizing and turning with the keyboard', () => {
  /** A kind with a box, as the sandbox would introspect one. */
  const BOXED_SCHEMA = {
    'actors/coin': [
      {
        name: 'Has a Box',
        props: [
          {
            ownerId: 'hasABox',
            propId: 'width',
            name: 'width',
            type: 'number',
            default: 64,
          },
          {
            ownerId: 'hasABox',
            propId: 'height',
            name: 'height',
            type: 'number',
            default: 32,
          },
        ],
      },
    ],
  } as never;

  const boxOf = (written: SceneDoc, id: string) =>
    written.actors.find(one => one.id === id)?.properties?.hasABox;

  it('grows the selection with Alt and an arrow', () => {
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: BOXED_SCHEMA});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'}); // select a

    fireEvent.keyDown(canvas, {key: 'ArrowRight', altKey: true});
    // Its kind's default, plus one step — a placement that has never been
    // resized still reports the size it was built at.
    expect(boxOf(written(), 'a')).toEqual({width: 72, height: 32});
  });

  it('shrinks the other way, and stops before it vanishes', () => {
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: BOXED_SCHEMA});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});

    for (let press = 0; press < 20; press += 1) {
      fireEvent.keyDown(canvas, {key: 'ArrowLeft', altKey: true});
    }
    // Small enough to grab again is the only floor a box needs.
    expect(boxOf(written(), 'a')?.width).toBe(8);
  });

  it('leaves a kind with no box alone', () => {
    // Alt and an arrow on a Coin must not invent a width for it.
    const scene = doc();
    const {canvas, onDocChange} = mount(scene);
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});

    fireEvent.keyDown(canvas, {key: 'ArrowRight', altKey: true});
    expect(onDocChange).not.toHaveBeenCalled();
  });

  it('turns the selection with the brackets, wrapping round', () => {
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: BOXED_SCHEMA});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});

    fireEvent.keyDown(canvas, {key: ']'});
    expect(
      written().actors.find(one => one.id === 'a')?.properties?.positional
        ?.rotation,
    ).toBe(15);

    fireEvent.keyDown(canvas, {key: '['});
    fireEvent.keyDown(canvas, {key: '['});
    expect(
      written().actors.find(one => one.id === 'a')?.properties?.positional
        ?.rotation,
    ).toBe(345);
  });

  it('says what it did, because nothing on a canvas can be read', () => {
    const scene = doc();
    const {canvas, getByTestId} = mount(scene, {schemas: BOXED_SCHEMA});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});

    fireEvent.keyDown(canvas, {key: 'ArrowDown', altKey: true});
    expect(getByTestId('stage-announcer')).toHaveTextContent('a is 64 by 40');

    fireEvent.keyDown(canvas, {key: ']'});
    expect(getByTestId('stage-announcer')).toHaveTextContent(
      'a turned to 15 degrees',
    );
  });

  it('tells a reader what the keys do', () => {
    const {canvas} = mount(doc());
    expect(canvas).toHaveAttribute('role', 'application');
    expect(canvas.getAttribute('aria-label')).toMatch(
      /Alt and an arrow resizes it/,
    );
  });
});

// …and the same two things with a pointer.
//
// The grips are painted on the canvas, so there is nothing to query: a test
// presses at the point `handlePoint` says the grip is at, which is the same
// answer the stage draws it at and hit-tests it with. One source for where a
// grip IS, rather than two that can drift (specs/BOXES_PLAN.md).
describe('resizing and turning with a pointer', () => {
  const BOXED = {
    'actors/coin': [
      {
        name: 'Has a Box',
        props: [
          {
            ownerId: 'hasABox',
            propId: 'width',
            name: 'width',
            type: 'number',
            default: 64,
          },
          {
            ownerId: 'hasABox',
            propId: 'height',
            name: 'height',
            type: 'number',
            default: 32,
          },
        ],
      },
    ],
  } as never;

  /** The selection's box, as the stage computes it: centred on the actor. */
  const boxAt = (pos: Vec) => ({
    center: pos,
    width: 64,
    height: 32,
    rotation: 0,
  });

  const select = (canvas: Element, scene: SceneDoc, pos: Vec) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, pos));
    pointer(canvas, 'pointerup', screenPoint(scene, pos));
  };

  /** Grab the bottom-right grip, drag it by (dx, dy), let go. */
  const dragGrip = (
    canvas: Element,
    scene: SceneDoc,
    dx: number,
    dy: number,
    init: MouseEventInit = {},
  ) => {
    const grip = handlePoint(boxAt({x: 48, y: 48}), 'bottom-right');
    const to = screenPoint(scene, {x: grip.x + dx, y: grip.y + dy});
    pointer(canvas, 'pointerdown', screenPoint(scene, grip));
    pointer(canvas, 'pointermove', to, init);
    pointer(canvas, 'pointerup', to, init);
  };

  it('grows from the corner that was grabbed, onto the grid', () => {
    // The box is 64 by 32 about (48, 48), so the grabbed corner is at
    // (80, 64) and the drag takes it to (100, 74) — which snaps to the
    // crossing at (96, 64). Sixteen wider, no taller.
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: BOXED});
    select(canvas, scene, {x: 48, y: 48});
    dragGrip(canvas, scene, 20, 10);

    const after = written().actors.find(one => one.id === 'a');
    expect(after?.properties?.hasABox).toEqual({width: 80, height: 32});
    // Growing from a corner MOVES the middle: the far corner is what stays.
    expect(after?.properties?.positional?.position).toEqual({x: 56, y: 48});
  });

  it('puts the edge that moved ON a line', () => {
    // Which is the point of snapping the HANDLE rather than the size: the
    // far edge stays where it was, so only a moving edge can be made to line
    // up, and it is (specs/BOXES_PLAN.md).
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: BOXED});
    select(canvas, scene, {x: 48, y: 48});
    dragGrip(canvas, scene, 37, 3);

    const after = written().actors.find(one => one.id === 'a');
    const box = after?.properties?.hasABox as {width: number; height: number};
    const at = after?.properties?.positional?.position as Vec;
    expect(at.x + box.width / 2).toBe(128);
    expect((at.y + box.height / 2) % scene.tile.height).toBe(0);
  });

  it('takes the pointer exactly when Alt says so', () => {
    // The same modifier that frees a drag and a turn frees a resize, and it
    // has to: a grid is a help until the thing being built is not on one.
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: BOXED});
    select(canvas, scene, {x: 48, y: 48});
    dragGrip(canvas, scene, 20, 10, {altKey: true});

    const after = written().actors.find(one => one.id === 'a');
    expect(after?.properties?.hasABox).toEqual({width: 84, height: 42});
    expect(after?.properties?.positional?.position).toEqual({x: 58, y: 53});
  });

  it('writes the scene once, at the end of the drag', () => {
    // Every move writes in memory so the outline follows the pointer; writing
    // the scene back recompiles the game and must happen once.
    const scene = doc();
    const {canvas, onDocChange} = mount(scene, {schemas: BOXED});
    select(canvas, scene, {x: 48, y: 48});
    onDocChange.mockClear();

    const grip = handlePoint(boxAt({x: 48, y: 48}), 'right');
    pointer(canvas, 'pointerdown', screenPoint(scene, grip));
    for (let step = 1; step <= 5; step += 1) {
      pointer(
        canvas,
        'pointermove',
        screenPoint(scene, {
          x: grip.x + step * 4,
          y: grip.y,
        }),
      );
    }
    pointer(
      canvas,
      'pointerup',
      screenPoint(scene, {x: grip.x + 20, y: grip.y}),
    );

    expect(onDocChange).toHaveBeenCalledTimes(1);
  });

  it('turns to where the turn grip is dragged, in steps', () => {
    const scene = doc();
    const {canvas, written} = mount(scene, {schemas: BOXED});
    select(canvas, scene, {x: 48, y: 48});

    const grip = rotationPoint(boxAt({x: 48, y: 48}), 22 / camera(scene).scale);
    pointer(canvas, 'pointerdown', screenPoint(scene, grip));
    // Straight out to the right of the middle is a quarter turn.
    pointer(canvas, 'pointermove', screenPoint(scene, {x: 148, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 148, y: 48}));

    expect(
      written().actors.find(one => one.id === 'a')?.properties?.positional
        ?.rotation,
    ).toBe(90);
  });

  it('leaves a kind with no box draggable as ever', () => {
    // No schema, so no grips: a press where one would be still selects and
    // drags the actor, which is what the stage did before any of this.
    const scene = doc();
    const {canvas, written} = mount(scene);
    select(canvas, scene, {x: 48, y: 48});

    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointermove', screenPoint(scene, {x: 112, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 112, y: 48}));

    const after = written().actors.find(one => one.id === 'a');
    expect(after?.properties?.hasABox).toBeUndefined();
    expect(after?.properties?.positional?.position).toEqual({x: 112, y: 48});
  });
});

// The records a scene holds — what is in it that is not anywhere.
//
// A record has no position, so it cannot be placed, dragged or resized, and
// the canvas is the wrong shape for one. It lives in a list beside the canvas
// instead, with the same inspector and the same delete
// (specs/RECORDS_PLAN.md).
describe('the records panel', () => {
  /** A kind that said `is data`: no positional group in its schema. */
  const RECORD_SCHEMA = {
    'actors/note': [
      {
        trait: 'Note',
        traitName: 'Note',
        props: [
          {
            ownerId: 'Note',
            propId: 'text',
            name: 'text',
            type: 'string',
            default: '',
          },
        ],
      },
    ],
    // …and an ordinary kind beside it, which HAS a place.
    'actors/coin': [
      {
        trait: 'positional',
        traitName: 'Can Be Positioned',
        props: [
          {
            ownerId: 'positional',
            propId: 'position',
            name: 'position',
            type: 'vector',
            default: {x: 0, y: 0},
          },
        ],
      },
    ],
  } as never;

  const withRecord = (): SceneDoc => ({
    ...doc(),
    actors: [
      ...doc().actors,
      // No position at all, which is what makes it a record in a scene.
      {type: 'actors/note', id: 'Note-1'},
    ],
  });

  it('says nothing at all when the project has no record kinds', () => {
    const {queryByTestId} = mount(doc());
    expect(queryByTestId('record-panel')).toBeNull();
  });

  it('lists what the scene holds that is nowhere', () => {
    const {getByTestId, getByRole} = mount(withRecord(), {
      schemas: RECORD_SCHEMA,
    });
    expect(getByTestId('record-panel')).toBeInTheDocument();
    expect(getByRole('button', {name: /Note-1/})).toBeInTheDocument();
  });

  it('leaves the placed actors off the list and the records off the canvas', () => {
    // The two halves of the same fact. The coins are on the canvas and not in
    // the panel; the note is in the panel and cannot be clicked on the scene.
    const scene = withRecord();
    const {canvas, getByTestId, queryByRole, selectedId} = mount(scene, {
      schemas: RECORD_SCHEMA,
    });
    expect(queryByRole('button', {name: /^a/})).toBeNull();
    expect(getByTestId('record-panel')).toBeInTheDocument();

    // A press where a positionless placement would be if it were at the
    // origin selects nothing: the hit test skips one with no position.
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 0, y: 0}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 0, y: 0}));
    expect(selectedId()).toBeNull();
  });

  it('adds one with no position, which is what makes it a record', () => {
    const {getByRole, written} = mount(doc(), {schemas: RECORD_SCHEMA});
    fireEvent.click(getByRole('button', {name: 'Add Note'}));

    const added = written().actors.find(one => one.type === 'actors/note');
    expect(added).toBeTruthy();
    expect(added?.properties?.positional?.position).toBeUndefined();
  });

  it('selects one into the inspector, where it is edited like anything else', () => {
    const {getByRole, selectedId} = mount(withRecord(), {
      schemas: RECORD_SCHEMA,
    });
    fireEvent.click(getByRole('button', {name: /Note-1/}));
    expect(selectedId()).toBe('Note-1');
  });

  it('removes the selected one', () => {
    const {getByRole, written} = mount(withRecord(), {
      schemas: RECORD_SCHEMA,
    });
    fireEvent.click(getByRole('button', {name: /Note-1/}));
    fireEvent.click(getByRole('button', {name: 'Remove record'}));
    expect(written().actors.some(one => one.id === 'Note-1')).toBe(false);
  });
});

// The way into a placement's script from the canvas itself: a button floated
// beside the selection, a double-click, and Enter. All three follow the same
// gate as the inspector's Script button (`scene-scripts`).
describe('a placement’s script, from the canvas', () => {
  /** A double-click at a world point, as the browser would give it. */
  const doubleClick = (canvas: HTMLCanvasElement, scene: SceneDoc, at: Vec) => {
    const {x, y} = screenPoint(scene, at);
    fireEvent.doubleClick(canvas, {clientX: x, clientY: y});
  };
  const select = (canvas: HTMLCanvasElement, scene: SceneDoc) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
  };
  /** The floating button, or null; found by its name inside the stage. */
  const floating = (view: {container: HTMLElement}) =>
    view.container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Open the code of"]',
    );

  it('floats a Script button beside the selection, which opens it', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas, ...view} = mount(scene, {onEditScript});
    expect(floating(view)).toBeNull();
    select(canvas, scene);
    const button = floating(view)!;
    expect(button).toHaveAccessibleName('Open the code of a');
    // Placed by the stage in pixels, beside the selection.
    expect(button.style.left).toMatch(/px$/);
    expect(button.style.top).toMatch(/px$/);
    fireEvent.click(button);
    expect(onEditScript).toHaveBeenCalledWith('a');
  });

  it('opens the script of what is double-clicked, and selects it', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas, selectedId} = mount(scene, {onEditScript});
    doubleClick(canvas, scene, {x: 48, y: 48});
    expect(onEditScript).toHaveBeenCalledWith('a');
    expect(selectedId()).toBe('a');
  });

  it('opens nothing for a double-click on empty scene', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas} = mount(scene, {onEditScript});
    doubleClick(canvas, scene, {x: 300, y: 300});
    expect(onEditScript).not.toHaveBeenCalled();
  });

  it('opens nothing while placing, where a double-click is two placements', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas, ...view} = mount(scene, {
      onEditScript,
      placing: 'actors/coin',
    });
    doubleClick(canvas, scene, {x: 48, y: 48});
    expect(onEditScript).not.toHaveBeenCalled();
    expect(floating(view)).toBeNull();
  });

  it('opens the selection’s script on Enter', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas} = mount(scene, {onEditScript});
    fireEvent.keyDown(canvas, {key: 'ArrowRight'}); // select a
    fireEvent.keyDown(canvas, {key: 'Enter'});
    expect(onEditScript).toHaveBeenCalledWith('a');
  });

  it('offers none of them while scripts are withheld, or with no scripts', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const {canvas, ...view} = mount(scene, {
      onEditScript,
      withheld: new Set(['scene-scripts'] as const),
    });
    select(canvas, scene);
    expect(floating(view)).toBeNull();
    doubleClick(canvas, scene, {x: 48, y: 48});
    fireEvent.keyDown(canvas, {key: 'Enter'});
    expect(onEditScript).not.toHaveBeenCalled();

    const plain = mount(doc());
    select(plain.canvas, scene);
    expect(floating(plain)).toBeNull();
  });
});

// The quick way to a section of one actor's own code: an event its kind can
// hear, picked from the inspector (`blockly/eventChoices`).
describe('adding an event to a placement', () => {
  const EVENTS = [
    {
      type: 'world_on_Mouse_IsClickedEvent',
      label: 'when … is clicked',
      drawer: 'Mouse',
    },
    {
      type: 'world_on_Space_CreatedEvent',
      label: 'when … is created',
      drawer: 'Space',
    },
  ];
  const select = (canvas: HTMLCanvasElement, scene: SceneDoc) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 48, y: 48}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 48, y: 48}));
  };

  it('lists what the kind can hear, adds the section, and opens its code', () => {
    const scene = doc();
    const onEditScript = vi.fn();
    const eventsFor = vi.fn(() => EVENTS);
    const {canvas, written, ...view} = mount(scene, {onEditScript, eventsFor});
    select(canvas, scene);
    fireEvent.click(view.getByRole('button', {name: 'Add an event'}));
    expect(eventsFor).toHaveBeenCalledWith('actors/coin');
    expect(screen.getByText('Mouse')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', {name: 'when … is clicked'}));
    const a = written().actors.find(actor => actor.id === 'a')!;
    expect(a.blocks?.blocks?.blocks?.map(block => block.type)).toEqual([
      'world_on_Mouse_IsClickedEvent',
    ]);
    expect(onEditScript).toHaveBeenCalledWith('a');
  });

  it('is not offered while a placement’s code is withheld', () => {
    const scene = doc();
    const {canvas, ...view} = mount(scene, {
      onEditScript: vi.fn(),
      eventsFor: () => EVENTS,
      withheld: new Set(['scene-scripts'] as const),
    });
    select(canvas, scene);
    expect(view.queryByRole('button', {name: 'Add an event'})).toBeNull();
  });
});

describe('docking on a Screen', () => {
  // specs/DOCKING_PLAN.md, step 4. A 320 by 320 screen with a Viewport docked
  // to all of it and a Panel 40 tall floating over it.
  const screenDoc = (): SceneDoc => ({
    type: 'scene',
    size: {width: 10, height: 10},
    tile: {width: 32, height: 32},
    layout: {dock: 'game'},
    actors: [
      {
        type: 'actors/coin',
        id: 'game',
        properties: {
          positional: {position: {x: 160, y: 160}},
          hasABox: {width: 320, height: 320},
        },
      },
      {
        type: 'actors/coin',
        id: 'hud',
        properties: {
          positional: {position: {x: 160, y: 120}},
          hasABox: {width: 200, height: 40},
        },
      },
    ],
  });
  const drag = (canvas: Element, scene: SceneDoc, from: Vec, to: Vec) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, from));
    pointer(canvas, 'pointermove', screenPoint(scene, to));
    pointer(canvas, 'pointerup', screenPoint(scene, to));
  };

  it('docks a placement let go at the screen’s top edge', () => {
    const scene = screenDoc();
    const {canvas, written, getByTestId} = mount(scene, {canDock: true});
    const said = () => getByTestId('stage-announcer').textContent;
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 160, y: 120}));
    pointer(canvas, 'pointermove', screenPoint(scene, {x: 160, y: 4}));
    expect(said()).toBe('Let go to dock: Along the top of the screen');
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 160, y: 4}));
    expect(said()).toBe('hud docked: Along the top of the screen');

    expect(written().layout).toEqual({
      split: 'down',
      fixed: 'first',
      size: 40,
      first: {dock: 'hud'},
      second: {dock: 'game'},
    });
  });

  it('undocks one dragged away from any zone', () => {
    // Fitted, as the editor hands it over: the bar at the top, 40 tall.
    const scene = fitLayout({
      ...screenDoc(),
      layout: {
        split: 'down',
        fixed: 'first',
        size: 40,
        first: {dock: 'hud'},
        second: {dock: 'game'},
      },
    });
    const {canvas, written, getByTestId} = mount(scene, {canDock: true});
    // From the bar to the middle of the screen, which is no zone.
    drag(canvas, scene, {x: 160, y: 20}, {x: 160, y: 160});
    expect(written().layout).toEqual({dock: 'game'});
    expect(getByTestId('stage-announcer').textContent).toBe(
      'hud undocked, floating where it was let go',
    );
  });

  it('docks nothing in a level, however a placement is dragged', () => {
    const scene = screenDoc();
    const {canvas, written} = mount(scene);
    drag(canvas, scene, {x: 160, y: 120}, {x: 160, y: 4});
    expect(written().layout).toEqual({dock: 'game'});
  });

  describe('a kind dragged in from the palette', () => {
    // DOCKING_PLAN.md, step 9: one placement where it is let go, docked if
    // it is let go in a zone, and selected; never the brush.
    // jsdom has no DragEvent, and a plain Event drops the coordinates: a
    // MouseEvent of the drag's name, with a transfer, is what React reads.
    const dragEvent = (type: 'dragover' | 'drop', point: Vec) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: point.x,
        clientY: point.y,
      });
      Object.defineProperty(event, 'dataTransfer', {
        value: {dropEffect: ''},
      });
      return event;
    };
    const over = (canvas: Element, scene: SceneDoc, at: Vec) => {
      const point = screenPoint(scene, at);
      fireEvent(canvas, dragEvent('dragover', point));
      fireEvent(canvas, dragEvent('drop', point));
    };

    it('places one where it is let go, and selects it', () => {
      const scene = screenDoc();
      const view = mount(scene, {canDock: true, incoming: 'actors/panel'});
      over(view.canvas, scene, {x: 160, y: 200});

      const placed = view.written().actors.at(-1)!;
      expect(placed.type).toBe('actors/panel');
      expect(placed.properties?.positional?.position).toEqual({
        x: 176,
        y: 208,
      });
      expect(view.written().layout).toEqual({dock: 'game'});
      expect(view.selectedId()).toBe(placed.id);
      expect(view.getByTestId('stage-announcer').textContent).toBe(
        'Placed a Panel',
      );
    });

    it('docks it where it is let go in a zone', () => {
      const scene = screenDoc();
      const view = mount(scene, {canDock: true, incoming: 'actors/panel'});
      over(view.canvas, scene, {x: 160, y: 4});

      const id = view.written().actors.at(-1)!.id;
      expect(view.written().layout).toMatchObject({
        split: 'down',
        fixed: 'first',
        first: {dock: id},
        second: {dock: 'game'},
      });
      expect(view.getByTestId('stage-announcer').textContent).toBe(
        'Docked a Panel: Along the top of the screen',
      );
    });

    it('only places, in a level', () => {
      const scene = screenDoc();
      const view = mount(scene, {incoming: 'actors/panel'});
      over(view.canvas, scene, {x: 160, y: 4});
      expect(view.written().layout).toEqual({dock: 'game'});
      expect(view.written().actors).toHaveLength(3);
    });

    it('takes nothing when nothing is coming', () => {
      const scene = screenDoc();
      const view = mount(scene, {canDock: true});
      over(view.canvas, scene, {x: 160, y: 200});
      expect(view.onDocChange).not.toHaveBeenCalled();
    });
  });

  it('docks a placement from the inspector, as a drop does', () => {
    // specs/PURPOSE_PLAN.md, step 5: the zones as a menu, for a keyboard.
    const scene = screenDoc();
    const {canvas, written, ...view} = mount(scene, {canDock: true});
    // Select the Panel, at its middle.
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 160, y: 120}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 160, y: 120}));
    fireEvent.click(view.getByRole('button', {name: 'Dock…'}));
    fireEvent.click(
      view.getByRole('menuitem', {name: 'Along the top of the screen'}),
    );

    expect(written().layout).toEqual({
      split: 'down',
      fixed: 'first',
      size: 40,
      first: {dock: 'hud'},
      second: {dock: 'game'},
    });
    expect(view.getByTestId('stage-announcer').textContent).toBe(
      'hud docked: Along the top of the screen',
    );
  });

  it('says a selected placement is docked, and undocks it', () => {
    const scene = screenDoc();
    const {canvas, written, ...view} = mount(scene, {canDock: true});
    // Select the Viewport, at its middle.
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 160, y: 160}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 160, y: 160}));
    expect(view.getByText('Docked')).toBeInTheDocument();
    fireEvent.click(view.getByRole('button', {name: 'Undock'}));
    expect(written().layout).toBeUndefined();
  });

  describe('a docked placement selected', () => {
    // Its box is its region's, so it has no corner grips and no turn; it has
    // a grip on each edge that is a divider, and keys to match.
    const barred = () =>
      fitLayout({
        ...screenDoc(),
        layout: {
          split: 'down',
          fixed: 'first',
          size: 40,
          first: {dock: 'hud'},
          second: {dock: 'game'},
        },
      });
    const said = (view: ReturnType<typeof mount>) =>
      view.getByTestId('stage-announcer').textContent;
    const choose = (canvas: Element, scene: SceneDoc, at: Vec) => {
      pointer(canvas, 'pointerdown', screenPoint(scene, at));
      pointer(canvas, 'pointerup', screenPoint(scene, at));
    };

    it('drags its divider by the grip on its edge', () => {
      const scene = barred();
      const view = mount(scene, {canDock: true});
      choose(view.canvas, scene, {x: 160, y: 180}); // the game, at its middle
      // Beside the line, past its own six pixels, and on the grip: the
      // press is the grip's.
      const scale =
        screenPoint(scene, {x: 1, y: 0}).x - screenPoint(scene, {x: 0, y: 0}).x;
      const on = {x: 160 + 10 / scale, y: 40 + 8 / scale};
      pointer(view.canvas, 'pointerdown', screenPoint(scene, on));
      pointer(view.canvas, 'pointermove', screenPoint(scene, {x: 160, y: 100}));
      pointer(view.canvas, 'pointerup', screenPoint(scene, {x: 160, y: 100}));
      expect(view.written().layout).toMatchObject({size: 100});
    });

    it('moves the line an arrow points at, with Alt', () => {
      const scene = barred();
      const view = mount(scene, {canDock: true});
      choose(view.canvas, scene, {x: 160, y: 20}); // the bar
      fireEvent.keyDown(view.canvas, {key: 'ArrowDown', altKey: true});
      expect(view.written().layout).toMatchObject({size: 48});
      expect(said(view)).toBe('hud is 320 by 48');
      // Its top is the screen's, so Up moves the line under it.
      fireEvent.keyDown(view.canvas, {key: 'ArrowUp', altKey: true});
      expect(view.written().layout).toMatchObject({size: 40});
    });

    it('does not turn, or nudge, and says why', () => {
      const scene = barred();
      const view = mount(scene, {canDock: true});
      choose(view.canvas, scene, {x: 160, y: 20});
      fireEvent.keyDown(view.canvas, {key: ']'});
      expect(said(view)).toBe('A docked actor does not turn');
      fireEvent.keyDown(view.canvas, {key: 'ArrowRight', shiftKey: true});
      expect(said(view)).toMatch(/is docked/);
      expect(view.onDocChange).not.toHaveBeenCalled();
    });

    it('shows its box in the inspector, and does not edit it', () => {
      const scene = barred();
      const view = mount(scene, {
        canDock: true,
        schemas: {
          'actors/coin': [
            {
              trait: 'hasABox',
              traitName: 'Has a Box',
              props: [
                {
                  ownerId: 'hasABox',
                  propId: 'width',
                  name: 'width',
                  type: 'number',
                  default: 32,
                },
              ],
            },
          ],
        },
      });
      choose(view.canvas, scene, {x: 160, y: 20});
      const width = view.container.querySelector(
        'input[name="prop-hasABox.width"]',
      ) as HTMLInputElement;
      expect(width).toBeDisabled();
      expect(view.getByText(/set by where it is docked/)).toBeInTheDocument();
    });
  });

  it('resizes a docked side by its line, and by its number', () => {
    const scene = fitLayout({
      ...screenDoc(),
      layout: {
        split: 'down',
        fixed: 'first',
        size: 40,
        first: {dock: 'hud'},
        second: {dock: 'game'},
      },
    });
    const {canvas, written, ...view} = mount(scene, {canDock: true});
    drag(canvas, scene, {x: 300, y: 40}, {x: 300, y: 72});
    expect(written().layout).toMatchObject({size: 72});

    // …and the bar, selected, says its height and takes another.
    pointer(canvas, 'pointerdown', screenPoint(scene, {x: 160, y: 20}));
    pointer(canvas, 'pointerup', screenPoint(scene, {x: 160, y: 20}));
    const height = view.getByLabelText('Docked height');
    fireEvent.change(height, {target: {value: '30'}});
    fireEvent.blur(height);
    expect(written().layout).toMatchObject({size: 30});
  });
});

describe('a Scroll View on the stage', () => {
  // specs/ONE_WORLD_PLAN.md, step 8: its children are drawn and hit only
  // inside it, as the game starts; opened, all it holds can be arranged.
  /** A 100 by 60 window at (160, 100), a row in it and a row below it. */
  const scrolling = (): SceneDoc => ({
    type: 'scene',
    size: {width: 10, height: 10},
    tile: {width: 32, height: 32},
    actors: [
      {
        type: 'actors/scrollView',
        id: 'List',
        properties: {positional: {position: {x: 160, y: 100}}},
      },
      {
        type: 'actors/label',
        id: 'One',
        properties: {positional: {position: {x: 0, y: -20}, parent: 'List'}},
      },
      {
        type: 'actors/label',
        id: 'Three',
        properties: {positional: {position: {x: 0, y: 60}, parent: 'List'}},
      },
      {
        type: 'actors/coin',
        id: 'Coin',
        properties: {positional: {position: {x: 48, y: 272}}},
      },
    ],
  });
  const more = {
    schemas: {
      'actors/scrollView': [
        {trait: 'scrolls', traitName: 'Scrolls Its Children', props: []},
      ],
    } as Record<string, ActorSchema>,
    sizes: {
      'actors/scrollView': {width: 100, height: 60},
      'actors/label': {width: 80, height: 20},
    },
  };
  const press = (canvas: Element, scene: SceneDoc, at: Vec) => {
    pointer(canvas, 'pointerdown', screenPoint(scene, at));
    pointer(canvas, 'pointerup', screenPoint(scene, at));
  };

  it('cannot reach a child below its window', () => {
    const scene = scrolling();
    const {canvas, selectedId} = mount(scene, more);
    press(canvas, scene, {x: 160, y: 80});
    expect(selectedId()).toBe('One');
    // The row below the window is not drawn there, so it is not there.
    press(canvas, scene, {x: 160, y: 160});
    expect(selectedId()).toBeNull();
  });

  it('opens to all it holds, and only that, and closes again', () => {
    const scene = scrolling();
    const {canvas, selectedId, ...view} = mount(scene, more);
    press(canvas, scene, {x: 160, y: 120});
    expect(selectedId()).toBe('List');
    fireEvent.click(view.getByRole('button', {name: 'Arrange what it holds'}));
    expect(view.getByRole('group', {name: 'Inside List'})).toBeInTheDocument();

    press(canvas, scene, {x: 160, y: 160});
    expect(selectedId()).toBe('Three');
    // What it does not hold is behind it, and out of reach.
    press(canvas, scene, {x: 48, y: 272});
    expect(selectedId()).toBeNull();

    // …and the arrow keys go round what it holds and nothing else.
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('One');
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('Three');
    fireEvent.keyDown(canvas, {key: 'ArrowRight'});
    expect(selectedId()).toBe('One');

    fireEvent.keyDown(canvas, {key: 'Escape'});
    expect(view.queryByRole('group', {name: 'Inside List'})).toBeNull();
    expect(selectedId()).toBe('List');
  });

  it('takes what is placed in it while open as its own', () => {
    const scene = scrolling();
    const view = mount(scene, more);
    press(view.canvas, scene, {x: 160, y: 120});
    fireEvent.click(view.getByRole('button', {name: 'Arrange what it holds'}));
    view.rerender(
      <SceneStage
        {...stageProps(
          scene,
          {...more, incoming: 'actors/label'},
          view.onDocChange,
        )}
      />,
    );
    const point = screenPoint(scene, {x: 160, y: 190});
    for (const type of ['dragover', 'drop'] as const) {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: point.x,
        clientY: point.y,
      });
      Object.defineProperty(event, 'dataTransfer', {value: {dropEffect: ''}});
      fireEvent(view.canvas, event);
    }
    const placed = view.written().actors.at(-1)!;
    expect(placed.properties?.positional?.parent).toBe('List');
    // Stored in its frame, below the window's foot at 30.
    const at = placed.properties?.positional?.position as Vec;
    expect(at.y).toBeGreaterThan(30);
  });
});
