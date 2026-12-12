// The view in front, kept in the address bar's fragment
// (specs/SHELL_PLAN.md, "The address").

import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {useAddress} from '../address';
import type {Trail} from '../trail';

const source: MultiFileSource = {
  files: {
    main: {
      id: 'main',
      name: 'main.screen',
      folderId: 'screens',
      language: 'json',
      contents: '',
    },
    gravity: {
      id: 'gravity',
      name: 'gravity.rule',
      folderId: 'rules',
      language: 'json',
      contents: '',
    },
  },
  folders: {
    screens: {id: 'screens', name: 'screens', parentId: '0'},
    rules: {id: 'rules', name: 'rules', parentId: '0'},
  },
  openFiles: [],
};

const MAIN: Trail = [{fileId: 'main'}];
const GRAVITY: Trail = [{fileId: 'gravity'}];

const hash = () => decodeURIComponent(window.location.hash);

describe('the address', () => {
  beforeEach(() => {
    window.history.replaceState({levelId: 7}, '', '/levels/2');
  });
  afterEach(() => vi.restoreAllMocks());

  const show = (trail: Trail, epoch = 0) => {
    const visit = vi.fn();
    const hook = renderHook(
      ({trail, epoch}) => useAddress(trail, source, epoch, visit),
      {initialProps: {trail, epoch}},
    );
    return {visit, ...hook};
  };

  it('names the view in front, keeping studio’s state and history', () => {
    const length = window.history.length;
    const {rerender} = show(MAIN);
    expect(hash()).toBe('#/screens/main');
    rerender({trail: GRAVITY, epoch: 0});
    expect(hash()).toBe('#/rules/gravity');
    expect(window.history.state).toEqual({levelId: 7});
    expect(window.history.length).toBe(length);
  });

  it('opens what it names on load, without writing over the name first', () => {
    window.history.replaceState(null, '', '/levels/2#/rules/gravity');
    const {visit, rerender} = show(MAIN);
    expect(visit).toHaveBeenCalledWith(GRAVITY, false);
    expect(hash()).toBe('#/rules/gravity');
    rerender({trail: GRAVITY, epoch: 0});
    expect(hash()).toBe('#/rules/gravity');
  });

  it('opens a name written without the slash, and writes it with one', () => {
    window.history.replaceState(null, '', '/levels/2#rules/gravity');
    const {visit, rerender} = show(MAIN);
    expect(visit).toHaveBeenCalledWith(GRAVITY, false);
    rerender({trail: GRAVITY, epoch: 0});
    expect(hash()).toBe('#/rules/gravity');
  });

  it('reads it again when the project is replaced', () => {
    const {visit, rerender} = show(GRAVITY);
    expect(visit).not.toHaveBeenCalled();
    rerender({trail: MAIN, epoch: 1});
    expect(visit).toHaveBeenLastCalledWith(GRAVITY, false);
  });

  it('opens a name changed by hand as a page left', () => {
    const {visit} = show(MAIN);
    act(() => {
      window.history.replaceState(null, '', '/levels/2#/rules/gravity');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(visit).toHaveBeenLastCalledWith(GRAVITY, true);
  });

  it('leaves a name it does not know alone, and clears it when gone', () => {
    window.history.replaceState(null, '', '/levels/2#scenes/nowhere');
    const {visit, unmount} = show(MAIN);
    expect(visit).not.toHaveBeenCalled();
    expect(hash()).toBe('#/screens/main');
    unmount();
    expect(window.location.hash).toBe('');
  });
});
