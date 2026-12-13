// The quests of the simple lab (specs/QUESTS_PLAN.md). A trait, a block type
// or a rule's member named here that does not exist fails without a sound, so
// `catalogue.test` looks each one up.

import type {Quest} from './types';

const COLLECTS = 'Collection#CollectsTrait';
const CAN_BE_COLLECTED = 'Collection#CanBeCollectedTrait';

export const QUESTS: readonly Quest[] = [
  {
    id: 'treasure-hunter',
    title: 'Treasure hunter',
    says: 'A room is more fun with treasure in it. Fill yours, then go and get it all.',
    unlock: {kind: {wears: COLLECTS}},
    needs: 'Give an actor “Collects things”.',
    roles: {
      player: {wears: COLLECTS},
      treasure: {wears: CAN_BE_COLLECTED},
    },
    steps: [
      {
        says: 'Put 3 of something that can be collected in your scene.',
        has: 'treasure',
        placed: 3,
      },
      {
        says: 'Play your game and collect 3 of them.',
        ran: {
          what: 'event',
          owner: 'Collection',
          id: 'collects',
          on: ['player', 'treasure'],
          times: 3,
        },
      },
    ],
    reward: [
      {kind: 'actor', id: 'ruby'},
      {kind: 'actor', id: 'emerald'},
      {kind: 'actor', id: 'chest'},
    ],
    rewardSays:
      'Each is something new to collect. Press New actor and pick one to add it to your game.',
  },
];

/** The quest that pays out a stock actor, if one does. */
export const questPaying = (actorId: string): Quest | undefined =>
  QUESTS.find(quest =>
    quest.reward.some(
      target => target.kind === 'actor' && target.id === actorId,
    ),
  );

export const questById = (id: string): Quest | undefined =>
  QUESTS.find(quest => quest.id === id);
