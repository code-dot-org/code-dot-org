import {fireEvent, render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {GeneratedPicture} from '../../../appearance/generatedPicture';
import {stockAnimation} from '../../../appearance/stock';
import {actorDocument} from '../../actorDocument';
import {ActorCreator, type ActorDraft} from '../ActorCreator';

// The builder and the pixel editor draw on canvases; these stand in, each
// answering at once with a picture.
vi.mock('../../../appearance/fromWords/BuildPicture', () => ({
  BuildPicture: ({onBuilt}: {onBuilt: (picture: unknown) => void}) => (
    <button
      type="button"
      onClick={() =>
        onBuilt({name: 'crab', dataUrl: 'data:crab', mediaType: 'image/png'})
      }
    >
      Build a crab
    </button>
  ),
}));
vi.mock('../../../imageEditor/PixelEditor', () => ({
  default: ({
    imageUrl,
    onCommit,
  }: {
    imageUrl: string;
    onCommit: (dataUrl: string, meta: object) => void;
  }) => (
    <button type="button" onClick={() => onCommit(`${imageUrl}+drawn`, {})}>
      Draw a stroke
    </button>
  ),
}));

const ACTORS = [
  {fileId: 'a1', name: 'Player'},
  {fileId: 'a2', name: 'Crawler'},
];

const TEMPLATES = [
  {id: 'coin', name: 'Coin', description: 'Something to collect.'},
];

const SPRITES = ['coin.png'];
const ANIMATIONS = [
  {id: 'coinSpin', name: 'Coin Spin', animation: stockAnimation('coinSpin')!},
];
const LIBRARY = [
  {id: 'star', name: 'Star', fileName: 'star.png', url: 'data:star'},
];

const folders = {
  f1: {id: 'f1', name: 'actors', parentId: '0', open: true},
};

/** A project holding the actor being made, wearing `traits`, and a Hero. */
const projectWith =
  (traits: string[] = []) =>
  (draft: ActorDraft) => ({
    source: {
      folders,
      files: {
        made: {
          id: 'made',
          name: 'chaser.actor',
          language: 'actor',
          contents: actorDocument({name: draft.name, traits}),
          folderId: 'f1',
        },
        hero: {
          id: 'hero',
          name: 'hero.actor',
          language: 'actor',
          contents: actorDocument({name: 'Hero'}),
          folderId: 'f1',
        },
      },
      openFiles: [],
    } as never,
    path: 'actors/chaser',
  });

const build = vi.fn(projectWith());
const onKeep = vi.fn(
  async (picture: GeneratedPicture) => `${picture.name}.png`,
);
const onCreate = vi.fn(() => true);
const onCancel = vi.fn();

const show = (props: Partial<React.ComponentProps<typeof ActorCreator>> = {}) =>
  render(
    <ActorCreator
      actors={ACTORS}
      templates={TEMPLATES}
      sprites={SPRITES}
      images={{}}
      animations={ANIMATIONS}
      library={LIBRARY}
      build={build}
      onKeep={onKeep}
      onCreate={onCreate}
      onCancel={onCancel}
      {...props}
    />,
  );

const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', {name}));
const step = () => screen.getByText(/^Step \d of \d/).textContent;
const made = () =>
  (
    onCreate.mock.calls[0] as unknown as [
      {files: Record<string, {contents: string}>},
    ]
  )[0].files.made.contents;
const lastDraft = () => build.mock.calls[build.mock.calls.length - 1][0];

beforeEach(() => vi.clearAllMocks());

describe('step one', () => {
  it('lists my actors after a blank one, then the library under its own heading', () => {
    show();
    const mine = screen.getByRole('list', {name: 'Copy one of your own'});
    expect(
      within(mine)
        .getAllByRole('button')
        .map(button => button.getAttribute('aria-label')),
    ).toEqual(['Blank', 'Player', 'Crawler']);
    const theirs = screen.getByRole('list', {name: 'Use one from our library'});
    expect(within(theirs).getByRole('button', {name: 'Coin'})).toBeTruthy();
  });

  it('goes on to the abilities as soon as one is chosen', () => {
    show();
    expect(step()).toBe('Step 1 of 3 — Start from');
    press('Crawler');
    expect(step()).toBe('Step 2 of 3 — What can it do?');
    expect(lastDraft()).toMatchObject({origin: 'copy', source: 'a2'});
  });

  it('offers Cancel, and keeps the choice pressed on the way back', () => {
    show();
    press('Cancel');
    expect(onCancel).toHaveBeenCalled();
    press('Coin');
    press('Back');
    expect(screen.getByRole('button', {name: 'Coin'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('the name', () => {
  it('starts as the copy’s, with a number when that one is taken', () => {
    show({nameProblem: value => (value === 'Crawler' ? 'Taken.' : undefined)});
    press('Crawler');
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'placeholder',
      'Crawler 2',
    );
    expect(lastDraft().name).toBe('Crawler 2');
  });

  it('is refused by the caller’s rule', () => {
    show({nameProblem: value => (value === 'Bad' ? 'No.' : undefined)});
    press('Blank');
    fireEvent.change(screen.getByRole('textbox'), {target: {value: 'Bad'}});
    expect(screen.getByText('No.')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Next'})).toBeDisabled();
  });
});

describe('the abilities step', () => {
  it('moves a row to the left when pressed, and back when pressed there', () => {
    show();
    press('Blank');
    press('Add: Hurts what it touches');
    const held = screen.getByRole('list', {name: 'What it can do'});
    expect(
      within(held).getByRole('button', {
        name: 'Take off: Hurts what it touches',
      }),
    ).toBeTruthy();
    press('Take off: Hurts what it touches');
    expect(screen.queryByRole('list', {name: 'What it can do'})).toBeNull();
    expect(
      screen.getByRole('button', {name: 'Add: Hurts what it touches'}),
    ).toBeTruthy();
  });

  it('applies what was added only at Create', () => {
    show();
    press('Blank');
    press('Add: Hurts what it touches');
    expect(onCreate).not.toHaveBeenCalled();
    press('Next');
    press('Create');
    expect(made()).toContain('Health#DealsDamageTrait');
  });

  it('takes off what the actor came with', () => {
    build.mockImplementation(projectWith(['Routes#FollowsARouteTrait']));
    show();
    press('Crawler');
    press('Take off: Walks a beat');
    press('Next');
    press('Create');
    expect(made()).not.toContain('FollowsARoute');
    build.mockImplementation(projectWith());
  });

  it('writes nothing when cancelled after adding', () => {
    show();
    press('Blank');
    press('Add: Hurts what it touches');
    fireEvent.click(screen.getByRole('button', {name: 'Close'}));
    expect(onCancel).toHaveBeenCalled();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('asks whom in place, answered and focused, in the simple lab', () => {
    show({starter: {}});
    press('Blank');
    press(/^Add: Chases/);
    const whom = screen.getByRole('combobox', {name: 'Chases whom?'});
    expect(whom).toHaveValue('actors/hero');
    expect(document.activeElement).toBe(whom);
  });

  it('keeps what does not suit the kind of game under More', () => {
    show({starter: {kind: 'turn-based'}});
    press('Blank');
    expect(
      screen.queryByRole('button', {name: 'Add: Is a wall or a floor'}),
    ).toBeNull();
    press('More abilities');
    expect(
      screen.getByRole('button', {name: 'Add: Is a wall or a floor'}),
    ).toBeTruthy();
  });

  it('can make the actor at once, with no picture asked', () => {
    show();
    press('Blank');
    press('Create it now');
    expect(onCreate).toHaveBeenCalled();
    expect(lastDraft().look).toBeUndefined();
  });
});

describe('the look step', () => {
  const toLook = () => {
    show();
    press('Blank');
    press('Next');
  };

  it('chooses one of the project’s pictures', () => {
    toLook();
    press('Choose an image');
    press('coin');
    press('Create');
    expect(lastDraft().look).toEqual({kind: 'sprite', value: 'coin.png'});
    expect(lastDraft().stockSprite).toBeUndefined();
  });

  it('brings a library picture in with the actor', () => {
    toLook();
    press('Choose an image');
    press('Star');
    press('Create');
    expect(lastDraft()).toMatchObject({
      look: {kind: 'sprite', value: 'star.png'},
      stockSprite: 'star',
    });
  });

  it('chooses an animation by its id', () => {
    toLook();
    press('Choose an image');
    press('Coin Spin');
    press('Create');
    expect(lastDraft().look).toEqual({kind: 'animation', value: 'coinSpin'});
  });

  it('keeps a built picture only at Create', async () => {
    toLook();
    press('Build an image');
    press('Build a crab');
    press('Use this picture');
    expect(onKeep).not.toHaveBeenCalled();
    press('Create');
    await vi.waitFor(() => expect(onCreate).toHaveBeenCalled());
    expect(onKeep).toHaveBeenCalledWith(
      expect.objectContaining({dataUrl: 'data:crab'}),
    );
    expect(lastDraft().look).toEqual({kind: 'sprite', value: 'crab.png'});
  });

  it('edits a library picture into a new one of the project’s', async () => {
    toLook();
    press('Choose an image');
    press('Star');
    press('Edit the image');
    press('Draw a stroke');
    press('Done');
    press('Create');
    await vi.waitFor(() => expect(onCreate).toHaveBeenCalled());
    expect(onKeep).toHaveBeenCalledWith(
      expect.objectContaining({name: 'actor', dataUrl: 'data:star+drawn'}),
    );
    expect(lastDraft().stockSprite).toBeUndefined();
  });

  it('keeps nothing when cancelled after building', () => {
    toLook();
    press('Build an image');
    press('Build a crab');
    press('Use this picture');
    fireEvent.click(screen.getByRole('button', {name: 'Close'}));
    expect(onKeep).not.toHaveBeenCalled();
    expect(onCreate).not.toHaveBeenCalled();
  });
});

describe('an interface actor', () => {
  it('has no picture step, and is made at the abilities', () => {
    show({purpose: 'interface'});
    press('Blank');
    expect(step()).toBe('Step 2 of 2 — What can it do?');
    expect(screen.getByRole('button', {name: 'Create'})).toBeTruthy();
  });
});
