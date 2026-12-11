// The palette: everything the project can draw, in one place.
//
// A spritesheet is taken apart, so choosing a drawing is one question rather
// than two ("which picture", then "which cell of it"). The tiles carry no text
// — the names are there for a screen reader, which is what these tests read.

import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {GeneratedPicture} from '../generate/imageGenerator';
import type {SheetFile} from '../sheetFile';
import {SpritePickerDialog} from '../SpritePickerDialog';

const SHEET: SheetFile = {type: 'sheet', cell: {width: 32, height: 32}};

/** An image of `columns` cells in a row, as far as the palette can tell. */
const image = (columns: number): HTMLImageElement =>
  ({width: columns * 32, height: 32, src: 'data:,'}) as HTMLImageElement;

/** A generator that answers at once, so the tests are about the flow. */
const DRAWN: GeneratedPicture[] = [
  {name: 'crab', dataUrl: 'data:image/png;base64,AAAA', mediaType: 'image/png'},
];
const draw = vi.fn(async () => DRAWN);
const onKeep = vi.fn(async () => 'crab.png');

/** The palette with the fourth way in behind its tile. */
const canDraw = () => ({drawing: {kind: 'fixture' as const, draw}, onKeep});

/** Open the panel, ask for a picture, and wait for one. */
const drawOne = async () => {
  fireEvent.click(screen.getByRole('button', {name: 'Describe'}));
  fireEvent.change(screen.getByLabelText('Describe a picture'), {
    target: {value: 'a purple crab'},
  });
  fireEvent.click(screen.getByRole('button', {name: /^Draw$/}));
  await screen.findByRole('button', {name: 'Keep this one'});
};

beforeEach(() => vi.clearAllMocks());

const open = (
  props: Partial<React.ComponentProps<typeof SpritePickerDialog>> = {},
) =>
  render(
    <SpritePickerDialog
      sprites={['player.png', 'coinSpin.png']}
      images={{'player.png': image(1), 'coinSpin.png': image(6)}}
      sheets={{'coinSpin.png': SHEET}}
      onPick={vi.fn()}
      onImport={vi.fn()}
      onCancel={vi.fn()}
      {...props}
    />,
  );

describe('SpritePickerDialog', () => {
  it('shows a picture once and a spritesheet as its cells', () => {
    open();

    // One tile for the picture, six for the strip — and no second question.
    expect(
      screen.getByRole('button', {name: 'player.png'}),
    ).toBeInTheDocument();
    for (let n = 1; n <= 6; n++) {
      expect(
        screen.getByRole('button', {name: `coinSpin.png, cell ${n}`}),
      ).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button', {pressed: false})).toHaveLength(7);
  });

  it('hands back the cell it was told to show', () => {
    const onPick = vi.fn();
    open({onPick});

    fireEvent.click(screen.getByRole('button', {name: 'coinSpin.png, cell 4'}));
    fireEvent.click(screen.getByRole('button', {name: 'Use this picture'}));

    expect(onPick).toHaveBeenCalledWith({
      sprite: 'coinSpin.png',
      cell: 3,
      rect: {x: 96, y: 0, width: 32, height: 32},
    });
  });

  it('hands back a whole picture with no cell at all', () => {
    const onPick = vi.fn();
    open({onPick});

    fireEvent.dblClick(screen.getByRole('button', {name: 'player.png'}));

    expect(onPick).toHaveBeenCalledWith({
      sprite: 'player.png',
      cell: undefined,
      rect: undefined,
    });
  });

  it('starts on the tile that is drawn now', () => {
    open({current: {sprite: 'coinSpin.png', cell: 2}});

    expect(
      screen.getByRole('button', {name: 'coinSpin.png, cell 3'}),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', {name: 'Use this picture'}),
    ).toBeEnabled();
  });

  it('opens with focus on the tile that is drawn now', () => {
    open({current: {sprite: 'coinSpin.png', cell: 2}});

    expect(document.activeElement).toBe(
      screen.getByRole('button', {name: 'coinSpin.png, cell 3'}),
    );
  });

  it('leaves focus where the learner took it when the picture decodes late', () => {
    const {rerender} = render(
      <SpritePickerDialog
        sprites={['player.png']}
        images={{}}
        sheets={{}}
        current={{sprite: 'player.png'}}
        onPick={vi.fn()}
        onImport={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    screen.getByRole('button', {name: 'Cancel'}).focus();

    rerender(
      <SpritePickerDialog
        sprites={['player.png']}
        images={{'player.png': image(1)}}
        sheets={{}}
        current={{sprite: 'player.png'}}
        onPick={vi.fn()}
        onImport={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', {name: 'Cancel'}),
    );
  });

  it('is one tab stop, moved in by the arrows and Home and End', () => {
    open({current: {sprite: 'coinSpin.png', cell: 2}});
    const tile = (name: string) => screen.getByRole('button', {name});

    expect(tile('coinSpin.png, cell 3')).toHaveAttribute('tabindex', '0');
    expect(tile('player.png')).toHaveAttribute('tabindex', '-1');
    expect(tile('Import')).not.toHaveAttribute('tabindex', '-1');

    fireEvent.keyDown(document.activeElement!, {key: 'ArrowRight'});
    expect(document.activeElement).toBe(tile('coinSpin.png, cell 4'));
    expect(tile('coinSpin.png, cell 4')).toHaveAttribute('tabindex', '0');
    expect(tile('coinSpin.png, cell 3')).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(document.activeElement!, {key: 'Home'});
    expect(document.activeElement).toBe(tile('player.png'));
    fireEvent.keyDown(document.activeElement!, {key: 'End'});
    expect(document.activeElement).toBe(tile('coinSpin.png, cell 6'));
    // Moving is not choosing.
    expect(tile('coinSpin.png, cell 3')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('waits for the primary button rather than picking on a click', () => {
    const onPick = vi.fn();
    open({onPick});

    fireEvent.click(screen.getByRole('button', {name: 'player.png'}));
    expect(onPick).not.toHaveBeenCalled();
  });

  it('leads to the library, and says when there is nothing yet', () => {
    // In the GRID, where the eye already is: noticing you want another picture
    // happens while you are looking at the ones you have.
    const onImport = vi.fn();
    open({sprites: [], images: {}, onImport});

    expect(screen.getByText(/no pictures yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Import'}));
    expect(onImport).toHaveBeenCalled();
  });

  it('offers the other two ways only when there are two ways', () => {
    // A blank one to draw on and a file off this machine are the file menus'
    // to offer; a picker opened where neither makes sense has neither.
    const onNew = vi.fn();
    const onUpload = vi.fn();
    open({onNew, onUpload});

    screen.getByRole('button', {name: 'New'}).click();
    screen.getByRole('button', {name: 'Upload'}).click();
    expect(onNew).toHaveBeenCalled();
    expect(onUpload).toHaveBeenCalled();
  });

  it('leaves out an image that has not decoded', () => {
    // Nothing to look at is nothing to choose; it appears when it arrives.
    open({images: {'player.png': image(1)}});

    expect(
      screen.getByRole('button', {name: 'player.png'}),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: /coinSpin/})).toBeNull();
  });
});

describe('describing a picture', () => {
  it('is a tile like the other three, and takes the whole palette', () => {
    open(canDraw());
    expect(screen.queryByLabelText('Describe a picture')).toBeNull();

    fireEvent.click(screen.getByRole('button', {name: 'Describe'}));
    expect(screen.getByLabelText('Describe a picture')).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'player.png'})).toBeNull();
  });

  it('gives the palette back', () => {
    open(canDraw());
    fireEvent.click(screen.getByRole('button', {name: 'Describe'}));

    fireEvent.click(screen.getByRole('button', {name: /Choose a picture/}));
    expect(screen.getByRole('button', {name: 'player.png'})).toBeTruthy();
  });

  it('is not offered where nothing can draw, or nothing may be written', () => {
    open();
    expect(screen.queryByRole('button', {name: 'Describe'})).toBeNull();

    open({onKeep});
    expect(screen.queryByRole('button', {name: 'Describe'})).toBeNull();
  });

  it('asks for no shape, which a picture in a folder has no answer to', () => {
    // How many tiles an ACTOR fills is a question the Actor Creator asks about
    // the actor, not one the palette can ask about a file
    // (`actors/create/ActorCreator`).
    open(canDraw());
    fireEvent.click(screen.getByRole('button', {name: 'Describe'}));

    expect(screen.queryByLabelText('How many tiles it fills')).toBeNull();
  });

  it('asks what it is, which this folder cannot tell from the door', async () => {
    // `player.png` and `ground.png` are both sprites. A stone wall asked for
    // as a thing comes back as a picture OF a wall, sitting on nothing.
    open(canDraw());
    fireEvent.click(screen.getByRole('button', {name: 'Describe'}));

    expect(screen.getByLabelText('What it is')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: /A surface/}));
    fireEvent.click(screen.getByRole('button', {name: 'Every way'}));
    fireEvent.change(screen.getByLabelText('Describe a picture'), {
      target: {value: 'mossy stone bricks'},
    });
    fireEvent.click(screen.getByRole('button', {name: /^Draw$/}));

    await vi.waitFor(() => expect(draw).toHaveBeenCalled());
    const asked = draw.mock.calls.at(-1) as unknown as [
      {kind?: string; surface?: object},
    ];
    expect(asked[0]).toMatchObject({
      kind: 'surface',
      surface: {ways: 'both', through: false},
    });
  });

  it('starts on a thing, which most sprites are', () => {
    open(canDraw());
    fireEvent.click(screen.getByRole('button', {name: 'Describe'}));

    expect(screen.getByRole('button', {name: /A thing/})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('keeps what is drawn, and uses it, when the confirm is the answer', async () => {
    // The confirm names a drawing rather than closing. The one that lands is
    // the answer.
    const onPick = vi.fn();
    const {rerender} = open({...canDraw(), onPick});
    await drawOne();

    fireEvent.click(screen.getByRole('button', {name: 'Use this picture'}));

    await vi.waitFor(() => expect(onKeep).toHaveBeenCalledWith(DRAWN[0]));
    // Held until the host's project has the file, or the host's next write,
    // made from the project before the keep, would put it back without it.
    expect(onPick).not.toHaveBeenCalled();
    rerender(
      <SpritePickerDialog
        sprites={['player.png', 'coinSpin.png', 'crab.png']}
        images={{'player.png': image(1), 'coinSpin.png': image(6)}}
        sheets={{'coinSpin.png': SHEET}}
        onPick={onPick}
        onImport={vi.fn()}
        onCancel={vi.fn()}
        {...canDraw()}
      />,
    );
    await vi.waitFor(() =>
      expect(onPick).toHaveBeenCalledWith({sprite: 'crab.png'}),
    );
  });

  it('lets a drawn picture answer where nothing is selected', () => {
    // Nothing pressed and nothing drawn is nothing to confirm; a drawn one is
    // an answer before it is a file.
    open(canDraw());
    expect(
      screen.getByRole('button', {name: 'Use this picture'}),
    ).toBeDisabled();
  });

  it('stays up when the write refused, rather than acting without it', async () => {
    onKeep.mockResolvedValueOnce(undefined as never);
    const onCancel = vi.fn();
    const onPick = vi.fn();
    open({...canDraw(), onPick, onCancel});
    await drawOne();

    fireEvent.click(screen.getByRole('button', {name: 'Use this picture'}));

    await vi.waitFor(() => expect(onKeep).toHaveBeenCalled());
    expect(onPick).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Describe a picture')).toBeTruthy();
  });

  it('offers to build one from words, wherever it can be kept', () => {
    open();
    fireEvent.click(screen.getByRole('button', {name: 'Build'}));
    expect(screen.getByText('What do you want to make?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: /Choose a picture/}));
    expect(screen.getByRole('button', {name: 'Build'})).toBeTruthy();
  });

  it('does not keep one the learner walked away from', async () => {
    const onCancel = vi.fn();
    open({...canDraw(), onCancel});
    await drawOne();

    fireEvent.click(screen.getByRole('button', {name: /Choose a picture/}));
    fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));

    expect(onKeep).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });
});
