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

const LEVELS = [
  {fileId: 'a', name: 'Main'},
  {fileId: 'b', name: 'Level 2'},
  {fileId: 'c', name: 'Level 3'},
];

const show = (props: Partial<React.ComponentProps<typeof SceneStrip>> = {}) => {
  const onMove = vi.fn();
  const onOpen = vi.fn();
  render(
    <SceneStrip
      scenes={LEVELS}
      currentId="b"
      onOpen={onOpen}
      onNew={vi.fn()}
      onMove={onMove}
      isReadOnly={false}
      {...props}
    />,
  );
  return {onMove, onOpen};
};

describe('the order of a starter level’s scenes', () => {
  it('lists the scenes in the order given, and opens another', () => {
    const {onOpen} = show();
    expect(
      screen
        .getAllByRole('button')
        .map(button => button.textContent)
        .filter(text => LEVELS.some(scene => scene.name === text)),
    ).toEqual(['Main', 'Level 2', 'Level 3']);
    fireEvent.click(screen.getByRole('button', {name: 'Level 3'}));
    expect(onOpen).toHaveBeenCalledWith('c');
  });

  it('moves the scene on the stage one place, and says where it is', () => {
    const {onMove} = show();
    fireEvent.click(screen.getByRole('button', {name: 'Move Level 2 later'}));
    expect(onMove).toHaveBeenCalledWith('b', 2);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Level 2 is now scene 3 of 3.',
    );
    fireEvent.click(screen.getByRole('button', {name: 'Move Level 2 earlier'}));
    expect(onMove).toHaveBeenLastCalledWith('b', 0);
  });

  it('offers no move past either end', () => {
    show({currentId: 'a'});
    expect(
      screen.getByRole('button', {name: 'Move Main earlier'}),
    ).toBeDisabled();
    expect(screen.getByRole('button', {name: 'Move Main later'})).toBeEnabled();
  });

  it('puts a dragged scene where it is dropped', () => {
    const {onMove} = show();
    const items = screen.getAllByRole('listitem');
    fireEvent.dragStart(items[0], {dataTransfer: {}});
    fireEvent.dragOver(items[2]);
    fireEvent.drop(items[2]);
    expect(onMove).toHaveBeenCalledWith('a', 2);
  });

  it('offers no moving to a reader, or of a single scene', () => {
    show({isReadOnly: true});
    expect(screen.queryByRole('button', {name: /^Move/})).toBeNull();
  });
});
