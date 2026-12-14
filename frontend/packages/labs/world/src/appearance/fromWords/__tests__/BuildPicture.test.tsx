// Building a picture from chips: the words, the picture, and what it says
// about how the picture was made. The pixels are `buildPicture`'s, mocked.

import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {BuiltPicture} from '../buildPicture';
import {BuildPicture} from '../BuildPicture';

const built = vi.hoisted(() => ({
  variants: [2, 4, 6],
  more: {} as Partial<BuiltPicture>,
  fail: undefined as Error | undefined,
}));
const buildPicture = vi.hoisted(() => vi.fn());

vi.mock('../buildPicture', async () => {
  const real =
    await vi.importActual<typeof import('../buildPicture')>('../buildPicture');
  return {
    ...real,
    pictureVariants: async () => built.variants,
    buildPicture: buildPicture.mockImplementation(
      async (_kind: string, _choices: unknown, variant: number) => {
        if (built.fail) {
          throw built.fail;
        }
        return {
          name: 'coin',
          dataUrl: 'data:image/png;base64,AAAA',
          mediaType: 'image/png',
          width: 30,
          height: 30,
          variant,
          ...built.more,
        };
      },
    ),
  };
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

beforeEach(() => {
  vi.clearAllMocks();
  built.variants = [2, 4, 6];
  built.more = {};
  built.fail = undefined;
  // The middle of the variants there are.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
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
    expect(
      screen.getByRole('region', {name: 'Make your picture'}),
    ).toBeTruthy();
  });

  it('fetches nothing until the sentence has its required word', async () => {
    open();
    make();
    expect(buildPicture).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', {name: /Generate/})).toBeNull();
    choose('coin');
    expect(await screen.findByRole('img', {name: 'A coin'})).toBeTruthy();
  });

  it('shows one of the pictures the words name at once, and hands it up', async () => {
    open();
    make();
    // The other words open once the one it needs is chosen.
    choose('coin');
    choose('fiery');

    expect(await screen.findByRole('img', {name: 'A fiery coin'})).toBeTruthy();
    expect(buildPicture).toHaveBeenLastCalledWith(
      'object',
      {adjective: 'fiery', thing: 'coin'},
      4,
    );
    expect(onBuilt).toHaveBeenLastCalledWith(
      expect.objectContaining({variant: 4}),
    );
    expect(screen.getByText('Picture 2 of 3')).toBeTruthy();
  });

  it('goes through the pictures there are, round from the last to the first', async () => {
    open();
    make();
    choose('coin');
    await screen.findByText('Picture 2 of 3');

    fireEvent.click(screen.getByRole('button', {name: 'Next picture'}));
    await screen.findByText('Picture 3 of 3');
    expect(buildPicture.mock.calls.at(-1)?.[2]).toBe(6);
    fireEvent.click(screen.getByRole('button', {name: 'Next picture'}));
    await screen.findByText('Picture 1 of 3');
    fireEvent.click(screen.getByRole('button', {name: 'Previous picture'}));
    await screen.findByText('Picture 3 of 3');
    expect(onBuilt).toHaveBeenLastCalledWith(
      expect.objectContaining({variant: 6}),
    );
  });

  it('has nothing to keep once the words no longer name a picture', async () => {
    open();
    make();
    choose('coin');
    await screen.findByRole('img', {name: 'A coin'});
    fireEvent.click(screen.getByRole('button', {name: /Remove coin/i}));
    await vi.waitFor(() => expect(onBuilt).toHaveBeenLastCalledWith(undefined));
    expect(screen.queryByRole('img', {name: 'A coin'})).toBeNull();
  });

  it('shows behind the scenes the words the model was sent', async () => {
    open();
    make();
    choose('coin');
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

  it('plays a character in the frame', async () => {
    built.more = {width: 150, cell: 30, standing: 1};
    open({kind: 'character'});
    make('Character');
    choose('cat');

    expect(await screen.findByRole('img', {name: 'A cat'})).toBeTruthy();
  });

  it('says so when no picture was made for the words', async () => {
    built.variants = [];
    open();
    make();
    choose('coin');

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /No picture was made for those words/,
    );
    expect(buildPicture).not.toHaveBeenCalled();
  });
});
