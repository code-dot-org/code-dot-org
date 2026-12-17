import {describe, expect, it} from 'vitest';

import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {fileIdAt} from '../../runtime/projectFiles';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';
import {abilitiesNaming, withoutAbilitiesNaming} from '../actorUses';

const BAT = {kind: 'actor' as const, path: 'actors/bat', name: 'Bat'};

const chasing = () =>
  withStarterVerb(COLLECTOR_SOURCE as never, BAT, 'chases', 'actors/hero');
const bat = (source: ReturnType<typeof chasing>) =>
  source.files[fileIdAt(source, 'actors/bat.actor')!].contents ?? '';

describe('abilities told an actor', () => {
  it('names the Bat that chases the Hero', () => {
    expect(abilitiesNaming(chasing(), 'actors/hero')).toEqual([
      {path: 'actors/bat', id: 'chases', said: 'Bat (Chases somebody)'},
    ]);
  });

  it('names nothing for an actor nobody was told', () => {
    expect(abilitiesNaming(chasing(), 'actors/gem')).toEqual([]);
  });

  it('takes the chase off the Bat when the Hero goes', () => {
    const before = chasing();
    expect(bat(before)).toContain('Chases');
    const after = withoutAbilitiesNaming(before, 'actors/hero');
    expect(abilitiesNaming(after, 'actors/hero')).toEqual([]);
    // Only the Bat's file changes.
    const heroId = fileIdAt(before, 'actors/hero.actor')!;
    expect(after.files[heroId]).toBe(before.files[heroId]);
  });
});
