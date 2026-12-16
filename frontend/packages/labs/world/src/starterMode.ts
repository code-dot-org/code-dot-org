// The starter mode: a narrower way in to the same project, for a level
// written for third grade (specs/STARTER_MODE_PLAN.md).
//
// The bargain is App Builder's (`appBuilder`): what the mode does not offer
// is left out, not withheld, and no file is refused. A project holding a
// layer, a camera or a script the mode has no control for loads and runs.
//
// A level says which tier with `levelData.interface`. Each tier is the one
// before it with more offered:
//
//   place    the stage and the preview: put actors down, move them, play
//   verbs    and what an actor can do, as a checklist
//   events   and what it does when something happens, as short stacks

import {useMaybeLevelProperties} from '@code-dot-org/lab/contexts';

import type {GameKind} from './gameKind';
import {
  levelGameKind,
  starterTier,
  type StarterTier,
  type WorldLevelProperties,
} from './levelData';

/** The level's tier, or undefined for the lab as it is. For a component. */
export function useStarterTier(): StarterTier | undefined {
  return starterTier(useMaybeLevelProperties<WorldLevelProperties>());
}

/** The kind of game the level says it is, if it says. For a component. */
export function useLevelGameKind(): GameKind | undefined {
  return levelGameKind(useMaybeLevelProperties<WorldLevelProperties>());
}

/** Whether a tier shows the card's Can list: every tier past `place`. */
export const showsVerbs = (tier: StarterTier | undefined): boolean =>
  tier === 'verbs' || tier === 'events';

/** Whether a tier shows the game's code: the events tier. */
export const showsCode = (tier: StarterTier | undefined): boolean =>
  tier === 'events';

/** A block a starter drawer offers: its type, or the block as a toolbox holds it. */
export type StarterBlock =
  | string
  | {
      kind: 'block';
      type: string;
      inputs: object;
      fields?: object;
      extraState?: object;
    };

/** An iris, closing or opening on the subject (`effect/stock/transitions`). */
const iris = (type: string, effect: string, inputs: object = {}) => ({
  type,
  fields: {EFFECT: effect},
  extraState: {
    params: [
      {id: 'center', name: 'center', type: 'actor', defaultValue: [0.5, 0.5]},
    ],
  },
  inputs: {EPARAM_0_0: {shadow: {type: 'world_subject_actor'}}, ...inputs},
});

/** A block whose ACTOR starts on the subject: the game's code has no `this actor`. */
const subjectOf = (type: string) => ({
  kind: 'block' as const,
  type,
  inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
});

const number = (value: number) => ({
  shadow: {type: 'math_number', fields: {NUM: value}},
});

/**
 * What a starter level's workspace offers, by what each block is: what can
 * happen (When), actions (Do), setters (Change), how an actor looks (Look),
 * questions (Ask), and `if`, `repeat` and the logic to join them (Control).
 * A value is read where it is set: its getter follows its setter in Change. An allowlist, as the verbs are. A block of a rule the
 * project does not hold is not offered, and a drawer with nothing offered is
 * not shown.
 *
 * `subject actor` and its like are not drawers' own blocks: a hat's own `+`
 * offers them where they have a name and a picture. They stand in sockets.
 */
export const STARTER_BLOCKS: ReadonlyArray<{
  name: string;
  /** A Font Awesome icon's name, drawn before the drawer's. */
  icon: string;
  blocks: readonly StarterBlock[];
}> = [
  {
    name: 'When',
    icon: 'bell-ring',
    blocks: [
      'world_on_Collection_IsCollectedByEvent',
      'world_on_Collection_CollectsEvent',
      'world_on_Collisions_StartsTouchingEvent',
      'world_on_Health_IsDamagedEvent',
      'world_on_Health_RunsOutOfHealthEvent',
      'world_on_Space_CreatedEvent',
      // Which edge it went off by, or any (`engine/rules/spatial`).
      'world_on_Space_LeftSceneEvent',
      // Where a scene starts: each scene the World loads, the first included.
      'world_on_a_scene_starts',
      'world_on_Goals_TheGameIsWonEvent',
      'world_on_Goals_TheGameIsLostEvent',
    ],
  },
  {
    name: 'Do',
    icon: 'bolt-lightning',
    blocks: [
      {
        kind: 'block',
        type: 'world_do_Scoring_AddToTheScoreAction',
        inputs: {VALUE: number(10)},
      },
      {
        kind: 'block',
        type: 'world_do_Scoring_TakeFromTheScoreAction',
        inputs: {VALUE: number(10)},
      },
      'world_do_Scoring_ResetTheScoreAction',
      'world_play_sound',
      'world_do_Speech_MakeSayForSecondsAction',
      {
        kind: 'block',
        type: 'world_remove_actor',
        // The game's code has no `this actor`.
        inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
      },
      'world_create_actor',
      {
        kind: 'block',
        type: 'world_show_hint',
        inputs: {ON: {shadow: {type: 'world_subject_actor'}}},
      },
      {
        kind: 'block',
        type: 'world_play_effect',
        inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
      },
      {
        kind: 'block',
        type: 'world_play_effect_then',
        inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
      },
      // Ready-made: the screen closes on the subject, the next scene starts,
      // and it opens on the subject there (specs/SCENE_TRANSITIONS_PLAN.md).
      {
        kind: 'block',
        ...iris('world_play_screen_effect_then', 'irisClose', {
          DO: {
            block: {
              type: 'world_start_next_scene',
              next: {block: iris('world_play_screen_effect', 'irisOpen')},
            },
          },
        }),
      },
      {kind: 'block', ...iris('world_play_screen_effect', 'irisOpen')},
      'world_do_Health_HealAction',
      'world_do_Health_TakeDamageAction',
      'world_do_Goals_WinTheGameAction',
      'world_do_Goals_LoseTheGameAction',
      'world_do_Goals_StartAgainAction',
      'world_start_next_scene',
      'world_start_scene',
      'world_restart_scene',
      'world_zoom_game_camera',
    ],
  },
  {
    // Places: where an actor is, and moving one there. A rule's blocks that
    // give a place come after (`withSimpleBlocks`).
    name: 'Where',
    icon: 'compass',
    blocks: [
      {
        kind: 'block',
        type: 'world_move_to_place',
        inputs: {
          ACTOR: {shadow: {type: 'world_subject_actor'}},
          // A real block, so a created actor can be dropped in its socket.
          PLACE: {
            block: {
              type: 'world_location_of',
              inputs: {ACTOR: {shadow: {type: 'world_object_actor'}}},
            },
          },
        },
      },
      {
        kind: 'block',
        type: 'world_location_of',
        inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
      },
      'world_vector_of',
      {
        kind: 'block',
        type: 'world_step_from',
        inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
      },
      {
        kind: 'block',
        type: 'world_place_from',
        inputs: {
          PLACE: {
            shadow: {
              type: 'world_location_of',
              inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
            },
          },
        },
      },
    ],
  },
  {
    // Which actors: every one of a kind, or what is on a tile.
    name: 'What',
    icon: 'masks-theater',
    blocks: [
      'world_actor_kind',
      {
        kind: 'block',
        type: 'world_actors_at',
        inputs: {
          PLACE: {
            shadow: {
              type: 'world_step_from',
              inputs: {ACTOR: {shadow: {type: 'world_subject_actor'}}},
            },
          },
        },
      },
    ],
  },
  {
    // What sets an actor's or the game's value outright, each with what
    // reads it. Filled by the rules' simple settings (`withSimpleBlocks`).
    name: 'Change',
    // A crow until the lab loads a Font Awesome with the owl; 6.7 has none.
    icon: 'crow',
    blocks: ['world_get_Scoring_ScoreProperty'],
  },
  {
    // How an actor looks. The game's code has no `this actor`, so each
    // starts on the subject, and a copy from another on the object.
    name: 'Look',
    icon: 'paintbrush',
    blocks: [
      ...[
        'world_make_size',
        'world_grow',
        'world_shrink',
        'world_turn',
        'world_turn_toward',
        'world_face',
      ].map(subjectOf),
      ...['world_size_like', 'world_turn_like', 'world_face_like'].map(
        type => ({
          kind: 'block' as const,
          type,
          inputs: {
            ACTOR: {shadow: {type: 'world_subject_actor'}},
            OTHER: {shadow: {type: 'world_object_actor'}},
          },
        }),
      ),
    ],
  },
  {
    // Questions, true or false, for an `if` to ask.
    name: 'Ask',
    icon: 'cloud-question',
    blocks: [
      'world_query_Collection_EveryIsCollectedQuery',
      'world_query_Health_HasHealthRemainingQuery',
      'world_is_last_scene',
      'world_scene_is',
      ...['world_is_size', 'world_is_turned', 'world_is_facing'].map(subjectOf),
    ],
  },
  {
    // Offered to all for now. To be locked until a lesson has taught each.
    name: 'Control',
    icon: 'brain-circuit',
    blocks: [
      'controls_if',
      {
        kind: 'block',
        type: 'controls_repeat_ext',
        inputs: {TIMES: number(3)},
      },
      {
        kind: 'block',
        type: 'logic_compare',
        // Left open for a value such as the score; a number to compare it to.
        inputs: {B: number(50)},
      },
      'logic_operation',
      'logic_negate',
      'math_number',
    ],
  },
];

/**
 * One thing a held verb can be set to: a number property of a rule, by the
 * words the rule gives it (`words` on the property, `scripts/rules`). The
 * same words are the property's simple block.
 */
export interface StarterVerbSettingSpec {
  /** What the list is called: "Speed". */
  label: string;
  /** The rule, by name: "Steering". */
  rule: string;
  /** Its property, by name: "chase speed". */
  property: string;
  /**
   * The rule's other properties set to the same value with it: health
   * with most health, so an actor starts full.
   */
  alsoSets?: readonly string[];
  /**
   * A whole number, counted up and down by ones and tens on the card, no
   * lower than `min`; absent, the property's words are the choices.
   */
  count?: {min: number};
}

/** A setting as the card offers it, read from the project's rule. */
export interface StarterVerbSetting {
  /** What the list is called: "Speed". */
  label: string;
  /** The setter of the property it sets (`ActorValue.setter`). */
  setter: string;
  choices: ReadonlyArray<{name: string; value: number}>;
  /** The property's own default, which an actor that sets none has. */
  unset: number;
  /** Counted, not chosen (`StarterVerbSettingSpec.count`). */
  count?: {min: number};
}

export interface StarterVerbSpec {
  /** The enhancement it is (`actors/enhance`). */
  id: string;
  /** What the card says the actor can do. */
  sentence: string;
  /** The sentence once it has been told whom, for one that asks. */
  told?: (whom: string) => string;
  /** What it asks, for one that asks. */
  question?: string;
  /** What a held one can be set to, each a list on its line of the card. */
  settingsFrom?: readonly StarterVerbSettingSpec[];
  /** One line more, for whoever is choosing. */
  about: string;
  /** The rule demo that shows it (`rules/demos`), by stock rule id. */
  demo: string;
}

/**
 * What an actor or the game can be given on a starter level's card, in the
 * order the pop-up lists it: an enhancement under the sentence the card
 * says. Whose each is, the enhancement says (`Enhancement.subject`).
 *
 * AN ALLOWLIST, as App Builder's are: an enhancement added to the shelf
 * tomorrow stays off the card until somebody decides it belongs. The words
 * are the mode's own, shorter than the shelf's. The picture is a rule's
 * demo, since a verb is what a rule does, seen on one actor.
 */
export const STARTER_VERBS: readonly StarterVerbSpec[] = [
  {
    id: 'top-down-controls',
    sentence: 'Moves with the arrow keys',
    about: 'Press an arrow key and it goes that way.',
    demo: 'arrows',
  },
  {
    id: 'grid-controls',
    sentence: 'Moves a square at a time',
    about: 'Each arrow key steps it one square, and each step is a turn.',
    demo: 'grid',
  },
  {
    id: 'goes-to-next-scene',
    sentence: 'Goes to the next scene',
    about:
      'The same one goes on to the next scene, with what it carries, and stands where that scene puts one.',
    demo: 'carryOver',
  },
  {
    id: 'is-solid',
    sentence: 'Is solid',
    about: 'Nothing passes through it: a wall, a door, a rock.',
    demo: 'solid',
  },
  {
    id: 'can-be-pushed',
    sentence: 'Can be pushed',
    about: 'Stepped into, it slides a square along, if there is room.',
    demo: 'grid',
  },
  {
    id: 'lets-through',
    sentence: 'Lets through',
    told: whom => `Lets ${whom} through`,
    question: 'Lets whom through?',
    about: 'It fills its square for everything except one kind of actor.',
    demo: 'grid',
  },
  {
    id: 'goal-square',
    sentence: 'Is a goal for',
    told: whom => `Is a goal for ${whom}`,
    question: 'A goal for whom?',
    about: 'It says when one of them rests on it, and when all goals have one.',
    demo: 'grid',
  },
  {
    id: 'grid-slides',
    sentence: 'Slides until something stops it',
    about: 'Each step carries on in a straight line, like on ice.',
    demo: 'grid',
  },
  {
    id: 'climbs-with-arrows',
    sentence: 'Climbs ladders',
    about: 'Up and down arrows take it up and down a ladder.',
    demo: 'climb',
  },
  {
    id: 'is-a-ladder',
    sentence: 'Is a ladder',
    about: 'Whatever climbs goes up and down it, and stands on top.',
    demo: 'climb',
  },
  {
    id: 'stays-inside',
    sentence: 'Stays inside the scene',
    about: 'It stops at every edge instead of going off.',
    demo: 'bounds',
  },
  {
    id: 'stays-across',
    sentence: 'Stops at the sides',
    about:
      'It stops at the left and right edges, and can still fall off the bottom.',
    demo: 'bounds',
  },
  {
    id: 'platformer-controls',
    sentence: 'Walks and jumps',
    settingsFrom: [
      {label: 'Jump', rule: 'Jumping', property: 'jump strength'},
      {
        label: 'Jumps',
        rule: 'Jumping',
        property: 'jumps allowed',
        count: {min: 1},
      },
    ],
    about: 'Left and right to walk. Space to jump.',
    demo: 'jump',
  },
  {
    id: 'falls',
    sentence: 'Falls',
    settingsFrom: [
      {label: 'Speed', rule: 'Gravity', property: 'gravity scale'},
    ],
    about: 'It drops until something solid stops it.',
    demo: 'gravity',
  },
  {
    id: 'holds-things-up',
    sentence: 'Is a wall or a floor',
    about: 'Nothing goes through it, and things can stand on it.',
    demo: 'solid',
  },
  {
    id: 'carries',
    sentence: 'Carries what stands on it',
    told: whom => `Carries ${whom}`,
    question: 'Carries whom?',
    about: 'A moving platform: what stands on it goes along with it.',
    demo: 'carry',
  },
  {
    id: 'rides',
    sentence: 'Rides moving platforms',
    about: 'It goes along with the moving platform it stands on.',
    demo: 'carry',
  },
  {
    id: 'slippery',
    sentence: 'Is slippery',
    told: whom => `Is slippery for ${whom}`,
    question: 'Who walks on it?',
    about: 'Ice: what walks on it keeps sliding after the key is let go.',
    demo: 'surfaces',
  },
  {
    id: 'conveys',
    sentence: 'Is a conveyor belt',
    told: whom => `Is a conveyor belt for ${whom}`,
    question: 'Who walks on it?',
    about: 'It carries along whatever stands on it.',
    demo: 'surfaces',
  },
  {
    id: 'walks-on-surfaces',
    sentence: 'Walks on special floors',
    about: 'It slides on ice and is carried by conveyor belts.',
    demo: 'surfaces',
  },
  {
    id: 'can-stack',
    sentence: 'Can stack',
    about: 'It rests on top of anything else that can stack.',
    demo: 'stacks',
  },
  {
    id: 'collects',
    sentence: 'Collects things',
    about: 'It picks up what it touches that can be picked up.',
    demo: 'collect',
  },
  {
    id: 'can-be-touched',
    sentence: 'Can be touched',
    about: 'Things run into it, and your code hears when.',
    demo: 'touch',
  },
  {
    id: 'can-be-collected',
    sentence: 'Can be picked up',
    about: 'Anything that collects things takes it.',
    demo: 'collect',
  },
  {
    id: 'goes-in-the-bag',
    sentence: 'Goes in the bag',
    about: 'Picked up and kept, to use later: a key for a door.',
    demo: 'inventory',
  },
  {
    id: 'is-a-lever',
    sentence: 'Is a lever',
    about: 'Press E beside it to flip it. Walls on its channel open or close.',
    demo: 'switches',
  },
  {
    id: 'is-a-switch',
    sentence: 'Is a plate',
    about: 'Step on it to flip it. Walls on its channel open or close.',
    demo: 'switches',
  },
  {
    id: 'is-a-switched-wall',
    sentence: 'Opens with a switch',
    about: 'A wall that a lever or plate on its channel opens and closes.',
    demo: 'switches',
  },
  {
    id: 'works-levers',
    sentence: 'Works levers',
    about: 'Press E while touching a lever to flip it.',
    demo: 'switches',
  },
  {
    id: 'teleport-pad',
    sentence: 'Is a teleport pad',
    about: 'Whatever uses pads goes from it to another pad on its channel.',
    demo: 'teleport',
  },
  {
    id: 'uses-teleport-pads',
    sentence: 'Uses teleport pads',
    about:
      'Stand on the middle of a pad and press E to go to another on its channel.',
    demo: 'teleport',
  },
  {
    id: 'patrols',
    sentence: 'Walks back and forth',
    settingsFrom: [{label: 'Speed', rule: 'Routes', property: 'route speed'}],
    about: 'It walks out along its points and back the way it came.',
    demo: 'routes',
  },
  {
    id: 'walks-a-loop',
    sentence: 'Walks a loop',
    settingsFrom: [{label: 'Speed', rule: 'Routes', property: 'route speed'}],
    about: 'It walks to each of its points and round to the start again.',
    demo: 'routesLoop',
  },
  {
    id: 'turns-at-walls',
    sentence: 'Turns round at walls',
    about: 'It goes until something solid stops it, then goes back.',
    demo: 'turning',
  },
  {
    id: 'turns-at-ledges',
    sentence: 'Walks its platform',
    about: 'It walks the floor it is on, and turns back at the edge.',
    demo: 'turning',
  },
  {
    id: 'hops',
    sentence: 'Hops',
    about: 'It jumps by itself, every so often.',
    demo: 'jump',
  },
  {
    id: 'wanders',
    sentence: 'Wanders about',
    settingsFrom: [
      {label: 'Speed', rule: 'Steering', property: 'wander speed'},
    ],
    about: 'It goes one way for a while, then picks another.',
    demo: 'steering',
  },
  {
    id: 'chases',
    sentence: 'Chases',
    told: whom => `Chases ${whom}`,
    question: 'Chases whom?',
    settingsFrom: [
      {label: 'Speed', rule: 'Steering', property: 'chase speed'},
      {label: 'Sees', rule: 'Steering', property: 'sight range'},
    ],
    about: 'It goes after somebody. You say who.',
    demo: 'steering',
  },
  {
    id: 'goes-home',
    sentence: 'Goes back home',
    about: 'When it stops chasing, it goes back to where it started.',
    demo: 'steering',
  },
  {
    id: 'steps-toward',
    sentence: 'Steps toward',
    told: whom => `Steps toward ${whom}`,
    question: 'Steps toward whom?',
    settingsFrom: [
      {
        label: 'Every how many turns',
        rule: 'Turns',
        property: 'turns per move',
        count: {min: 1},
      },
    ],
    about: 'Each turn, it steps a square closer to somebody.',
    demo: 'turns',
  },
  {
    id: 'steps-away',
    sentence: 'Steps away from',
    told: whom => `Steps away from ${whom}`,
    question: 'Steps away from whom?',
    settingsFrom: [
      {
        label: 'Every how many turns',
        rule: 'Turns',
        property: 'turns per move',
        count: {min: 1},
      },
    ],
    about: 'Each turn, it steps a square further from somebody.',
    demo: 'turns',
  },
  {
    id: 'grid-wanders',
    sentence: 'Wanders a square at a time',
    settingsFrom: [
      {
        label: 'Every how many turns',
        rule: 'Turns',
        property: 'turns per move',
        count: {min: 1},
      },
    ],
    about: 'Each turn, it steps a square any way it can.',
    demo: 'turns',
  },
  {
    id: 'grid-beat',
    sentence: 'Paces a square at a time',
    settingsFrom: [
      {
        label: 'Every how many turns',
        rule: 'Turns',
        property: 'turns per move',
        count: {min: 1},
      },
    ],
    about: 'Each turn it steps along its beat, and turns back at a wall.',
    demo: 'turns',
  },
  {
    id: 'flees',
    sentence: 'Runs from',
    told: whom => `Runs from ${whom}`,
    question: 'Runs from whom?',
    about: 'It runs away when somebody comes near. You say who.',
    demo: 'steering',
  },
  {
    id: 'prowls',
    sentence: 'Hunts when near',
    told: whom => `Hunts ${whom} when near`,
    question: 'Hunts whom?',
    about: 'It paces until somebody comes close, then comes after them.',
    demo: 'prowling',
  },
  {
    id: 'flaps',
    sentence: 'Flies after',
    told: whom => `Flies after ${whom}`,
    question: 'Flies after whom?',
    about: 'It flaps up and glides down toward somebody, like a bat.',
    demo: 'flapping',
  },
  {
    id: 'shoots-at',
    sentence: 'Shoots',
    told: what => `Shoots ${what}`,
    question: 'Shoots what?',
    about: 'It sends something out, again and again. You say what.',
    demo: 'spawner',
  },
  {
    id: 'health',
    sentence: 'Has health',
    settingsFrom: [
      {
        label: 'Amount',
        rule: 'Health',
        property: 'most health',
        alsoSets: ['health'],
        count: {min: 1},
      },
    ],
    about: 'It can be hurt a few times before it is gone.',
    demo: 'health',
  },
  {
    id: 'deals-damage',
    sentence: 'Hurts what it touches',
    about: 'Anything with health loses some when they touch.',
    demo: 'health',
  },
  {
    id: 'grid-strikes',
    sentence: 'Attacks by bumping',
    settingsFrom: [
      {label: 'How hard', rule: 'Turn Moves', property: 'strike damage'},
    ],
    about: 'Stepping into something with health hurts it.',
    demo: 'turns',
  },
  {
    id: 'knocked-back',
    sentence: 'Is knocked back when hurt',
    settingsFrom: [{label: 'How far', rule: 'Health', property: 'knock back'}],
    about: 'What hurts it shoves it away.',
    demo: 'health',
  },
  {
    id: 'leaves-behind',
    sentence: 'Leaves behind',
    told: what => `Leaves ${what} behind`,
    question: 'Leaves what behind?',
    about: 'When its health runs out, something is left where it was.',
    demo: 'health',
  },
  {
    id: 'can-be-stomped',
    sentence: 'Can be stomped',
    settingsFrom: [
      {label: 'Springy', rule: 'Collisions', property: 'springiness'},
    ],
    about: 'It is told when a stomper lands on it. Your code says what then.',
    demo: 'health',
  },
  {
    id: 'stomps',
    sentence: 'Stomps',
    settingsFrom: [
      {label: 'Bounce', rule: 'Collisions', property: 'stomp bounce'},
    ],
    about: 'It stomps what it lands on, and bounces back up.',
    demo: 'health',
  },
  {
    id: 'expires',
    sentence: 'Disappears after a while',
    about: 'It is there for a moment, then it is gone.',
    demo: 'expires',
  },
  {
    id: 'says-things',
    sentence: 'Says things',
    about: 'Words pop up over its head.',
    demo: 'speech',
  },
  {
    id: 'game-gravity',
    sentence: 'Has gravity',
    settingsFrom: [
      {label: 'Strength', rule: 'Gravity', property: 'amount of gravity'},
    ],
    about: 'Things that fall are pulled down. You say how hard.',
    demo: 'gravity',
  },
  {
    id: 'hides-button-prompts',
    sentence: 'Hides button prompts',
    about:
      'No key appears over a lever or a pad when the player could use it. The gamepad still lights its button.',
    demo: 'switches',
  },
  // The camera's, on a starter level's camera card (`cameraAbilities`).
  {
    id: 'camera-follows',
    sentence: 'Follows',
    told: whom => `Follows ${whom}`,
    question: 'Follows whom?',
    about: 'The view keeps somebody in the middle. You say who.',
    demo: 'cameraFollow',
  },
  {
    id: 'camera-eases',
    sentence: 'Catches up smoothly',
    settingsFrom: [
      {label: 'Speed', rule: 'Camera Ease', property: 'smoothness'},
    ],
    about: 'It slides after them instead of jumping.',
    demo: 'cameraEase',
  },
  {
    id: 'camera-deadzone',
    sentence: 'Ignores small moves',
    about: 'It waits until they leave the middle of the view.',
    demo: 'cameraDeadzone',
  },
  {
    id: 'camera-confined',
    sentence: 'Stays inside the scene',
    about: 'It never shows past the edges of the scene.',
    demo: 'cameraConfined',
  },
  {
    id: 'hud-bag',
    sentence: 'Shows the bag of',
    told: whom => `Shows the bag of ${whom}`,
    question: 'Whose bag?',
    about: 'What they carry, in the middle at the top of the game.',
    demo: 'inventory',
  },
  {
    id: 'hud-health',
    sentence: 'Shows the health of',
    told: whom => `Shows the health of ${whom}`,
    question: 'Whose health?',
    about:
      'A bar at the top right of the game, in place of the one over their head.',
    demo: 'health',
  },
  {
    id: 'hud-score',
    sentence: 'Has a score',
    about: 'It sits at the top left of the game. Your code adds to it.',
    demo: 'score',
  },
  {
    id: 'won-when-collected',
    sentence: 'Is won when everything is collected',
    told: whom => `Is won when every ${whom} is collected`,
    question: 'Every what?',
    about: 'The screen says YOU WIN when the last one is picked up.',
    demo: 'goals',
  },
  {
    id: 'lost-when-out',
    sentence: 'Is over when somebody is out of health',
    told: whom => `Is over when ${whom} is out of health`,
    question: 'Who?',
    about: 'They disappear, and the screen says GAME OVER.',
    demo: 'goals',
  },
];

/** A drawer's entry: a block's type, or the block with its sockets filled. */
type DrawerBlock = string | {type: string};

/** A drawer entry's block type. */
const typeOfItem = (item: string | {type: string}): string =>
  typeof item === 'string' ? item : item.type;

/**
 * The starter drawers with the blocks the project's rules mark simple added
 * after each drawer's own: events under When, actions under Do, places under
 * Where, each setter and then its getter under Change, and questions under
 * Ask. One a drawer
 * lists already is not listed twice.
 */
export function withSimpleBlocks<
  Drawer extends {name: string; blocks: ReadonlyArray<DrawerBlock>},
>(
  drawers: ReadonlyArray<Drawer>,
  simple: {
    when: readonly DrawerBlock[];
    do: readonly DrawerBlock[];
    where?: readonly DrawerBlock[];
    change: readonly DrawerBlock[];
    ask: readonly DrawerBlock[];
  },
): ReadonlyArray<Drawer> {
  const extra: Record<string, readonly DrawerBlock[]> = {
    When: simple.when,
    Do: simple.do,
    Where: simple.where ?? [],
    Change: simple.change,
    Ask: simple.ask,
  };
  return drawers.map(drawer => {
    const held = new Set(drawer.blocks.map(typeOfItem));
    const more = (extra[drawer.name] ?? []).filter(
      item => !held.has(typeOfItem(item)),
    );
    return more.length
      ? {...drawer, blocks: [...drawer.blocks, ...more]}
      : drawer;
  });
}

/** Leads the drawers that act on actors, so one can name a set of them. */
export const ANY_KIND = 'world_actor_kind';

/** The drawers that begin with `any ⟨kind⟩`. */
const LED_BY_ANY_KIND = new Set(['Look', 'Change', 'Ask']);

/**
 * The drawers with `any ⟨kind⟩` first where they act on actors: without it
 * a stack can say one actor, or all of them, and never a kind's.
 */
export function withAnyKind<
  Drawer extends {name: string; blocks: ReadonlyArray<DrawerBlock>},
>(drawers: ReadonlyArray<Drawer>): ReadonlyArray<Drawer> {
  return drawers.map(drawer =>
    LED_BY_ANY_KIND.has(drawer.name)
      ? {...drawer, blocks: [ANY_KIND, ...drawer.blocks]}
      : drawer,
  );
}

/** The toolbox without a drawer that holds nothing but its lead. */
export function withoutLoneLeads<
  Category extends {name?: string; blocks?: unknown[]},
>(toolbox: readonly Category[]): Category[] {
  const typeOf = (item: unknown) =>
    typeof item === 'string' ? item : (item as {type?: string})?.type;
  return toolbox.filter(
    category =>
      !(
        category.blocks?.length === 1 && typeOf(category.blocks[0]) === ANY_KIND
      ),
  );
}
