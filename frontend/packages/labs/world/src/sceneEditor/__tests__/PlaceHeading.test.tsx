// The name and actions at the head of the scene editor (specs/SHELL_PLAN.md,
// step 4).

import {fireEvent, render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi, type Mock} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

const requestFileAct: Mock<(act: unknown) => Promise<undefined>> = vi.fn(
  async () => undefined,
);
vi.mock('../../files/fileActs', () => ({
  requestFileAct: (act: unknown) => requestFileAct(act),
}));

const updateSources = vi.fn();
const SOURCE: MultiFileSource = {
  folders: {
    screens: {id: 'screens', name: 'screens', parentId: '0', open: true},
    scenes: {id: 'scenes', name: 'scenes', parentId: '0', open: true},
  },
  files: {
    main: {
      id: 'main',
      name: 'main.screen',
      language: 'screen',
      folderId: 'screens',
      contents: JSON.stringify({type: 'scene', name: 'Coins'}),
      active: true,
    },
    level: {
      id: 'level',
      name: 'level1.scene',
      language: 'scene',
      folderId: 'scenes',
      contents: JSON.stringify({type: 'scene', actors: []}),
    },
  },
  openFiles: ['main'],
};
vi.mock('@code-dot-org/lab/contexts', () => ({
  useSources: () => ({currentSources: {source: SOURCE}, updateSources}),
}));

const {PlaceHeading} = await import('../PlaceHeading');
const {SceneSwitcher} = await import('../PlaceSwitcher');

beforeEach(() => vi.clearAllMocks());

describe('the head of the toolbar', () => {
  it('names the place, and opens the switcher on its own kind', () => {
    render(<PlaceHeading fileId="main" isReadOnly={false} />);
    fireEvent.click(screen.getByRole('button', {name: 'Coins'}));
    const screens = within(screen.getByRole('dialog', {name: 'Screens'}));
    expect(screens.getByRole('button', {name: 'Coins'})).toHaveAttribute(
      'aria-current',
      'page',
    );
    // Scenes are their own mode, with their own switcher.
    expect(screens.queryByRole('button', {name: 'Level1'})).toBeNull();
  });

  it('opens a scene from the Scenes switcher', () => {
    render(<SceneSwitcher onClose={vi.fn()} isReadOnly={false} />);
    const scenes = within(screen.getByRole('dialog', {name: 'Scenes'}));
    expect(scenes.queryByRole('button', {name: 'Coins'})).toBeNull();
    fireEvent.click(scenes.getByRole('button', {name: 'Level1'}));
    const written = updateSources.mock.calls.at(-1)![0] as {
      source: MultiFileSource;
    };
    expect(written.source.files.level.active).toBe(true);
  });

  it('asks the file menus for a new one', () => {
    render(<PlaceHeading fileId="level" isReadOnly={false} />);
    fireEvent.click(screen.getByRole('button', {name: 'Level1'}));
    fireEvent.click(screen.getByRole('button', {name: 'New scene'}));
    expect(requestFileAct).toHaveBeenCalledWith({
      act: 'make',
      folder: 'scenes',
      answer: 'id',
    });
  });

  it('renames the Main Screen, and offers no way to delete it', () => {
    render(<PlaceHeading fileId="main" isReadOnly={false} />);
    fireEvent.click(screen.getByRole('button', {name: 'Screen actions'}));
    expect(screen.queryByRole('menuitem', {name: 'Delete'})).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', {name: 'Rename'}));
    expect(requestFileAct).toHaveBeenCalledWith({
      act: 'rename',
      fileId: 'main',
    });
  });

  it('deletes a scene', () => {
    render(<PlaceHeading fileId="level" isReadOnly={false} />);
    fireEvent.click(screen.getByRole('button', {name: 'Scene actions'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Delete'}));
    expect(requestFileAct).toHaveBeenCalledWith({
      act: 'delete',
      fileId: 'level',
    });
  });

  it('clones a scene, from its actions', () => {
    render(<PlaceHeading fileId="level" isReadOnly={false} />);
    fireEvent.click(screen.getByRole('button', {name: 'Scene actions'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Clone'}));
    expect(requestFileAct).toHaveBeenCalledWith({
      act: 'clone',
      fileId: 'level',
      answer: 'id',
    });
  });

  it('offers nothing to change in a project that is read only', () => {
    render(<PlaceHeading fileId="main" isReadOnly />);
    expect(screen.queryByRole('button', {name: 'Screen actions'})).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Coins'}));
    expect(screen.queryByRole('button', {name: 'New scene'})).toBeNull();
  });
});
