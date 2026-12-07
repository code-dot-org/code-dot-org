import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import '@testing-library/jest-dom';
import {FabricImage, Path, Rect} from 'fabric';
import React, {createRef} from 'react';

import SvgCanvas, {
  buildPathString,
  coarseLocation,
  SvgCanvasHandle,
} from '@cdo/apps/aiTutor/views/lessonDeepDive/ChallengeActivities/SvgCanvas';

// ---------------------------------------------------------------------------
// Fabric mock
// ---------------------------------------------------------------------------

// Intrinsic size of the image FabricImage.fromURL loads.
const mockImageSize = {width: 1000, height: 500};

// Event handlers registered by the component via canvas.on().
// Prefixed 'mock' so Jest's hoist exception applies inside jest.mock().
const mockHandlers: Record<string, (e?: unknown) => void> = {};

// Single mock canvas instance shared across all tests.
// Prefixed 'mock' for the same reason.
const mockCanvas = {
  add: jest.fn(),
  remove: jest.fn(),
  getObjects: jest.fn().mockReturnValue([]),
  getActiveObject: jest.fn().mockReturnValue(null),
  setActiveObject: jest.fn(),
  discardActiveObject: jest.fn(),
  renderAll: jest.fn(),
  requestRenderAll: jest.fn(),
  dispose: jest.fn(),
  getWidth: jest.fn().mockReturnValue(800),
  getHeight: jest.fn().mockReturnValue(600),
  toDataURL: jest.fn().mockReturnValue('data:image/png;base64,abc'),
  toSVG: jest.fn().mockReturnValue('<svg></svg>'),
  bringObjectToFront: jest.fn(),
  bringObjectForward: jest.fn(),
  sendObjectBackwards: jest.fn(),
  sendObjectToBack: jest.fn(),
  setWidth: jest.fn(),
  setHeight: jest.fn(),
  on: jest
    .fn()
    .mockImplementation((event: string, handler: (e?: unknown) => void) => {
      mockHandlers[event] = handler;
    }),
  isDrawingMode: false,
  selection: true,
  skipTargetFind: false,
  backgroundColor: '#1e1e1e',
  defaultCursor: 'default',
  freeDrawingBrush: {color: '#000', width: 3},
  preserveObjectStacking: false,
};

jest.mock('fabric', () => {
  class FabricBase {
    data?: unknown;
    selectable = true;
    evented = true;
    left = 0;
    top = 0;
    fill = '#000';
    stroke = '#000';
    getBoundingRect() {
      return {left: this.left, top: this.top, width: 100, height: 100};
    }
    set(props: Record<string, unknown>) {
      Object.assign(this, props);
    }
    setCoords() {}
    getScaledWidth() {
      return 100;
    }
    getScaledHeight() {
      return 100;
    }
  }
  class Rect extends FabricBase {
    type = 'rect';
  }
  class Circle extends FabricBase {
    type = 'circle';
  }
  class Triangle extends FabricBase {
    type = 'triangle';
  }
  class IText extends FabricBase {
    type = 'i-text';
    constructor(_text: string, opts?: Record<string, unknown>) {
      super();
      if (opts) Object.assign(this, opts);
    }
    enterEditing() {}
  }
  class Line extends FabricBase {
    type = 'line';
  }
  class Path extends FabricBase {
    type = 'path';
    constructor(_pathStr: string, opts?: Record<string, unknown>) {
      super();
      if (opts) Object.assign(this, opts);
    }
  }
  class FabricImage extends FabricBase {
    type = 'image';
    width = 0;
    height = 0;
    scaleX = 1;
    scaleY = 1;
    static async fromURL() {
      const image = new FabricImage();
      image.width = mockImageSize.width;
      image.height = mockImageSize.height;
      return image;
    }
    scale(value: number) {
      this.scaleX = value;
      this.scaleY = value;
    }
    scaleToWidth() {}
    scaleToHeight() {}
  }
  return {
    Canvas: jest.fn(() => mockCanvas),
    Rect,
    Circle,
    Triangle,
    IText,
    Line,
    Path,
    FabricImage,
    PencilBrush: jest.fn(() => ({color: '#000', width: 3})),
  };
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const defaultProps = {onHasObjectsChange: jest.fn()};

function renderCanvas(props?: Partial<typeof defaultProps>) {
  return render(<SvgCanvas {...defaultProps} {...props} />);
}

function getCanvasContainer() {
  return screen.getByRole('application');
}

function keyDown(element: HTMLElement, key: string, extra?: object) {
  fireEvent.keyDown(element, {key, ...extra});
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  // Clear call history but keep mockImplementation.
  jest.clearAllMocks();
  // Reset canvas mutable properties modified by the component.
  mockCanvas.skipTargetFind = false;
  mockCanvas.selection = true;
  mockCanvas.isDrawingMode = false;
  mockCanvas.defaultCursor = 'default';
  // Re-attach the on implementation after clearAllMocks.
  mockCanvas.on.mockImplementation(
    (event: string, handler: (e?: unknown) => void) => {
      mockHandlers[event] = handler;
    }
  );
  mockCanvas.getObjects.mockReturnValue([]);
  mockCanvas.getActiveObject.mockReturnValue(null);
  // Clear captured handlers from the previous test.
  Object.keys(mockHandlers).forEach(k => delete mockHandlers[k]);
});

// ---------------------------------------------------------------------------
// buildPathString — pure function
// ---------------------------------------------------------------------------

describe('buildPathString', () => {
  it('returns an empty string for fewer than 2 points', () => {
    expect(buildPathString([])).toBe('');
    expect(buildPathString([{x: 10, y: 20}])).toBe('');
  });

  it('produces M … L … for 2 points', () => {
    expect(
      buildPathString([
        {x: 0, y: 0},
        {x: 10, y: 20},
      ])
    ).toBe('M 0 0 L 10 20');
  });

  it('includes all intermediate L segments for 3+ points', () => {
    expect(
      buildPathString([
        {x: 5, y: 3},
        {x: 15, y: 7},
        {x: 30, y: 1},
      ])
    ).toBe('M 5 3 L 15 7 L 30 1');
  });
});

// ---------------------------------------------------------------------------
// Tool switching
// ---------------------------------------------------------------------------

describe('tool switching', () => {
  it('sets skipTargetFind and deselects when a shape tool is activated', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Rectangle'}));
    expect(mockCanvas.skipTargetFind).toBe(true);
    expect(mockCanvas.discardActiveObject).toHaveBeenCalled();
  });

  it('clears skipTargetFind when returning to the select tool', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Rectangle'}));
    fireEvent.click(screen.getByRole('button', {name: 'Select'}));
    expect(mockCanvas.skipTargetFind).toBe(false);
  });

  it('sets skipTargetFind for every non-select tool', () => {
    renderCanvas();
    const nonSelectTools = ['Circle', 'Triangle', 'Text', 'Line', 'Free draw'];
    for (const name of nonSelectTools) {
      fireEvent.click(screen.getByRole('button', {name: 'Select'}));
      expect(mockCanvas.skipTargetFind).toBe(false);
      fireEvent.click(screen.getByRole('button', {name}));
      expect(mockCanvas.skipTargetFind).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Keyboard free draw
// ---------------------------------------------------------------------------

describe('keyboard free draw', () => {
  it('announces "Drawing started" when Enter is pressed with free draw active', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Free draw'}));
    keyDown(getCanvasContainer(), 'Enter');
    expect(screen.getByRole('status')).toHaveTextContent('Drawing started');
  });

  it('commits the path and announces "Drawing added" on second Enter after moves', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Free draw'}));
    const container = getCanvasContainer();
    keyDown(container, 'Enter');
    keyDown(container, 'ArrowRight');
    keyDown(container, 'ArrowDown');
    keyDown(container, 'Enter');
    expect(screen.getByRole('status')).toHaveTextContent('Drawing added');
    expect(mockCanvas.add).toHaveBeenCalled();
  });

  it('warns when Enter is pressed a second time without moving', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Free draw'}));
    const container = getCanvasContainer();
    keyDown(container, 'Enter');
    keyDown(container, 'Enter'); // no moves — nothing to commit
    expect(screen.getByRole('status')).toHaveTextContent('Move the cursor');
  });

  it('announces "Drawing cancelled" when Escape is pressed while drawing', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Free draw'}));
    const container = getCanvasContainer();
    keyDown(container, 'Enter');
    keyDown(container, 'Escape');
    expect(screen.getByRole('status')).toHaveTextContent('Drawing cancelled');
  });

  it('returns to the select tool when Escape is pressed before starting a draw', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Free draw'}));
    keyDown(getCanvasContainer(), 'Escape');
    expect(screen.getByRole('button', {name: 'Select'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('cancels an in-progress draw when the tool is switched away', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', {name: 'Free draw'}));
    const container = getCanvasContainer();
    keyDown(container, 'Enter'); // start drawing
    keyDown(container, 'ArrowRight');

    // Add a preview object to the canvas so cancel has something to remove.
    const fakePreview = {
      type: 'path',
      data: {id: '__kd_preview__', starter: true},
    };
    mockCanvas.getObjects.mockReturnValue([fakePreview]);

    act(() => {
      fireEvent.click(screen.getByRole('button', {name: 'Rectangle'}));
    });

    // The preview should have been removed from the canvas.
    expect(mockCanvas.remove).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// path:created event (freehand mouse drawing)
// ---------------------------------------------------------------------------

describe('path:created Fabric event', () => {
  // A freehand path as Fabric hands it to path:created, before it is tagged.
  const newPath = () =>
    new (Path as unknown as new (path: string, opts: object) => {
      data?: unknown;
    })('M 0 0 L 10 10', {
      fill: 'transparent',
      stroke: '#1a1a1a',
    });

  it('tags the path with an id so syncObjects includes it', () => {
    renderCanvas();

    const fakePath = newPath();
    mockCanvas.getObjects.mockReturnValue([fakePath]);

    act(() => {
      mockHandlers['path:created']?.({path: fakePath});
    });

    expect(fakePath.data).toEqual(
      expect.objectContaining({id: expect.any(String), description: ''})
    );
  });

  it('announces "Added drawing." after path:created', () => {
    renderCanvas();
    const fakePath = newPath();
    mockCanvas.getObjects.mockReturnValue([fakePath]);

    act(() => {
      mockHandlers['path:created']?.({path: fakePath});
    });

    expect(screen.getByRole('status')).toHaveTextContent('Added drawing.');
  });

  it('calls onHasObjectsChange(true) after a path is created', () => {
    const onHasObjectsChange = jest.fn();
    renderCanvas({onHasObjectsChange});

    const fakePath = newPath();
    mockCanvas.getObjects.mockReturnValue([fakePath]);

    act(() => {
      mockHandlers['path:created']?.({path: fakePath});
    });

    expect(onHasObjectsChange).toHaveBeenCalledWith(true);
  });
});

// ---------------------------------------------------------------------------
// Layer operations
// ---------------------------------------------------------------------------

describe('layer operations', () => {
  it('calls bringObjectToFront when "Bring to front" is clicked', () => {
    renderCanvas();

    // Simulate an object being selected so the layer buttons appear.
    const fakeRect = {
      type: 'rect',
      fill: '#e74c3c',
      data: {id: 'r1', description: ''},
    };
    mockCanvas.getObjects.mockReturnValue([fakeRect]);
    mockCanvas.getActiveObject.mockReturnValue(fakeRect);

    act(() => {
      mockHandlers['selection:created']?.();
    });

    fireEvent.click(screen.getByRole('button', {name: 'Bring to front'}));
    expect(mockCanvas.bringObjectToFront).toHaveBeenCalledWith(fakeRect);
  });

  it('calls sendObjectToBack when "Send to back" is clicked', () => {
    renderCanvas();

    const fakeRect = {
      type: 'rect',
      fill: '#3498db',
      data: {id: 'r2', description: ''},
    };
    mockCanvas.getObjects.mockReturnValue([fakeRect]);
    mockCanvas.getActiveObject.mockReturnValue(fakeRect);

    act(() => {
      mockHandlers['selection:created']?.();
    });

    fireEvent.click(screen.getByRole('button', {name: 'Send to back'}));
    expect(mockCanvas.sendObjectToBack).toHaveBeenCalledWith(fakeRect);
  });
});

// ---------------------------------------------------------------------------
// Starter image
// ---------------------------------------------------------------------------

describe('starter image', () => {
  let originalFetch: typeof globalThis.fetch | undefined;

  beforeEach(() => {
    originalFetch = (globalThis as {fetch?: typeof originalFetch}).fetch;
  });

  afterEach(() => {
    (globalThis as {fetch?: typeof originalFetch}).fetch = originalFetch;
  });

  function mockFetch(ok: boolean) {
    (globalThis as unknown as {fetch: jest.Mock}).fetch = jest
      .fn()
      .mockResolvedValue({
        ok,
        blob: async () => new Blob(['png-bytes'], {type: 'image/png'}),
      });
  }

  it('puts the alt text in the canvas label once the image loads', async () => {
    mockFetch(true);
    render(
      <SvgCanvas
        {...defaultProps}
        starterImageUrl="/starter.png"
        starterImageAltText="A flowchart with three empty boxes"
      />
    );

    await waitFor(() =>
      expect(getCanvasContainer()).toHaveAccessibleName(
        expect.stringMatching(
          /^Starter image: A flowchart with three empty boxes\. Drawing canvas\./
        )
      )
    );
  });

  it('names the starter image when it has no alt text', async () => {
    mockFetch(true);
    render(<SvgCanvas {...defaultProps} starterImageUrl="/starter.png" />);

    await waitFor(() =>
      expect(getCanvasContainer()).toHaveAccessibleName(
        expect.stringMatching(/^Starter image\. Drawing canvas\./)
      )
    );
  });

  it('leaves the label alone when the image fails to load', async () => {
    mockFetch(false);
    render(
      <SvgCanvas
        {...defaultProps}
        starterImageUrl="/missing.png"
        starterImageAltText="A flowchart with three empty boxes"
      />
    );
    await act(async () => {});

    expect(getCanvasContainer()).toHaveAccessibleName(
      expect.stringMatching(/^Drawing canvas\./)
    );
  });
});

// ---------------------------------------------------------------------------
// SVG export
// ---------------------------------------------------------------------------

describe('getSvgBlob', () => {
  // The opening of Fabric 6's toSVG output, down to its own <desc>.
  const FABRIC_SVG =
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="800" height="600" xml:space="preserve">\n' +
    '<desc>Created with Fabric.js 6.9.1</desc>\n' +
    '<defs>\n</defs>\n</svg>';

  function readBlob(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
  }

  function exportSvg(): Promise<string> {
    const ref = createRef<SvgCanvasHandle>();
    render(<SvgCanvas {...defaultProps} ref={ref} />);
    return readBlob(ref.current!.getSvgBlob());
  }

  beforeEach(() => {
    mockCanvas.toSVG.mockReturnValue(FABRIC_SVG);
  });

  it("replaces Fabric's desc with the starter image's alt text", async () => {
    const starter = new (FabricImage as unknown as new () => {data: unknown})();
    starter.data = {
      id: 's1',
      description: 'Boxes "A" & <B>',
      starter: true,
    };
    mockCanvas.getObjects.mockReturnValue([starter]);

    const svg = await exportSvg();

    expect(svg).toContain('<desc>Boxes &quot;A&quot; &amp; &lt;B&gt;</desc>');
    expect(svg).not.toContain('Created with Fabric.js');
    expect(svg.match(/<desc>/g)).toHaveLength(1);
  });

  it('leaves the SVG unchanged without a starter image', async () => {
    expect(await exportSvg()).toBe(FABRIC_SVG);
  });
});

const OriginalResizeObserver = globalThis.ResizeObserver;

// Replaces the no-op ResizeObserver from setupJest with one whose callback a
// test can fire, after setting the canvas to the new size. Undo with
// restoreResizeObserver.
function installResizeObserver(): (width: number, height: number) => void {
  let resize: (width: number, height: number) => void = () => {};
  globalThis.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) {
      resize = (width, height) => {
        mockCanvas.getWidth.mockReturnValue(width);
        mockCanvas.getHeight.mockReturnValue(height);
        callback(
          [{contentRect: {width, height}} as ResizeObserverEntry],
          this as unknown as ResizeObserver
        );
      };
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  return (width, height) => resize(width, height);
}

function restoreResizeObserver() {
  globalThis.ResizeObserver = OriginalResizeObserver;
  mockCanvas.getWidth.mockReturnValue(800);
  mockCanvas.getHeight.mockReturnValue(600);
}

describe('starter image fit', () => {
  let originalFetch: typeof globalThis.fetch | undefined;
  let resize: (width: number, height: number) => void;

  beforeEach(() => {
    originalFetch = (globalThis as {fetch?: typeof originalFetch}).fetch;
    (globalThis as unknown as {fetch: jest.Mock}).fetch = jest
      .fn()
      .mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['png-bytes'], {type: 'image/png'}),
      });
    resize = installResizeObserver();
  });

  afterEach(() => {
    (globalThis as {fetch?: typeof originalFetch}).fetch = originalFetch;
    restoreResizeObserver();
    mockImageSize.width = 1000;
    mockImageSize.height = 500;
  });

  type Placed = {
    type: string;
    scaleX: number;
    left: number;
    top: number;
    data?: unknown;
  };

  async function renderWithStarterImage(): Promise<Placed> {
    render(<SvgCanvas {...defaultProps} starterImageUrl="/starter.png" />);
    await waitFor(() => expect(mockCanvas.add).toHaveBeenCalled());
    return mockCanvas.add.mock.calls[0][0] as Placed;
  }

  // The canvas is 800x600 unless a test resizes it.
  it('scales a wide image to the full width and centres it vertically', async () => {
    const image = await renderWithStarterImage();

    expect(image).toMatchObject({scaleX: 0.8, left: 0, top: 100});
  });

  it('scales a small image up to the full height and centres it horizontally', async () => {
    mockImageSize.width = 100;
    mockImageSize.height = 150;

    const image = await renderWithStarterImage();

    expect(image).toMatchObject({scaleX: 4, left: 200, top: 0});
  });

  it('refits the image when the canvas resizes before the student draws', async () => {
    const image = await renderWithStarterImage();
    mockCanvas.getObjects.mockReturnValue([image]);

    act(() => resize(400, 600));

    expect(image).toMatchObject({scaleX: 0.4, left: 0, top: 200});
  });

  it('leaves the image in place under the drawing once the student has drawn', async () => {
    const image = await renderWithStarterImage();
    const drawing = {type: 'rect', data: {id: 'r1', description: ''}};
    mockCanvas.getObjects.mockReturnValue([image, drawing]);

    act(() => resize(400, 600));

    expect(image).toMatchObject({scaleX: 0.8, left: 0, top: 100});
  });
});

describe('coarseLocation', () => {
  it.each([
    [0, 0, 'upper left'],
    [400, 0, 'upper center'],
    [799, 0, 'upper right'],
    [0, 300, 'middle left'],
    [400, 300, 'center'],
    [799, 300, 'middle right'],
    [0, 599, 'lower left'],
    [400, 599, 'lower center'],
    [799, 599, 'lower right'],
  ])('names (%i, %i) on an 800 by 600 canvas "%s"', (x, y, expected) => {
    expect(coarseLocation(x, y, 800, 600)).toBe(expected);
  });

  it('gives a point off the canvas its nearest cell', () => {
    expect(coarseLocation(-50, 900, 800, 600)).toBe('lower left');
  });
});

describe('accessible object list', () => {
  // The mock's shapes report a 100 by 100 scaled size and bounding box, on an
  // 800 by 600 canvas.
  function addRect(left: number, top: number) {
    const rect = new (Rect as unknown as new () => {
      set: (props: object) => void;
      left: number;
    })();
    rect.set({
      left,
      top,
      fill: '#3498db',
      data: {id: 'r1', description: 'Start box'},
    });
    mockCanvas.getObjects.mockReturnValue([rect]);
    act(() => {
      mockHandlers['object:added']?.();
    });
    return rect;
  }

  it('labels each object with its size and position', () => {
    renderCanvas();
    addRect(40, 200);

    expect(screen.getByRole('option')).toHaveTextContent(
      'Rectangle, Blue, middle left, 100 by 100 at position 40, 200: Start box'
    );
  });

  it('updates the position after a keyboard move', () => {
    renderCanvas();
    const rect = addRect(40, 200);
    mockCanvas.getActiveObject.mockReturnValue(rect);

    keyDown(getCanvasContainer(), 'ArrowRight');

    expect(rect.left).toBe(50);
    expect(screen.getByRole('option')).toHaveTextContent(
      'middle left, 100 by 100 at position 50, 200'
    );
  });

  it('updates the location when the canvas resizes', () => {
    const resize = installResizeObserver();
    try {
      renderCanvas();
      // Centre (650, 250): middle right on 800 by 600.
      addRect(600, 200);
      expect(screen.getByRole('option')).toHaveTextContent('middle right');

      // On a 2000 by 600 canvas, x = 650 falls in the left third.
      act(() => resize(2000, 600));

      expect(screen.getByRole('option')).toHaveTextContent('middle left');
    } finally {
      restoreResizeObserver();
    }
  });
});
