import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {ActiveQuest} from '../ActiveQuest';
import {QuestsContext, type QuestsValue} from '../questsContext';
import {QuestsPanel} from '../QuestsPanel';
import type {QuestState} from '../record';
import {saidOf} from '../said';
import type {Quest} from '../types';

const quest = (id: string, title: string): Quest => ({
  id,
  title,
  says: `About ${title}.`,
  unlock: {block: 'x'},
  needs: `Needs for ${title}.`,
  roles: {},
  steps: [
    {says: 'Place a door.', has: 'door'},
    {
      says: 'Open it.',
      ran: {what: 'block', owner: 'world', id: 'remove actor'},
    },
  ],
  reward: [{kind: 'actor', id: 'no-such-actor'}],
  rewardSays: 'Find it in New actor.',
});

const state = (
  id: string,
  status: QuestState['status'],
  over: Partial<QuestState> = {},
): QuestState => ({
  quest: quest(id, id[0].toUpperCase() + id.slice(1)),
  status,
  isNew: false,
  active: false,
  ticked: 0,
  ...over,
});

const shown = (states: QuestState[], over: Partial<QuestsValue> = {}) => {
  const value: QuestsValue = {
    states,
    active: states.find(one => one.active),
    holdsActor: () => true,
    holdsEffect: () => true,
    open: vi.fn(),
    seen: vi.fn(),
    activate: vi.fn(),
    accept: vi.fn(),
    ...over,
  };
  render(
    <QuestsContext.Provider value={value}>
      <ActiveQuest />
      <QuestsPanel />
    </QuestsContext.Provider>,
  );
  return value;
};

describe('the Quests tab', () => {
  it('lists the newest unlocked first, then the locked, by what each needs', () => {
    shown([
      state('old', 'unlocked', {unlockedAt: 1}),
      state('fresh', 'unlocked', {unlockedAt: 2, isNew: true}),
      state('shut', 'locked'),
    ]);
    const todo = screen.getByRole('list', {name: 'Quests to do'});
    expect(
      within(todo)
        .getAllByRole('heading')
        .map(one => one.textContent),
    ).toEqual(['Fresh', 'Old']);
    expect(within(todo).getByText('New')).toBeInTheDocument();
    const locked = screen.getByRole('list', {name: 'Locked quests'});
    expect(within(locked).getByText('Needs for Shut.')).toBeInTheDocument();
    expect(within(locked).queryByText('Place a door.')).toBeNull();
  });

  it('says each step done or to do in words, and accepts a quest', async () => {
    const value = shown([state('doors', 'unlocked', {ticked: 1})]);
    expect(screen.getByText('Done:')).toBeInTheDocument();
    expect(screen.getByText('To do:')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: 'Accept'}));
    expect(value.activate).toHaveBeenCalledWith('doors');
  });

  it('pays a completed quest out, and says what was earned', async () => {
    const value = shown([state('doors', 'complete', {ticked: 2})]);
    expect(screen.queryByText('Done:')).toBeNull();
    await userEvent.click(screen.getByRole('button', {name: 'Accept reward'}));
    expect(value.accept).toHaveBeenCalledWith('doors');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Quest complete: Doors');
    expect(dialog).toHaveTextContent('Find it in New actor.');
  });

  it('keeps a paid quest collapsed under its date, and opens it', async () => {
    shown([state('doors', 'accepted', {completedAt: Date.UTC(2026, 11, 13)})]);
    const row = screen.getByRole('button', {name: /Doors/});
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(row).toHaveTextContent('2026');
    expect(screen.queryByText('About Doors.')).toBeNull();
    await userEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('About Doors.')).toBeInTheDocument();
  });
});

describe('the active quest', () => {
  it('says how far along it is and what is next, and opens its steps', async () => {
    shown([state('doors', 'unlocked', {active: true, ticked: 1})]);
    const bar = screen.getByRole('button', {name: /Doors.*1 of 2.*Open it\./});
    expect(bar).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(bar);
    expect(bar).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', {name: 'Open Quests'})).toBeVisible();
  });

  it('leads to the reward once the quest is complete', async () => {
    const value = shown([state('doors', 'complete', {active: true})]);
    await userEvent.click(
      screen.getByRole('button', {name: /Quest complete.*accept your reward/}),
    );
    expect(value.open).toHaveBeenCalled();
  });

  it('is not there with no quest active', () => {
    shown([state('doors', 'unlocked')]);
    expect(screen.queryByRole('button', {name: /of 2/})).toBeNull();
  });
});

describe('what the quests say as they change', () => {
  it('says a quest unlocking, and one completing', () => {
    expect(
      saidOf([state('doors', 'locked')], [state('doors', 'unlocked')]),
    ).toEqual(['New quest: Doors.']);
    expect(
      saidOf([state('doors', 'unlocked')], [state('doors', 'complete')]),
    ).toEqual(['Quest complete: Doors. Your reward is waiting in Quests.']);
  });

  it('says a step of the active quest ticking and unticking, and no other', () => {
    const at = (ticked: number, active = true) =>
      state('doors', 'unlocked', {active, ticked});
    expect(saidOf([at(0)], [at(1)])).toEqual(['Done: Place a door.']);
    expect(saidOf([at(1)], [at(0)])).toEqual(['No longer done: Place a door.']);
    expect(saidOf([at(0, false)], [at(1, false)])).toEqual([]);
  });
});
