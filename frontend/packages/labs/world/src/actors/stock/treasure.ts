// "Ruby", "Emerald" and "Treasure Chest": more things to pick up, which a
// learner earns (specs/QUESTS_PLAN.md). Each is a Coin's bargain with another
// picture: it can be collected, and says nothing of what that is worth.

import {actorDocument} from '../actorDocument';

export const RUBY_SPRITE = 'ruby';
export const EMERALD_SPRITE = 'emerald';
export const CHEST_SPRITE = 'chest';

const collectible = (name: string, sprite: string) =>
  actorDocument({
    name,
    traits: ['Collection#CanBeCollectedTrait'],
    sprite: `${sprite}.png`,
  });

export const rubyActor = collectible('Ruby', RUBY_SPRITE);
export const emeraldActor = collectible('Emerald', EMERALD_SPRITE);
export const chestActor = collectible('Treasure Chest', CHEST_SPRITE);
