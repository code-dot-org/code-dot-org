// An animation's tracks at the playhead, and removing them
// (specs/ANIMATION_EDITOR_PLAN.md, steps 3 and 11).

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {Timeline} from '../../../engine/core/keyframes';
import {animationTracks} from '../animationTracks';
import {TrackList} from '../TrackList';

/** Grows over a second, faded half way, with the glow on from the start. */
const GROW: Timeline = {
  tracks: {
    sprite: [{at: 0, value: 'a.png'}],
    drawnScale: [
      {at: 0, value: 1},
      {at: 1, value: 2},
    ],
    opacity: [{at: 0.5, value: 0.5}],
    'effect:effects/glow': [{at: 0, value: true}],
  },
};

/** A Coin: two pictures, a Glow with a strength knob, and a Health trait. */
const AVAILABLE = animationTracks({
  pictures: ['a.png', 'b.png'],
  effects: [
    {
      path: 'effects/glow',
      name: 'Glow',
      parameters: [
        {
          id: 'strength',
          name: 'strength',
          type: 'int',
          defaultValue: 150,
          min: 0,
          max: 300,
        },
        {id: 'tint', name: 'tint', type: 'vec3', defaultValue: [1, 1, 1]},
      ],
    },
  ],
  traits: [
    {
      value: 'Health#HasHealthTrait',
      name: 'Has Health',
      rule: 'Health',
      properties: [
        {
          setter: 'world_set_Health_AmountProperty',
          name: 'amount',
          type: 'number',
          default: '3',
          key: 'hasHealth.amount',
        },
        {
          setter: 'world_set_Health_NameProperty',
          name: 'name',
          type: 'string',
          default: '',
          key: 'hasHealth.name',
        },
      ],
    },
  ],
});

const show = (
  time: number,
  {isReadOnly = false, timeline = GROW, available = AVAILABLE} = {},
) => {
  const onSet = vi.fn();
  const onRemove = vi.fn();
  const onEase = vi.fn();
  const onFromCurrent = vi.fn();
  render(
    <TrackList
      timeline={timeline}
      time={time}
      available={available}
      pictures={['a.png', 'b.png']}
      onSet={onSet}
      onRemove={onRemove}
      onEase={onEase}
      onFromCurrent={onFromCurrent}
      isReadOnly={isReadOnly}
    />,
  );
  return {onSet, onRemove, onEase, onFromCurrent};
};

/** A track's number box; a bounded one has a slider of the same name. */
const field = (name: string) =>
  screen.getByRole('spinbutton', {
    name: new RegExp(`^${name}`),
  }) as HTMLInputElement;

/** A track's row: its field, and what is said of its value. */
const row = (name: string) => screen.getByRole('group', {name});

describe('what an animation may move', () => {
  it('is the look, each effect and its number knobs, and each trait’s plain values', () => {
    expect(AVAILABLE.map(track => [track.group, track.name])).toEqual([
      ['Look', 'Picture'],
      ['Look', 'Opacity'],
      ['Look', 'Drawn offset'],
      ['Look', 'Drawn scale'],
      ['Look', 'Drawn turn'],
      ['Effects', 'Glow'],
      // A color knob is not a number, and is not offered.
      ['Effects', 'Glow: strength'],
      // …nor is a trait's words.
      ['Traits', 'Has Health: amount'],
    ]);
    // Each is labelled as the panel labels it, under what it is a part of.
    expect(
      AVAILABLE.filter(track => track.owner).map(track => [
        track.owner,
        track.label,
      ]),
    ).toEqual([
      ['Glow', 'Enabled'],
      ['Glow', 'Strength'],
      ['Has Health', 'Amount'],
    ]);
    const knob = AVAILABLE.find(track => track.name === 'Glow: strength')!;
    expect(knob).toMatchObject({
      property: 'effect:effects/glow#strength',
      rest: 150,
      min: 0,
      max: 300,
      whole: true,
    });
    expect(AVAILABLE.find(track => track.group === 'Traits')).toMatchObject({
      property: 'trait:hasHealth.amount',
      rest: 3,
    });
  });

  it('has no Picture for a drawn actor', () => {
    const drawn = animationTracks({effects: [], traits: []});
    expect(drawn.some(track => track.property === 'sprite')).toBe(false);
  });
});

describe('an animation’s tracks at the playhead', () => {
  it('lists the tracks it has, and no others', () => {
    show(0);
    expect(field('Drawn scale')).toBeInTheDocument();
    expect(screen.queryByRole('group', {name: 'Drawn turn'})).toBeNull();
    expect(screen.queryByRole('group', {name: 'Drawn offset'})).toBeNull();
  });

  it('shows a key’s value plainly, and one between keys as such', () => {
    show(0.5);
    // Shares of one, shown as percents (step 9).
    expect(field('Opacity').value).toBe('50');
    expect(field('Drawn scale').value).toBe('150');
    expect(
      field('Drawn scale').closest('[class*="interpolated"]'),
    ).not.toBeNull();
    expect(field('Opacity').closest('[class*="interpolated"]')).toBeNull();
    expect(row('Drawn scale')).toHaveAccessibleDescription('Between keys');
  });

  it('says a value after the last key is held, and one before the first is not said yet', () => {
    show(1.5);
    expect(row('Drawn scale')).toHaveAccessibleDescription(
      'Held from the last key',
    );
  });

  it('writes a key when a value is changed, on leaving the field', () => {
    const {onSet} = show(0.5);
    fireEvent.change(field('Drawn scale'), {target: {value: '300'}});
    expect(onSet).not.toHaveBeenCalled();
    fireEvent.blur(field('Drawn scale'));
    expect(onSet).toHaveBeenCalledWith('drawnScale', 3);
  });

  it('keeps a number inside its bounds', () => {
    const {onSet} = show(0.5);
    fireEvent.change(field('Opacity'), {target: {value: '400'}});
    fireEvent.blur(field('Opacity'));
    expect(onSet).toHaveBeenCalledWith('opacity', 1);
  });

  it('keys the value it is between keys at, from its Key button', () => {
    const {onSet} = show(0.5);
    fireEvent.click(screen.getByRole('button', {name: 'Key Drawn scale here'}));
    expect(onSet).toHaveBeenCalledWith('drawnScale', 1.5);
    // One keyed here already has nothing to add.
    expect(
      screen.getByRole('button', {name: 'Key Opacity here'}),
    ).toBeDisabled();
  });

  it('keys the picture, and an effect on or off', () => {
    const {onSet} = show(0);
    fireEvent.change(screen.getByRole('combobox', {name: 'Picture'}), {
      target: {value: 'b.png'},
    });
    expect(onSet).toHaveBeenCalledWith('sprite', 'b.png');
    // Named as the panel names it, under the effect it is a part of.
    const glow = within(row('Glow')).getByRole('checkbox', {name: 'On'});
    expect(glow).toBeChecked();
    fireEvent.click(glow);
    expect(onSet).toHaveBeenCalledWith('effect:effects/glow', false);
  });

  it('removes a track', () => {
    const {onRemove} = show(0);
    fireEvent.click(
      screen.getByRole('button', {name: 'Remove the Drawn scale track'}),
    );
    expect(onRemove).toHaveBeenCalledWith('drawnScale');
  });

  it('has no way of its own to add one: the panel adds them', () => {
    show(0.5);
    expect(screen.queryByRole('button', {name: 'Add track'})).toBeNull();
  });

  it('shows a track the actor can no longer be offered, so it can be removed', () => {
    const {onRemove} = show(0, {
      timeline: {tracks: {'trait:gone.speed': [{at: 0, value: 2}]}},
    });
    fireEvent.click(
      screen.getByRole('button', {name: 'Remove the gone.speed track'}),
    );
    expect(onRemove).toHaveBeenCalledWith('trait:gone.speed');
  });

  it('says so when the animation moves nothing yet', () => {
    show(0, {timeline: {tracks: {}}});
    expect(
      screen.getByText(/This animation moves nothing yet/),
    ).toBeInTheDocument();
  });

  it('changes nothing read only', () => {
    show(0, {isReadOnly: true});
    expect(field('Drawn scale')).toBeDisabled();
    expect(
      screen.queryByRole('button', {name: 'Remove the Drawn scale track'}),
    ).toBeNull();
  });
});

describe('a moving track’s key', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 5.
  it('says how it is left for the next key, where there is one', () => {
    const {onEase} = show(0);
    fireEvent.change(within(row('Drawn scale')).getByLabelText('Then moves'), {
      target: {value: 'ease-out'},
    });
    expect(onEase).toHaveBeenCalledWith('drawnScale', 'ease-out');
    // The glow is on or off, and has no way of moving.
    expect(within(row('Glow')).queryByLabelText('Then moves')).toBeNull();
  });

  it('is not asked at the last key, nor between keys', () => {
    show(1);
    expect(
      within(row('Drawn scale')).queryByLabelText('Then moves'),
    ).toBeNull();
    cleanup();
    show(0.5);
    expect(
      within(row('Drawn scale')).queryByLabelText('Then moves'),
    ).toBeNull();
  });

  it('may start from wherever the property is, at its first key only', () => {
    const {onFromCurrent} = show(0);
    fireEvent.click(
      within(row('Drawn scale')).getByLabelText('From wherever it is'),
    );
    expect(onFromCurrent).toHaveBeenCalledWith('drawnScale', true);
    cleanup();
    show(1);
    expect(
      within(row('Drawn scale')).queryByLabelText('From wherever it is'),
    ).toBeNull();
  });

  it('shows what the actor starts with while it starts from wherever it is', () => {
    show(0, {
      timeline: {
        tracks: {
          opacity: [
            {at: 0, value: 1, current: true},
            {at: 1, value: 0},
          ],
        },
      },
    });
    expect(field('Opacity').disabled).toBe(true);
    expect(field('Opacity').value).toBe('100');
    expect(row('Opacity')).toHaveAccessibleDescription(
      'Shown is what the actor starts with.',
    );
    expect(
      (
        within(row('Opacity')).getByLabelText(
          'From wherever it is',
        ) as HTMLInputElement
      ).checked,
    ).toBe(true);
  });
});

describe('a track’s unit', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 9.
  it('is said in its label: a percent, a turn in degrees', () => {
    show(0.5, {
      timeline: {
        tracks: {
          opacity: [{at: 0.5, value: 0.25}],
          drawnTurn: [{at: 0.5, value: 90}],
        },
      },
    });
    expect(field('Opacity \\(%\\)')).toHaveValue(25);
    // Its bounds are its slider's.
    expect(screen.getByRole('slider', {name: 'Opacity (%)'})).toHaveValue('25');
    expect(field('Drawn turn \\(°\\)')).toHaveValue(90);
  });

  it('is typed as shown and kept as a share of one', () => {
    const {onSet} = show(0);
    fireEvent.change(field('Drawn scale'), {target: {value: '125'}});
    fireEvent.blur(field('Drawn scale'));
    expect(onSet).toHaveBeenCalledWith('drawnScale', 1.25);
  });
});
