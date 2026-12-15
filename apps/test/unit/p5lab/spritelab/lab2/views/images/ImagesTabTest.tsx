import {act, fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import {CHARACTER_STRIP_POSES} from '@cdo/apps/p5lab/spritelab/lab2/characterAnimations';
import ImagesTab from '@cdo/apps/p5lab/spritelab/lab2/views/images/ImagesTab';
import type {SentenceSceneParts} from '@cdo/apps/p5lab/spritelab/lab2/views/sentence/SentenceScene';

const reportUploadFailure = jest.fn();
jest.mock(
  '@cdo/apps/p5lab/spritelab/lab2/views/images/reportUploadFailure',
  () => ({
    __esModule: true,
    default: (...args: unknown[]) => reportUploadFailure(...args),
  })
);

// The scene is stood in for: a button that lands a picture of the kind it
// was given, so the tab's own moves can be watched.
// The player is a canvas that says which pose it plays.
jest.mock(
  '@cdo/apps/p5lab/spritelab/lab2/views/AnimatedSheetPreview',
  () => (props: {only?: string}) =>
    <canvas aria-label="Animation preview" data-only={props.only} />
);
jest.mock('@cdo/apps/p5lab/spritelab/lab2/views/sentence/SentenceScene', () => {
  const SentenceSceneStub = ({
    imageType,
    imageSubject,
    initialAnimated,
    onAnimatedChange,
    onBusyChange,
    onKeep,
    onReady,
    onRate,
    layout,
  }: {
    imageType: string;
    imageSubject?: string;
    initialAnimated?: boolean;
    onAnimatedChange?: (animated: boolean) => void;
    onBusyChange?: (busy: boolean) => void;
    onKeep: (result: unknown) => void;
    onReady?: (result: unknown) => void;
    onRate?: (verdict: string) => boolean | Promise<boolean>;
    layout: (parts: unknown) => React.ReactNode;
  }) => {
    const [generating, setGenerating] = React.useState(false);
    return (
      <div>
        <button type="button" onClick={() => setGenerating(true)}>
          generate on
        </button>
        <button type="button" onClick={() => setGenerating(false)}>
          generate off
        </button>
        <button type="button" onClick={() => onBusyChange?.(true)}>
          busy on
        </button>
        <button type="button" onClick={() => onBusyChange?.(false)}>
          busy off
        </button>
        <span>animated {String(initialAnimated)}</span>
        <button type="button" onClick={() => onAnimatedChange?.(false)}>
          animated off
        </button>
        <button
          type="button"
          onClick={() => {
            const result = {
              // Unique per picture, as the generator's are.
              filename: `made-${++picturesMade}.png`,
              uint8Array: new Uint8Array([137, 80, 78, 71]),
              mediaType: 'image/png',
              generation: {imageType, subject: imageSubject, prompt: 'A cat'},
            };
            // As the scene does: the picture is stored while the host is
            // told it is ready.
            onKeep(result);
            onReady?.(result);
          }}
        >
          land {imageType} {imageSubject ?? ''}
        </button>
        <button
          type="button"
          onClick={async () => {
            lastRateResult = await onRate?.('up');
          }}
        >
          rate {imageType}
        </button>
        {layout({
          mode: generating ? 'generating' : 'edit',
          busy: generating,
          complete: false,
          panelRef: jest.fn(),
          frame: generating ? <span>spinner</span> : null,
          frameFilled: false,
          behindTheScenes: null,
          status: null,
          sentence: <span>words</span>,
          wordChooser: null,
          animatedChoice: null,
          error: null,
          tip: null,
          rating: {
            ref: jest.fn(),
            offered: false,
            required: false,
            verdict: null,
            judge: jest.fn(),
            explain: jest.fn(),
            dismiss: jest.fn(),
          },
          exhausted: false,
          generate: jest.fn(),
          draft: {imageType, subject: imageSubject, style: 'pixel'},
          ...sceneOverrides,
        } as SentenceSceneParts)}
      </div>
    );
  };
  return {__esModule: true, default: SentenceSceneStub};
});

// The pixel editor is stood in for: a stroke button and the parts a host
// lays out, with save handing back fixed pixels.
jest.mock('@cdo/apps/pixelEditor/PixelEditor', () => {
  const PixelEditorStub = ({
    imageUrl,
    tools,
    palette,
    startColor,
    knownPixelGrid,
    brushSizes,
    onEdit,
    onSave,
    onHistoryChange,
    children,
  }: {
    imageUrl?: string;
    tools?: readonly string[];
    palette?: readonly unknown[];
    startColor?: readonly number[];
    knownPixelGrid?: number;
    brushSizes?: readonly number[];
    onEdit?: () => void;
    onSave: (dataURI: string, meta: {pixelGridSize?: number}) => void;
    onHistoryChange?: (history: {canUndo: boolean}) => void;
    children: (parts: unknown) => React.ReactNode;
  }) => {
    const [edited, setEdited] = React.useState(false);
    React.useEffect(() => {
      onHistoryChange?.({canUndo: edited});
    }, [onHistoryChange, edited]);
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            setEdited(true);
            onEdit?.();
          }}
        >
          stroke
        </button>
        <span>{tools ? `${tools.length} tools` : 'all tools'}</span>
        <span>{palette ? `${palette.length} colors` : 'every color'}</span>
        <span>starts on {startColor?.join(' ') ?? 'its own color'}</span>
        <span>grid {knownPixelGrid ?? 'none'}</span>
        <span>{brushSizes?.length ?? 'all'} brush sizes</span>
        <span>drawing {imageUrl}</span>
        {children({
          ready: true,
          loadError: false,
          themeMode: 'light',
          toolbar: <span>toolbar</span>,
          canvas: <span>canvas</span>,
          save: () => onSave('data:png', {pixelGridSize: 1}),
          snapshot: () => null,
          canSave: true,
          edited,
        })}
      </div>
    );
  };
  return {__esModule: true, default: PixelEditorStub};
});
// A real image element, since the frame row draws it onto a canvas.
jest.mock('@cdo/apps/imageUtils', () => ({
  toImage: async () => {
    const image = document.createElement('img');
    Object.defineProperty(image, 'naturalWidth', {value: 320});
    Object.defineProperty(image, 'naturalHeight', {value: 64});
    return image;
  },
}));

let picturesMade = 0;
// Parts a test wants the stood-in scene to report, over its defaults.
let sceneOverrides: Partial<SentenceSceneParts> = {};
// What the tab answered the last time the stood-in scene rated a picture.
let lastRateResult: boolean | undefined;
// Frames are cut and put back without a canvas: the strip is named for
// what happened to it.
const cutFrame = jest.fn(
  async (src: string, _size: unknown, index: number) => `${src}#frame${index}`
);
const replaceFrame = jest.fn(
  async (src: string, _size: unknown, index: number, frame: string) =>
    `${src}+${index}:${frame}`
);
jest.mock('@cdo/apps/p5lab/spritelab/lab2/views/images/frames', () => ({
  ...jest.requireActual('@cdo/apps/p5lab/spritelab/lab2/views/images/frames'),
  cutFrame: (...args: unknown[]) =>
    cutFrame(...(args as [string, unknown, number])),
  replaceFrame: (...args: unknown[]) =>
    replaceFrame(...(args as [string, unknown, number, string])),
}));
const propsByKey: Record<string, Record<string, unknown>> = {};
const animationList = () => ({
  orderedKeys: Object.keys(propsByKey),
  propsByKey,
});
// Uploads are moderated only when there is a channel.
let labState: Record<string, unknown> = {channel: {id: 'c1'}};
jest.mock('@cdo/apps/util/reduxHooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({animationList: animationList(), lab: labState}),
  useAppDispatch: () => jest.fn(),
}));
// Signed-out students are not offered a flagged picture at all. The warning
// reads sign-in state off the store, not through a selector hook.
let signInState = 'SignedIn';
jest.mock('@cdo/apps/redux', () => ({
  getStore: () => ({getState: () => ({currentUser: {signInState}})}),
}));
const moderate = jest.fn<Promise<string>, unknown[]>();
jest.mock('@cdo/apps/util/moderateImage', () => ({
  moderateImage: (...args: unknown[]) => moderate(...args),
}));
const httpPost = jest.fn((...args: unknown[]) =>
  Promise.resolve({json: async () => ({abuse_score: 0})} as Response)
);
jest.mock('@cdo/apps/util/HttpClient', () => ({
  __esModule: true,
  default: {post: (...args: unknown[]) => httpPost(...args)},
}));
const params: Record<string, string> = {};
jest.mock('@cdo/apps/code-studio/utils', () => ({
  queryParams: (name: string) => params[name],
}));
jest.mock('@cdo/apps/p5lab/spritelab/lab2/imageTrim', () => ({
  onTrimsUpdated: () => () => undefined,
  trimAnimationListImages: () => undefined,
  getImageThumbnail: () => undefined,
}));
const acceptGenerated = jest.fn();
const acceptUploaded = jest.fn();
const saveEdited = jest.fn();
const rateGenerated = jest.fn();
const deleteImage = jest.fn();
const endSession = jest.fn();
jest.mock('@cdo/apps/p5lab/spritelab/lab2/views/images/useImageWriter', () => ({
  __esModule: true,
  default: () => ({
    acceptGenerated: (...args: unknown[]) => acceptGenerated(...args),
    acceptUploaded: (...args: unknown[]) => acceptUploaded(...args),
    saveEdited: (...args: unknown[]) => saveEdited(...args),
    rateGenerated: (...args: unknown[]) => rateGenerated(...args),
    deleteImage: (...args: unknown[]) => deleteImage(...args),
    endSession: () => endSession(),
  }),
}));
// Resizing an uploaded picture has no canvas to run on in jsdom.
jest.mock('@cdo/apps/p5lab/spritelab/lab2/ai/images/imageGeneration', () => ({
  ...jest.requireActual(
    '@cdo/apps/p5lab/spritelab/lab2/ai/images/imageGeneration'
  ),
  downscaleToFit: async (blob: Blob) => blob,
}));

// jsdom's Blob has no arrayBuffer(); every browser this ships to does.
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function () {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(this);
    });
  };
}

// jsdom decodes nothing, and an upload is checked by decoding it. Each test
// that wants a file refused makes this reject instead.
const decodeImage = jest.fn(
  async () => ({close: () => undefined} as unknown as ImageBitmap)
);
globalThis.createImageBitmap =
  decodeImage as unknown as typeof createImageBitmap;

const pngFile = (name = 'My Cat.png', bytes = 4) =>
  new File([new Uint8Array(bytes)], name, {type: 'image/png'});

/**
 * Hands the hidden input a file, as the OS dialog would, and waits for the
 * checking and storing behind it.
 */
/** The input behind the Upload button. It is display:none and carries no
    name, so no query a user could make reaches it. */
function fileInput(container: HTMLElement) {
  // eslint-disable-next-line no-restricted-properties
  return container.querySelector('#file-input') as HTMLInputElement;
}

async function settle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
}

async function pickFile(container: HTMLElement, file: File) {
  await act(async () => {
    fireEvent.change(fileInput(container), {target: {files: [file]}});
  });
  await settle();
}

function renderTab(
  props: Partial<React.ComponentProps<typeof ImagesTab>> = {}
) {
  return render(
    <ImagesTab onDeleteImage={jest.fn()} paneWidth={280} {...props} />
  );
}

// `hidden`: an open menu hides the rest of the page from assistive tech.
const pressed = () =>
  screen
    .queryAllByRole('button', {pressed: true, hidden: true})
    .map(button => button.getAttribute('aria-label'));

describe('ImagesTab', () => {
  beforeEach(() => {
    Object.keys(propsByKey).forEach(key => delete propsByKey[key]);
    Object.keys(params).forEach(key => delete params[key]);
    // These tests use the `pane` presentation of an edited image; the
    // paint-first default has tests of its own below.
    params['images-edited'] = 'pane';
    acceptGenerated.mockReset();
    acceptUploaded.mockReset();
    rateGenerated.mockReset();
    saveEdited.mockReset();
    deleteImage.mockReset();
    delete params.learning;
    endSession.mockReset();
    sceneOverrides = {};
    lastRateResult = undefined;
    labState = {channel: {id: 'c1'}};
    signInState = 'SignedIn';
    moderate.mockReset().mockResolvedValue('safe');
    httpPost.mockClear();
  });

  it('opens a level about one image on the place it will go, and lands it there', async () => {
    propsByKey.k1 = {name: 'Background 1', categories: ['backgrounds']};
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    // No slot until the plus is pressed and the level's kind picked; the
    // other kinds are shown but off, as practice for free play.
    expect(pressed()).toEqual([]);
    expect(screen.getByText('Press + to make a character.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    expect(
      screen
        .getByRole('menuitem', {name: 'Background'})
        .getAttribute('aria-disabled') === 'true'
    ).toBe(true);
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    expect(pressed()).toEqual(['New character']);
    expect(screen.getByRole('img', {name: 'No picture yet'})).toBeTruthy();
    acceptGenerated.mockImplementation(async () => {
      propsByKey.k2 = {name: 'Sprite 1', categories: [], role: 'hero'};
      return 'k2';
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {name: /^land sprite character$/})
      );
    });
    expect(acceptGenerated).toHaveBeenCalledWith(
      {key: null, imageType: 'sprite', subject: 'character'},
      expect.objectContaining({
        filename: expect.stringMatching(/^made-\d+\.png$/),
      })
    );
    expect(pressed()).toEqual(['Sprite 1']);
    expect(screen.queryByRole('button', {name: 'New character'})).toBeNull();
  });

  it('opens on the level image when it already exists', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
    propsByKey.k2 = {name: 'Sprite 2', categories: [], role: 'friend'};
    renderTab({lockedImageType: 'sprite', imageRole: 'friend'});
    expect(pressed()).toEqual(['Sprite 2']);
    expect(screen.getByRole('button', {name: /^land sprite/})).toBeTruthy();
    // The choice stays there: the project's other images are off.
    expect(screen.getByRole('button', {name: 'Sprite 1'})).toBeDisabled();
    expect(screen.getByRole('button', {name: 'Sprite 2'})).toBeEnabled();
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 1'}));
    expect(pressed()).toEqual(['Sprite 2']);
  });

  it('offers the plus again on a level done before, until a new image lands', async () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
    const view = renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    expect(pressed()).toEqual(['Sprite 1']);
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    expect(pressed()).toEqual(['New character']);
    acceptGenerated.mockImplementation(async () => {
      propsByKey.k2 = {name: 'Sprite 2', categories: [], role: 'hero'};
      return 'k2';
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {name: /^land sprite character$/})
      );
    });
    expect(pressed()).toEqual(['Sprite 2']);
    // The host counts the image as made on this visit; the plus then goes.
    view.rerender(
      <ImagesTab
        onDeleteImage={jest.fn()}
        paneWidth={280}
        lockedImageType="sprite"
        imageRole="hero"
        ownImageMade
      />
    );
    expect(screen.queryByRole('button', {name: 'New image'})).toBeNull();
    expect(screen.getByRole('button', {name: 'Sprite 1'})).toBeDisabled();
  });

  it('adds a draft of the kind picked under the plus, one session per image', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    renderTab({editingOffered: true});
    expect(pressed()).toEqual(['Sprite 1']);
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    // Nothing is set up until a kind is picked.
    expect(pressed()).toEqual(['Sprite 1']);
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    expect(pressed()).toEqual(['New character']);
    // The kind is set by the pick.
    expect(
      screen.getByRole('button', {name: 'land sprite character'})
    ).toBeTruthy();
    expect(endSession).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 1'}));
    expect(pressed()).toEqual(['Sprite 1']);
    expect(endSession).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', {name: 'New character'})).toBeNull();
  });

  it('says so where the level has no images left to make', () => {
    renderTab({oneImage: true, ownImageMade: true});
    expect(screen.getByText('This level has no images to make.')).toBeTruthy();
  });

  it('makes one image of any kind where the level names no type', () => {
    const view = renderTab({oneImage: true});
    // No type to narrow the menu, so every kind is offered.
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    expect(
      screen.getByRole('menuitem', {name: 'Background'})
    ).not.toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('menuitem', {name: 'Background'}));
    expect(pressed()).toEqual(['New background']);
    // The host counts any image as the level's own; the plus then goes.
    view.rerender(
      <ImagesTab
        onDeleteImage={jest.fn()}
        paneWidth={280}
        oneImage
        ownImageMade
      />
    );
    expect(screen.queryByRole('button', {name: 'New image'})).toBeNull();
  });

  it('lets a visitor look through the images and change nothing when view only', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    propsByKey.k2 = {name: 'Sprite 2', categories: []};
    renderTab({editingOffered: true, viewOnly: true});
    expect(screen.getByRole('region', {name: 'Images'})).toBeTruthy();
    // Any image can be chosen.
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 2'}));
    expect(pressed()).toEqual(['Sprite 2']);
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 1'}));
    expect(pressed()).toEqual(['Sprite 1']);
    // Nothing that would change one is offered.
    for (const name of [
      'New image',
      'Delete image',
      'Edit this image',
      'Draw my own',
      'land sprite character',
    ]) {
      expect(screen.queryByRole('button', {name})).toBeNull();
    }
  });

  it('makes more than one image of the level kind when one image is off', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
    propsByKey.k2 = {name: 'Background 1', categories: ['backgrounds']};
    renderTab({
      lockedImageType: 'sprite',
      imageRole: 'hero',
      editingOffered: true,
    });
    expect(pressed()).toEqual(['Sprite 1']);
    // The plus stays after the level's image exists, but its menu still
    // offers the level's kind alone.
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    expect(
      screen.getByRole('menuitem', {name: 'Character'})
    ).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menuitem', {name: 'Background'})).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    expect(pressed()).toEqual(['New character']);
    // Other images stay reachable, unlike on a one-image level.
    expect(screen.getByRole('button', {name: 'Background 1'})).toBeEnabled();
  });

  it('keeps the image the student moved to while a new picture was landing', async () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    const {rerender} = renderTab({editingOffered: true});
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    let finish: (key: string) => void = () => {};
    acceptGenerated.mockImplementation(
      () =>
        new Promise<string>(resolve => {
          finish = key => {
            propsByKey.k2 = {name: 'Sprite 2', categories: []};
            resolve(key);
          };
        })
    );
    fireEvent.click(screen.getByRole('button', {name: /^land sprite/}));
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 1'}));
    expect(pressed()).toEqual(['Sprite 1']);
    await act(async () => {
      finish('k2');
    });
    // The student's choice stands. (The store would prompt the next render
    // outside this test.)
    rerender(
      <ImagesTab onDeleteImage={jest.fn()} paneWidth={280} editingOffered />
    );
    expect(screen.getByRole('button', {name: 'Sprite 2'})).toBeTruthy();
    expect(pressed()).toEqual(['Sprite 1']);
  });

  it('leaves Animated on until the student turns it off, and keeps their choice', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    propsByKey.k2 = {name: 'Sprite 2', categories: []};
    renderTab({editingOffered: true});
    // A plain image does not turn it off.
    expect(screen.getByText('animated true')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'animated off'}));
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 2'}));
    expect(screen.getByText('animated false')).toBeTruthy();
  });

  it('holds the list still while a picture is being made', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    propsByKey.k2 = {name: 'Sprite 2', categories: []};
    renderTab({editingOffered: true});
    fireEvent.click(screen.getByRole('button', {name: 'busy on'}));
    const tile = screen.getByRole('button', {
      name: 'Sprite 2',
    }) as HTMLButtonElement;
    expect(tile.disabled).toBe(true);
    expect(
      (screen.getByRole('button', {name: 'New image'}) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole('button', {name: 'Delete image'}) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', {name: 'busy off'}));
    expect(tile.disabled).toBe(false);
  });

  it('closes the tools on a deleted image without saving it', async () => {
    delete params['images-edited'];
    propsByKey.k1 = {name: 'Sprite 1', categories: [], sourceUrl: 'one.png'};
    propsByKey.k2 = {name: 'Sprite 2', categories: [], sourceUrl: 'two.png'};
    const {rerender} = renderTab({editingOffered: true});
    expect(await screen.findByText('canvas')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    fireEvent.click(screen.getByRole('button', {name: 'Delete image'}));
    deleteImage.mockImplementation(() => delete propsByKey.k1);
    fireEvent.click(screen.getByRole('button', {name: 'Delete'}));
    await act(async () => {
      rerender(
        <ImagesTab onDeleteImage={jest.fn()} paneWidth={280} editingOffered />
      );
    });
    expect(pressed()).toEqual(['Sprite 2']);
    // The next image's tools open; the deleted image's pixels never went up.
    expect(await screen.findByText('canvas')).toBeTruthy();
    expect(saveEdited).not.toHaveBeenCalled();
  });

  it('deletes through the list, saves, and moves on to the next image', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    propsByKey.k2 = {name: 'Sprite 2', categories: []};
    const onSaveProjectNow = jest.fn();
    const {rerender} = renderTab({editingOffered: true, onSaveProjectNow});
    fireEvent.click(screen.getByRole('button', {name: 'Delete image'}));
    deleteImage.mockImplementation(() => delete propsByKey.k1);
    fireEvent.click(screen.getByRole('button', {name: 'Delete'}));
    expect(deleteImage).toHaveBeenCalledWith('k1');
    expect(onSaveProjectNow).toHaveBeenCalledTimes(1);
    rerender(
      <ImagesTab onDeleteImage={jest.fn()} paneWidth={280} editingOffered />
    );
    expect(pressed()).toEqual(['Sprite 2']);
  });

  it('draws a new image in free play with every tool, and Done makes it an image', async () => {
    const onDrawingHistory = jest.fn();
    renderTab({editingOffered: true, onDrawingHistory});
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    fireEvent.click(screen.getByRole('button', {name: 'Draw my own'}));
    expect(screen.getByText('4 tools')).toBeTruthy();
    expect(screen.getByText('every color')).toBeTruthy();
    expect(screen.getByText('toolbar')).toBeTruthy();
    const done = screen.getByRole('button', {name: 'Done drawing'});
    expect((done as HTMLButtonElement).disabled).toBe(true);
    // The host hears what undo can do, for its own buttons.
    expect(onDrawingHistory).toHaveBeenLastCalledWith({canUndo: false});
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    expect(onDrawingHistory).toHaveBeenLastCalledWith({canUndo: true});
    saveEdited.mockImplementation(async () => {
      propsByKey.k1 = {name: 'Sprite 1', categories: []};
      return 'k1';
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Done drawing'}));
    });
    expect(saveEdited).toHaveBeenCalledWith(
      {key: null, imageType: 'sprite', subject: 'character'},
      'data:png',
      {pixelGridSize: 1},
      {stillWanted: expect.any(Function)}
    );
    expect(screen.queryByText('canvas')).toBeNull();
    expect(pressed()).toEqual(['Sprite 1']);
    expect(onDrawingHistory).toHaveBeenLastCalledWith(null);
  });

  it("saves a pause after each stroke, so the image is the project's as it is drawn", async () => {
    jest.useFakeTimers();
    const onSaveProjectNow = jest.fn();
    renderTab({editingOffered: true, onSaveProjectNow});
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    fireEvent.click(screen.getByRole('button', {name: 'Draw my own'}));
    saveEdited.mockImplementation(async () => {
      propsByKey.k1 = {name: 'Sprite 1', categories: []};
      return 'k1';
    });
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    expect(saveEdited).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(800);
    });
    // The blank became an image, file and all, and the tools stayed open
    // on it; a pause's save does not save the project at once.
    expect(saveEdited).toHaveBeenCalledTimes(1);
    expect(saveEdited.mock.calls[0][0]).toEqual({
      key: null,
      imageType: 'sprite',
      subject: 'character',
    });
    expect(onSaveProjectNow).not.toHaveBeenCalled();
    expect(screen.getByText('canvas')).toBeTruthy();
    expect(pressed()).toEqual(['Sprite 1']);
    // The next pause saves onto that image.
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    await act(async () => {
      jest.advanceTimersByTime(800);
    });
    expect(saveEdited).toHaveBeenCalledTimes(2);
    expect(saveEdited.mock.calls[1][0]).toEqual({
      key: 'k1',
      imageType: 'sprite',
      subject: 'character',
    });
    // Done, with nothing drawn since that save, saves the project at once.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Done editing'}));
    });
    expect(saveEdited).toHaveBeenCalledTimes(2);
    expect(onSaveProjectNow).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('canvas')).toBeNull();
    jest.useRealTimers();
  });

  it('keeps a stroke made while a save is in flight, saving it after', async () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    fireEvent.click(screen.getByRole('button', {name: 'Edit this image'}));
    let finishFirst: (key: string) => void = () => {};
    saveEdited.mockImplementationOnce(
      () => new Promise<string>(resolve => (finishFirst = resolve))
    );
    saveEdited.mockResolvedValue('k1');
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Done editing'}));
    });
    expect(saveEdited).toHaveBeenCalledTimes(1);
    // Another stroke and Done while the first save is out: it waits.
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Done editing'}));
    });
    expect(saveEdited).toHaveBeenCalledTimes(1);
    expect(screen.getByText('canvas')).toBeTruthy();
    await act(async () => {
      finishFirst('k1');
    });
    expect(saveEdited).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('canvas')).toBeNull();
  });

  it("guards an image that is the student's own work, until Replace image", () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: [], edited: true};
    propsByKey.k2 = {
      name: 'Sprite 2',
      categories: [],
      generation: {imageType: 'sprite', prompt: 'A cat'},
    };
    const {rerender} = renderTab({editingOffered: true});
    // The edited image: its own pane, no words.
    expect(screen.getByText('Your edited image')).toBeTruthy();
    expect(screen.queryByText('words')).toBeNull();
    expect(screen.getByRole('button', {name: 'Edit this image'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Replace image'}));
    expect(screen.getByText('words')).toBeTruthy();
    expect(screen.queryByText('Your edited image')).toBeNull();
    // Leaving the tab and coming back puts the guard up again.
    rerender(
      <ImagesTab
        onDeleteImage={jest.fn()}
        paneWidth={280}
        editingOffered
        active={false}
      />
    );
    rerender(
      <ImagesTab onDeleteImage={jest.fn()} paneWidth={280} editingOffered />
    );
    expect(screen.getByText('Your edited image')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Replace image'}));
    expect(screen.getByText('words')).toBeTruthy();
    // The made image has its words from the start; back on the edited
    // one, the guard is up again.
    fireEvent.click(screen.getByRole('button', {name: 'A cat (Sprite 2)'}));
    expect(screen.getByText('words')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 1'}));
    expect(screen.getByText('Your edited image')).toBeTruthy();
  });

  it('puts the paint tools away while a picture is made over the drawing', async () => {
    delete params['images-edited'];
    propsByKey.k1 = {name: 'Sprite 1', categories: [], sourceUrl: 'one.png'};
    renderTab({editingOffered: true});
    expect(await screen.findByText('canvas')).toBeTruthy();
    expect(screen.getByText('toolbar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'generate on'}));
    expect(screen.getByText('spinner')).toBeTruthy();
    expect(screen.queryByText('toolbar')).toBeNull();
    expect(screen.queryByText('canvas')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'generate off'}));
    expect(screen.getByText('toolbar')).toBeTruthy();
    expect(screen.getByText('canvas')).toBeTruthy();
  });

  it('keeps the tools open when the picture under them is rated', async () => {
    delete params['images-edited'];
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      sourceUrl: 'one.png',
      generation: {imageType: 'sprite', prompt: 'A cat'},
    };
    acceptGenerated.mockImplementation(async (_target, result) => {
      propsByKey.k1 = {...propsByKey.k1, generation: result.generation};
      return 'k1';
    });
    // The verdict goes onto the record alone, as the writer does it.
    rateGenerated.mockImplementation((key: string, verdict: string) => {
      const generation = {...(propsByKey[key].generation as object), verdict};
      propsByKey[key] = {...propsByKey[key], generation};
      return generation;
    });
    const {rerender} = renderTab({editingOffered: true});
    await screen.findByText('canvas');
    const again = () =>
      rerender(
        <ImagesTab onDeleteImage={jest.fn()} paneWidth={280} editingOffered />
      );
    // A picture lands over the drawing: the tools open again on it.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: /^land sprite/}));
    });
    again();
    const canvas = await screen.findByText('canvas');
    // Rating it rewrites its record, not its pixels; the tab sees the
    // record on its next render.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: /^rate sprite/}));
    });
    expect(acceptGenerated).toHaveBeenCalledTimes(1);
    expect(rateGenerated).toHaveBeenCalledWith('k1', 'up');
    again();
    // The same canvas: the tools were never put away.
    expect(screen.getByText('canvas')).toBe(canvas);
    expect(screen.getByText('toolbar')).toBeTruthy();
  });

  it('paints every image in place in free play, the words beside the tools', async () => {
    delete params['images-edited'];
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      edited: true,
      sourceUrl: 'sprite1.png',
    };
    propsByKey.k2 = {
      name: 'Sprite 2',
      categories: [],
      sourceUrl: 'sprite2.png',
      generation: {imageType: 'sprite', prompt: 'A cat'},
    };
    renderTab({editingOffered: true});
    // The edited image opens in the tools, with the words beside them and
    // nothing to finish.
    expect(await screen.findByText('canvas')).toBeTruthy();
    expect(screen.getByText('words')).toBeTruthy();
    expect(screen.queryByRole('button', {name: /^Done/})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Edit this image'})).toBeNull();
    // So does the made one: the student can draw on it or make a picture
    // over it.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'A cat (Sprite 2)'}));
    });
    expect(screen.getByText('canvas')).toBeTruthy();
    expect(screen.getByText('words')).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Edit this image'})).toBeNull();
  });

  it('lists only the kinds of image the level names', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    propsByKey.k2 = {name: 'Background 1', categories: ['backgrounds']};
    const first = renderTab({editingOffered: true});
    expect(screen.getByRole('button', {name: 'Background 1'})).toBeTruthy();
    first.unmount();
    renderTab({editingOffered: true, imageKinds: ['sprite']});
    expect(screen.getByRole('button', {name: 'Sprite 1'})).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Background 1'})).toBeNull();
  });

  it('offers no New button and no delete button when the level says so', () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    const {unmount} = renderTab({
      editingOffered: true,
      noNewImages: true,
      noDeletingImages: true,
    });
    expect(screen.queryByRole('button', {name: 'New image'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Delete image'})).toBeNull();
    // The image is still there to work on.
    expect(screen.getByRole('button', {name: 'Sprite 1'})).toBeTruthy();
    unmount();

    // Each option removes only its own button.
    renderTab({editingOffered: true, noNewImages: true});
    expect(screen.queryByRole('button', {name: 'New image'})).toBeNull();
    expect(screen.getByRole('button', {name: 'Delete image'})).toBeTruthy();
  });

  it('offers the limited paint tools on a level that asks for them', async () => {
    delete params['images-edited'];
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      edited: true,
      sourceUrl: 'sprite1.png',
    };
    const {unmount} = renderTab({
      editingOffered: true,
      limitedPaintTools: true,
    });
    expect(await screen.findByText('canvas')).toBeTruthy();
    expect(screen.getByText('1 brush sizes')).toBeTruthy();
    unmount();

    // Without the option the tools are the ones free play offers.
    const freePlay = renderTab({editingOffered: true});
    expect(await screen.findByText('canvas')).toBeTruthy();
    expect(screen.getByText('3 brush sizes')).toBeTruthy();
    freePlay.unmount();

    // That holds on a level about one image too.
    propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    fireEvent.click(screen.getByRole('button', {name: 'Edit this image'}));
    expect(screen.getByText('3 brush sizes')).toBeTruthy();
  });

  it("switches to another image's tools without a gap, saving the last one behind", async () => {
    delete params['images-edited'];
    propsByKey.k1 = {name: 'Sprite 1', categories: [], sourceUrl: 'one.png'};
    propsByKey.k2 = {name: 'Sprite 2', categories: [], sourceUrl: 'two.png'};
    let finishFirst: (key: string) => void = () => {};
    saveEdited.mockImplementationOnce(
      () => new Promise<string>(resolve => (finishFirst = resolve))
    );
    renderTab({editingOffered: true});
    expect(await screen.findByText('canvas')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    // The next image: the canvas stays up while its picture is decoded,
    // then its tools take over, while the first image's last pixels are
    // saved.
    fireEvent.click(screen.getByRole('button', {name: 'Sprite 2'}));
    expect(screen.getByText('canvas')).toBeTruthy();
    await act(async () => {});
    expect(screen.getByText('canvas')).toBeTruthy();
    expect(saveEdited).toHaveBeenCalledTimes(1);
    expect(saveEdited.mock.calls[0][0]).toEqual({
      key: 'k1',
      imageType: 'sprite',
      subject: undefined,
    });
    expect(pressed()).toEqual(['Sprite 2']);
    finishFirst('k1');
  });

  it('opens the tools on a new image in free play without a button, with the words beside them', async () => {
    delete params['images-edited'];
    renderTab({editingOffered: true});
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    expect(await screen.findByText('canvas')).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Draw my own'})).toBeNull();
    expect(screen.getByText('words')).toBeTruthy();
    expect(screen.queryByRole('button', {name: /^Done/})).toBeNull();
  });

  it('keeps the words beside the tools while an image is edited, and Done editing closes the tools', async () => {
    delete params['images-edited'];
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      role: 'hero',
      edited: true,
      sourceUrl: 'sprite1.png',
    };
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    expect(screen.queryByText('canvas')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Edit this image'}));
    expect(await screen.findByText('canvas')).toBeTruthy();
    expect(screen.getByText('words')).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Edit this image'})).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Done editing'}));
    });
    expect(screen.queryByText('canvas')).toBeNull();
    expect(screen.getByText('words')).toBeTruthy();
  });

  it('answers a rating of an edited picture without storing the generated picture again', async () => {
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      role: 'hero',
      edited: true,
      sourceUrl: 'sprite1.png',
    };
    // An edited picture has no generation record to write the verdict to.
    rateGenerated.mockReturnValue(undefined);
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: /^rate sprite/}));
    });
    // True tells the scene not to fall back to storing its own copy.
    expect(lastRateResult).toBe(true);
    expect(acceptGenerated).not.toHaveBeenCalled();
  });

  it('shows the stored image and no rating question once the picture has been edited', () => {
    sceneOverrides = {
      frameFilled: true,
      frame: <span>scene copy</span>,
      rating: {
        ref: jest.fn(),
        offered: true,
        required: false,
        verdict: null,
        judge: jest.fn(),
        explain: jest.fn(),
        dismiss: jest.fn(),
      },
    };
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      role: 'hero',
      sourceUrl: 'sprite1.png',
      generation: {imageType: 'sprite', prompt: 'A cat'},
    };
    const first = renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    // Unedited: the scene's copy of the picture and its question show.
    expect(screen.getByText('scene copy')).toBeTruthy();
    expect(screen.getByText('How did AI do?')).toBeTruthy();
    first.unmount();
    propsByKey.k1 = {...propsByKey.k1, generation: undefined, edited: true};
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    expect(screen.queryByText('scene copy')).toBeNull();
    expect(screen.queryByText('How did AI do?')).toBeNull();
  });

  it('holds Edit this image until a required rating has been given', () => {
    const rating = {
      ref: jest.fn(),
      offered: true,
      required: true,
      verdict: null,
      judge: jest.fn(),
      explain: jest.fn(),
      dismiss: jest.fn(),
    };
    sceneOverrides = {
      frameFilled: true,
      frame: <span>scene copy</span>,
      rating,
    };
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      role: 'hero',
      sourceUrl: 'sprite1.png',
      generation: {imageType: 'sprite', prompt: 'A cat'},
    };
    const first = renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    const edit = () =>
      screen.getByRole('button', {
        name: 'Edit this image',
      }) as HTMLButtonElement;
    expect(edit().disabled).toBe(true);
    first.unmount();
    sceneOverrides = {...sceneOverrides, rating: {...rating, verdict: 'up'}};
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    expect(edit().disabled).toBe(false);
  });

  it('keeps the words under an edited image when the parameter asks', () => {
    params['images-edited'] = 'generate';
    propsByKey.k1 = {name: 'Sprite 1', categories: [], edited: true};
    renderTab({editingOffered: true});
    expect(screen.getByText('words')).toBeTruthy();
    expect(screen.queryByText('Your edited image')).toBeNull();
  });

  it('edits an image with a fixed set of colors on a one-image level, saving when the tab is left', async () => {
    propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
    const {rerender} = renderTab({
      lockedImageType: 'sprite',
      limitedPaintTools: true,
      imageRole: 'hero',
    });
    fireEvent.click(screen.getByRole('button', {name: 'Edit this image'}));
    // The eyedropper is among the tools; the colors are the fixed swatches.
    expect(screen.getByText('4 tools')).toBeTruthy();
    expect(screen.getByText('20 colors')).toBeTruthy();
    expect(screen.getByText('starts on 41 173 255 255')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    saveEdited.mockResolvedValue('k1');
    await act(async () => {
      rerender(
        <ImagesTab
          onDeleteImage={jest.fn()}
          paneWidth={280}
          lockedImageType="sprite"
          imageRole="hero"
          active={false}
        />
      );
    });
    expect(saveEdited).toHaveBeenCalledTimes(1);
    expect(saveEdited.mock.calls[0][0]).toEqual({
      key: 'k1',
      imageType: 'sprite',
      subject: undefined,
    });
    // Leaving the tab is Done: the strokes are kept and the tools close.
    expect(screen.queryByText('canvas')).toBeNull();
  });

  it('tells how the first picture was made as soon as it is ready on a level that asks, once', async () => {
    renderTab({lockedImageType: 'sprite', imageRole: 'hero', learning: true});
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    acceptGenerated.mockImplementation(async () => {
      propsByKey.k2 = {name: 'Sprite 1', categories: [], role: 'hero'};
      return 'k2';
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {name: /^land sprite character$/})
      );
    });
    const dialog = screen.getByRole('dialog', {
      name: 'How AI made your image',
    });
    expect(dialog).toBeTruthy();
    expect(screen.queryByRole('button', {name: /close/i})).toBeNull();
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole('button', {name: 'Next'}));
    }
    fireEvent.click(screen.getByRole('button', {name: 'Got it'}));
    expect(screen.queryByRole('dialog')).toBeNull();
    // Told once: the next picture of the kind passes quietly.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: /^land sprite$/}));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('tells the story of an image opened again, from Behind the scenes', () => {
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      sourceUrl: 'one.png',
      generation: {imageType: 'sprite', prompt: 'A cat'},
    };
    renderTab();
    fireEvent.click(screen.getByRole('button', {name: 'Behind the scenes'}));
    fireEvent.click(screen.getByRole('button', {name: 'How AI made this'}));
    expect(
      screen.getByRole('dialog', {name: 'How AI made your image'})
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Next'}));
    expect(screen.getByText('“A cat”')).toBeTruthy();
    // Asked for, so it closes unread.
    fireEvent.click(screen.getByRole('button', {name: 'Close modal'}));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('holds the story while the tab is away, and tells it on return', async () => {
    const {rerender} = renderTab({
      lockedImageType: 'sprite',
      imageRole: 'hero',
      learning: true,
    });
    fireEvent.click(screen.getByRole('button', {name: 'New image'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Character'}));
    acceptGenerated.mockImplementation(async () => {
      propsByKey.k2 = {name: 'Sprite 1', categories: [], role: 'hero'};
      return 'k2';
    });
    const away = (active: boolean) =>
      rerender(
        <ImagesTab
          onDeleteImage={jest.fn()}
          paneWidth={280}
          lockedImageType="sprite"
          imageRole="hero"
          learning
          active={active}
        />
      );
    // The picture becomes ready while the student is on another tab.
    away(false);
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {name: /^land sprite character$/})
      );
    });
    // Not over another tab.
    expect(screen.queryByRole('dialog')).toBeNull();
    away(true);
    expect(
      screen.getByRole('dialog', {name: 'How AI made your image'})
    ).toBeTruthy();
  });

  it('tells the story after every picture when the parameter asks', async () => {
    params.learning = 'always';
    propsByKey.k1 = {name: 'Sprite 1', categories: []};
    renderTab({editingOffered: true});
    acceptGenerated.mockResolvedValue('k1');
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: /^land sprite/}));
      });
      expect(
        screen.getByRole('dialog', {name: 'How AI made your image'})
      ).toBeTruthy();
      for (let step = 0; step < 4; step++) {
        fireEvent.click(screen.getByRole('button', {name: 'Next'}));
      }
      fireEvent.click(screen.getByRole('button', {name: 'Got it'}));
    }
  });

  it("shows a character set's frames before editing, and opens the tools on the picked one", async () => {
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      role: 'hero',
      sourceUrl: 'sheet.png',
      frameSize: {x: 64, y: 64},
      pixelGridSize: 1,
      poses: CHARACTER_STRIP_POSES,
    };
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    // The row stands under the frame with the standing frame chosen.
    expect(screen.getByRole('group', {name: 'Frames'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Standing'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    // The set's tile in the list plays the chosen frame's pose; no frame
    // tile plays.
    const playing = () =>
      screen
        .getByRole('button', {name: 'Sprite 1'})
        .querySelector('canvas[aria-label="Animation preview"]')
        ?.getAttribute('data-only');
    expect(playing()).toBe('stand-right');
    expect(
      screen
        .getByRole('group', {name: 'Frames'})
        .querySelector('canvas[aria-label="Animation preview"]')
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Walk'}));
    expect(screen.getByRole('button', {name: 'Walk'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(playing()).toBe('walk-right');
    expect(cutFrame).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Edit this image'}));
    });
    expect(cutFrame).toHaveBeenCalledWith('sheet.png', {x: 64, y: 64}, 2);
    expect(screen.getByRole('button', {name: 'Walk'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    // A frame picked while the tools are open stays picked after Done.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Jump up'}));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: /^Done/}));
    });
    expect(screen.queryByText('Edit the jump up frame.')).toBeNull();
    expect(screen.getByRole('button', {name: 'Jump up'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(playing()).toBe('jump-right');
  });

  it('opens an AI-made set in the tools on the picked frame too', async () => {
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      role: 'hero',
      sourceUrl: 'sheet.png',
      frameSize: {x: 64, y: 64},
      pixelGridSize: 1,
      poses: CHARACTER_STRIP_POSES,
      generation: {imageType: 'sprite', prompt: 'A cat'},
    };
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    fireEvent.click(screen.getByRole('button', {name: 'Jump down'}));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Edit this image'}));
    });
    expect(cutFrame).toHaveBeenCalledWith('sheet.png', {x: 64, y: 64}, 4);
    expect(screen.getByRole('button', {name: 'Jump down'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('edits a character set one frame at a time, opening on the standing frame', async () => {
    propsByKey.k1 = {
      name: 'Sprite 1',
      categories: [],
      role: 'hero',
      sourceUrl: 'sheet.png',
      frameSize: {x: 64, y: 64},
      pixelGridSize: 1,
      poses: CHARACTER_STRIP_POSES,
    };
    renderTab({lockedImageType: 'sprite', imageRole: 'hero'});
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Edit this image'}));
    });
    expect(cutFrame).toHaveBeenCalledWith('sheet.png', {x: 64, y: 64}, 1);
    expect(screen.getByText('grid 1')).toBeTruthy();
    expect(screen.getByRole('group', {name: 'Frames'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Standing'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    // A stroke, then another frame: the drawn frame goes back first.
    fireEvent.click(screen.getByRole('button', {name: 'stroke'}));
    saveEdited.mockResolvedValue('k1');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Walk'}));
    });
    expect(replaceFrame).toHaveBeenCalledWith(
      'sheet.png',
      {x: 64, y: 64},
      1,
      'data:png'
    );
    expect(saveEdited.mock.calls[0][1]).toBe('sheet.png+1:data:png');
    expect(screen.getByRole('button', {name: 'Walk'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(cutFrame).toHaveBeenLastCalledWith(
      'sheet.png+1:data:png',
      {x: 64, y: 64},
      2
    );
  });

  describe('uploading a picture', () => {
    it('offers no upload unless the level allows it', () => {
      renderTab({editingOffered: true});
      expect(screen.queryByRole('button', {name: 'Upload image'})).toBeNull();
    });

    // One image is one image however it was made, so the upload goes when
    // the plus does.
    it('stops offering uploads once the level has its own image', () => {
      propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
      renderTab({
        lockedImageType: 'sprite',
        imageRole: 'hero',
        ownImageMade: true,
        enableImageUpload: true,
      });
      expect(screen.queryByRole('button', {name: 'New image'})).toBeNull();
      expect(screen.queryByRole('button', {name: 'Upload image'})).toBeNull();
    });

    it('keeps offering uploads in free play, image or no image', () => {
      propsByKey.k1 = {name: 'Sprite 1', categories: [], role: 'hero'};
      renderTab({
        editingOffered: true,
        ownImageMade: true,
        enableImageUpload: true,
      });
      expect(screen.getByRole('button', {name: 'Upload image'})).toBeTruthy();
    });

    it('says why instead of picking a file when uploads are blocked', () => {
      renderTab({
        editingOffered: true,
        enableImageUpload: true,
        uploadsBlocked: true,
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      expect(screen.queryByRole('menu')).toBeNull();
      expect(screen.getByRole('dialog').textContent).toContain(
        'Uploads Disabled'
      );
    });

    it('stores a picked file as the kind the student chose', async () => {
      const onSaveProjectNow = jest.fn();
      const {container} = renderTab({
        editingOffered: true,
        enableImageUpload: true,
        onSaveProjectNow,
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      fireEvent.click(screen.getByRole('menuitem', {name: 'Upload a block'}));
      acceptUploaded.mockImplementation(async () => {
        propsByKey.k1 = {name: 'Block 1', categories: ['blocks']};
        return 'k1';
      });
      await pickFile(container, pngFile());
      expect(acceptUploaded).toHaveBeenCalledWith(
        {key: null, imageType: 'block', subject: undefined},
        expect.objectContaining({
          mediaType: 'image/png',
          filename: expect.stringMatching(/^upload_my_cat_\d+\.png$/),
        })
      );
      expect(onSaveProjectNow).toHaveBeenCalled();
      expect(pressed()).toEqual(['Block 1']);
    });

    it("takes the level's own kind without asking", async () => {
      const {container} = renderTab({
        lockedImageType: 'background',
        enableImageUpload: true,
      });
      acceptUploaded.mockImplementation(async () => {
        propsByKey.k1 = {name: 'Background 1', categories: ['backgrounds']};
        return 'k1';
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      expect(screen.queryByRole('menu')).toBeNull();
      await pickFile(container, pngFile());
      expect(acceptUploaded).toHaveBeenCalledTimes(1);
      expect(acceptUploaded.mock.calls[0][0]).toEqual({
        key: null,
        imageType: 'background',
        subject: undefined,
      });
    });

    it('holds the list still while an upload is in flight', async () => {
      let finish: (key: string) => void = () => undefined;
      acceptUploaded.mockImplementation(
        () =>
          new Promise<string>(resolve => {
            finish = resolve;
          })
      );
      const {container} = renderTab({
        editingOffered: true,
        enableImageUpload: true,
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      fireEvent.click(
        screen.getByRole('menuitem', {name: 'Upload a character'})
      );
      await act(async () => {
        fireEvent.change(fileInput(container), {target: {files: [pngFile()]}});
      });
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
      });
      expect(screen.getByRole('button', {name: 'New image'})).toBeDisabled();
      await act(async () => {
        propsByKey.k2 = {name: 'Sprite 2', categories: []};
        finish('k2');
      });
      expect(screen.getByRole('button', {name: 'New image'})).toBeEnabled();
    });

    it('removes failure alert after 10 seconds', async () => {
      // Timers still run on their own, so picking the file works as it does
      // everywhere else here; only the ten second wait is skipped.
      jest.useFakeTimers({advanceTimers: true});
      try {
        const {container} = renderTab({
          editingOffered: true,
          enableImageUpload: true,
        });
        fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
        fireEvent.click(
          screen.getByRole('menuitem', {name: 'Upload a character'})
        );
        await pickFile(container, pngFile('Huge.png', 6 * 1024 * 1024));
        expect(screen.getByRole('alert')).toBeTruthy();
        act(() => {
          jest.advanceTimersByTime(10_000);
        });
        expect(screen.queryByRole('alert')).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });

    it('refuses a file too big to upload, and says so', async () => {
      const {container} = renderTab({
        editingOffered: true,
        enableImageUpload: true,
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      fireEvent.click(
        screen.getByRole('menuitem', {name: 'Upload a character'})
      );
      reportUploadFailure.mockClear();
      await pickFile(container, pngFile('Huge.png', 6 * 1024 * 1024));
      expect(acceptUploaded).not.toHaveBeenCalled();
      expect(screen.getByRole('alert').textContent).toMatch(/too big/);
      expect(reportUploadFailure).toHaveBeenCalledWith({
        picture: 'uploaded',
        reason: 'tooBig',
      });
    });

    it('refuses a file of a kind that cannot be used', async () => {
      const {container} = renderTab({
        editingOffered: true,
        enableImageUpload: true,
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      fireEvent.click(
        screen.getByRole('menuitem', {name: 'Upload a character'})
      );
      await pickFile(
        container,
        new File(['x'], 'cat.gif', {type: 'image/gif'})
      );
      expect(acceptUploaded).not.toHaveBeenCalled();
      expect(screen.getByRole('alert').textContent).toMatch(/can't be used/);
    });

    // A renamed .txt is reported as image/png, so only decoding tells.
    it('refuses a file that holds no picture, uploading nothing', async () => {
      decodeImage.mockRejectedValueOnce(new Error('not an image'));
      const {container} = renderTab({
        editingOffered: true,
        enableImageUpload: true,
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      fireEvent.click(
        screen.getByRole('menuitem', {name: 'Upload a character'})
      );
      await pickFile(container, pngFile('Notes.png'));
      expect(acceptUploaded).not.toHaveBeenCalled();
      expect(screen.getByRole('alert').textContent).toMatch(/can't be used/);
    });

    it('moves the paint tools onto the uploaded picture', async () => {
      delete params['images-edited'];
      propsByKey.k1 = {
        name: 'Sprite 1',
        categories: [],
        sourceUrl: 'sprite1.png',
      };
      const {container} = renderTab({
        editingOffered: true,
        enableImageUpload: true,
      });
      expect(await screen.findByText('drawing sprite1.png')).toBeTruthy();
      acceptUploaded.mockImplementation(async () => {
        propsByKey.k2 = {
          name: 'Block 1',
          categories: ['blocks'],
          sourceUrl: 'uploaded.png',
        };
        return 'k2';
      });
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      fireEvent.click(screen.getByRole('menuitem', {name: 'Upload a block'}));
      await pickFile(container, pngFile());
      expect(pressed()).toEqual(['Block 1']);
      expect(await screen.findByText('drawing uploaded.png')).toBeTruthy();
    });

    const pickCharacter = async (file = pngFile()) => {
      const view = renderTab({editingOffered: true, enableImageUpload: true});
      fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
      fireEvent.click(
        screen.getByRole('menuitem', {name: 'Upload a character'})
      );
      await pickFile(view.container, file);
      return view;
    };

    it('checks the picture as picked, before storing anything', async () => {
      moderate.mockImplementation(async () => {
        expect(acceptUploaded).not.toHaveBeenCalled();
        return 'safe';
      });
      await pickCharacter();
      expect(moderate).toHaveBeenCalledWith(
        expect.objectContaining({name: 'My Cat.png', type: 'image/png'}),
        'spritelab',
        {uploaderType: 'SpriteLab2'}
      );
      expect(acceptUploaded).toHaveBeenCalled();
    });

    it('stores the picture when the check cannot be made', async () => {
      moderate.mockResolvedValue('error');
      await pickCharacter();
      expect(acceptUploaded).toHaveBeenCalled();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('stores nothing until the student answers for a flagged picture', async () => {
      moderate.mockResolvedValue('flagged');
      await pickCharacter();
      expect(
        screen.getByText('Warning: Inappropriate Image')
      ).toBeInTheDocument();
      expect(acceptUploaded).not.toHaveBeenCalled();
      // The warning blocks a second pick: there is one pending slot for it.
      expect(
        screen.getByRole('button', {name: 'Upload image', hidden: true})
      ).toBeDisabled();
    });

    it('stores a flagged picture the student keeps, and flags the project', async () => {
      moderate.mockResolvedValue('flagged');
      acceptUploaded.mockImplementation(async () => {
        propsByKey.k1 = {name: 'Sprite 1', categories: []};
        return 'k1';
      });
      await pickCharacter();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: /^accept$/i}));
      });
      await settle();
      expect(acceptUploaded).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({flagged: true})
      );
      expect(httpPost).toHaveBeenCalledWith(
        '/v3/channels/c1/abuse/image',
        JSON.stringify({type: 'flag'}),
        true,
        expect.anything()
      );
    });

    it('stores nothing when the student turns down a flagged picture', async () => {
      moderate.mockResolvedValue('flagged');
      await pickCharacter();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: /^cancel$/i}));
      });
      await settle();
      expect(acceptUploaded).not.toHaveBeenCalled();
      expect(httpPost).not.toHaveBeenCalledWith(
        '/v3/channels/c1/abuse/image',
        expect.anything(),
        expect.anything(),
        expect.anything()
      );
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByRole('button', {name: 'Upload image'})).toBeEnabled();
      // Focus goes back to the button that opened the file dialog, which the
      // dialog's disableRestoreFocus would otherwise have dropped.
      expect(document.activeElement).toBe(
        screen.getByRole('button', {name: 'Upload image'})
      );
    });

    it('leaves the project unflagged when storing an accepted picture fails', async () => {
      moderate.mockResolvedValue('flagged');
      acceptUploaded.mockRejectedValue(new Error('no'));
      await pickCharacter();
      reportUploadFailure.mockClear();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: /^accept$/i}));
      });
      await settle();
      expect(screen.getByRole('alert').textContent).toMatch(
        /couldn't be added/
      );
      expect(reportUploadFailure).toHaveBeenCalledWith({
        picture: 'uploaded',
        reason: 'failed',
        error: new Error('no'),
      });
      expect(httpPost).not.toHaveBeenCalledWith(
        '/v3/channels/c1/abuse/image',
        expect.anything(),
        expect.anything(),
        expect.anything()
      );
    });

    it('offers a signed-out student no way to keep a flagged picture', async () => {
      signInState = 'SignedOut';
      moderate.mockResolvedValue('flagged');
      await pickCharacter();
      expect(screen.queryByRole('button', {name: /^accept$/i})).toBeNull();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: /^ok$/i}));
      });
      await settle();
      expect(acceptUploaded).not.toHaveBeenCalled();
      expect(httpPost).not.toHaveBeenCalledWith(
        '/v3/channels/c1/abuse/image',
        expect.anything(),
        expect.anything(),
        expect.anything()
      );
      expect(screen.getByRole('button', {name: 'Upload image'})).toBeEnabled();
    });

    it('checks nothing it has already refused for its size', async () => {
      await pickCharacter(pngFile('Huge.png', 6 * 1024 * 1024));
      expect(moderate).not.toHaveBeenCalled();
    });

    it('checks nothing that holds no picture', async () => {
      decodeImage.mockRejectedValueOnce(new Error('not an image'));
      await pickCharacter(pngFile('Notes.png'));
      expect(moderate).not.toHaveBeenCalled();
    });

    it('checks nothing when there is no project to flag', async () => {
      labState = {};
      await pickCharacter();
      expect(moderate).not.toHaveBeenCalled();
      expect(acceptUploaded).toHaveBeenCalled();
    });

    describe('the upload rules', () => {
      const RULES_TITLE = 'To upload images, you must agree to these rules:';
      const NO_PII = 'I will not upload images with personal information.';
      const NO_REMIX = 'This project can not be remixed.';

      function pressUpload() {
        fireEvent.click(screen.getByRole('button', {name: 'Upload image'}));
        fireEvent.click(screen.getByRole('menuitem', {name: 'Upload a block'}));
      }

      function tick(name: string) {
        fireEvent.click(screen.getByRole('checkbox', {name}));
      }

      it('holds the file picker shut until a student agrees', async () => {
        const onConfirm = jest.fn();
        const {container} = renderTab({
          editingOffered: true,
          enableImageUpload: true,
          uploadWarningSettings: {
            alreadyAgreed: false,
            isTeacher: false,
            onConfirm,
          },
        });
        const opened = jest.spyOn(fileInput(container), 'click');
        pressUpload();
        expect(screen.getByText(RULES_TITLE)).toBeTruthy();
        expect(opened).not.toHaveBeenCalled();
        expect(screen.getByRole('button', {name: 'OK'})).toBeDisabled();
        tick(NO_PII);
        tick(NO_REMIX);
        fireEvent.click(screen.getByRole('button', {name: 'OK'}));
        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(opened).toHaveBeenCalledTimes(1);
        acceptUploaded.mockImplementation(async () => {
          propsByKey.k1 = {name: 'Block 1', categories: ['blocks']};
          return 'k1';
        });
        await pickFile(container, pngFile());
        expect(acceptUploaded.mock.calls[0][0]).toEqual({
          key: null,
          imageType: 'block',
          subject: undefined,
        });
      });

      it('asks a teacher for the shorter agreement', () => {
        renderTab({
          editingOffered: true,
          enableImageUpload: true,
          uploadWarningSettings: {
            alreadyAgreed: false,
            isTeacher: true,
            onConfirm: jest.fn(),
          },
        });
        pressUpload();
        expect(screen.getByRole('checkbox', {name: NO_PII})).toBeTruthy();
        expect(screen.queryByRole('checkbox', {name: NO_REMIX})).toBeNull();
        tick(NO_PII);
        expect(screen.getByRole('button', {name: 'OK'})).toBeEnabled();
      });

      it('records nothing and uploads nothing when the rules are refused', () => {
        const onConfirm = jest.fn();
        const {container} = renderTab({
          editingOffered: true,
          enableImageUpload: true,
          uploadWarningSettings: {
            alreadyAgreed: false,
            isTeacher: false,
            onConfirm,
          },
        });
        const opened = jest.spyOn(fileInput(container), 'click');
        pressUpload();
        fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));
        expect(screen.queryByText(RULES_TITLE)).toBeNull();
        expect(onConfirm).not.toHaveBeenCalled();
        expect(opened).not.toHaveBeenCalled();
      });

      it('stops asking once the project has agreed', async () => {
        const {container} = renderTab({
          editingOffered: true,
          enableImageUpload: true,
          uploadWarningSettings: {
            alreadyAgreed: true,
            isTeacher: false,
            onConfirm: jest.fn(),
          },
        });
        acceptUploaded.mockImplementation(async () => {
          propsByKey.k1 = {name: 'Block 1', categories: ['blocks']};
          return 'k1';
        });
        pressUpload();
        expect(screen.queryByText(RULES_TITLE)).toBeNull();
        await pickFile(container, pngFile());
        expect(acceptUploaded).toHaveBeenCalledTimes(1);
      });
    });
  });
});
