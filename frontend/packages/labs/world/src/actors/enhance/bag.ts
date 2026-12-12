// "Goes in the bag" — a thing that is collected and kept to spend: a key a
// door asks for. It wears Collection's Can Be Collected and Inventory's Can
// Be Carried, and everything that collects is given a bag, so what it walks
// into is in the bag without a line of code (`rules/stock/inventory`, "keep
// what is collected"). A Coin, which cannot be carried, is only counted.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {filePath} from '../../runtime/projectFiles';

import {actorAt, editActor, importRules} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {electTraits, wears} from './patch';

export const CARRIES = 'Inventory#CarriesTrait';
const CARRIED = 'Inventory#CanBeCarriedTrait';
const COLLECTED = 'Collection#CanBeCollectedTrait';
const COLLECTS = 'Collection#CollectsTrait';

/** Whether something in the project already goes in a bag. */
export const carriedSomewhere = (source: MultiFileSource): boolean =>
  Object.values(source.files).some(file =>
    (file.contents ?? '').includes(CARRIED),
  );

/** The project's actors that collect, as targets. */
const collectors = (source: MultiFileSource): EnhanceTarget[] =>
  Object.keys(source.files).flatMap(id => {
    const path = filePath(source, id);
    return path?.endsWith('.actor') &&
      (source.files[id].contents ?? '').includes(COLLECTS)
      ? [{kind: 'actor' as const, path: path.replace(/\.actor$/, ''), name: ''}]
      : [];
  });

export const goesInTheBagEnhancement: Enhancement = {
  id: 'goes-in-the-bag',
  subject: 'actor',
  name: 'Goes in the bag',
  description:
    'Lets this actor be picked up and kept: whatever collects it has it in its bag until it is spent, as a key a door asks for. A Coin is only counted; this is for things you use.',
  brings: ['Can Be Collected', 'Can Be Carried', 'a bag for what collects'],
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return wears(actor, CARRIED) && wears(actor, COLLECTED);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    let current = importRules(source, ['Collection', 'Inventory']);
    current = editActor(current, target, data =>
      electTraits(data, [COLLECTED, CARRIED]),
    );
    for (const collector of collectors(current)) {
      current = editActor(current, collector, data =>
        electTraits(data, [CARRIES]),
      );
    }
    return current;
  },
  // Taken away, it is no longer kept: it may still be picked up, which is
  // what it was before, and the bags it gave are left for what is in them.
  remove(source: MultiFileSource, target: EnhanceTarget) {
    return editActor(source, target, data => ({
      ...data,
      traits: (data.traits ?? []).filter(trait => trait !== CARRIED),
    }));
  },
};
