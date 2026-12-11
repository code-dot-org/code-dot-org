// Building a picture from chips: the words, the picture, and what it says
// about how the picture was made. The pixels are `buildPicture`'s, mocked.

import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {BuiltPicture} from '../buildPicture';
import {BuildPicture} from '../BuildPicture';

const built = vi.hoisted(() => ({
  next: [] as BuiltPicture[],
  fail: undefined as Error | undefined,
}));
const buildPicture = vi.hoisted(() => vi.fn());

vi.mock('../buildPicture', async () => {
  const real =
    await vi.importActual<typeof import('../buildPicture')>('../buildPicture');
  return {
    ...real,
    buildPicture: buildPicture.mockImplementation(async () => {
      if (built.fail) {
        throw built.fail;
      }
      return built.next.shift();
    }),
  };
});

const picture = (variant: number, more: Partial<BuiltPicture> = {}) => ({
  name: 'coin',
  dataUrl: 'data:image/png;base64,AAAA',
  mediaType: 'image/png',
  width: 30,
  height: 30,
  variant,
  ...more,
});

const onBuilt = vi.fn();

const open = (props: Partial<Parameters<typeof BuildPicture>[0]> = {}) =>
  render(
    <BuildPicture
      kind="object"
      kinds={['character', 'object', 'block']}
      onKind={vi.fn()}
      onBuilt={onBuilt}
      {...props}
    />,
  );

/** Press a word chip by its text. */
const choose = (word: string) =>
  fireEvent.click(screen.getByRole('button', {name: word}));

/** Past the first question, to the frame and the pane. */
const make = (kind = 'Object') =>
  fireEvent.click(screen.getByRole('button', {name: new RegExp(`^${kind}`)}));

const generate = () =>
  fireEvent.click(
    screen.getByRole('button', {name: /^(Generate|Regenerate)$/}),
  );

beforeEach(() => {
  vi.clearAllMocks();
  built.next = [];
  built.fail = undefined;
});

describe('BuildPicture', () => {
  it('asks what to make first, with Quest Builder’s kinds', () => {
    open();
    expect(screen.getByText('What do you want to make?')).toBeTruthy();
    for (const kind of ['Character', 'Object', 'Block']) {
      expect(
        screen.getByRole('button', {name: new RegExp(`^${kind}`)}),
      ).toBeTruthy();
    }
  });

  it('skips the question when there is one kind', () => {
    open({kinds: ['object']});
    expect(screen.getByRole('button', {name: 'Generate'})).toBeTruthy();
  });

  it('generates nothing until the sentence has its required word', () => {
    open();
    make();
    expect(screen.getByRole('button', {name: 'Generate'})).toBeDisabled();
    choose('coin');
    expect(screen.getByRole('button', {name: 'Generate'})).toBeEnabled();
  });

  it('shows the picture the words make in the frame, and hands it up', async () => {
    built.next = [picture(4)];
    open();
    make();
    // The other words open once the one it needs is chosen.
    choose('coin');
    choose('fiery');
    generate();

    expect(await screen.findByRole('img', {name: 'A fiery coin'})).toBeTruthy();
    expect(buildPicture).toHaveBeenCalledWith(
      'object',
      {adjective: 'fiery', thing: 'coin'},
      undefined,
    );
    expect(onBuilt).toHaveBeenLastCalledWith(
      expect.objectContaining({variant: 4}),
    );
  });

  it('regenerates the same words, passing over the one on show', async () => {
    built.next = [picture(4), picture(6)];
    open();
    make();
    choose('coin');
    generate();
    await screen.findByRole('button', {name: 'Regenerate'});
    generate();

    await vi.waitFor(() => expect(buildPicture).toHaveBeenCalledTimes(2));
    expect(buildPicture.mock.calls[1][2]).toBe(4);
  });

  it('shows behind the scenes the words the model was sent', async () => {
    built.next = [picture(1)];
    open();
    make();
    choose('coin');
    generate();
    fireEvent.click(
      await screen.findByRole('button', {name: 'Behind the scenes'}),
    );

    expect(
      screen.getByText(/ahead of time, eight for every set of words/),
    ).toBeTruthy();
    expect(
      screen.getByText(/^A coin\. Render as crisp pixel art/),
    ).toBeTruthy();
  });

  it('asks how the AI did, and why', async () => {
    built.next = [picture(1)];
    open();
    make();
    choose('coin');
    generate();
    fireEvent.click(await screen.findByRole('button', {name: 'Good'}));

    expect(
      screen.getByRole('dialog', {name: 'What did AI do well?'}),
    ).toBeTruthy();
  });

  it('plays a character in the frame', async () => {
    built.next = [picture(0, {width: 150, cell: 30, standing: 1})];
    open({kind: 'character'});
    make('Character');
    choose('cat');
    generate();

    expect(await screen.findByRole('img', {name: 'A cat'})).toBeTruthy();
  });

  it('says so when no picture was made for the words', async () => {
    const {NoPictureError} = await import('../buildPicture');
    built.fail = new NoPictureError('A coin');
    open();
    make();
    choose('coin');
    generate();

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /No picture was made for those words/,
    );
  });
});
