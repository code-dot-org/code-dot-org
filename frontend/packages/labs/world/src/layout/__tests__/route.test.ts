// The view in front as the address's fragment (specs/SHELL_PLAN.md,
// "The address").

import {describe, expect, it} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {routeOf, trailOf} from '../route';
import type {Trail} from '../trail';

const FILES: Record<string, [string, string]> = {
  main: ['main.screen', 'screens'],
  mainPicture: ['main.picture', 'screens'],
  level: ['level-1.scene', 'scenes'],
  pilot: ['pilot.actor', 'actors'],
  pilotJs: ['pilot.js', 'actors'],
  ship: ['ship.actor', 'actors'],
  gravity: ['gravity.rule', 'rules'],
  ripple: ['radial-ripple.effect', 'effects'],
};

const source: MultiFileSource = {
  files: Object.fromEntries(
    Object.entries(FILES).map(([id, [name, folderId]]) => [
      id,
      {id, name, folderId, language: 'json', contents: ''},
    ]),
  ),
  folders: Object.fromEntries(
    ['screens', 'scenes', 'actors', 'rules', 'effects'].map(id => [
      id,
      {id, name: id, parentId: '0'},
    ]),
  ),
  openFiles: [],
};

const both = (trail: Trail, route: string) => {
  expect(routeOf(trail, source)).toBe(route);
  expect(trailOf(route, source)).toEqual(trail);
};

describe('a route', () => {
  it('names a page by its path without the extension', () => {
    both([{fileId: 'main'}], '/screens/main');
    both([{fileId: 'ripple'}], '/effects/radial-ripple');
    both([{fileId: 'ship'}], '/actors/ship');
  });

  it('keeps the extension where another file it could open has the same stem', () => {
    both([{fileId: 'pilot'}], '/actors/pilot.actor');
    both(
      [{fileId: 'main'}, {fileId: 'pilotJs'}],
      '/screens/main/actors/pilot.js',
    );
  });

  it('names what is open in a page after it', () => {
    both(
      [{fileId: 'ship'}, {fileId: 'ship', script: {kind: 'code'}}],
      '/actors/ship/code',
    );
    both(
      [
        {fileId: 'level'},
        {fileId: 'level', script: {kind: 'placement', id: 'Coin7'}},
      ],
      '/scenes/level-1/Coin7/code',
    );
    both(
      [{fileId: 'main'}, {fileId: 'main', script: {kind: 'scene'}}],
      '/screens/main/code',
    );
    both(
      [{fileId: 'ship'}, {fileId: 'ship', script: {kind: 'drawing'}}],
      '/actors/ship/drawing',
    );
    both(
      [{fileId: 'ship'}, {fileId: 'ship', script: {kind: 'member', id: 'm2'}}],
      '/actors/ship/members/m2',
    );
  });

  it('gives a rule’s member the trait it was opened from', () => {
    both(
      [
        {fileId: 'gravity'},
        {fileId: 'gravity', script: {kind: 'trait', id: 'Has Gravity'}},
        {
          fileId: 'gravity',
          script: {kind: 'step', id: 's1', trait: 'Has Gravity'},
        },
      ],
      '/rules/gravity/traits/Has%20Gravity/steps/s1',
    );
  });

  it('names a trait’s reaction by its trait and place', () => {
    both(
      [
        {fileId: 'gravity'},
        {fileId: 'gravity', script: {kind: 'trait', id: 'Has Gravity'}},
        {
          fileId: 'gravity',
          script: {kind: 'reaction', id: 'Has Gravity#0', trait: 'Has Gravity'},
        },
      ],
      '/rules/gravity/traits/Has%20Gravity/reactions/Has%20Gravity%230',
    );
  });

  it('accepts a path with its extension, a leading #, and no slash', () => {
    expect(trailOf('#/effects/radial-ripple.effect', source)).toEqual([
      {fileId: 'ripple'},
    ]);
    expect(trailOf('#effects/radial-ripple', source)).toEqual([
      {fileId: 'ripple'},
    ]);
  });

  it('stops at what the project does not have', () => {
    expect(trailOf('scenes/nowhere', source)).toBeUndefined();
    expect(trailOf('', source)).toBeUndefined();
    expect(trailOf('#/', source)).toBeUndefined();
    expect(routeOf([], source)).toBe('');
    expect(trailOf('%E0%A4%A', source)).toBeUndefined();
    expect(trailOf('actors/ship/traits/x/actors/nowhere', source)).toEqual([
      {fileId: 'ship'},
    ]);
    // A script only of another kind of file is not one of this.
    expect(trailOf('rules/gravity/drawing', source)).toEqual([
      {fileId: 'gravity'},
    ]);
  });
});
