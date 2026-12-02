import {act, fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import PixelEditor from '@cdo/apps/pixelEditor/PixelEditor';
import HttpClient from '@cdo/apps/util/HttpClient';

jest.mock('@cdo/apps/util/HttpClient', () => ({
  __esModule: true,
  default: {get: jest.fn()},
}));

const httpGet = HttpClient.get as jest.Mock;

// The picture never loads in jsdom; the keyboard shortcuts work without it.
const renderEditor = (readOnly = false) =>
  render(
    <>
      <textarea aria-label="Explanation" />
      <PixelEditor
        imageUrl="data:image/png;base64,"
        onSave={jest.fn()}
        readOnly={readOnly}
      >
        {parts => (
          <>
            {parts.toolbar}
            {parts.canvas}
          </>
        )}
      </PixelEditor>
    </>
  );

const eraser = () => screen.getByRole('button', {name: /^Eraser/});

describe('PixelEditor keyboard shortcuts', () => {
  beforeEach(() => {
    httpGet.mockReturnValue(new Promise(() => {}));
  });

  it('takes Ctrl+Z and tool letters with focus on the page', () => {
    renderEditor();
    expect(fireEvent.keyDown(document.body, {key: 'z', ctrlKey: true})).toBe(
      false
    );
    fireEvent.keyDown(document.body, {key: 'e'});
    expect(eraser()).toHaveAttribute('aria-pressed', 'true');
  });

  it('leaves Ctrl+Z and letters to a focused text field', () => {
    renderEditor();
    const field = screen.getByRole('textbox', {name: 'Explanation'});
    expect(fireEvent.keyDown(field, {key: 'z', ctrlKey: true})).toBe(true);
    fireEvent.keyDown(field, {key: 'e'});
    expect(eraser()).toHaveAttribute('aria-pressed', 'false');
  });

  it('ignores every shortcut when read-only', () => {
    renderEditor(true);
    expect(fireEvent.keyDown(document.body, {key: 'z', ctrlKey: true})).toBe(
      true
    );
    fireEvent.keyDown(document.body, {key: 'e'});
    expect(eraser()).toHaveAttribute('aria-pressed', 'false');
  });

  it('opens the color spectrum with C', () => {
    renderEditor();
    fireEvent.keyDown(document.body, {key: 'c'});
    expect(
      screen.getByRole('application', {name: 'Color spectrum'})
    ).toBeTruthy();
  });

  it('keeps the color spectrum shut when read-only', () => {
    renderEditor(true);
    fireEvent.keyDown(document.body, {key: 'c'});
    expect(
      screen.queryByRole('application', {name: 'Color spectrum'})
    ).toBeNull();
    expect(
      screen.getByRole('button', {name: 'Choose color (C)'})
    ).toBeDisabled();
  });

  it('takes the canvas out of the tab order when read-only', () => {
    renderEditor(true);
    const canvas = screen.getByRole('application', {name: 'Drawing canvas'});
    expect(canvas).toHaveAttribute('tabindex', '-1');
    expect(canvas).toHaveAttribute('aria-disabled', 'true');
  });
});

// The whiteboard's size: 960x600x4 bytes per snapshot, so the 16 MiB undo
// budget keeps seven.
const WIDTH = 960;
const HEIGHT = 600;

// Just enough 2D context for the editor to load, draw and undo: pixel reads
// return real buffers, everything else does nothing.
function fakeContext(canvas: HTMLCanvasElement) {
  return new Proxy({canvas} as Record<string | symbol, unknown>, {
    get(target, prop) {
      if (prop in target) {
        return target[prop];
      }
      if (prop === 'getImageData') {
        return (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        });
      }
      return () => undefined;
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
}

describe('PixelEditor edited state', () => {
  const restores: (() => void)[] = [];
  const stub = <T extends object, K extends keyof T>(
    owner: T,
    key: K,
    value: unknown
  ) => {
    const had = Object.prototype.hasOwnProperty.call(owner, key);
    const original = owner[key];
    (owner as Record<K, unknown>)[key] = value;
    restores.push(() => {
      if (had) {
        owner[key] = original;
      } else {
        delete owner[key];
      }
    });
  };

  beforeEach(() => {
    httpGet.mockResolvedValue({blob: async () => new Blob()});
    const canvasProto = HTMLCanvasElement.prototype;
    stub(canvasProto, 'getContext', function (this: HTMLCanvasElement) {
      return fakeContext(this);
    });
    stub(canvasProto, 'getBoundingClientRect', () => ({
      left: 0,
      top: 0,
      width: WIDTH,
      height: HEIGHT,
    }));
    stub(canvasProto, 'setPointerCapture', () => {});
    stub(canvasProto, 'releasePointerCapture', () => {});
    stub(canvasProto, 'hasPointerCapture', () => true);
    stub(globalThis, 'createImageBitmap', async () => ({
      width: WIDTH,
      height: HEIGHT,
      close: () => {},
    }));
    if (typeof ImageData === 'undefined') {
      stub(
        globalThis,
        'ImageData',
        class {
          constructor(public data: Uint8ClampedArray, public width: number) {}
        }
      );
    }
  });

  afterEach(() => {
    while (restores.length) {
      restores.pop()?.();
    }
  });

  const renderLoaded = async () => {
    const onEditedChange = jest.fn();
    let ready: () => void = () => {};
    const loaded = new Promise<void>(resolve => {
      ready = resolve;
    });
    render(
      <PixelEditor
        imageUrl="data:image/png;base64,"
        onSave={jest.fn()}
        onReady={() => ready()}
        onEditedChange={onEditedChange}
      >
        {parts => (
          <>
            {parts.toolbar}
            {parts.canvas}
          </>
        )}
      </PixelEditor>
    );
    await act(() => loaded);
    const canvas = screen.getByRole('application', {name: 'Drawing canvas'});
    const stroke = (x: number) => {
      fireEvent.pointerDown(canvas, {clientX: x, clientY: 10, pointerId: 1});
      fireEvent.pointerUp(canvas, {clientX: x, clientY: 10, pointerId: 1});
    };
    const undoButton = screen.getByRole('button', {name: 'Undo (Ctrl+Z)'});
    const edited = () => onEditedChange.mock.calls.at(-1)?.[0];
    return {stroke, undoButton, edited};
  };

  it('stays edited when the trimmed undo history runs out', async () => {
    const {stroke, undoButton, edited} = await renderLoaded();
    for (let i = 0; i < 8; i++) {
      stroke(10 + i * 20);
    }
    expect(edited()).toBe(true);

    for (let i = 0; i < 7; i++) {
      fireEvent.click(undoButton);
    }
    // The first stroke's snapshot was trimmed, so it can't be undone.
    expect(undoButton).toBeDisabled();
    expect(edited()).toBe(true);
  });

  it('is unedited once every stroke is undone', async () => {
    const {stroke, undoButton, edited} = await renderLoaded();
    stroke(10);
    stroke(30);
    expect(edited()).toBe(true);

    fireEvent.click(undoButton);
    expect(edited()).toBe(true);
    fireEvent.click(undoButton);
    expect(undoButton).toBeDisabled();
    expect(edited()).toBe(false);
  });
});
