// "Drives Like a Kart" — up to a top speed, a turn, a drift, and its boost.
//
// One kart, driven by a script: straight until it is at speed, then a turn,
// then space held through the turn, then let go. The box is drawn wider while
// it drifts, since a drift is a state and a still frame has to show it.

import {ActorBuilder, PositionProperty, Vector} from '../../engine';

import {ARROW_CAPS, addCaps, capLook, keyboard} from './device';
import {demoWorld, type RuleDemo, type RuleModules} from './types';

/** The compiled rule's `drifting`, kept by `build` for `look`. */
let driftingOf: unknown;

export const kartDemo: RuleDemo = {
  rules: ['rules/motion', 'rules/drive', 'rules/kart'],
  seconds: 3,
  input: keyboard([
    [0, 3, ['up arrow']],
    [0.9, 2.3, ['right arrow']],
    [1.2, 2.1, ['space']],
  ]),
  build(modules: RuleModules) {
    const of = (path: string, name: string) => modules[path][name] as never;
    const world = demoWorld('kart', modules, kartDemo.rules);
    driftingOf = of('rules/kart', 'DriftingProperty');
    const kart = new ActorBuilder({id: 'kart', name: 'kart'})
      .useTraits([of('rules/kart', 'DrivesLikeAKartTrait')])
      // A frame 192 pixels wide holds about two units a second.
      .set(of('rules/kart', 'TopSpeedProperty'), 1.6)
      .set(of('rules/kart', 'AccelerationProperty'), 2.5)
      .set(of('rules/kart', 'SteersFullyAtProperty'), 1)
      .set(of('rules/kart', 'BoostProperty'), 1.2)
      .set(of('rules/kart', 'ChargeTimeProperty'), 0.8)
      .set(PositionProperty, new Vector(70, 116))
      .instantiate('kart');
    world.addActor(kart);
    addCaps(world, ARROW_CAPS);
    return {world, cast: {kart}};
  },
  look(id, actor, world) {
    const cap = capLook(id, world, ARROW_CAPS);
    if (cap) {
      return cap;
    }
    const drifting = Boolean(
      (actor as {get(property: unknown): unknown}).get(driftingOf),
    );
    return drifting
      ? {width: 22, height: 14, color: '#e5c07b'}
      : {width: 14, height: 18, color: '#e06c75'};
  },
};
