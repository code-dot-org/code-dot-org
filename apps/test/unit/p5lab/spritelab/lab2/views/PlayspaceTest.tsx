import {fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import {
  CANCEL_LOCATION_SELECTION,
  SELECT_LOCATION,
  UPDATE_LOCATION,
} from '@cdo/apps/p5lab/actions';
import {LocationPickerMode} from '@cdo/apps/p5lab/spritelab/constants';
import Playspace, {
  playLayout,
  playLayoutClearOf,
  playPlacement,
  PlayspaceMode,
} from '@cdo/apps/p5lab/spritelab/lab2/views/Playspace';

let mockPicking = false;
const mockDispatch = jest.fn();
jest.mock('@cdo/apps/util/reduxHooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({
      locationPicker: {
        mode: mockPicking
          ? LocationPickerMode.SELECTING
          : LocationPickerMode.IDLE,
      },
      animationList: {orderedKeys: [], propsByKey: {}},
    }),
  useAppDispatch: () => mockDispatch,
}));
jest.mock('blockly/core', () => ({
  common: {getSelected: () => null},
  BlockSvg: class {},
}));
jest.mock('@cdo/apps/p5lab/spritelab/lab2/imageTrim', () => ({
  getImageThumbnail: () => null,
}));

// Playspace's canvas is 400px square, and its margin around the box is 12px.
const CANVAS = 400;
const box = (p: {scale: number; x: number; y: number}) => ({
  left: p.x,
  right: p.x + CANVAS * p.scale,
  top: p.y,
  bottom: p.y + CANVAS * p.scale,
});

describe('playPlacement', () => {
  it('fills and centers the overlay', () => {
    const p = playPlacement({w: 1000, h: 600});
    expect(box(p)).toEqual({left: 212, right: 788, top: 12, bottom: 588});
  });

  it('leaves the reserved room under the box, and centers box plus room', () => {
    const p = playPlacement({w: 1000, h: 600}, 52);
    expect(box(p)).toEqual({left: 238, right: 762, top: 12, bottom: 536});
  });

  it('keeps room to the left of the box, centering box plus room', () => {
    // 80px kept left in a 1000x600 overlay: the box centers in the 920
    // to its right, so it sits 40px right of where it would otherwise.
    const p = playPlacement({w: 1000, h: 600}, 0, 80);
    expect(box(p)).toEqual({left: 252, right: 828, top: 12, bottom: 588});
    expect(p.x - 80).toBeGreaterThanOrEqual(0);
  });
});

describe('playLayout', () => {
  // Three 38px keys and two 6px gaps across, two rows high.
  const CROSS = {w: 126, h: 82};

  it('centers the box on a wide stage, the cross in the room to its right', () => {
    const {box: p, cross} = playLayout({w: 1200, h: 600}, 41, CROSS);
    const b = box(p);
    // The box fills the height less the bar, centered across the width.
    expect(b.bottom - b.top).toBe(600 - 41 - 24);
    expect(b.left).toBeCloseTo(1200 - b.right);
    expect(cross).not.toBeNull();
    expect(cross!.x + CROSS.w / 2).toBeCloseTo((b.right + 1200) / 2);
    // Centered on the box's height.
    expect(cross!.y + CROSS.h / 2).toBeCloseTo((b.top + b.bottom) / 2);
  });

  it('narrows the box on both sides when the cross would not fit beside it', () => {
    const {box: p, cross} = playLayout({w: 800, h: 600}, 41, CROSS);
    const b = box(p);
    // A centered box filling the height leaves (800 - 535) / 2 right of
    // it, short of the cross and its margins: the box gives up that room
    // on both sides and stays centered.
    expect(b.right - b.left).toBe(800 - 2 * (CROSS.w + 24) - 24);
    expect(b.left).toBeCloseTo(800 - b.right);
    expect(b.right + CROSS.w + 2 * 12).toBeLessThanOrEqual(800);
    // Centered in the room given up.
    expect(cross!.x + CROSS.w / 2).toBeCloseTo((b.right + 800) / 2);
  });

  it('puts the cross under the box on a tall stage when that leaves it bigger', () => {
    const {box: p, cross} = playLayout({w: 500, h: 1000}, 41, CROSS);
    const b = box(p);
    expect(b.right - b.left).toBe(500 - 24);
    expect(cross!.y).toBeCloseTo(b.bottom + 12);
    expect(cross!.x + CROSS.w / 2).toBeCloseTo((b.left + b.right) / 2);
  });

  it('places the box alone when there is no cross', () => {
    const {box: p, cross} = playLayout({w: 1000, h: 600}, 41, null);
    expect(cross).toBeNull();
    expect(box(p)).toEqual(box(playPlacement({w: 1000, h: 600}, 41)));
  });
});

describe('playLayoutClearOf', () => {
  const CROSS = {w: 126, h: 82};
  // The share page's logo at phone width: its right edge 155px from the
  // stage's left, its bottom 42px below the stage's top.
  const LOGO = {w: 155, h: 42};

  it('moves the box and the cross below a corner the box would reach into', () => {
    const stage = {w: 393, h: 612};
    const plain = playLayout(stage, 90, CROSS);
    expect(box(plain.box).top).toBeLessThan(LOGO.h);
    const {box: p, cross} = playLayoutClearOf(LOGO, stage, 90, CROSS);
    const b = box(p);
    expect(b.top).toBeGreaterThanOrEqual(LOGO.h + 12);
    expect(cross!.y).toBeCloseTo(b.bottom + 12);
    expect(cross!.y + CROSS.h).toBeLessThanOrEqual(stage.h - 90);
  });

  it('leaves the layout as it is when the box is already clear of the corner', () => {
    const stage = {w: 1280, h: 752};
    expect(playLayoutClearOf(LOGO, stage, 41, CROSS)).toEqual(
      playLayout(stage, 41, CROSS)
    );
  });

  it('leaves the layout as it is with no corner', () => {
    const stage = {w: 393, h: 612};
    expect(playLayoutClearOf(null, stage, 90, CROSS)).toEqual(
      playLayout(stage, 90, CROSS)
    );
  });
});

beforeAll(() => {
  // jsdom has no PointerEvent: without it fireEvent's pointer events carry
  // no button or coordinates.
  (window as unknown as {PointerEvent: unknown}).PointerEvent = class extends (
    MouseEvent
  ) {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  };
});

function renderPreview() {
  const onPreviewClick = jest.fn();
  const {container, rerender} = render(
    <Playspace mode="preview" onPreviewClick={onPreviewClick} />
  );
  // While the picker is active the box carries no role, so neither it nor
  // the canvas it holds can be reached by an accessible query.
  const find = (selector: string) => {
    // eslint-disable-next-line no-restricted-properties
    return container.querySelector(selector) as HTMLElement;
  };
  const boxEl = find('.playspaceBox');
  const canvas = find('#divGameLab');
  // jsdom lays nothing out: the canvas is given its intrinsic 400px square.
  jest.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: CANVAS,
    height: CANVAS,
    right: CANVAS,
    bottom: CANVAS,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  Object.defineProperty(canvas, 'offsetWidth', {value: CANVAS});
  Object.defineProperty(canvas, 'offsetHeight', {value: CANVAS});
  // jsdom has no pointer capture.
  const capture = {
    setPointerCapture: jest.fn(),
    releasePointerCapture: jest.fn(),
    hasPointerCapture: jest.fn().mockReturnValue(true),
  };
  Object.assign(boxEl, capture);
  return {
    boxEl,
    capture,
    onPreviewClick,
    redraw: (mode: PlayspaceMode = 'preview') =>
      rerender(<Playspace mode={mode} onPreviewClick={onPreviewClick} />),
  };
}

describe('click-to-play and the location picker', () => {
  beforeEach(() => {
    mockPicking = false;
    mockDispatch.mockClear();
  });

  it('runs the scene when the preview is clicked', () => {
    const {boxEl, onPreviewClick} = renderPreview();
    expect(screen.getByRole('button', {name: 'Run this scene'})).toBe(boxEl);
    fireEvent.click(boxEl);
    expect(onPreviewClick).toHaveBeenCalledTimes(1);
  });

  it('picks a location instead of running, while picking', () => {
    mockPicking = true;
    const {boxEl, onPreviewClick} = renderPreview();
    expect(screen.queryByRole('button', {name: 'Run this scene'})).toBeNull();
    fireEvent.pointerUp(boxEl, {clientX: 100, clientY: 300});
    fireEvent.click(boxEl);
    expect(onPreviewClick).not.toHaveBeenCalled();
    expect(mockDispatch).toHaveBeenCalled();
  });

  // The pick leaves picking mode on pointerup, so its own trailing click
  // arrives with click-to-play already live again.
  it('does not run the scene on the click that finished a pick', () => {
    mockPicking = true;
    const {boxEl, onPreviewClick, redraw} = renderPreview();
    fireEvent.pointerUp(boxEl, {clientX: 100, clientY: 300});
    mockPicking = false;
    redraw();
    fireEvent.click(boxEl);
    expect(onPreviewClick).not.toHaveBeenCalled();
  });

  it('runs the scene on the next click after a pick', () => {
    jest.useFakeTimers();
    try {
      mockPicking = true;
      const {boxEl, onPreviewClick, redraw} = renderPreview();
      fireEvent.pointerUp(boxEl, {clientX: 100, clientY: 300});
      mockPicking = false;
      redraw();
      jest.advanceTimersByTime(1000);
      fireEvent.click(boxEl);
      expect(onPreviewClick).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('picking a location by drag', () => {
  beforeEach(() => {
    mockPicking = true;
    mockDispatch.mockClear();
  });
  afterEach(() => {
    mockPicking = false;
  });

  it('holds the pointer for the drag and gives it back on release', () => {
    const {boxEl, capture} = renderPreview();
    fireEvent.pointerDown(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    expect(capture.setPointerCapture).toHaveBeenCalledWith(7);
    fireEvent.pointerUp(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    expect(capture.releasePointerCapture).toHaveBeenCalledWith(7);
  });

  // Each dispatch writes the block's field, which serializes the workspace
  // and re-runs the preview.
  it('dispatches nothing while the pointer moves', () => {
    const {boxEl} = renderPreview();
    fireEvent.pointerDown(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    for (let step = 0; step < 20; step++) {
      fireEvent.pointerMove(boxEl, {pointerId: 7, clientX: step, clientY: 10});
    }
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('writes the location once, on release', () => {
    const {boxEl} = renderPreview();
    fireEvent.pointerDown(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    fireEvent.pointerMove(boxEl, {pointerId: 7, clientX: 120, clientY: 300});
    fireEvent.pointerUp(boxEl, {pointerId: 7, clientX: 120, clientY: 300});
    expect(mockDispatch).toHaveBeenCalledWith({
      type: UPDATE_LOCATION,
      value: {x: 120, y: 300},
    });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: SELECT_LOCATION,
      value: {x: 120, y: 300},
    });
  });

  // A release past the box's edge still has to name a point on it.
  it('clamps a release dragged off the box', () => {
    const {boxEl} = renderPreview();
    fireEvent.pointerDown(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    fireEvent.pointerUp(boxEl, {pointerId: 7, clientX: -80, clientY: 900});
    expect(mockDispatch).toHaveBeenCalledWith({
      type: SELECT_LOCATION,
      value: {x: 0, y: CANVAS},
    });
  });

  it('cancels the pick on Escape', () => {
    renderPreview();
    fireEvent.keyDown(window, {key: 'Escape'});
    expect(mockDispatch).toHaveBeenCalledWith({
      type: CANCEL_LOCATION_SELECTION,
    });
  });

  it('cancels the pick when the system takes the pointer away', () => {
    const {boxEl, capture} = renderPreview();
    fireEvent.pointerDown(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    fireEvent.pointerCancel(boxEl, {pointerId: 7});
    expect(capture.releasePointerCapture).toHaveBeenCalledWith(7);
    expect(mockDispatch).toHaveBeenCalledWith({
      type: CANCEL_LOCATION_SELECTION,
    });
  });

  // Escape ends the pick mid-gesture, so the release runs with click-to-play
  // already live again.
  it('places nothing and runs nothing when Escape cancels a drag', () => {
    const {boxEl, capture, onPreviewClick, redraw} = renderPreview();
    fireEvent.pointerDown(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    fireEvent.keyDown(window, {key: 'Escape'});
    mockPicking = false;
    redraw();
    mockDispatch.mockClear();
    fireEvent.pointerUp(boxEl, {pointerId: 7, clientX: 120, clientY: 300});
    fireEvent.click(boxEl);
    expect(onPreviewClick).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
    // Given back, so the next hover off the box clears the ghost again.
    expect(capture.releasePointerCapture).toHaveBeenCalledWith(7);
  });

  // Otherwise the pick stays armed over the running game, swallowing its
  // first click and rewriting the block's coordinates from it.
  it('abandons an open pick when the stage leaves the preview', () => {
    const {boxEl, redraw} = renderPreview();
    mockDispatch.mockClear();
    redraw('play');
    expect(mockDispatch).toHaveBeenCalledWith({
      type: CANCEL_LOCATION_SELECTION,
    });
    mockDispatch.mockClear();
    fireEvent.pointerDown(boxEl, {pointerId: 7, clientX: 10, clientY: 10});
    fireEvent.pointerUp(boxEl, {pointerId: 7, clientX: 120, clientY: 300});
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});
