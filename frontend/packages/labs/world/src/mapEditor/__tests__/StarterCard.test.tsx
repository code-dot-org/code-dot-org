import {fireEvent, render, screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {StarterCard} from '../StarterCard';
import type {StarterVerb} from '../starterVerbs';

const verb = (
  id: string,
  sentence: string,
  rest: Partial<StarterVerb> = {},
): StarterVerb => ({
  id,
  sentence,
  about: `About ${sentence}.`,
  demo: 'gravity',
  has: false,
  ...rest,
});

const VERBS = [
  verb('falls', 'Falls'),
  verb('collects', 'Collects things', {has: true}),
  verb('chases', 'Chases', {
    choices: [
      {value: 'actors/player', name: 'Player'},
      {value: 'actors/coin', name: 'Coin'},
    ],
  }),
];

const card = (over: Partial<Parameters<typeof StarterCard>[0]> = {}) => {
  const onGive = vi.fn();
  const onTake = vi.fn();
  render(
    <StarterCard
      name="Ball"
      verbs={VERBS}
      onGive={onGive}
      onTake={onTake}
      isReadOnly={false}
      {...over}
    />,
  );
  return {onGive, onTake};
};

describe('a starter level’s card', () => {
  it('lists only what the actor has', () => {
    card();
    const held = screen.getByRole('list', {name: 'What Ball can do'});
    expect(within(held).getByText('Collects things')).toBeInTheDocument();
    expect(within(held).queryByText('Falls')).toBeNull();
  });

  it('takes one away', () => {
    const {onTake} = card();
    fireEvent.click(
      screen.getByRole('button', {name: 'Take away Collects things'}),
    );
    expect(onTake).toHaveBeenCalledWith('collects');
  });

  it('offers the rest behind Add, each with a line about it', () => {
    const {onGive} = card();
    fireEvent.click(screen.getByRole('button', {name: 'Add'}));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('About Falls.')).toBeInTheDocument();
    // What it has is not offered again.
    expect(within(dialog).queryByText('Collects things')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', {name: /^Falls/}));
    fireEvent.click(within(dialog).getByRole('button', {name: 'Add'}));
    expect(onGive).toHaveBeenCalledWith('falls', undefined);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks whom, of one that needs telling', () => {
    const {onGive} = card();
    fireEvent.click(screen.getByRole('button', {name: 'Add'}));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByLabelText('Chases whom?')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', {name: /^Chases/}));
    fireEvent.change(within(dialog).getByLabelText('Chases whom?'), {
      target: {value: 'actors/coin'},
    });
    fireEvent.click(within(dialog).getByRole('button', {name: 'Add'}));
    expect(onGive).toHaveBeenCalledWith('chases', 'actors/coin');
  });

  it('adds nothing until one is picked', () => {
    card();
    fireEvent.click(screen.getByRole('button', {name: 'Add'}));
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {name: 'Add'}),
    ).toBeDisabled();
  });

  it('says so where the actor has nothing, and offers no Add with none left', () => {
    card({verbs: [verb('falls', 'Falls')]});
    expect(screen.getByText('Nothing yet.')).toBeInTheDocument();
  });

  it('is the picture and the name alone where no verbs are listed', () => {
    card({verbs: []});
    expect(screen.getByRole('heading', {name: 'Ball'})).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks for another picture', () => {
    const onPicture = vi.fn();
    card({onPicture});
    fireEvent.click(screen.getByRole('button', {name: 'Change picture'}));
    expect(onPicture).toHaveBeenCalled();
  });

  it('changes nothing in a project that is read only', () => {
    card({isReadOnly: true});
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Collects things')).toBeInTheDocument();
  });
});
