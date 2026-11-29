// The panel's Look group: what a drawn actor starts with
// (specs/ANIMATION_EDITOR_PLAN.md, step 11).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {ActorData} from '../../actorData';
import {LookGroup} from '../LookGroup';
import {TrackLinksProvider} from '../TrackLink';

const COIN = {name: 'Coin'} as ActorData;

const show = (data: ActorData = COIN, hasPicture = true) => {
  const onEdit = vi.fn();
  const onAdd = vi.fn();
  render(
    <TrackLinksProvider
      value={{
        movers: () => [],
        addTo: 'Hit',
        canAdd: () => true,
        onAdd,
        onShow: vi.fn(),
      }}
    >
      <LookGroup
        data={data}
        onEdit={onEdit}
        isReadOnly={false}
        hasPicture={hasPicture}
      />
    </TrackLinksProvider>,
  );
  return {onEdit, onAdd};
};

const box = (name: string) =>
  screen.getByRole('spinbutton', {name}) as HTMLInputElement;

describe('the Look group', () => {
  it('shows each property at its own value where the actor sets none', () => {
    show();
    expect(box('Opacity (%)').value).toBe('100');
    expect(box('Drawn scale (%)').value).toBe('100');
    expect(box('Drawn turn (°)').value).toBe('0');
    expect(box('Drawn offset X').value).toBe('0');
  });

  it('writes what the actor starts with, a percent as a share of one', () => {
    const {onEdit} = show();
    fireEvent.change(box('Drawn scale (%)'), {target: {value: '150'}});
    fireEvent.blur(box('Drawn scale (%)'));
    expect(onEdit).toHaveBeenCalledWith({
      name: 'Coin',
      values: [
        {
          setter: 'world_set_Appearance_DrawnScaleProperty',
          type: 'number',
          value: 1.5,
        },
      ],
    });
  });

  it('shows what the actor sets', () => {
    show({
      ...COIN,
      values: [
        {
          setter: 'world_set_Appearance_OpacityProperty',
          type: 'number',
          value: 0.07,
        },
      ],
    });
    expect(box('Opacity (%)').value).toBe('7');
  });

  it('offers each to the animation being edited, the picture too', () => {
    const {onAdd} = show();
    for (const name of ['Picture', 'Opacity', 'Drawn offset', 'Drawn turn']) {
      expect(
        screen.getByRole('button', {name: `Animate ${name} in Hit`}),
      ).toBeInTheDocument();
    }
    fireEvent.click(
      screen.getByRole('button', {name: 'Animate Drawn scale in Hit'}),
    );
    expect(onAdd).toHaveBeenCalledWith('drawnScale');
  });

  it('has no Picture for an actor that wears none', () => {
    show(COIN, false);
    expect(screen.queryByText('Picture')).toBeNull();
  });
});
