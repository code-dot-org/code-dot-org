// Switches and the walls they throw — a room whose shape you can change
// (`rules/stock/switches`).
//
// MATCHED BY CHANNEL (specs/CHANNELS_PLAN.md), as teleport pads are: there is
// nothing to point at and so nothing to ask. Every actor starts on the same
// channel, so a switch and a wall made by these rows already work together
// without a learner setting anything.
//
// BOTH ENDS OFFERED ALWAYS. A switch waiting for a wall is a switch waiting
// rather than a trait doing nothing, the reading `enhance/inventory` settled
// on for a key waiting for a bag.

import type {MultiFileSource} from '@code-dot-org/core/api';

import type {ActorData, ActorValue} from '../actorData';
import {without} from '../editor/memberEdits';

import {actorAt, editActor, importRules, me} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {
  addRoot,
  electTraits,
  hasRoot,
  valueOf,
  wears,
  withValue,
  type BlockJson,
} from './patch';

const SWITCH = 'Switches#IsASwitchTrait';
const WALL = 'Switches#IsASwitchedWallTrait';
const FLIPS = 'Switches#FlipsSwitchesTrait';
const SOLID = 'Solid Bodies#SolidTrait';
const BY_KEY = 'world_set_Switches_WorkedByAKeyProperty';

const BY_KEY_VALUE: ActorValue = {setter: BY_KEY, type: 'boolean', value: true};

const isLever = (data: ActorData | undefined): boolean =>
  wears(data, SWITCH) && valueOf(data, BY_KEY)?.value === true;

const withoutByKey = (data: ActorData): ActorData => {
  const values = (data.values ?? []).filter(one => one.setter !== BY_KEY);
  return values.length
    ? {...data, values}
    : (without(data, 'values') as ActorData);
};

export const isASwitchEnhancement: Enhancement = {
  id: 'is-a-switch',
  subject: 'actor',
  name: 'Is a switch to stand on',
  description:
    'Makes this actor a plate: step on it and the walls on its channel change — the ones that were there go, and the ones that were not appear. The channel is all that ties it to a wall, so two plates on one channel throw the same walls. It notices being walked ONTO rather than stood on, so resting on it does not flicker the room.',
  brings: ['Is a Switch'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return wears(actor, SWITCH) && !isLever(actor);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Switches']);
    return editActor(current, target, data =>
      withoutByKey(electTraits(data, [SWITCH])),
    );
  },
};

export const isALeverEnhancement: Enhancement = {
  id: 'is-a-lever',
  subject: 'actor',
  name: 'Is a lever',
  description:
    'Makes this actor a lever: whatever works levers flips it by pressing the action key (E, unless the game says otherwise) while touching it, and the walls on its channel change. Stepping on it does nothing.',
  brings: ['Is a Switch', 'worked by a key'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return isLever(actorAt(source, target));
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Switches']);
    return editActor(current, target, data =>
      withValue(electTraits(data, [SWITCH]), BY_KEY_VALUE),
    );
  },
};

/**
 * `when this actor ⟨opens|closes⟩ → set opacity of this actor to ⟨…⟩`: an
 * open wall drawn faint, since one that goes on looking solid while things
 * walk through it reads as a rule that did nothing.
 */
const looks = (event: 'Opens' | 'Closes', opacity: number): BlockJson => ({
  type: `world_on_Switches_${event}Event`,
  next: {
    block: {
      type: 'world_set_Appearance_OpacityProperty',
      inputs: {
        ACTOR: me(),
        VALUE: {shadow: {type: 'math_number', fields: {NUM: opacity}}},
      },
    },
  },
});

const hearsOwn = (event: string) => (block: BlockJson) =>
  block.type === `world_on_Switches_${event}Event` && !block.fields?.SUBJECT;

export const isASwitchedWallEnhancement: Enhancement = {
  id: 'is-a-switched-wall',
  subject: 'actor',
  name: 'Is a wall a switch opens',
  description:
    'Makes this actor a solid wall that a switch on its channel throws: in the way until the switch is flipped, and then not, drawn faint while it is open — or the other way round, for a wall the level starts open by setting “passes through things” on it.',
  brings: ['Is a Switched Wall', 'Solid', 'a look for open and closed'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), WALL);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Switches', 'Solid Bodies']);
    return editActor(current, target, data => {
      let next = electTraits(data, [WALL, SOLID]);
      if (!hasRoot(next, hearsOwn('Opens'))) {
        next = addRoot(next, looks('Opens', 0.25));
      }
      return hasRoot(next, hearsOwn('Closes'))
        ? next
        : addRoot(next, looks('Closes', 1));
    });
  },
};

export const worksLeversEnhancement: Enhancement = {
  id: 'works-levers',
  subject: 'actor',
  name: 'Works levers',
  description:
    'Lets this actor flip a lever by pressing the action key (E, unless the game says otherwise) while touching it. A plate needs nobody to work it: anything that moves steps on it.',
  brings: ['Flips Switches', 'Uses the Action Key'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), FLIPS);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, ['Switches', 'Input']);
    return editActor(current, target, data => electTraits(data, [FLIPS]));
  },
};
