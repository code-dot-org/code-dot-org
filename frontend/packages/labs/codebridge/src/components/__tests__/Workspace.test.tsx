import {render, screen} from '@testing-library/react';
import {expect, it, vi} from 'vitest';

vi.mock('../../editor/CodeEditor', () => ({
  default: () => <div data-testid="editor" />,
}));

const {Workspace} = await import('../Workspace');

const renderWorkspace = (hideTabBar?: boolean) =>
  render(
    <Workspace
      hideFileBrowser
      hideTabBar={hideTabBar}
      tabBarStart={<span data-testid="start" />}
      tabStrip={<span data-testid="strip" />}
    >
      <span data-testid="toolbar" />
    </Workspace>,
  );

it('draws the tab bar, with what the host puts in it', () => {
  renderWorkspace();
  expect(screen.getByTestId('start')).toBeTruthy();
  expect(screen.getByTestId('strip')).toBeTruthy();
});

it('draws no tab bar when asked, and keeps the toolbar and editor', () => {
  renderWorkspace(true);
  expect(screen.queryByTestId('start')).toBeNull();
  expect(screen.queryByTestId('strip')).toBeNull();
  expect(screen.getByTestId('toolbar')).toBeTruthy();
  expect(screen.getByTestId('editor')).toBeTruthy();
});
