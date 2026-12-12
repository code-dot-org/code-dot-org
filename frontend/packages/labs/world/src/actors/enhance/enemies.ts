// Enemy behaviors that are one trait each, as rows (specs/ENEMIES_PLAN.md).
// Each elects its trait and asks nothing; what a trait requires comes with it.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

/** A row that is one trait of one rule, and nothing else. */
const traitRow = (spec: {
  id: string;
  name: string;
  description: string;
  brings: readonly string[];
  rules: readonly string[];
  trait: string;
}): Enhancement => ({
  id: spec.id,
  subject: 'actor',
  name: spec.name,
  description: spec.description,
  brings: spec.brings,
  applied(source: MultiFileSource, target: EnhanceTarget) {
    return wears(actorAt(source, target), spec.trait);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importRules(source, spec.rules);
    return editActor(current, target, data => electTraits(data, [spec.trait]));
  },
});

export const turnsAtLedgesEnhancement = traitRow({
  id: 'turns-at-ledges',
  name: 'Walks its platform',
  description:
    'Sends this actor along the floor it stands on, turning back where the floor ends and where a wall begins, so it stays on its platform. It falls like anything else, and walks only while it stands on something.',
  brings: ['Turns at Ledges', 'Turns When It Hits Something', 'Has Gravity'],
  rules: ['Turning', 'Gravity'],
  trait: 'Turning#TurnsAtLedgesTrait',
});

export const hopsEnhancement = traitRow({
  id: 'hops',
  name: 'Hops by itself',
  description:
    'Makes this actor jump on a beat of its own, with no key: a frog, or something that will not be walked under. How often, and how high, are blocks in its file.',
  brings: ['Hops', 'Jumps', 'Has Gravity'],
  rules: ['Jumping'],
  trait: 'Jumping#HopsTrait',
});

export const canBeStompedEnhancement = traitRow({
  id: 'can-be-stomped',
  name: 'Can be stomped',
  description:
    'Tells this actor when something that stomps lands on top of it, and sends the stomper back up. That is all it does: what a stomp means is a handler on “is stomped by” — take damage, get angry, be removed. Landed on, it does not hurt the stomper even if it hurts what touches it; walked into from the side, it does.',
  brings: ['Can Be Stomped'],
  rules: ['Collisions'],
  trait: 'Collisions#CanBeStompedTrait',
});

export const stompsEnhancement = traitRow({
  id: 'stomps',
  name: 'Stomps what it lands on',
  description:
    'Lets this actor stomp: landing on top of something that can be stomped tells them both and bounces this one back up. How high is a block in its file.',
  brings: ['Stomps'],
  rules: ['Collisions'],
  trait: 'Collisions#StompsTrait',
});

export const wandersEnhancement = traitRow({
  id: 'wanders',
  name: 'Wanders about',
  description:
    'Sends this actor one way for a while and then another, with nothing on its mind. Given something to chase as well, it wanders until it notices its quarry and again once it loses sight. How fast it goes and how often it changes its way are blocks in its file.',
  brings: ['Wanders'],
  rules: ['Steering'],
  trait: 'Steering#WandersTrait',
});

export const goesHomeEnhancement = traitRow({
  id: 'goes-home',
  name: 'Goes back home',
  description:
    'Sends this actor back to where it started whenever it is not chasing, and stands it there: a guard that gives up a chase and returns to its post. It needs a chase with a sight range to give up, since a chaser that sees from anywhere never stops.',
  brings: ['Goes Home'],
  rules: ['Steering'],
  trait: 'Steering#GoesHomeTrait',
});
