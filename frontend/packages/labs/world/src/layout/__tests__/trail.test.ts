// The way back to a mode's own page (specs/SHELL_PLAN.md, step 1 and "Modes").

import {describe, expect, it} from 'vitest';

import {
  follow,
  isTopFile,
  modeOf,
  onItsPage,
  scriptOf,
  withScript,
  type Trail,
} from '../trail';

const MAIN = 'main';
const LEVEL = 'level';
const HERO = 'hero';

describe('the trail', () => {
  it('starts at the entry, with the file in front after it', () => {
    expect(follow([], MAIN, MAIN)).toEqual([{fileId: MAIN}]);
    expect(follow([], LEVEL, MAIN)).toEqual([{fileId: MAIN}, {fileId: LEVEL}]);
  });

  it('gains a step for each file opened, and cuts back to one opened again', () => {
    let trail = follow([], MAIN, MAIN);
    trail = follow(trail, LEVEL, MAIN);
    trail = follow(trail, HERO, MAIN);
    expect(trail.map(step => step.fileId)).toEqual([MAIN, LEVEL, HERO]);

    expect(follow(trail, LEVEL, MAIN).map(step => step.fileId)).toEqual([
      MAIN,
      LEVEL,
    ]);
    expect(follow(trail, MAIN, MAIN)).toEqual([{fileId: MAIN}]);
  });

  it('starts again at a mode’s own page', () => {
    const top = (id: string) => id === MAIN || id === HERO || id === 'other';
    let trail = follow([], MAIN, MAIN, undefined, top);
    trail = follow(trail, LEVEL, MAIN, undefined, top);
    expect(trail.map(step => step.fileId)).toEqual([MAIN, LEVEL]);
    trail = follow(trail, HERO, MAIN, undefined, top);
    expect(trail).toEqual([{fileId: HERO}]);
    trail = follow(trail, LEVEL, MAIN, undefined, top);
    expect(trail.map(step => step.fileId)).toEqual([HERO, LEVEL]);
    expect(follow(trail, 'other', MAIN, undefined, top)).toEqual([
      {fileId: 'other'},
    ]);
  });

  it('is the same trail when nothing changed', () => {
    const trail: Trail = [{fileId: MAIN}, {fileId: LEVEL}];
    expect(follow(trail, LEVEL, MAIN)).toBe(trail);
  });

  it('drops the steps whose files are gone', () => {
    const trail: Trail = [{fileId: MAIN}, {fileId: LEVEL}, {fileId: HERO}];
    expect(follow(trail, HERO, MAIN, id => id !== LEVEL)).toEqual([
      {fileId: MAIN},
      {fileId: HERO},
    ]);
  });

  it('starts at the entry once every step is gone', () => {
    const trail: Trail = [{fileId: 'old'}, {fileId: LEVEL}];
    expect(follow(trail, MAIN, MAIN, id => id === MAIN)).toEqual([
      {fileId: MAIN},
    ]);
  });
});

describe('a mode', () => {
  it('has screens, scenes and worlds as its pages, or actors, rules or effects', () => {
    expect(
      ['a.screen', 'b.scene', 'c.world', 'd.actor', 'e.rule', 'f.effect'].map(
        isTopFile,
      ),
    ).toEqual([true, true, true, true, true, true]);
    expect(isTopFile('ball.png')).toBe(false);
    expect(isTopFile('gravity.js')).toBe(false);
    expect(modeOf('d.actor')).toBe('actors');
    expect(modeOf('b.scene')).toBe('scenes');
    expect(modeOf('c.world')).toBe('screens');
    expect(modeOf('e.rule')).toBe('rules');
    expect(modeOf('f.effect')).toBe('effects');
  });

  it('is still on its page with a rule trait chosen, and not inside it', () => {
    expect(onItsPage([{fileId: 'r'}])).toBe(true);
    expect(
      onItsPage([
        {fileId: 'r'},
        {fileId: 'r', script: {kind: 'trait', id: 'T'}},
      ]),
    ).toBe(true);
    expect(
      onItsPage([{fileId: 'p'}, {fileId: 'p', script: {kind: 'code'}}]),
    ).toBe(false);
    // An actor's code is switched to in its header: still its page.
    expect(
      onItsPage([{fileId: 'p'}, {fileId: 'p', script: {kind: 'code'}}], true),
    ).toBe(true);
    expect(
      onItsPage([
        {fileId: 'r'},
        {fileId: 'r', script: {kind: 'trait', id: 'T'}},
        {fileId: 'r', script: {kind: 'member', id: 'm', trait: 'T'}},
      ]),
    ).toBe(false);
    expect(onItsPage([])).toBe(false);
  });

  it('starts again at a rule opened from an actor', () => {
    const trail = [{fileId: 'player'}];
    expect(
      follow(trail, 'gravity', 'main', undefined, id => id === 'gravity'),
    ).toEqual([{fileId: 'gravity'}]);
  });
});

describe('a script on the trail', () => {
  const onLevel: Trail = [{fileId: MAIN}, {fileId: LEVEL}];

  it('is a step within its file, open while it is the last', () => {
    const trail = withScript(onLevel, LEVEL, {kind: 'placement', id: 'Hero'});
    expect(trail).toEqual([
      {fileId: MAIN},
      {fileId: LEVEL},
      {fileId: LEVEL, script: {kind: 'placement', id: 'Hero'}},
    ]);
    expect(scriptOf(trail, LEVEL)).toEqual({kind: 'placement', id: 'Hero'});
    expect(scriptOf(trail, MAIN)).toBeNull();
    // The file in front is still the level, so following it changes nothing.
    expect(follow(trail, LEVEL, MAIN)).toBe(trail);
  });

  it('replaces another open in the same file, and closes', () => {
    const hero = withScript(onLevel, LEVEL, {kind: 'placement', id: 'Hero'});
    const own = withScript(hero, LEVEL, {kind: 'scene'});
    expect(own[own.length - 1]).toEqual({
      fileId: LEVEL,
      script: {kind: 'scene'},
    });
    expect(own).toHaveLength(3);
    expect(withScript(own, LEVEL, null)).toEqual(onLevel);
  });

  it('is left behind when another file is opened, and closed by going back', () => {
    const hero = withScript(onLevel, LEVEL, {kind: 'placement', id: 'Hero'});
    const onward = follow(hero, 'chaser', MAIN);
    expect(onward).toHaveLength(4);
    expect(scriptOf(onward, LEVEL)).toBeNull();
    // Opening the level itself again is going back to it, not to its script.
    expect(follow(onward, LEVEL, MAIN)).toEqual(onLevel);
  });

  it('opens one of an actor’s own blocks by its id', () => {
    const onHero: Trail = [{fileId: MAIN}, {fileId: HERO}];
    const heal = withScript(onHero, HERO, {kind: 'member', id: 'block-1'});
    const hurt = withScript(heal, HERO, {kind: 'member', id: 'event-1'});
    expect(scriptOf(heal, HERO)).toEqual({kind: 'member', id: 'block-1'});
    expect(scriptOf(hurt, HERO)).toEqual({kind: 'member', id: 'event-1'});
    expect(hurt).toHaveLength(3);
  });

  it('opens a trait’s member after the trait, which goes back to it', () => {
    const onRule: Trail = [{fileId: MAIN}, {fileId: LEVEL}];
    const member = withScript(onRule, LEVEL, {
      kind: 'member',
      id: 'block-0',
      trait: 'Affected by Gravity',
    });
    expect(member.slice(2)).toEqual([
      {fileId: LEVEL, script: {kind: 'trait', id: 'Affected by Gravity'}},
      {
        fileId: LEVEL,
        script: {kind: 'member', id: 'block-0', trait: 'Affected by Gravity'},
      },
    ]);
    expect(scriptOf(member.slice(0, 3), LEVEL)).toEqual({
      kind: 'trait',
      id: 'Affected by Gravity',
    });
  });
});
