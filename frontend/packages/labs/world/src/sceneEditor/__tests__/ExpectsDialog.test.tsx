// Who can do what a kind waits for (specs/EXPECTS_PLAN.md).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {stockActorById} from '../../actors/stock';
import {stockActorPicture} from '../../actors/stock/picture';
import {asAbility} from '../../blockly/expectations';
import {ExpectsDialog} from '../ExpectsDialog';

const ACTORS = [
  {path: 'actors/hero', name: 'Hero'},
  {path: 'actors/bat', name: 'Bat'},
];

describe('the question', () => {
  it('asks what can do it, in words', () => {
    render(
      <ExpectsDialog
        kindName="Pad"
        phrase="can use this teleport pad"
        asks="Who"
        actors={ACTORS}
        onGive={() => {}}
        onClose={() => {}}
      />,
    );
    expect(
      screen.getByText(
        'Before you can fully use Pad, it needs to know what can interact with it. Which actor can use this teleport pad?',
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {name: 'Who can use this teleport pad?'}),
    ).toBeTruthy();
  });

  it('gives the one picked, and not before one is', () => {
    const onGive = vi.fn();
    render(
      <ExpectsDialog
        kindName="Pad"
        phrase="can use this teleport pad"
        asks="Who"
        actors={ACTORS}
        onGive={onGive}
        onClose={() => {}}
      />,
    );
    const give = screen.getByRole('button', {name: 'Give it that'});
    expect((give as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', {name: 'Bat'}));
    fireEvent.click(give);
    expect(onGive).toHaveBeenCalledWith('actors/bat');
  });

  it('offers a ready-made actor that can already, added at a press', () => {
    const onStock = vi.fn();
    render(
      <ExpectsDialog
        kindName="Hero"
        phrase="can be climbed"
        asks="What"
        actors={[]}
        stock={[{id: 'ladder', name: 'Ladder'}]}
        onStock={onStock}
        onGive={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByText('There is no other actor yet.')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Add a Ladder'}));
    expect(onStock).toHaveBeenCalledWith('ladder');
  });

  it('shows an animated ready-made actor by its first frame, not its sheet', () => {
    render(
      <ExpectsDialog
        kindName="Hero"
        phrase="can be collected"
        asks="What"
        actors={[]}
        stock={[
          {
            id: 'coin',
            name: 'Coin',
            picture: stockActorPicture(stockActorById('coin')!),
          },
        ]}
        onStock={vi.fn()}
        onGive={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const button = screen.getByRole('button', {name: 'Add a Coin'});
    expect(button.querySelector('img')).toBeNull();
    const cell = button.querySelector<HTMLElement>('span > span')!;
    expect(cell.style.backgroundImage).toContain('url(');
    expect(cell.style.width).toBe('32px');
  });

  it('offers to make one, where making one is allowed', () => {
    const onNew = vi.fn();
    render(
      <ExpectsDialog
        kindName="Coin"
        phrase="can collect this item"
        asks="Who"
        actors={[]}
        onGive={() => {}}
        onNew={onNew}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText('There is no other actor yet.')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Make a new actor that can collect this item',
      }),
    );
    expect(onNew).toHaveBeenCalled();
  });
});

describe('a trait as the end of "which actor can…"', () => {
  it.each([
    ['Uses Teleport Pads', 'use teleport pads'],
    ['Collects', 'collect'],
    ['Can Be Collected', 'be collected'],
    ['Is a Switch', 'be a switch'],
    ['Climbs', 'climb'],
    ['Carries', 'carry'],
    ['Stomps', 'stomp'],
    ['Deals Damage', 'deal damage'],
    ['Is a Teleport Pad', 'be a teleport pad'],
  ])('%s', (trait, said) => expect(asAbility(trait)).toBe(said));
});
