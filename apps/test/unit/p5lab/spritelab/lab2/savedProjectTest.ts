import {WorkspaceSerialization} from '@cdo/apps/blockly/types';
import {
  fromSaved,
  isStudentEdit,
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

  it('runs the update on the lab shape and returns its result', () => {
    const stored = loaded({source: {scenes: savedScenesOf()}});
    const next = updateSaved(stored, sources => ({
      ...sources,
      chosenBlocks: ['x'],
    }));
    expect(next.chosenBlocks).toEqual(['x']);
    expect(next.scenes).toEqual(scenesOf());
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
