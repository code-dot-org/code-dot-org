// What an animation does at its end, asked of each but Main
// (specs/ANIMATION_EDITOR_PLAN.md, step 4).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {AnimationRow, type AnimationRowProps} from '../AnimationRow';

const row = (props: Partial<AnimationRowProps> = {}) => {
  const onStays = vi.fn();
  render(
    <AnimationRow
      names={['Main', 'Hit']}
      selected="Hit"
      loop={false}
      stays={false}
      onSelect={vi.fn()}
      onAdd={vi.fn()}
      onRename={vi.fn()}
      onRemove={vi.fn()}
      onLoop={vi.fn()}
      onStays={onStays}
      isReadOnly={false}
      {...props}
    />,
  );
  return {onStays};
};

const box = () =>
  screen.getByRole('checkbox', {
    name: 'Stays when it ends',
  }) as HTMLInputElement;

describe('what an animation does at its end', () => {
  it('goes back unless it is told to stay', () => {
    const {onStays} = row();
    expect(box().checked).toBe(false);
    expect(screen.getByText(/then puts back what it moved/)).toBeDefined();
    fireEvent.click(box());
    expect(onStays).toHaveBeenCalledWith('Hit', true);
  });

  it('says it is held when it stays', () => {
    row({stays: true});
    expect(box().checked).toBe(true);
    expect(screen.getByText(/held where it ends/)).toBeDefined();
  });

  it('is not asked of a loop, which has no end', () => {
    row({loop: true, stays: true});
    expect(box().disabled).toBe(true);
    expect(box().checked).toBe(false);
    expect(screen.getByText(/until another is played/)).toBeDefined();
  });

  it('is not asked of Main', () => {
    row({selected: 'Main'});
    expect(
      screen.queryByRole('checkbox', {name: 'Stays when it ends'}),
    ).toBeNull();
  });
});
