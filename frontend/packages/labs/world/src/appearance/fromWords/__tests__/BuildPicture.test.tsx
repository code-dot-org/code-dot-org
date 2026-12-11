// Building a picture from chips: the words, the picture, and what it says
// about how the picture was made. The pixels are `buildPicture`'s, mocked.

import {fireEvent, render, screen, within} from '@testing-library/react';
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

const onKeep = vi.fn(async () => 'coin.png');

const open = (props: Partial<Parameters<typeof BuildPicture>[0]> = {}) =>
  render(
    <BuildPicture
      kind="object"
      kinds={['character', 'object', 'block']}
      onKind={vi.fn()}
      onKeep={onKeep}
      {...props}
    />,
  );

/** Press a word chip by its text. */
const choose = (word: string) =>
  fireEvent.click(screen.getByRole('button', {name: word}));

beforeEach(() => {
  vi.clearAllMocks();
  built.next = [];
  built.fail = undefined;
});

describe('BuildPicture', () => {
  it('makes nothing until the sentence has its required word', () => {
    open();
    expect(screen.getByRole('button', {name: 'Make it'})).toBeDisabled();
    choose('coin');
    expect(screen.getByRole('button', {name: 'Make it'})).toBeEnabled();
  });

  it('shows the picture the words make, with the words as its name', async () => {
    built.next = [picture(4)];
    open();
    // The other words open once the one it needs is chosen.
    choose('coin');
    choose('fiery');
    fireEvent.click(screen.getByRole('button', {name: 'Make it'}));

    expect(await screen.findByRole('img', {name: 'A fiery coin'})).toBeTruthy();
    expect(buildPicture).toHaveBeenCalledWith(
      'object',
      {adjective: 'fiery', thing: 'coin'},
      undefined,
    );
  });

  it('asks for another of the same words, passing over the one on show', async () => {
    built.next = [picture(4), picture(6)];
    open();
    choose('coin');
    fireEvent.click(screen.getByRole('button', {name: 'Make it'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Another one'}));

    await vi.waitFor(() => expect(buildPicture).toHaveBeenCalledTimes(2));
    expect(buildPicture.mock.calls[1][2]).toBe(4);
  });

  it('says it was drawn earlier, and shows what the model was sent', async () => {
    built.next = [picture(1)];
    open();
    choose('coin');
    fireEvent.click(screen.getByRole('button', {name: 'Make it'}));
    await screen.findByRole('img', {name: 'A coin'});

    const made = screen.getByText('How was this made?').closest('details')!;
    expect(within(made).getByText(/Nothing was drawn just now/)).toBeTruthy();
    expect(
      within(made).getByText(/^A coin\. Render as crisp pixel art/),
    ).toBeTruthy();
  });

  it('shows a character standing and all its frames', async () => {
    built.next = [picture(0, {width: 150, cell: 30, standing: 1})];
    open({kind: 'character'});
    choose('cat');
    fireEvent.click(screen.getByRole('button', {name: 'Make it'}));

    expect(await screen.findByRole('img', {name: 'A cat'})).toBeTruthy();
    expect(screen.getByRole('img', {name: 'A cat, all 5 frames'})).toBeTruthy();
    expect(screen.getByText(/four more times/)).toBeTruthy();
  });

  it('says so when no picture was made for the words', async () => {
    const {NoPictureError} = await import('../buildPicture');
    built.fail = new NoPictureError('A coin');
    open();
    choose('coin');
    fireEvent.click(screen.getByRole('button', {name: 'Make it'}));

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /No picture was made for those words/,
    );
  });

  it('keeps the one on show', async () => {
    built.next = [picture(2)];
    const onKept = vi.fn();
    open({onKept});
    choose('coin');
    fireEvent.click(screen.getByRole('button', {name: 'Make it'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Keep this one'}));

    await vi.waitFor(() =>
      expect(onKept).toHaveBeenCalledWith(
        'coin.png',
        expect.objectContaining({variant: 2}),
      ),
    );
  });
});
