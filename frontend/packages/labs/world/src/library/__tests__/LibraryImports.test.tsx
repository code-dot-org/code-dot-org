// The shelves answer whoever asks, and write what was chosen.
//
// What this covers is the WIRING, which nothing did before it: the dialogs have
// tests of their own and the `importStock…` writers have tests of their own,
// and between them sat a seam that a Blockly field asked on and one editor
// answered. Moving that answer up a level (so the file menus can ask too) is
// exactly the kind of change where every part still works and the whole stops.

import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {refAt} from '../../runtime/projectFiles';

const SOURCE: MultiFileSource = {files: {}, folders: {}, openFiles: []};
const updateSources = vi.fn();
const replaceSources = vi.fn();

vi.mock('@code-dot-org/lab/contexts', () => ({
  useSources: () => ({
    currentSources: {source: SOURCE},
    updateSources,
    replaceSources,
    sourcesEpoch: 0,
  }),
  // No level: a game, the default (`appBuilder`).
  useMaybeLevelProperties: () => undefined,
}));

const {LibraryImports} = await import('../LibraryImports');
const {requestRuleImport} = await import('../../blockly/ruleImport');
const {requestActorEnhance} = await import('../../actors/enhance/actorEnhance');
const {requestScreenImport} = await import('../../scenes/screenImport');

describe('the import shelves', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('open on request and hand back what was chosen', async () => {
    render(<LibraryImports />);
    // Nothing on screen until something asks: five dialogs mounted eagerly
    // would be five modals fighting over the page.
    expect(screen.queryByRole('dialog')).toBeNull();

    const asked = requestRuleImport();
    // A row SELECTS and `Import` commits, which is the dialog's own bargain:
    // a rule brings what it needs with it, so the row you land on first is
    // rarely the one you meant once you have read what comes along.
    fireEvent.click(
      (await screen.findAllByRole('button', {name: /Has Gravity/}))[0],
    );
    fireEvent.click(screen.getByRole('button', {name: 'Import'}));

    // The NAME, which is what a rule field holds — never the file's path.
    await expect(asked).resolves.toBe('Gravity');
    // …and the file is in the project before the value is handed over: the
    // dropdown rebuilds from the registry, and a value with no matching option
    // is dropped by Blockly.
    expect(updateSources).toHaveBeenCalled();
  });

  it('offers the stock screens, and hands back the id `show screen` holds', async () => {
    // specs/SCREEN_STACK_PLAN.md, step 7: the shelf a SCREEN dropdown asks.
    render(<LibraryImports />);
    const asked = requestScreenImport();
    expect(
      await screen.findByRole('button', {name: 'Pause Menu'}),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Are You Sure?'}));
    fireEvent.click(screen.getByRole('button', {name: 'Import'}));

    expect(updateSources).toHaveBeenCalled();
    const written = updateSources.mock.calls.at(-1)![0].source;
    await expect(asked).resolves.toBe(refAt(written, 'screens/confirm'));
    await expect(asked).resolves.not.toBe('screens/confirm');
  });

  it('hands back nothing when the shelf is closed', async () => {
    render(<LibraryImports />);

    const asked = requestRuleImport();
    fireEvent.click(await screen.findByRole('button', {name: 'Cancel'}));

    await expect(asked).resolves.toBeUndefined();
  });

  it('replaces the sources when an enhancement rewrites an open file', async () => {
    // The one shelf that edits a file the learner may be looking at. An
    // ordinary `updateSources` does not tell an open editor anything, so its
    // workspace goes on showing the actor as it was — and writes that back
    // over the enhancement at the next keystroke (SourcesContext).
    render(<LibraryImports />);

    const asked = requestActorEnhance({
      kind: 'actor',
      path: 'actors/player',
      name: 'Platformer Player',
    });
    // The shelf folds its groups at this length; open the one the row is in.
    fireEvent.click(
      await screen.findByRole('button', {name: /Health, scoring and speech/}),
    );
    fireEvent.click(screen.getByRole('checkbox', {name: /Health, and a bar/}));
    fireEvent.click(screen.getByRole('button', {name: 'Enhance'}));

    await expect(asked).resolves.toBe('actors/player');
    expect(replaceSources).toHaveBeenCalled();
    expect(updateSources).not.toHaveBeenCalled();
  });
});
