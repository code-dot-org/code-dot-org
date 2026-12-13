// The Add list, sorted by the kind of game (specs/STARTER_OPENING_PLAN.md).

import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {STARTER_VERBS} from '../../starterMode';
import {StarterVerbDialog} from '../StarterVerbDialog';
import type {StarterVerb} from '../starterVerbs';

const verbs: StarterVerb[] = [
  'top-down-controls',
  'platformer-controls',
  'grid-controls',
  'collects',
  'chases',
].map(id => ({...STARTER_VERBS.find(verb => verb.id === id)!, has: false}));

const show = (kind?: 'top-down' | 'side' | 'turn-based') =>
  render(
    <StarterVerbDialog
      title="What can Hero do?"
      verbs={verbs}
      kind={kind}
      onGive={vi.fn()}
      onCancel={vi.fn()}
    />,
  );

describe('the Add list', () => {
  it('is under headings, all of it, with no kind', () => {
    show();
    const moving = screen.getByRole('list', {name: 'Moving'});
    expect(within(moving).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByRole('list', {name: 'Enemies'})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'More abilities'})).toBeNull();
  });

  it('keeps what does not suit the kind under More abilities', async () => {
    show('side');
    expect(
      screen.getByRole('button', {name: /Walks and jumps/}),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: /Moves a square at a time/}),
    ).toBeNull();
    const more = screen.getByRole('button', {name: 'More abilities'});
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('button', {name: /Moves a square at a time/}),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /^Chases/})).toBeInTheDocument();
  });
});
