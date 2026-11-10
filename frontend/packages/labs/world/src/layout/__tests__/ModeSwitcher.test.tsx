// The mode a page belongs to, and how a mode comes back as it was left
// (specs/SHELL_PLAN.md, "Modes").

import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {Mode} from '../trail';
import {TrailContext} from '../TrailContext';

const updateSources = vi.fn();
const activateFile = vi.fn((source: unknown, id: string) => ({source, id}));
vi.mock('@code-dot-org/codebridge', () => ({
  activateFile: (source: unknown, id: string) => activateFile(source, id),
  useCodebridgeConfig: () => ({
    fileLabel: (file: {name: string}) => `Label of ${file.name}`,
  }),
}));
vi.mock('@code-dot-org/lab/contexts', () => ({
  useSources: () => ({
    currentSources: {source: {files: {player: {name: 'player.actor'}}}},
    updateSources,
  }),
}));
vi.mock('../../runtime/projectFiles', () => ({
  fileIdAt: () => 'main',
}));
vi.mock('../../actors/switch/ActorSwitcher', () => ({
  ActorSwitcher: () => <div role="dialog" aria-label="Actors" />,
}));
vi.mock('../../rules/switch/RuleSwitcher', () => ({
  RuleSwitcher: () => <div role="dialog" aria-label="Rules" />,
}));
vi.mock('../../effect/EffectSwitcher', () => ({
  EffectSwitcher: () => <div role="dialog" aria-label="Effects" />,
}));

const {ModeSwitcher} = await import('../ModeSwitcher');

beforeEach(() => {
  updateSources.mockClear();
  activateFile.mockClear();
});

const inMode = (
  mode: Mode,
  last: Partial<Record<Mode, string>> = {},
  behind?: {fileId: string; back: () => void},
) =>
  render(
    <TrailContext.Provider
      value={{
        trail: [{fileId: 'here'}],
        goTo: vi.fn(),
        setScript: vi.fn(),
        mode,
        lastTop: wanted => last[wanted],
        behind: behind?.fileId,
        back: behind?.back,
      }}
    >
      <ModeSwitcher isReadOnly={false} />
    </TrailContext.Provider>,
  );

const choose = (from: string, to: string) => {
  fireEvent.click(screen.getByRole('button', {name: `Mode: ${from}`}));
  fireEvent.click(screen.getByRole('menuitem', {name: to}));
};

describe('the mode switch', () => {
  it('names the mode the page is in', () => {
    inMode('actors');
    expect(screen.getByRole('button', {name: 'Mode: Actors'})).toBeTruthy();
  });

  it('goes back to the actor last open', () => {
    inMode('screens', {actors: 'player'});
    choose('Screens', 'Actors');
    expect(activateFile).toHaveBeenCalledWith(expect.anything(), 'player');
    expect(updateSources).toHaveBeenCalled();
  });

  it('opens the actor picker when no actor has been open', () => {
    inMode('screens');
    choose('Screens', 'Actors');
    expect(updateSources).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', {name: 'Actors'})).toBeTruthy();
  });

  it('goes back to the screen last open, else the Main Screen', () => {
    inMode('actors', {screens: 'level'});
    choose('Actors', 'Screens');
    expect(activateFile).toHaveBeenLastCalledWith(expect.anything(), 'level');
  });

  it('starts Screens at the Main Screen', () => {
    inMode('actors');
    choose('Actors', 'Screens');
    expect(activateFile).toHaveBeenLastCalledWith(expect.anything(), 'main');
  });

  it('does nothing for the mode it is in', () => {
    inMode('screens', {screens: 'level'});
    choose('Screens', 'Screens');
    expect(updateSources).not.toHaveBeenCalled();
  });

  it('opens the rule picker, or the effect picker, when none has been open', () => {
    inMode('actors');
    choose('Actors', 'Rules');
    expect(screen.getByRole('dialog', {name: 'Rules'})).toBeTruthy();
  });

  it('goes back to the effect last open', () => {
    inMode('rules', {effects: 'ripple'});
    choose('Rules', 'Effects');
    expect(activateFile).toHaveBeenLastCalledWith(expect.anything(), 'ripple');
  });
});

describe('Back', () => {
  it('is there but disabled with no page left behind', () => {
    inMode('rules');
    expect(screen.getByRole('button', {name: 'Back'})).toBeDisabled();
  });

  it('names the page it goes back to, and goes', () => {
    const back = vi.fn();
    inMode('rules', {}, {fileId: 'player', back});
    fireEvent.click(
      screen.getByRole('button', {name: 'Back to Label of player.actor'}),
    );
    expect(back).toHaveBeenCalled();
  });
});
