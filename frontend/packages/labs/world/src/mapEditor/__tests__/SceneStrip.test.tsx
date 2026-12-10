import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {SceneStrip} from '../SceneStrip';

const SCENES = [
  {fileId: '1', name: 'Beach'},
  {fileId: '2', name: 'Cave'},
];

describe('a starter level’s scenes', () => {
  it('marks the one on the stage, and opens another when it is picked', () => {
    const onOpen = vi.fn();
    render(
      <SceneStrip
        scenes={SCENES}
        currentId="1"
        onOpen={onOpen}
        onNew={vi.fn()}
        isReadOnly={false}
      />,
    );
    expect(screen.getByRole('button', {name: 'Beach'})).toHaveAttribute(
      'aria-current',
      'page',
    );
    fireEvent.click(screen.getByRole('button', {name: 'Beach'}));
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Cave'}));
    expect(onOpen).toHaveBeenCalledWith('2');
  });

  it('adds one, unless the project is read only', () => {
    const onNew = vi.fn();
    const {rerender} = render(
      <SceneStrip
        scenes={SCENES}
        currentId="1"
        onOpen={vi.fn()}
        onNew={onNew}
        isReadOnly={false}
      />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'New scene'}));
    expect(onNew).toHaveBeenCalled();
    rerender(
      <SceneStrip
        scenes={SCENES}
        currentId="1"
        onOpen={vi.fn()}
        onNew={onNew}
        isReadOnly
      />,
    );
    expect(screen.queryByRole('button', {name: 'New scene'})).toBeNull();
  });
});
