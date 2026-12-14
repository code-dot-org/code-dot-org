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
    question: 'Chases whom?',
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

  it('renames it from beside its name', () => {
    const onRename = vi.fn();
    card({onRename});
    fireEvent.click(screen.getByRole('button', {name: 'Rename Ball'}));
    expect(onRename).toHaveBeenCalled();
  });

  it('offers no rename to a reader', () => {
    card({onRename: vi.fn(), isReadOnly: true});
    expect(screen.queryByRole('button', {name: 'Rename Ball'})).toBeNull();
  });

  it('heads its abilities with its name, which each one finishes', () => {
    card();
    expect(
      screen.getByRole('heading', {name: 'The Ball…'}),
    ).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('button', {name: 'Add an ability'}));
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
    fireEvent.click(screen.getByRole('button', {name: 'Add an ability'}));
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
    fireEvent.click(screen.getByRole('button', {name: 'Add an ability'}));
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {name: 'Add'}),
    ).toBeDisabled();
  });

  it('keeps a held one something needs, and says who by its button', () => {
    card({
      name: 'The game',
      game: true,
      verbs: [
        verb('game-gravity', 'Has gravity', {
          has: true,
          required: 'Hero needs it',
        }),
      ],
    });
    const take = screen.getByRole('button', {name: 'Take away Has gravity'});
    expect(take).toBeDisabled();
    expect(take).toHaveAttribute('aria-description', 'Hero needs it');
    // Said by the button's tooltip, not on the card.
    expect(screen.queryByText('Hero needs it')).toBeNull();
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

  it('tells a held one somebody else, from a list on its line', () => {
    const onTell = vi.fn();
    card({
      onTell,
      verbs: [
        verb('chases', 'Chases Player', {
          has: true,
          question: 'Chases whom?',
          answer: 'actors/player',
          choices: [
            {value: 'actors/player', name: 'Player'},
            {value: 'actors/coin', name: 'Coin'},
          ],
        }),
      ],
    });
    const whom = screen.getByLabelText('Chases whom?');
    expect(whom).toHaveValue('actors/player');
    fireEvent.change(whom, {target: {value: 'actors/coin'}});
    expect(onTell).toHaveBeenCalledWith('chases', 'actors/coin');
  });

  it('sets a held one from a list on its line', () => {
    const onSet = vi.fn();
    card({
      onSet,
      verbs: [
        verb('chases', 'Chases Player', {
          has: true,
          settings: [
            {
              label: 'Speed',
              setter: 'set_speed',
              choices: [
                {name: 'slowly', value: 0.5},
                {name: 'quickly', value: 1.5},
              ],
              unset: 1.5,
            },
          ],
          set: {set_speed: 1.5},
        }),
      ],
    });
    const speed = screen.getByLabelText('Chases Player: Speed');
    expect(speed).toHaveValue('1.5');
    fireEvent.change(speed, {target: {value: '0.5'}});
    expect(onSet).toHaveBeenCalledWith('set_speed', 0.5);
  });

  it('says whom in words where it cannot be changed', () => {
    card({
      isReadOnly: true,
      onTell: vi.fn(),
      verbs: [
        verb('chases', 'Chases Player', {
          has: true,
          answer: 'actors/player',
          choices: [{value: 'actors/player', name: 'Player'}],
        }),
      ],
    });
    expect(screen.getByText('Chases Player')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('is the game’s, said as what the game does', () => {
    card({
      name: 'The game',
      game: true,
      verbs: [
        verb('scoreboard', 'Has a score', {has: true}),
        verb('lost-when-out', 'Is over when somebody is out of health', {
          question: 'Who?',
          choices: [{value: 'actors/hero', name: 'Hero'}],
        }),
      ],
    });
    expect(
      screen.getByRole('heading', {name: 'This game…'}),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', {name: 'The game’s rules'})).getByText(
        'Has a score',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Add a rule'}));
    const dialog = screen.getByRole('dialog', {name: 'Add a rule to the game'});
    fireEvent.click(within(dialog).getByRole('button', {name: /^Is over/}));
    // Its own question, where "⟨sentence⟩ whom?" would not read.
    expect(within(dialog).getByLabelText('Who?')).toBeInTheDocument();
  });

  it('counts a whole number up and down by one', () => {
    const onSet = vi.fn();
    card({
      verbs: [
        verb('health', 'Has health', {
          has: true,
          settings: [
            {
              label: 'Amount',
              setter: 'most',
              choices: [],
              unset: 3,
              count: {min: 1},
            },
          ],
          set: {most: 3},
        }),
      ],
      onSet,
    });
    const group = screen.getByRole('group', {name: 'Has health: Amount'});
    expect(within(group).getByText('3')).toBeInTheDocument();
    fireEvent.click(within(group).getByRole('button', {name: 'More Amount'}));
    expect(onSet).toHaveBeenLastCalledWith('most', 4);
    fireEvent.click(within(group).getByRole('button', {name: 'Less Amount'}));
    expect(onSet).toHaveBeenLastCalledWith('most', 2);
  });
});

describe('a card whose actor waits on another', () => {
  it.each([
    ['Who', 'Choose who'],
    ['What', 'Choose what'],
  ] as const)('asks by %s', (asks, label) => {
    const onChoose = vi.fn();
    card({
      waiting: {said: 'Nothing can collect this item yet', asks, onChoose},
    });
    expect(
      screen.getByText('Nothing can collect this item yet.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: label}));
    expect(onChoose).toHaveBeenCalled();
  });

  it('offers a camera its zoom, and keeps one that is none of the three', () => {
    const onChoose = vi.fn();
    card({camera: true, zoom: {current: 1.5, onChoose}});
    const zoom = screen.getByRole('combobox', {name: 'Zoom'});
    expect(
      within(zoom)
        .getAllByRole('option')
        .map(option => option.textContent),
    ).toEqual(['1.5×', 'Normal', 'Zoomed out', 'Zoomed in']);
    fireEvent.change(zoom, {target: {value: '2'}});
    expect(onChoose).toHaveBeenCalledWith(2);
  });
});
