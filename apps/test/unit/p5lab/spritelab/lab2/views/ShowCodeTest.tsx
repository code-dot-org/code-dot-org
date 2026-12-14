import {ThemeProvider} from '@code-dot-org/component-library/common/contexts';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import React from 'react';

import ShowCode from '@cdo/apps/p5lab/spritelab/lab2/views/ShowCode';

const SCENES = [
  {id: 'one', name: 'Scene 1'},
  {id: 'two', name: 'Castle'},
];

const CODE: Record<string, string | null> = {
  one: 'makeSprite("hero");\n',
  two: 'setBackground("castle");\n',
};

function renderShowCode({
  scenes = SCENES,
  activeSceneId = 'one',
  code = CODE,
}: {
  scenes?: typeof SCENES;
  activeSceneId?: string | null;
  code?: Record<string, string | null>;
} = {}) {
  const codeForScene = jest.fn((sceneId: string) => code[sceneId] ?? null);
  render(
    <ThemeProvider>
      <ShowCode
        scenes={scenes}
        activeSceneId={activeSceneId}
        codeForScene={codeForScene}
      />
    </ThemeProvider>
  );
  return codeForScene;
}

const openDialog = () =>
  fireEvent.click(screen.getByRole('button', {name: 'Show code'}));

const shownCode = () => document.querySelector('pre')?.textContent;

const sceneButton = (name: string) =>
  screen.queryByRole('button', {name: `Scene: ${name}`});

describe('ShowCode', () => {
  it('asks for no code until the button is pressed', () => {
    const codeForScene = renderShowCode();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(codeForScene).not.toHaveBeenCalled();
  });

  it("opens on the open scene's code", () => {
    renderShowCode({activeSceneId: 'two'});
    openDialog();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(shownCode()).toBe('setBackground("castle");');
    expect(sceneButton('Castle')).toBeTruthy();
  });

  it("shows another scene's code when it is picked", () => {
    const codeForScene = renderShowCode();
    openDialog();
    fireEvent.click(sceneButton('Scene 1') as HTMLElement);
    fireEvent.click(screen.getByRole('button', {name: 'Castle'}));
    expect(codeForScene).toHaveBeenLastCalledWith('two');
    expect(shownCode()).toBe('setBackground("castle");');
    expect(sceneButton('Castle')).toBeTruthy();
  });

  it('puts focus on the scene dropdown after a pick', () => {
    renderShowCode();
    openDialog();
    fireEvent.click(sceneButton('Scene 1') as HTMLElement);
    fireEvent.click(screen.getByRole('button', {name: 'Castle'}));
    expect(document.activeElement).toBe(sceneButton('Castle'));
  });

  it('gives the scene dropdown ids of its own', () => {
    renderShowCode();
    openDialog();
    expect(sceneButton('Scene 1')?.id).toBe(
      'show-code-scene-dropdown-dropdown-button'
    );
    expect(document.getElementById('show-code-scene-option-two')).toBeTruthy();
    expect(document.getElementById('scene-option-two')).toBeNull();
  });

  it('colors the code once the highlighter has loaded', async () => {
    renderShowCode();
    openDialog();
    await waitFor(() =>
      expect(document.querySelector('pre .tok-string')?.textContent).toBe(
        '"hero"'
      )
    );
    expect(shownCode()).toBe('makeSprite("hero");');
  });

  it('reads the code again each time it opens', () => {
    const code = {...CODE};
    renderShowCode({code});
    openDialog();
    fireEvent.click(screen.getByRole('button', {name: 'Got it'}));
    expect(screen.queryByRole('dialog')).toBeNull();
    code.one = 'makeSprite("dragon");\n';
    openDialog();
    expect(shownCode()).toBe('makeSprite("dragon");');
  });

  it('offers no scene choice when there is one scene', () => {
    renderShowCode({scenes: [SCENES[0]]});
    openDialog();
    expect(sceneButton('Scene 1')).toBeNull();
    expect(shownCode()).toBe('makeSprite("hero");');
  });

  it('opens on the first scene when the open scene is not in the list', () => {
    const codeForScene = renderShowCode({activeSceneId: 'gone'});
    openDialog();
    expect(sceneButton('Scene 1')).toBeTruthy();
    expect(codeForScene).toHaveBeenLastCalledWith('one');
    expect(shownCode()).toBe('makeSprite("hero");');
  });

  it('says so when a scene has no code', () => {
    renderShowCode({code: {one: '\n', two: CODE.two}});
    openDialog();
    expect(screen.getByText('This scene has no code yet.')).toBeTruthy();
  });

  it('says so when the code could not be made', () => {
    renderShowCode({code: {one: null, two: CODE.two}});
    openDialog();
    expect(
      screen.getByText("We couldn't show this scene's code.")
    ).toBeTruthy();
  });
});
