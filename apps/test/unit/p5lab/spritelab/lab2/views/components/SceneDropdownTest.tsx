import {fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import SceneDropdown from '@cdo/apps/p5lab/spritelab/lab2/views/components/SceneDropdown';

const SCENES = [
  {id: 'a', name: 'Forest'},
  {id: 'b', name: 'Cave', thumbnail: 'data:image/png;base64,'},
];

function renderDropdown(props = {}) {
  const onSelectScene = jest.fn();
  const onManageScenes = jest.fn();
  render(
    <SceneDropdown
      scenes={SCENES}
      activeSceneId="b"
      onSelectScene={onSelectScene}
      onNewScene={jest.fn()}
      {...props}
    />
  );
  return {onSelectScene, onManageScenes};
}

const menuNames = () =>
  [
    ...screen.getByRole('list', {name: 'Scenes'}).querySelectorAll('button'),
  ].map(b => b.textContent?.trim());

describe('SceneDropdown', () => {
  it('names the current scene, and lists every scene with New scene under them', () => {
    const {onSelectScene} = renderDropdown();
    fireEvent.click(screen.getByRole('button', {name: 'Scene: Cave'}));
    expect(menuNames()).toEqual(['Forest', 'Cave', 'New scene…']);
    const items = screen
      .getByRole('list', {name: 'Scenes'})
      .querySelectorAll('button');
    expect(items[1].getAttribute('aria-current')).toBe('true');
    fireEvent.click(items[0]);
    expect(onSelectScene).toHaveBeenCalledWith('a');
  });

  it('adds All scenes to the menu when given somewhere to go', () => {
    const onManageScenes = jest.fn();
    renderDropdown({onManageScenes});
    fireEvent.click(screen.getByRole('button', {name: 'Scene: Cave'}));
    expect(menuNames()).toEqual([
      'Forest',
      'Cave',
      'New scene…',
      'All scenes…',
    ]);
    fireEvent.click(screen.getByRole('button', {name: 'All scenes…'}));
    expect(onManageScenes).toHaveBeenCalled();
  });

  it('hands New scene to the host, which names it', () => {
    const onNewScene = jest.fn();
    renderDropdown({onNewScene});
    fireEvent.click(screen.getByRole('button', {name: 'Scene: Cave'}));
    fireEvent.click(screen.getByRole('button', {name: 'New scene…'}));
    expect(onNewScene).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('lists only the scenes when given no New scene', () => {
    renderDropdown({onNewScene: undefined});
    fireEvent.click(screen.getByRole('button', {name: 'Scene: Cave'}));
    expect(menuNames()).toEqual(['Forest', 'Cave']);
  });

  it('starts its ids with the prefix it is given', () => {
    renderDropdown({idPrefix: 'second'});
    const trigger = screen.getByRole('button', {name: 'Scene: Cave'});
    expect(trigger.id).toBe('second-dropdown-dropdown-button');
    expect(screen.getByRole('button', {name: 'Forest'}).id).toBe(
      'second-option-a'
    );
  });

  it('closes its open menu on Escape, and keeps the key from the page', () => {
    const onPageKey = jest.fn();
    document.addEventListener('keydown', onPageKey);
    renderDropdown();
    const trigger = screen.getByRole('button', {name: 'Scene: Cave'});
    const isOpen = () => trigger.parentElement?.className.includes('open');
    fireEvent.click(trigger);
    expect(isOpen()).toBe(true);
    fireEvent.keyDown(screen.getByRole('button', {name: 'Forest'}), {
      key: 'Escape',
    });
    expect(isOpen()).toBe(false);
    expect(onPageKey).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
    fireEvent.keyDown(trigger, {key: 'Escape'});
    expect(onPageKey).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', onPageKey);
  });

  it('holds New scene when locked', () => {
    renderDropdown({locked: true, lockedReason: 'Not here'});
    fireEvent.click(screen.getByRole('button', {name: 'Scene: Cave'}));
    expect(screen.getByRole('button', {name: 'New scene…'})).toBeDisabled();
  });

  it('leaves New scene out when creating is off', () => {
    renderDropdown({allowCreate: false});
    fireEvent.click(screen.getByRole('button', {name: 'Scene: Cave'}));
    expect(menuNames()).toEqual(['Forest', 'Cave']);
  });

  it('is a still label with one scene and nothing else to pick', () => {
    renderDropdown({scenes: [SCENES[1]], locked: true});
    const trigger = screen.getByRole('button', {name: 'Scene: Cave'});
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByRole('list', {name: 'Scenes'})).toBeNull();
  });

  it('opens with one scene while a scene can still be made', () => {
    renderDropdown({scenes: [SCENES[1]]});
    fireEvent.click(screen.getByRole('button', {name: 'Scene: Cave'}));
    expect(menuNames()).toEqual(['Cave', 'New scene…']);
  });
});
