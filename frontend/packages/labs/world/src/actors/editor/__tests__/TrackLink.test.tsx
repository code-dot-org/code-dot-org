// A panel field's link to the animations that move its property
// (specs/ANIMATION_EDITOR_PLAN.md, step 10).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {TrackLink, TrackLinksProvider, type TrackLinks} from '../TrackLink';

const SPEED = 'trait:movesAcross.speed';

const show = (links: Partial<TrackLinks> | null) => {
  const onAdd = vi.fn();
  const onShow = vi.fn();
  const link = <TrackLink property={SPEED} label="Moves Across: speed" />;
  render(
    links ? (
      <TrackLinksProvider
        value={{
          movers: () => [],
          canAdd: () => true,
          onAdd,
          onShow,
          ...links,
        }}
      >
        {link}
      </TrackLinksProvider>
    ) : (
      link
    ),
  );
  return {onAdd, onShow};
};

describe('a panel field’s link to its tracks', () => {
  it('is nothing where no editor provides the animations', () => {
    show(null);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is nothing for a property no animation moves, with none being edited', () => {
    show({});
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('names each animation that moves the property, and opens it there', () => {
    const {onShow} = show({movers: () => ['Hit', 'Fade out']});
    expect(screen.getByText('Fade out moves this')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show Moves Across: speed in the Hit animation',
      }),
    );
    expect(onShow).toHaveBeenCalledWith('Hit', SPEED);
    expect(screen.queryByText(/replaces this one/)).toBeNull();
  });

  it('says that Main’s value is the one the actor has', () => {
    show({movers: () => ['Main']});
    expect(
      screen.getByText(
        'Main plays from the start, and its value replaces this one.',
      ),
    ).toBeInTheDocument();
  });

  it('offers to add the property to the animation being edited', () => {
    const {onAdd} = show({addTo: 'Hit'});
    fireEvent.click(
      screen.getByRole('button', {name: 'Animate Moves Across: speed in Hit'}),
    );
    expect(onAdd).toHaveBeenCalledWith(SPEED);
  });

  it('does not offer one the animation has, or may not have', () => {
    show({addTo: 'Hit', movers: () => ['Hit']});
    expect(screen.queryByRole('button', {name: /^Animate/})).toBeNull();
    show({addTo: 'Fade out', canAdd: () => false});
    expect(screen.queryByRole('button', {name: /^Animate/})).toBeNull();
  });
});
