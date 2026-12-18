import {WorkspaceSerialization} from '@cdo/apps/blockly/types';
import {
  fromSaved,
  isStudentEdit,
  toSaved,
  updateSaved,
} from '@cdo/apps/p5lab/spritelab/lab2/savedProject';
import type {Scene, Sources} from '@cdo/apps/p5lab/spritelab/lab2/types';

const program = (type: string) =>
  ({blocks: {blocks: [{type}]}} as unknown as WorkspaceSerialization);
const scenesOf = (): Scene[] => [
  {id: 'scene-1', name: 'Scene 1', source: program('say')},
  {id: 'scene-2', name: 'The cave'},
];
// The same scenes as saved inside source, each program under `workspace`.
const savedScenesOf = () =>
  scenesOf().map(({source, ...rest}) =>
    source ? {...rest, workspace: source} : rest
  );
const ANIMATIONS = {orderedKeys: [], propsByKey: {}};
// A project as it comes off the server: parsed, so no object in it has been
// seen before.
const loaded = (saved: unknown): Sources => JSON.parse(JSON.stringify(saved));

describe('fromSaved', () => {
  it('moves scenes saved inside source beside an empty source', () => {
    const sources = fromSaved(
      loaded({source: {scenes: savedScenesOf()}, animations: ANIMATIONS})
    );
    expect(sources.scenes).toEqual(scenesOf());
    expect(sources.source).toEqual({});
    expect(sources.animations).toEqual(ANIMATIONS);
  });

  it('reads a program saved under source inside source', () => {
    const sources = fromSaved(loaded({source: {scenes: scenesOf()}}));
    expect(sources.scenes).toEqual(scenesOf());
  });

  it('gives the same scenes on each read of the same project', () => {
    const stored = loaded({source: {scenes: savedScenesOf()}});
    expect(fromSaved(stored).scenes).toBe(fromSaved(stored).scenes);
  });

  it('returns a project with scenes beside source as it is', () => {
    const beside: Sources = {source: program('whenRun'), scenes: scenesOf()};
    expect(fromSaved(beside)).toBe(beside);
  });

  it('returns a project with no scenes as it is', () => {
    const untouched: Sources = {source: program('whenRun')};
    expect(fromSaved(untouched)).toBe(untouched);
  });

  it('prefers the scenes inside source when a file holds both', () => {
    const sources = fromSaved(
      loaded({
        source: {scenes: savedScenesOf()},
        scenes: [{id: 'other', name: 'Other'}],
      })
    );
    expect(sources.scenes).toEqual(scenesOf());
  });
});

describe('updateSaved', () => {
  it('returns the stored project when an update returns what it was given', () => {
    for (const stored of [
      loaded({source: {scenes: savedScenesOf()}}),
      loaded({source: program('whenRun'), scenes: scenesOf()}),
    ]) {
      expect(updateSaved(stored, sources => sources)).toBe(stored);
    }
  });

  it('returns the stored project when an update rebuilds equal values', () => {
    const stored = loaded({source: {scenes: savedScenesOf()}});
    expect(
      updateSaved(stored, sources => ({
        ...sources,
        scenes: (sources.scenes ?? []).map(scene => ({...scene})),
      }))
    ).toBe(stored);
  });

  it('runs the update on the lab shape and returns its result saved', () => {
    const stored = loaded({source: {scenes: savedScenesOf()}});
    const next = updateSaved(stored, sources => ({
      ...sources,
      chosenBlocks: ['x'],
    }));
    expect(next.chosenBlocks).toEqual(['x']);
    expect(fromSaved(next).scenes).toEqual(scenesOf());
  });

  it('writes the new shape when a project in the earlier shape changes', () => {
    const stored = loaded({
      source: program('whenRun'),
      scenes: scenesOf(),
      animations: ANIMATIONS,
    });
    const next = updateSaved(stored, sources => ({
      ...sources,
      scenes: [...(sources.scenes ?? []), {id: 'scene-3', name: 'Scene 3'}],
    }));
    expect(Object.keys(next).sort()).toEqual(['animations', 'source']);
    expect(next.source).toEqual({
      scenes: [...savedScenesOf(), {id: 'scene-3', name: 'Scene 3'}],
    });
  });

  it('keeps the stored scenes when only a flag changes', () => {
    const stored = loaded({source: {scenes: savedScenesOf()}});
    const next = updateSaved(stored, sources => ({
      ...sources,
      chosenBlocks: ['x'],
    }));
    const scenesIn = (sources: Sources) =>
      (sources.source as unknown as {scenes: unknown[]}).scenes;
    expect(scenesIn(next)).toBe(scenesIn(stored));
    expect(isStudentEdit(stored, next)).toBe(false);
  });

  it('does not count a flag-only update that rewrites the earlier shape', () => {
    const stored = loaded({source: program('whenRun'), scenes: scenesOf()});
    const next = updateSaved(stored, sources => ({
      ...sources,
      freeplayIntroSeen: true,
    }));
    expect(next.scenes).toBeUndefined();
    expect(isStudentEdit(stored, next)).toBe(false);
  });
});

describe('toSaved', () => {
  it('saves scenes inside source, each program under workspace', () => {
    const saved = toSaved({
      source: program('whenRun'),
      scenes: scenesOf(),
      animations: ANIMATIONS,
      chosenBlocks: ['burst'],
    });
    expect(saved).toEqual({
      source: {scenes: savedScenesOf()},
      animations: ANIMATIONS,
      chosenBlocks: ['burst'],
    });
    expect('scenes' in saved).toBe(false);
  });

  it('gives back the same project when read again', () => {
    const sources = fromSaved(loaded({source: {scenes: savedScenesOf()}}));
    expect(fromSaved(loaded(toSaved(sources)))).toEqual(sources);
    expect(fromSaved(toSaved(sources)).scenes).toBe(sources.scenes);
  });

  it('keeps the one program in source while there are no scenes', () => {
    const untouched: Sources = {source: program('whenRun')};
    expect(toSaved(untouched)).toBe(untouched);
  });
});

describe('isStudentEdit', () => {
  // The lab updates what fromSaved returns, keeping objects it leaves alone.
  const update = (saved: Sources, change: Partial<Sources>): Sources => ({
    ...fromSaved(saved),
    ...change,
  });

  it('ignores a flag-only update to scenes saved inside source', () => {
    const stored = loaded({source: {scenes: savedScenesOf()}});
    expect(isStudentEdit(stored, update(stored, {chosenBlocks: ['x']}))).toBe(
      false
    );
  });

  it('ignores a flag-only update to scenes saved beside source', () => {
    const stored = loaded({source: program('whenRun'), scenes: scenesOf()});
    expect(
      isStudentEdit(stored, update(stored, {freeplayIntroSeen: true}))
    ).toBe(false);
  });

  it('ignores the top-level program changing while there are scenes', () => {
    const stored = loaded({source: program('whenRun'), scenes: scenesOf()});
    const next = {...stored, source: program('say')};
    expect(isStudentEdit(stored, next)).toBe(false);
  });

  it('counts a scene change in either shape', () => {
    for (const stored of [
      loaded({source: {scenes: savedScenesOf()}}),
      loaded({source: program('whenRun'), scenes: scenesOf()}),
    ]) {
      const scenes = fromSaved(stored).scenes ?? [];
      const renamed = scenes.map(s => ({...s, name: `${s.name}!`}));
      expect(isStudentEdit(stored, update(stored, {scenes: renamed}))).toBe(
        true
      );
    }
  });

  it('counts a program change in a project with no scenes', () => {
    const stored = loaded({source: program('whenRun')});
    expect(isStudentEdit(stored, {...stored, source: program('say')})).toBe(
      true
    );
  });
});
