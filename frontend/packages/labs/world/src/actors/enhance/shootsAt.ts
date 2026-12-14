// "Shoots whenever it can" — the enemy's gun.
//
// The player's row (`enhance/shoots`) fires on a key. An enemy has no key, so
// this row asks the Zapping rule to zap each time it says it has recharged:
// the rate an enemy fires at is Zapping's own `recharge time`, set here to a
// number a learner can see and change. A timer would have said the same
// thing in a second rule.
//
// WHAT IT WRITES, on the shooter:
//
//   use trait ⟨Zaps⟩
//   set recharge time of ⟨this actor⟩ to ⟨1.5⟩
//   when ⟨this actor⟩ has recharged:    make ⟨this actor⟩ zap
//
//   when ⟨this actor⟩ zaps:             (the player's sending, shared)
//     add actor ⟨the shot⟩ as ⟨shot⟩ …
//
// IT FIRES THE WAY IT IS FACING, like the player's, and asks WHAT to send,
// like the player's. Aiming is a different verb: a rule that turns an actor
// toward something is a row of its own, and an enemy given both fires at
// whatever it was turned toward. Two rows a learner composes rather than one
// that asks two questions, which is the shelf's rule (specs/ENHANCEMENTS.md).
//
// The library holds an Energy Orb for the question this asks
// (`actors/stock/energyOrb`),
// which is the bullet most projects want and the one the import shelf offers.

import type {MultiFileSource} from '@code-dot-org/core/api';

import type {ActorData, ActorValue} from '../actorData';

import {actorChoices, targetOf} from './actorChoices';
import {actorAt, editActor, importRules, me} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {
  addRoot,
  electTraits,
  rootsOf,
  wears,
  withValue,
  withVariable,
  type BlockJson,
} from './patch';
import {
  MAKE_ZAP,
  resend,
  sending,
  sends,
  SHOT_TRAITS,
  SHOT_VAR,
  ZAPS,
} from './shoots';

const RECHARGE = 'world_set_Zapping_RechargeTimeProperty';

/** Seconds between shots. Slow enough to be dodged, which is the game. */
const RECHARGE_TIME = 1.5;

/** `when ⟨this actor⟩ has recharged`, which is how the asking is found again. */
const RECHARGED = 'world_on_Zapping_HasRechargedEvent';

/** `set recharge time of ⟨me⟩ to ⟨1.5⟩`. */
const recharge = (): ActorValue => ({
  setter: RECHARGE,
  type: 'number',
  value: RECHARGE_TIME,
});

/** `when ⟨me⟩ has recharged: make ⟨me⟩ zap` — the asking. */
const firing = (): BlockJson => ({
  type: RECHARGED,
  next: {block: {type: MAKE_ZAP, inputs: {VALUE: me()}}},
});

/** Whether the actor already fires: a handler that zaps when recharged. */
const fires = (data: ActorData | undefined) =>
  rootsOf(data).some(
    root => root.type === RECHARGED && root.next?.block?.type === MAKE_ZAP,
  );

export const shootsAtEnhancement: Enhancement = {
  id: 'shoots-at',
  subject: 'actor',
  name: 'Shoots whenever it can',
  description:
    'Makes this actor fire on its own, as often as it has recharged: every second and a half it sends another actor of your choosing off the way it is facing — straight up for something that never turns, and the direction is a block in the handler. How often it fires and how fast a shot flies are blocks in its file. The thing it sends is given what a shot needs: a way of moving, something to hit with, and a few seconds to live.',
  brings: [
    'Zaps',
    'a handler that fires when recharged, and a handler for the shot',
    'Can Move, Can Collide and Expires, on what it sends',
  ],
  asks: {label: 'Sending', options: actorChoices},
  applied(source: MultiFileSource, target: EnhanceTarget, answer?: string) {
    const actor = actorAt(source, target);
    return (
      wears(actor, ZAPS) &&
      fires(actor) &&
      answer !== undefined &&
      sends(actor, target) === answer
    );
  },
  apply(source: MultiFileSource, target: EnhanceTarget, answer?: string) {
    if (answer === undefined) {
      return source;
    }
    let current = importRules(source, [
      'Zapping',
      'Physics',
      'Collisions',
      'Expiry',
    ]);

    current = editActor(current, target, data => {
      let next = withVariable(electTraits(data, [ZAPS]), SHOT_VAR);
      if (!fires(next)) {
        next = withValue(next, recharge());
        next = addRoot(next, firing());
      }
      return sends(next, target) === undefined
        ? addRoot(next, sending(target, answer))
        : resend(next, target, answer);
    });

    current = editActor(current, targetOf(answer), data =>
      electTraits(data, SHOT_TRAITS),
    );
    return current;
  },
};
