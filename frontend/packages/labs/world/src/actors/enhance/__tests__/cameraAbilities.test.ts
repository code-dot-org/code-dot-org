// A starter level's camera: its abilities are traits on the game Viewport's
// camera, and its settings that camera's values.

import {describe, expect, it} from 'vitest';

import {COLLECTOR_SOURCE} from '../../../fixtures/collector';
import {ruleDataOf} from '../../../rules/ruleEdits';
import {refAt} from '../../../runtime/projectFiles';
import {
  starterVerbsFor,
  withoutStarterVerb,
  withStarterVerb,
  withStarterVerbSet,
} from '../../../sceneEditor/starterVerbs';
import {cameraAt} from '../cameraAbilities';

const CAMERA = {kind: 'camera' as const, path: 'screens/main', name: 'Camera'};
const SPEED = 'world_set_CameraEase_SmoothnessProperty';

const verb = (source: typeof COLLECTOR_SOURCE, id: string) =>
  starterVerbsFor(source, CAMERA).find(one => one.id === id);
const hasRule = (source: typeof COLLECTOR_SOURCE, name: string) =>
  Object.values(source.files).some(
    file => ruleDataOf(file.contents ?? '')?.name === name,
  );

describe('a starter level’s camera', () => {
  it('offers its four abilities, and nothing of an actor’s or the game’s', () => {
    expect(
      starterVerbsFor(COLLECTOR_SOURCE, CAMERA).map(one => one.id),
    ).toEqual([
      'camera-follows',
      'camera-eases',
      'camera-deadzone',
      'camera-confined',
    ]);
  });

  it('follows one of the game’s actors, by id, and says whom', () => {
    const offered = verb(COLLECTOR_SOURCE, 'camera-follows')!;
    expect(offered.choices?.map(one => one.name)).toEqual(
      expect.not.arrayContaining(['Label', 'Viewport']),
    );
    const given = withStarterVerb(
      COLLECTOR_SOURCE,
      CAMERA,
      'camera-follows',
      'actors/hero',
    );
    expect(hasRule(given, 'Camera Follow')).toBe(true);
    const camera = cameraAt(given, CAMERA)!;
    expect(camera.traits).toContain('Camera Follow#FollowsTrait');
    expect(camera.values).toContainEqual({
      setter: 'world_set_CameraFollow_ActorToFollowProperty',
      type: 'actor',
      value: refAt(given, 'actors/hero'),
    });
    const held = verb(given, 'camera-follows')!;
    expect(held.has).toBe(true);
    expect(held.sentence).toBe('Follows Hero');
  });

  it('sets its speed on the camera, and takes it with the ability', () => {
    const given = withStarterVerb(COLLECTOR_SOURCE, CAMERA, 'camera-eases');
    expect(verb(given, 'camera-eases')?.set).toEqual({[SPEED]: 0.2});
    const fast = withStarterVerbSet(given, CAMERA, SPEED, 0.4);
    expect(cameraAt(fast, CAMERA)?.values).toContainEqual({
      setter: SPEED,
      type: 'number',
      value: '0.4',
    });
    expect(verb(fast, 'camera-eases')?.set).toEqual({[SPEED]: 0.4});
    const taken = withoutStarterVerb(fast, CAMERA, 'camera-eases');
    const camera = cameraAt(taken, CAMERA)!;
    expect(camera.traits).not.toContain('Camera Ease#EasesTrait');
    expect(camera.values.some(one => one.setter === SPEED)).toBe(false);
  });

  it('keeps the others when one is taken away', () => {
    const both = withStarterVerb(
      withStarterVerb(COLLECTOR_SOURCE, CAMERA, 'camera-confined'),
      CAMERA,
      'camera-deadzone',
    );
    const taken = withoutStarterVerb(both, CAMERA, 'camera-deadzone');
    expect(cameraAt(taken, CAMERA)?.traits).toEqual([
      'Camera Confined#ConfinedToTheSceneTrait',
    ]);
  });
});
