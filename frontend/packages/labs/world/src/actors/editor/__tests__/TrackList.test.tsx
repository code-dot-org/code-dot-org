// An animation's tracks at the playhead, and adding and removing them
// (specs/ANIMATION_EDITOR_PLAN.md, step 3).

import {fireEvent, render, screen, within} from '@testing-library/react';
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
  render(
    <TrackList
      timeline={timeline}
      time={time}
      available={available}
      pictures={['a.png', 'b.png']}
      onSet={onSet}
      onRemove={onRemove}
      isReadOnly={isReadOnly}
    />,
  );
  return {onSet, onRemove};
};

// A value between keys is named so: "Scale Between keys".
const field = (name: string) =>
  screen.getByLabelText(new RegExp(`^${name}`)) as HTMLInputElement;

describe('what an animation may move', () => {
  it('is the look, each effect and its number knobs, and each trait’s plain values', () => {
    expect(AVAILABLE.map(track => [track.group, track.name])).toEqual([
      ['Look', 'Picture'],
      ['Look', 'Offset'],
      ['Look', 'Scale'],
      ['Look', 'Turn'],
      ['Look', 'Opacity'],
      ['Effects', 'Glow'],
      // A color knob is not a number, and is not offered.
      ['Effects', 'Glow: strength'],
      // …nor is a trait's words.
      ['Traits', 'Has Health: amount'],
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
    expect(field('Scale')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Turn/)).toBeNull();
    expect(screen.queryByLabelText(/^Offset X/)).toBeNull();
  });

  it('shows a key’s value plainly, and one between keys as such', () => {
    show(0.5);
    expect(field('Opacity').value).toBe('0.5');
    expect(field('Scale').value).toBe('1.5');
    expect(field('Scale').closest('[class*="interpolated"]')).not.toBeNull();
    expect(field('Opacity').closest('[class*="interpolated"]')).toBeNull();
    expect(field('Scale')).toHaveAccessibleName('Scale Between keys');
  });

  it('says a value after the last key is held, and one before the first is not said yet', () => {
    show(1.5);
    expect(field('Scale')).toHaveAccessibleName('Scale Held from the last key');
  });

  it('writes a key when a value is changed, on leaving the field', () => {
    const {onSet} = show(0.5);
    fireEvent.change(field('Scale'), {target: {value: '3'}});
    expect(onSet).not.toHaveBeenCalled();
    fireEvent.blur(field('Scale'));
    expect(onSet).toHaveBeenCalledWith('drawnScale', 3);
  });

  it('keeps a number inside its bounds', () => {
    const {onSet} = show(0.5);
    fireEvent.change(field('Opacity'), {target: {value: '4'}});
    fireEvent.blur(field('Opacity'));
    expect(onSet).toHaveBeenCalledWith('opacity', 1);
  });

  it('keys the value it is between keys at, from its Key button', () => {
    const {onSet} = show(0.5);
    fireEvent.click(screen.getByRole('button', {name: 'Key Scale here'}));
    expect(onSet).toHaveBeenCalledWith('drawnScale', 1.5);
    // One keyed here already has nothing to add.
    expect(
      screen.getByRole('button', {name: 'Key Opacity here'}),
    ).toBeDisabled();
  });

  it('keys the picture, and an effect on or off', () => {
    const {onSet} = show(0);
    fireEvent.change(screen.getByLabelText('Picture'), {
      target: {value: 'b.png'},
    });
    expect(onSet).toHaveBeenCalledWith('sprite', 'b.png');
    const glow = screen.getByRole('checkbox', {name: 'Glow on'});
    expect(glow).toBeChecked();
    fireEvent.click(glow);
    expect(onSet).toHaveBeenCalledWith('effect:effects/glow', false);
  });

  it('removes a track', () => {
    const {onRemove} = show(0);
    fireEvent.click(
      screen.getByRole('button', {name: 'Remove the Scale track'}),
    );
    expect(onRemove).toHaveBeenCalledWith('drawnScale');
  });

  it('adds one from a menu in three groups, without those it has, at its resting value', () => {
    const {onSet} = show(0.5);
    fireEvent.click(screen.getByRole('button', {name: 'Add track'}));
    const menu = screen.getByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map(item => item.textContent),
    ).toEqual(['Offset', 'Turn', 'Glow: strength', 'Has Health: amount']);
    expect(within(menu).getByText('Traits')).toBeInTheDocument();
    fireEvent.click(
      within(menu).getByRole('menuitem', {name: 'Glow: strength'}),
    );
    expect(onSet).toHaveBeenCalledWith('effect:effects/glow#strength', 150);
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
    expect(field('Scale')).toBeDisabled();
    expect(screen.queryByRole('button', {name: 'Add track'})).toBeNull();
    expect(
      screen.queryByRole('button', {name: 'Remove the Scale track'}),
    ).toBeNull();
  });
});
