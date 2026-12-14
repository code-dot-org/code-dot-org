// The quests of the simple lab (specs/QUESTS_PLAN.md). A trait, a block type
// or a rule's member named here that does not exist fails without a sound, so
// `catalogue.test` looks each one up.

import type {Quest} from './types';

const COLLECTS = 'Collection#CollectsTrait';
const CAN_BE_COLLECTED = 'Collection#CanBeCollectedTrait';
const CAN_COLLIDE = 'Collisions#CanCollideTrait';
const CARRIES = 'Inventory#CarriesTrait';
const CAN_BE_CARRIED = 'Inventory#CanBeCarriedTrait';
const STOMPS = 'Collisions#StompsTrait';
const CAN_BE_STOMPED = 'Collisions#CanBeStompedTrait';
const IS_A_SWITCH = 'Switches#IsASwitchTrait';
const IS_A_SWITCHED_WALL = 'Switches#IsASwitchedWallTrait';
const IS_A_PAD = 'Teleport#IsATeleportPadTrait';
const USES_PADS = 'Teleport#UsesTeleportPadsTrait';

const STARTS_TOUCHING = 'world_on_Collisions_StartsTouchingEvent';
const IS_STOMPED_BY = 'world_on_Collisions_IsStompedByEvent';
const REPEAT = 'controls_repeat_ext';
const HAS_HEALTH = 'Health#HasHealthTrait';
const IS_DAMAGED = 'world_on_Health_IsDamagedEvent';
const PLAY_EFFECT = 'world_play_effect';
const PLAY_EFFECT_THEN = 'world_play_effect_then';
const PLAYS_EFFECT = [PLAY_EFFECT, PLAY_EFFECT_THEN];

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
  {
    id: 'locked-door',
    title: 'Locked door',
    says: 'A key is only worth finding if something is locked. Make a door that opens for whoever brings a key, and for nobody else.',
    unlock: {kind: {wears: CAN_BE_CARRIED}},
    needs: 'Add a Key, or give an actor “Goes in the bag”.',
    roles: {
      player: {wears: CARRIES},
      key: {wears: CAN_BE_CARRIED},
      door: {
        all: [
          {placed: 1},
          {wears: CAN_COLLIDE},
          {not: {wears: CARRIES}},
          {not: {wears: CAN_BE_CARRIED}},
        ],
      },
    },
    steps: [
      {
        says: 'In your code, add “when … starts touching …” and pick your player and your door.',
        block: {type: STARTS_TOUCHING, names: ['player', 'door']},
      },
      {
        says: 'Under it, use “if” to ask whether the player has a key.',
        block: {type: 'controls_if', under: STARTS_TOUCHING},
      },
      {
        says: 'Inside the “if”, make the player spend a key.',
        block: {
          type: 'world_do_Inventory_SpendsAAction',
          under: 'controls_if',
          names: ['key'],
        },
      },
      {
        says: 'Play your game: pick up a key and open the door with it.',
        ran: {
          what: 'block',
          owner: 'Carries',
          id: 'spends_a',
          on: ['player'],
        },
      },
      {
        says: 'The door is removed when it opens.',
        ran: {what: 'block', owner: 'world', id: 'remove actor', on: ['door']},
      },
    ],
    reward: [
      {kind: 'actor', id: 'silver-key'},
      {kind: 'actor', id: 'gate'},
    ],
    rewardSays:
      'A second key and a second door, for a room with two locks. Press New actor and pick one.',
  },
  {
    id: 'squash',
    title: 'Squash',
    says: 'Landing on something should count for something. Decide what happens to what gets stomped.',
    unlock: {kind: {wears: STOMPS}},
    needs: 'Give an actor “Stomps”.',
    roles: {
      player: {wears: STOMPS},
      pest: {wears: CAN_BE_STOMPED},
    },
    steps: [
      {
        says: 'Put something that can be stomped in your scene.',
        has: 'pest',
        placed: 1,
      },
      {
        says: 'In your code, add “when … is stomped by …” and pick what gets stomped.',
        block: {type: IS_STOMPED_BY, names: ['pest']},
      },
      {
        says: 'Under it, remove what was stomped.',
        block: {type: 'world_remove_actor', under: IS_STOMPED_BY},
      },
      {
        says: 'Play your game and stomp on one.',
        ran: {what: 'block', owner: 'world', id: 'remove actor', on: ['pest']},
      },
    ],
    reward: [
      {kind: 'actor', id: 'slime'},
      {kind: 'actor', id: 'beetle'},
    ],
    rewardSays:
      'Two more things to stomp on. Press New actor and pick one, then give it a way to move on its card.',
  },
  {
    id: 'secret-passage',
    title: 'Secret passage',
    says: 'A wall that opens is a secret until somebody finds the switch. Hide a way through your room.',
    unlock: {kind: {wears: IS_A_SWITCH}},
    needs: 'Add a Lever or a Plate.',
    roles: {
      switch: {wears: IS_A_SWITCH},
      wall: {wears: IS_A_SWITCHED_WALL},
    },
    steps: [
      {
        says: 'Put a switch in your scene.',
        has: 'switch',
        placed: 1,
      },
      {
        says: 'Put something that opens with a switch in your scene, on the same channel.',
        has: 'wall',
        placed: 1,
      },
      {
        says: 'In your code, add “when … is switched on” for your switch, and make something happen.',
        block: {
          type: 'world_on_Switches_IsSwitchedOnEvent',
          names: ['switch'],
        },
      },
      {
        says: 'Play your game and open the wall with the switch.',
        ran: {what: 'event', owner: 'Switches', id: 'opens', on: ['wall']},
      },
    ],
    reward: [
      {kind: 'actor', id: 'stone-plate'},
      {kind: 'actor', id: 'force-field'},
    ],
    rewardSays:
      'A new switch and a new wall for it to open. Press New actor and pick one.',
  },
  {
    id: 'there-and-back',
    title: 'There and back',
    says: 'Two pads make a shortcut. Lay one, then take it both ways.',
    unlock: {kind: {wears: IS_A_PAD}},
    needs: 'Add a Teleport Pad.',
    roles: {
      pad: {wears: IS_A_PAD},
      traveler: {wears: USES_PADS},
    },
    steps: [
      {
        says: 'Put 2 teleport pads in your scene.',
        has: 'pad',
        placed: 2,
      },
      {
        says: 'Play your game: take a pad there, and take one back.',
        ran: {
          what: 'event',
          owner: 'Teleport',
          id: 'sends',
          on: ['pad', 'traveler'],
          times: 2,
        },
      },
    ],
    reward: [
      {kind: 'actor', id: 'portal'},
      {kind: 'actor', id: 'rune-pad'},
    ],
    rewardSays:
      'Two more pads, each with its own look. Press New actor and pick one. Pads of one color go to each other.',
  },
  {
    id: 'again-and-again',
    title: 'Again and again',
    says: 'A “repeat” does the same thing as many times as you say. Use one to pay out a jackpot.',
    unlock: {block: REPEAT},
    needs: 'Use a “repeat” block in your code.',
    hidden: true,
    roles: {},
    steps: [
      {
        says: 'Give your game a score, then put “add to the score” inside a “repeat”.',
        block: {type: 'world_do_Scoring_AddToTheScoreAction', under: REPEAT},
      },
      {
        says: 'Play your game until it has added to the score 5 times.',
        ran: {
          what: 'block',
          owner: 'Scoring',
          id: 'add_to_the_score',
          times: 5,
        },
      },
    ],
    reward: [{kind: 'actor', id: 'star'}],
    rewardSays:
      'A gold star, to collect. Press New actor and pick it to add it to your game.',
  },
  {
    id: 'ouch',
    title: 'Ouch',
    says: 'A hit should look like a hit. Make whoever gets hurt show it.',
    unlock: {kind: {wears: HAS_HEALTH}},
    needs: 'Give an actor “Has health”.',
    roles: {hurt: {wears: HAS_HEALTH}},
    steps: [
      {
        says: 'In your code, add “when … is damaged” and pick who gets hurt.',
        block: {type: IS_DAMAGED, names: ['hurt']},
      },
      {
        says: 'Under it, add “play … on …” and choose an effect.',
        block: {type: PLAYS_EFFECT, under: IS_DAMAGED},
      },
      {
        says: 'Play your game and get hurt.',
        ran: {what: 'block', owner: 'world', id: 'play effect', on: ['hurt']},
      },
    ],
    reward: [{kind: 'effect', id: 'jolt'}],
    rewardSays:
      'Jolt shakes an actor for a moment. Choose it in a “play … on …” block.',
  },
  {
    id: 'gone-in-a-puff',
    title: 'Gone in a puff',
    says: 'Things that just disappear are easy to miss. Send one off with an effect first.',
    unlock: {block: 'world_remove_actor'},
    needs: 'Use “remove actor” in your code.',
    roles: {thing: {placed: 1}},
    steps: [
      {
        says: 'In your code, add “play … on …, afterwards do” and put a “remove actor” inside it.',
        block: {type: 'world_remove_actor', under: PLAY_EFFECT_THEN},
      },
      {
        says: 'Play your game until the effect plays on something.',
        ran: {what: 'block', owner: 'world', id: 'play effect', on: ['thing']},
      },
      {
        says: 'It is removed when the effect is over.',
        ran: {what: 'block', owner: 'world', id: 'remove actor', on: ['thing']},
      },
    ],
    reward: [{kind: 'effect', id: 'sparkle'}],
    rewardSays:
      'Sparkle sends a glint of light across an actor. Choose it in a “play … on …” block.',
  },
  {
    id: 'set-the-scene',
    title: 'Set the scene',
    says: 'A scene can have a mood of its own. Give yours one.',
    unlock: {any: PLAYS_EFFECT.map(block => ({block}))},
    needs: 'Use “play … on …” in your code.',
    roles: {},
    steps: [
      {
        says: 'Click an empty spot in your scene and choose an Effect beside Background.',
        sceneEffect: true,
      },
    ],
    reward: [
      {kind: 'effect', id: 'rain'},
      {kind: 'effect', id: 'snow'},
    ],
    rewardSays:
      'Two kinds of weather. Click an empty spot in a scene and choose one as its Effect.',
  },
];

/** The quest that pays out a stock effect, if one does. */
/** Why an effect a quest holds back cannot be chosen yet. */
export const effectLockedSays = (effectId: string): string =>
  `Earn this in the quest “${
    questPayingEffect(effectId)?.title ?? 'a quest'
  }”.`;

export const questPayingEffect = (effectId: string): Quest | undefined =>
  QUESTS.find(quest =>
    quest.reward.some(
      target => target.kind === 'effect' && target.id === effectId,
    ),
  );

/** Every stock effect some quest pays out. */
export const EFFECTS_PAID: readonly string[] = QUESTS.flatMap(quest =>
  quest.reward.flatMap(target => (target.kind === 'effect' ? [target.id] : [])),
);

/** The quest that pays out a stock actor, if one does. */
export const questPaying = (actorId: string): Quest | undefined =>
  QUESTS.find(quest =>
    quest.reward.some(
      target => target.kind === 'actor' && target.id === actorId,
    ),
  );

export const questById = (id: string): Quest | undefined =>
  QUESTS.find(quest => quest.id === id);
