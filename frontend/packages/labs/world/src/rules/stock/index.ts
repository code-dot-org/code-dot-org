// The stock rule library — rules a learner can import into a project.
//
// The counterpart to the stock EFFECT library, and it exists for the same
// reason: a rule is a lot to write from nothing, and the first useful thing a
// learner does with one is read it. Importing copies the workspace into
// `rules/<id>.rule`, where it is theirs — openable, editable, and no longer
// connected to anything here.
//
// It is also how gravity now reaches a project. There is no built-in gravity
// rule any more (see `builtinMeta`): "Has Gravity" is one of these, and the
// default project is a project that imported it.

import type {OfferedTo} from '../../actors/actorPurpose';

import {stockContents} from './contents';

/** One entry in the library. */
export interface StockRule {
  /**
   * File stem this is imported as — `gravity` becomes `rules/gravity.rule`.
   *
   * Only a file name. References are built from the rule's NAME, so where the
   * copy lands and what it is called on disk are the learner's business.
   */
  id: string;
  /**
   * What the rule is, matching its `define rule` NAME — "Gravity".
   *
   * The name every reference to its members is built from
   * (`Gravity#AffectedByGravityTrait`), so two rules answering to one name is
   * an ambiguity, which is why importing the same stock rule twice is a no-op.
   */
  name: string;
  /** What using it gives a world, matching ABILITY — "Has Gravity". */
  ability: string;
  /** One line on what the rule does, for the import dialog. */
  description: string;
  /** What it gives an actor, in the dialog: the traits it provides. */
  provides: readonly string[];
  // NO `foundational` FLAG. There was one, and it marked the rules a project
  // ran by merely holding — the keyboard, because noticing a keypress is not a
  // mechanic anybody opts into. That is every rule now (blockly/projectModules),
  // so the flag marked nothing and the distinction it drew has no other half.
  /**
   * Whose traits these are, when they are not an actor's.
   *
   * A camera rule's traits go on a CAMERA — `add trait ⟨…⟩ to camera ⟨…⟩` —
   * and importing the rule does nothing on its own. Said here because the
   * shelf is read by the import dialog and by the AI tutor, and a reader told
   * only the trait names assumes an actor. Checked against what the rule
   * actually declares (`stockRuleSubjects.test.ts`), so it cannot drift.
   */
  subject?: 'camera';
  /**
   * Which kinds of actor it is offered to: a game's, an interface's, or both
   * (`actors/actorPurpose`, `OfferedTo`),
   * which decides what the rule shelf offers where (specs/PURPOSE_PLAN.md).
   */
  for: OfferedTo;
  /**
   * The `.rule` workspace JSON. A shelf rule's is loaded when wanted, and
   * reading it before then throws (`STOCK_RULES`).
   */
  contents: string;
}

/**
 * The library: the mechanics that used to be engine code, in the order a project
 * is likely to want them.
 */
const SHELF: ReadonlyArray<Omit<StockRule, 'contents'>> = [
  {
    id: 'motion',
    name: 'Physics',
    for: 'game',
    ability: 'Has Physics',
    description:
      'Gives actors a speed, moves them by it every frame, and lets a force change it.',
    provides: ['Can Move'],
  },
  {
    id: 'collisions',
    name: 'Collisions',
    for: 'game',
    ability: 'Notices Collisions',
    description:
      'Works out which actors are touching which, once a tick, and writes each one down. Says nothing about what to do about it.',
    provides: ['Can Collide'],
  },
  {
    id: 'isSolid',
    name: 'Solid',
    for: 'game',
    ability: 'Is Solid',
    description:
      'Marks a thing nothing passes through: a wall, a floor, a door. The rules that move things read it, and say when they bump into it.',
    provides: ['Solid'],
  },
  {
    id: 'solid',
    name: 'Solid Bodies',
    for: 'game',
    ability: 'Has Solid Bodies',
    description:
      'Stops moving actors passing through solid ones, pushing them out at the face they entered.',
    provides: [],
  },
  {
    id: 'collect',
    name: 'Collection',
    for: 'game',
    ability: 'Collects Things',
    description:
      'Lets an actor pick up the things it walks into, and says which kinds can be picked up. It keeps what each collector has taken, so a game can ask how many of a kind somebody holds, and raises an event on both sides of the moment.',
    provides: ['Collects', 'Can Be Collected'],
  },
  {
    id: 'inventory',
    name: 'Inventory',
    for: 'game',
    ability: 'Holds Things',
    description:
      'A bag: what an actor is holding, and the way to spend one of a kind. Collection keeps a record of everything picked up, which only grows; this is the half that can go down, for a key that is gone once the door is open.',
    provides: ['Carries', 'Can Be Carried'],
  },
  {
    id: 'health',
    name: 'Health',
    for: 'both',
    ability: 'Has Health',
    description:
      'Lets actors be damaged and run out. One ability says what can be damaged and the other says what damages it, so a spike, an energy ball and a patrolling crawler are dangerous without knowing who to. Contact damage is spaced by a mercy time, and running out raises an event rather than removing anything — what running out means is the game\u2019s to say.',
    provides: ['Has Health', 'Deals Damage'],
  },
  {
    id: 'stomping',
    name: 'Stomping',
    for: 'game',
    ability: 'Has Stomping',
    description:
      'Lets something come down on top of something else and both be told so, and sends the stomper back up. What a stomp means is the game\u2019s to say; a stomper on top of something dangerous is spared its damage.',
    provides: ['Stomps', 'Can Be Stomped'],
  },
  {
    id: 'steering',
    name: 'Steering',
    for: 'game',
    ability: 'Chases and Flees',
    description:
      'Lets an actor go after another one, or run from it. A chaser walks toward what it is told to chase and stops when it is close enough; a fleer runs only when the thing it avoids is too near. It sets velocity, so walls still stop it and gravity still owns the vertical when you say so \u2014 and it brings the \u201cdistance from \u2039a\u203a to \u2039b\u203a\u201d block, which is what \u201cthe nearest enemy\u201d is asked with.',
    provides: ['Chases', 'Flees', 'Wanders', 'Goes Home'],
  },
  {
    id: 'path',
    name: 'Path',
    for: 'game',
    ability: 'Finds a Way',
    description:
      'Works out the next step toward something, around whatever solid is in between \u2014 which is what Steering cannot do: going toward a thing walks into the wall in front of it. It floods outward from the goal a square at a time and hands back the square to walk to, on a beat rather than every frame. What a square IS is a setting, so a tiled room and a room of scattered crates search the same way.',
    provides: ['Finds a Way'],
  },
  {
    id: 'patrol',
    name: 'Patrol',
    for: 'game',
    ability: 'Patrols',
    description:
      'Walks an actor out and back on a beat of its own, across or down or both. What an enemy does when the player is not there, and what a moving platform does always.',
    provides: ['Patrols Across', 'Patrols Down'],
  },
  {
    id: 'routes',
    name: 'Routes',
    for: 'game',
    ability: 'Follows a Route',
    description:
      'Walks an actor along points placed in the scene, from where it stands: out and back, or round and round. The points are dragged in the scene editor and move with the actor, which is what a guard\u2019s round and a moving platform\u2019s track both are.',
    provides: ['Follows a Route'],
  },
  {
    id: 'carry',
    name: 'Carrying',
    for: 'game',
    ability: 'Carries Riders',
    description:
      'Moves whatever is standing on an actor along with it, however that actor is being moved \u2014 a lift, a raft, a platform on a track. Two abilities: what carries, and what rides.',
    provides: ['Carries', 'Rides'],
  },
  {
    id: 'time',
    name: 'Time',
    for: 'both',
    ability: 'Keeps Time',
    description:
      'Lets things happen every so often, and lets things be done only every so often. A timer belongs to an actor and raises an event on its own beat \u2014 a spawner, a blinking lamp, a bomb \u2014 and each one starts, stops and restarts on its own. A cooldown is the same idea with the sides swapped: ask whether it is ready, and start the wait when it is used. And an actor can ask to be told as each frame ends, with how long it lasted.',
    provides: ['Has a Timer', 'Has a Cooldown', 'Hears Each Frame'],
  },
  {
    id: 'spawner',
    name: 'Spawner',
    for: 'game',
    ability: 'Sends Things',
    description:
      'Sends something on a beat that closes as the game goes on \u2014 which is what makes a wave a wave rather than a metronome. It says WHEN and how many, and never what: the handler for "sends something" places whatever the wave is made of. Set how many to send to stop after a number of them, and closer each time to under one to make each gap shorter than the last.',
    provides: ['Sends Things'],
  },
  {
    id: 'conversation',
    name: 'Conversation',
    for: 'both',
    ability: 'Has a Conversation',
    description:
      'Keeps a place in a script and moves through it. It raises an event each time it moves, so the project decides what each line is — a portrait, a sound, a question — and `go to line` is how a choice sends the talk somewhere else.',
    provides: ['Has a Conversation'],
  },
  {
    id: 'speech',
    name: 'Speech',
    for: 'both',
    ability: 'Speaks',
    description:
      'Holds the words an actor is saying and how long for. "make \u2026 say" starts it, and the rule raises "starts saying" and "stops saying" \u2014 it draws nothing, so a bubble or a caption is whatever answers those. The Speech Bubble enhancement answers them with a bubble over the actor.',
    provides: ['Speaks'],
  },
  {
    id: 'score',
    name: 'Scoring',
    for: 'both',
    ability: 'Keeps Score',
    description:
      'A score the whole world shares, and an event the moment it reaches the target. Says when the game is won; what winning looks like is the project\u2019s to write.',
    provides: ['Watches the Score'],
  },
  {
    id: 'goals',
    name: 'Goals',
    for: 'game',
    ability: 'Has an Ending',
    description:
      'Won, lost, and the way back to neither \u2014 the two moments every game has, in one place that guards them. The first ending is the one that counts; what winning LOOKS like is still the project\u2019s.',
    provides: ['Watches the Ending'],
  },
  {
    id: 'input',
    name: 'Input',
    for: 'both',
    ability: 'Reads the Keyboard',
    description:
      'Raises an event when a key goes down or comes up, so a handler can react to a press rather than to it being held. The world hears every key; an actor hears the ones it elected to.',
    provides: [
      'Takes Keyboard Input',
      'Uses the Action Key',
      'Uses the Jump Key',
    ],
  },
  {
    id: 'mouse',
    name: 'Mouse',
    for: 'both',
    ability: 'Reads the Mouse',
    description:
      'Raises an event when a mouse button goes down or comes up, on the same terms as the keyboard rule, and tells an actor when a press landed on it. Where the pointer is is not an event — it is the “mouse position” block, which answers at any moment.',
    provides: ['Takes Mouse Input', 'Can Be Clicked'],
  },
  {
    id: 'gestures',
    name: 'Gestures',
    for: 'both',
    ability: 'Reads Gestures',
    description:
      'What a press, a movement and a release add up to: a drag, a swipe, a hold. A gesture belongs to what the press began on, so a thing stays yours to drag once the finger has left it. How far and how fast before a press counts as one of these are numbers you can change.',
    provides: ['Takes Gestures'],
  },
  {
    id: 'tabNavigation',
    name: 'Tab Navigation',
    for: 'interface',
    ability: 'Moves Focus with Tab',
    description:
      'One actor at a time holds the keyboard. Tab moves the focus to the next control and Escape drops it, which is also what hands Tab back to the page. An actor can take the focus when it is clicked — or say it never does, for a control that is only ever pointed at.',
    provides: ['Can Be Focused'],
  },
  {
    id: 'arrows',
    name: 'Arrow Keys',
    for: 'game',
    ability: 'Moves with Arrow Keys',
    description:
      'Moves an actor while the arrow keys are held, at a speed the actor carries. Across and down are separate abilities: a platformer takes one, a top-down game takes both.',
    provides: ['Moves Across', 'Moves Down'],
  },
  {
    id: 'grid',
    name: 'Grid',
    for: 'game',
    ability: 'Moves on a Grid',
    description:
      'Moves an actor one whole square at a time instead of by a speed, refusing a step it cannot finish. Solid things block a step and crates are pushed by one, which is the whole of a board game.',
    provides: ['Steps on the Grid', 'Can Be Pushed'],
  },
  {
    id: 'history',
    name: 'History',
    for: 'both',
    ability: 'Undoes Moves',
    description:
      'Writes down where everything is when the project says a move is happening, and puts it all back when the project says to undo one. Eight moves deep, and it remembers places rather than everything.',
    provides: ['Remembers Where It Was'],
  },
  {
    id: 'turns',
    name: 'Turns',
    for: 'game',
    ability: 'Takes Turns',
    description:
      'A clock only the player can wind: the project says when a turn has happened, and everything that takes turns is told to act. A number on each actor says how often \u2014 every turn, every other one, never.',
    provides: ['Takes a Turn'],
  },
  {
    id: 'turnMoves',
    name: 'Turn Moves',
    for: 'game',
    ability: 'Moves on Its Turn',
    description:
      'What something on a grid does with its turn: step toward somebody, step any way, or step along a beat and turn back when the way is shut. Each steps as anything on the grid steps, pushing what can be pushed and bumping what cannot.',
    provides: [
      'Steps Toward',
      'Wanders on the Grid',
      'Walks a Beat on the Grid',
    ],
  },
  {
    id: 'gravity',
    name: 'Gravity',
    for: 'game',
    ability: 'Has Gravity',
    description:
      'Pulls actors downward, lands them on solid ground, and tells them when they start and stop falling. Landing is about DIRECTION \u2014 a faller has to be coming down onto a thing to rest on it \u2014 so a ledge that only acts as ground is one you jump up through, and a ledge that is also Solid is one you cannot.',
    provides: ['Affected by Gravity', 'Acts as Ground'],
  },
  {
    id: 'jump',
    name: 'Jumping',
    for: 'game',
    ability: 'Jumps',
    description:
      'Pushes an actor away from the ground when it asks, and only when it has a jump left. Carries a jump height, a moment of grace after walking off a ledge, and a count for double jumps.',
    provides: ['Jumps', 'Jumps on the Jump Key', 'Hops'],
  },
  {
    id: 'jetpack',
    name: 'Jetpack',
    for: 'game',
    ability: 'Flies with a Jetpack',
    description:
      'Thrust for as long as a key is held, against gravity, out of a tank that empties. Carries the push, a top climbing speed, the fuel and how fast it burns — and says when the flying starts, stops, or runs dry.',
    provides: ['Flies with a Jetpack'],
  },
  {
    id: 'climb',
    name: 'Climbing',
    for: 'game',
    ability: 'Climbs Ladders',
    description:
      'A ladder to go up, and — the part a one-way platform cannot do on its own — to go back down through. Says what a ladder is, what climbs one, and offers a control scheme for the arrow keys that a climber need not take.',
    provides: ['Can Be Climbed', 'Climbs'],
  },
  {
    id: 'surfaces',
    name: 'Surfaces',
    for: 'game',
    ability: 'Has Special Floors',
    description:
      'Three kinds of floor that do something to whoever stands on them: a belt that carries you along, ice you cannot stop or turn on, and sludge that drags. A tile takes one; a walker takes one trait and meets all three.',
    provides: ['Conveys', 'Slippery', 'Slows', 'Stands on Surfaces'],
  },
  {
    id: 'turning',
    name: 'Turning',
    for: 'game',
    ability: 'Turns at Walls',
    description:
      'Goes the way it is facing and turns when it stops getting anywhere. One number decides what kind of enemy it is: a hundred and eighty is a ball rolling back and forth, ninety is a rocket taking the next turning.',
    provides: ['Turns When It Hits Something', 'Turns at Ledges'],
  },
  {
    id: 'prowling',
    name: 'Prowling',
    for: 'game',
    ability: 'Prowls',
    description:
      'An enemy that goes the way it is going and reconsiders only where reconsidering is possible — when it lands, when it reaches a ladder, when a climb ends. It takes ladders using the same trait a player does.',
    provides: ['Prowls'],
  },
  {
    id: 'flapping',
    name: 'Flapping',
    for: 'game',
    ability: 'Flaps and Glides',
    description:
      'An enemy that flies in two phases: a few short flutters, each upward and a little towards you, and then a long straight glide aimed at where you were when it began. The glide commits, so walking under it is the way past.',
    provides: ['Flaps and Glides'],
  },
  {
    id: 'teleport',
    name: 'Teleport',
    for: 'game',
    ability: 'Has Teleport Pads',
    description:
      'Pads that are two ends of one place. Step on one and come out of another of the same color, chosen afresh each time — a player when it asks to, an enemy whether it wants to or not.',
    provides: [
      'Is a Teleport Pad',
      'Uses Teleport Pads',
      'Uses Pads on the Action Key',
    ],
  },
  {
    id: 'switches',
    name: 'Switches',
    for: 'game',
    ability: 'Has Switches',
    description:
      'Pads on the floor that flip every wall painted the same color — each wall from wherever it was, so a switch swaps a corridor rather than opening one. Anything that moves can press one.',
    provides: ['Is a Switch', 'Is a Switched Wall', 'Flips Switches'],
  },
  {
    id: 'digging',
    name: 'Digging',
    for: 'game',
    ability: 'Digs Holes',
    description:
      'A hole you make in the ground where you point, and one that fills itself back in on whoever is standing in it. The block owns how long it lasts, so two kinds of floor can close at two speeds.',
    provides: ['Can Be Dug', 'Digs'],
  },
  {
    id: 'drive',
    name: 'Arrow Drive',
    for: 'game',
    ability: 'Drives with Arrow Keys',
    description:
      'Left and right TURN an actor, up thrusts the way it faces, and letting go leaves it coasting. The other reading of the arrow keys — elect this or "Moves with Arrow Keys", not both.',
    provides: ['Driven by Arrow Keys'],
  },
  {
    id: 'drag',
    name: 'Drag',
    for: 'game',
    ability: 'Slows Down',
    description:
      'Bleeds off an actor\u2019s speed while nothing is pushing it, so it coasts to a stop instead of drifting forever. Elect it beside anything that moves \u2014 it is what makes a car a car rather than a spaceship, and it gives a top speed for free.',
    provides: ['Slows Down'],
  },
  {
    id: 'kart',
    name: 'Kart Drive',
    for: 'game',
    ability: 'Drives Like a Kart',
    description:
      'The arrow keys as an arcade kart racer reads them: up to a top speed, steering that needs speed, a slide that grip pulls straight, and a drift on space that charges a boost.',
    provides: ['Drives Like a Kart'],
  },
  {
    id: 'zaps',
    name: 'Zapping',
    for: 'game',
    ability: 'Zaps',
    description:
      'Limits how often an actor may zap and raises "zaps" when one happens \u2014 your handler decides what a zap SENDS, so it can be an energy ball or anything else. Pair "make \u2026 zap" on a key press with a "zaps" handler.',
    provides: ['Zaps'],
  },
  {
    id: 'expires',
    name: 'Expiry',
    for: 'game',
    ability: 'Expires',
    description:
      'Takes an actor out of the world once it is older than its lifetime \u2014 the other half of spawning. Without it, bullets and sparks pile up forever and the game slowly grinds down.',
    provides: ['Expires'],
  },
  {
    id: 'bounds',
    name: 'Boundaries',
    for: 'game',
    ability: 'Stays in the Scene',
    description:
      'Stops an actor at the edge of the scene instead of letting it leave \u2014 the whole actor, not its middle. Two abilities, so a paddle can stay across without hovering, and a platformer can stay down without sticking to the sides.',
    provides: ['Stays Across', 'Stays Down'],
  },
  {
    id: 'wrap',
    name: 'Screen Wrap',
    for: 'game',
    ability: 'Wraps at the Edges',
    description:
      'Brings an actor back on the opposite side of the scene when it walks off an edge. Two abilities, so you can wrap across, down, or both.',
    provides: ['Wraps Across', 'Wraps Down'],
  },
  {
    id: 'camera',
    name: 'Camera',
    for: 'game',
    ability: 'Has a Camera',
    description:
      'Gives a camera somewhere it wants to look, and moves it there at the end of each frame. On its own it holds the view still; other camera rules decide where to look.',
    provides: ['Aimed'],
    subject: 'camera',
  },
  {
    id: 'cameraFollow',
    name: 'Camera Follow',
    for: 'game',
    ability: 'Follows an Actor',
    description:
      'Points a camera at an actor, so the view keeps up as it moves. Needs Camera, which is what actually moves the view.',
    provides: ['Follows'],
    subject: 'camera',
  },
  {
    id: 'cameraEase',
    name: 'Camera Ease',
    for: 'game',
    ability: 'Catches Up Smoothly',
    description:
      'Lets a camera catch up to what it is aiming at over a few frames instead of snapping to it. Needs Camera.',
    provides: ['Eases'],
    subject: 'camera',
  },
  {
    id: 'cameraDeadzone',
    name: 'Camera Deadzone',
    for: 'game',
    ability: 'Ignores Small Moves',
    description:
      'Holds a camera still while what it follows moves about inside a box, so the view only travels when the player really goes somewhere. Needs Camera.',
    provides: ['Has a Deadzone'],
    subject: 'camera',
  },
  {
    id: 'cameraConfined',
    name: 'Camera Confined',
    for: 'game',
    ability: 'Keeps the View Inside',
    description:
      'Stops a camera at the edge of the scene, so the view never shows past the level. Needs Camera.',
    provides: ['Confined to the Scene'],
    subject: 'camera',
  },
];

/**
 * The shelf, each rule's `contents` read from what has been loaded
 * (`contents`). Asking for one that has not been is a mistake in the asker,
 * who was to load it first, and says so rather than answering nothing: an
 * empty rule fails three layers from here, as `ruleReference` records.
 *
 * Not enumerable, so that a shelf entry copied or written out whole is its
 * words and not three megabytes, or an error.
 */
export const STOCK_RULES: readonly StockRule[] = SHELF.map(
  entry =>
    Object.defineProperty({...entry}, 'contents', {
      get() {
        const contents = stockContents(entry.id);
        if (contents === undefined) {
          throw new Error(
            `The stock rule "${entry.id}" was read before it was loaded. ` +
              'Load it first (`loadStock`).',
          );
        }
        return contents;
      },
    }) as StockRule,
);

/** Look one up by its file stem. */
export function stockRule(id: string): StockRule | undefined {
  return STOCK_RULES.find(rule => rule.id === id);
}

/** Look one up by the name its `define rule` block carries — what a `use rule`
 *  in another stock rule refers to it as. */
export function stockRuleByName(name: string): StockRule | undefined {
  return STOCK_RULES.find(rule => rule.name === name);
}
