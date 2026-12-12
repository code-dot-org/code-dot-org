// What a starter level's camera card offers: the camera traits, each an
// enhancement whose subject is the camera (specs/STARTER_MODE_PLAN.md).
//
// The camera is the one on the Viewport the Main Screen shows its level
// through, kept on that placement as its camera inspector keeps it
// (`placementCameras`): traits elected, and the values they are set to. An
// ability is a trait there; taking it away takes the trait and its rule's
// values, and leaves the rule in the project for whatever else uses it.

import type {MultiFileSource} from '@code-dot-org/core/api';

import type {PlacementCamera} from '../../blockly/placementCameras';
import {refAt} from '../../runtime/projectFiles';

import {actorChoices} from './actorChoices';
import {importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {editScreen, screenAt, type ScreenPlacement} from './screenPatch';

/** The Viewport the Main Screen shows its level through. */
const GAME = 'Game';
const VIEWPORT_PATH = 'actors/viewport';

const FOLLOWS = 'Camera Follow#FollowsTrait';
const ACTOR_TO_FOLLOW = 'world_set_CameraFollow_ActorToFollowProperty';

const isGame = (source: MultiFileSource) => {
  const viewport = refAt(source, VIEWPORT_PATH);
  return (one: ScreenPlacement) => one.id === GAME && one.type === viewport;
};

/** The game's camera, empty where its Viewport elects nothing yet. */
export function cameraAt(
  source: MultiFileSource,
  target: EnhanceTarget,
): PlacementCamera | undefined {
  const game = screenAt(source, target)?.actors?.find(isGame(source));
  if (!game) {
    return undefined;
  }
  const held = game.camera as Partial<PlacementCamera> | undefined;
  return {...held, traits: held?.traits ?? [], values: held?.values ?? []};
}

/** The project with the game's camera changed; untouched without one. */
export const editCamera = (
  source: MultiFileSource,
  target: EnhanceTarget,
  change: (camera: PlacementCamera) => PlacementCamera,
): MultiFileSource => {
  const camera = cameraAt(source, target);
  if (!camera) {
    return source;
  }
  const matches = isGame(source);
  return editScreen(source, target, screen => ({
    ...screen,
    actors: (screen.actors ?? []).map(one =>
      matches(one) ? {...one, camera: change(camera)} : one,
    ),
  }));
};

/** A name as an export spells it: "Camera Ease" is `CameraEase`. */
const pascal = (name: string) =>
  name
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(word => word[0].toUpperCase() + word.slice(1))
    .join('');

interface CameraTraitSpec {
  id: string;
  rule: string;
  trait: string;
  name: string;
  description: string;
}

/** One camera trait as an ability: elected on the camera, its rule imported. */
const cameraTrait = ({
  id,
  rule,
  trait,
  name,
  description,
}: CameraTraitSpec): Enhancement => {
  const prefix = `world_set_${pascal(rule)}_`;
  return {
    id,
    subject: 'camera',
    name,
    description,
    brings: [rule],
    applied: (source, target) =>
      cameraAt(source, target)?.traits.includes(trait) ?? false,
    apply: (source, target) =>
      editCamera(importRules(source, [rule]), target, camera =>
        camera.traits.includes(trait)
          ? camera
          : {...camera, traits: [...camera.traits, trait]},
      ),
    remove: (source, target) =>
      editCamera(source, target, camera => ({
        ...camera,
        traits: camera.traits.filter(one => one !== trait),
        values: camera.values.filter(value => !value.setter.startsWith(prefix)),
      })),
  };
};

/** Whom the camera follows, if it follows anybody. */
const followedBy = (camera: PlacementCamera | undefined) =>
  camera?.traits.includes(FOLLOWS)
    ? camera.values.find(value => value.setter === ACTOR_TO_FOLLOW)?.value
    : undefined;

export const cameraFollowsEnhancement: Enhancement = {
  ...cameraTrait({
    id: 'camera-follows',
    rule: 'Camera Follow',
    trait: FOLLOWS,
    name: 'Follows an actor',
    description: 'Keeps one actor in the middle of the view as it moves.',
  }),
  // By path, as the card's other questions are; written by id, as the
  // camera inspector holds it (`refAt`).
  asks: {label: 'Following', options: actorChoices},
  applied(source, target, answer) {
    const aimed = followedBy(cameraAt(source, target));
    return answer === undefined
      ? aimed !== undefined
      : aimed === answer || aimed === refAt(source, answer);
  },
  apply(source, target, answer) {
    if (!answer) {
      return source;
    }
    const aim = {
      setter: ACTOR_TO_FOLLOW,
      type: 'actor',
      value: refAt(source, answer),
    };
    return editCamera(importRules(source, ['Camera Follow']), target, c => ({
      ...c,
      traits: c.traits.includes(FOLLOWS) ? c.traits : [...c.traits, FOLLOWS],
      values: [
        ...c.values.filter(value => value.setter !== ACTOR_TO_FOLLOW),
        aim,
      ],
    }));
  },
};

export const cameraEasesEnhancement = cameraTrait({
  id: 'camera-eases',
  rule: 'Camera Ease',
  trait: 'Camera Ease#EasesTrait',
  name: 'Catches up smoothly',
  description: 'Slides after what it follows over a few frames.',
});

export const cameraDeadzoneEnhancement = cameraTrait({
  id: 'camera-deadzone',
  rule: 'Camera Deadzone',
  trait: 'Camera Deadzone#HasADeadzoneTrait',
  name: 'Ignores small moves',
  description:
    'Stays put until what it follows leaves a box in the middle of the view.',
});

export const cameraConfinedEnhancement = cameraTrait({
  id: 'camera-confined',
  rule: 'Camera Confined',
  trait: 'Camera Confined#ConfinedToTheSceneTrait',
  name: 'Stays inside the scene',
  description: 'Never shows past the edges of the scene.',
});
