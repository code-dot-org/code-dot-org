// What the palette draws for a kind: the symbol it elected, before its picture.
//
// A picker's question is WHICH KIND, and an interface actor's picture is its
// content — a Label's thumbnail is whatever its default words are, on whatever
// ground the cell has. `show as ⟨text⟩` exists so that a picker can say "a
// Label" without drawing one (specs/UI_ACTORS.md), and every other picker
// already asked it first; this one drew the thumbnail regardless.

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorDocument} from '../../actors/actorDocument';

/** The heavy half: a canvas, replaced by nothing. */
// No lab store: the new blocks' record keys by a channel there is none of.
vi.mock('@code-dot-org/lab/redux', async original => ({
  ...(await original<object>()),
  useAppSelector: () => undefined,
}));

vi.mock('../SceneStage', () => ({
  SceneStage: () => <div data-testid="stage" />,
}));

/** An actor, with the icon it shows as when one is given. */
const actorFile = (name: string, icon?: string) =>
  actorDocument({name, ...(icon ? {icon} : {})});

const SOURCE: MultiFileSource = {
  files: {
    label: {
      id: 'label',
      name: 'label.actor',
      language: 'actor',
      contents: actorFile('Label', 'text'),
      folderId: 'actors',
    },
    coin: {
      id: 'coin',
      name: 'coin.actor',
      language: 'actor',
      contents: actorFile('Coin'),
      folderId: 'actors',
    },
  },
  folders: {actors: {id: 'actors', name: 'actors', parentId: '0'}},
  openFiles: [],
};

vi.mock('@code-dot-org/lab/contexts', () => ({
  useSources: () => ({
    currentSources: {source: SOURCE},
    updateSources: vi.fn(),
    sourcesEpoch: 0,
  }),
  // No level: a game, the default (`appBuilder`).
  useMaybeLevelProperties: () => undefined,
}));

// No sandbox: nothing ever answers with a thumbnail, which is also the state
// a scene opened first is in.
vi.mock('../../runtime/WorldRuntimeContext', () => ({
  useWorldRuntime: () => ({getActorInfo: vi.fn(), hasCompiled: false}),
}));

const {SceneEditor} = await import('../SceneEditor');

const EMPTY_SCENE = JSON.stringify({
  type: 'scene',
  size: {width: 10, height: 10},
  tile: {width: 32, height: 32},
  actors: [],
});

describe('the scene editor’s palette', () => {
  it('wears the symbol a kind elected, with no thumbnail needed', () => {
    render(
      <SceneEditor
        fileId="1"
        initialContents={EMPTY_SCENE}
        language="scene"
        isReadOnly={false}
        onChange={vi.fn()}
      />,
    );
    const label = screen.getByRole('button', {name: /label/i});
    const image = label.querySelector('img');
    expect(image?.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
  });

  it('shows nothing for a kind with no symbol until its picture arrives', () => {
    render(
      <SceneEditor
        fileId="1"
        initialContents={EMPTY_SCENE}
        language="scene"
        isReadOnly={false}
        onChange={vi.fn()}
      />,
    );
    const coin = screen.getByRole('button', {name: /coin/i});
    expect(coin.querySelector('img')).toBeNull();
  });

  it('puts the actor in hand down when a page’s properties are opened', () => {
    render(
      <SceneEditor
        fileId="1"
        initialContents={EMPTY_SCENE}
        language="scene"
        isReadOnly={false}
        onChange={vi.fn()}
      />,
    );
    const coin = screen.getByRole('button', {name: /coin/i});
    fireEvent.click(coin);
    expect(coin).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', {name: 'Scene'}));
    expect(coin).toHaveAttribute('aria-pressed', 'false');
  });
});
