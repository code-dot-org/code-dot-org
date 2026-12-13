import {
  ListensOnItsChannel,
  OnAChannel,
  SendsOnItsChannel,
  channel,
} from './builtins.mjs';
import {CanCollide, contacts, passable} from './collisions.mjs';
import {
  allWithTrait,
  both,
  canBeReached,
  countOf,
  defineRule,
  doc,
  equals,
  filter,
  forEach,
  hasTrait,
  moduleFor,
  moreThan,
  n,
  no,
  not,
  offerAction,
  thisActor,
  when,
  yes,
} from './dsl.mjs';
import {CanMove} from './motion.mjs';

const rule = defineRule({
  name: 'Switches',
  ability: 'Has Switches',
  purpose: `**Switches** is a room whose shape you can change.

Every other wall here is a fact about the level. This one is a fact about what
you have *done* in it: stand on a plate and walls elsewhere appear or vanish.
A switch is a plate stepped on, or a lever worked with a key.

Give switches **Is a Switch** and the walls they control **Is a Switched
Wall**, on the same channel. Give whoever works a lever **Flips Switches**.`,
  header: `// "Has Switches" — a room whose shape you can change.
//
// Every other wall in this library is a fact about the level. This one is a
// fact about what you have DONE in it, and that is a different kind of puzzle:
// a door needs a key you carry, and this needs a place you have been. The room
// remembers, and the thing it remembers is written on the floor in a color.
//
// THE CHANNEL IS THE LINK (specs/CHANNELS_PLAN.md), the same one a teleport
// pad uses and for the same reason: it is a color a level author sets on the
// stage and a player reads across the room. A switch flips every wall on its
// channel, and no wall and no switch knows how many of either there are.
//
// A WALL THAT IS OFF STILL EXISTS, which is the whole of how this is built. A
// trait cannot be taken away at runtime, and taking one away is not what is
// wanted anyway: the wall has not stopped being a wall, it is not in the way
// this moment. \`passes through things\` (\`rules/collisions\`) is exactly that
// sentence, and it is one lever rather than five — a wall that is off stops
// blocking, stops holding things up, stops being a floor with an opinion and
// stops hurting, because every one of those was written as "for each thing I
// am touching".
//
// TOGGLING IS PER WALL, not per color, and it took saying it out loud to see
// that this is the good answer rather than the lazy one. Two red walls, one
// open and one shut, are a corridor that a red switch SWAPS — walk over it and
// the way you came closes as the way on opens. A color with a single state
// could not say that, and a level made of them is a level of doors rather than
// a level of rooms.
//
// IT TOGGLES ON THE MOMENT, not while you stand there. A plate is walked
// OVER, so what it watches for is a body arriving on it: standing still on one
// would otherwise flip it sixty times a second, which is not a switch, it is a
// strobe. One boolean of memory, which is the same shape \`Prowling\` uses to
// tell a change from a state. A lever is flipped by a key's press, which is
// already a moment.
//
// AND ANYTHING THAT MOVES CAN PRESS ONE. Not "the player": a room where an
// enemy can shut a wall behind you is a room worth walking through carefully,
// and it costs nothing to allow — the test is that the thing has a way of
// moving, which a wall and a coin do not.`,
});
rule.uses('Collisions');
rule.uses('Physics');
rule.uses('Input');

// ── The switch ───────────────────────────────────────────────────────────────

const switches = rule
  .trait('Is a Switch')
  .describe(
    'Flips every wall on its channel when something steps on it, or when it is worked with a key.',
  );
switches.uses(CanCollide);
switches.uses(OnAChannel);
switches.uses(SendsOnItsChannel);

/** Whether it was last flipped on. Every switch starts off. */
const isOn = switches.boolean('is on', 'false', {readonly: true});
/** A lever, flipped by Flips Switches' key, rather than a plate stepped on. */
const byKey = switches.boolean('worked by a key', 'false');
/**
 * Whether something was standing on it at the top of the last frame.
 *
 * The one bit of memory, and what makes this a switch rather than a strobe:
 * `contacts` is true for every frame an overlap lasts, and a switch is walked
 * OVER. `Prowling` keeps the same bit for the same reason.
 */
const wasPressed = switches.boolean('was pressed', 'false', {readonly: true});

export const IsASwitch = rule.traitRef('Is a Switch');

const switchedOn = switches.event(['is switched on'], {simple: true});
const switchedOff = switches.event(['is switched off'], {simple: true});

// ── The wall ─────────────────────────────────────────────────────────────────

const walls = rule
  .trait('Is a Switched Wall')
  .describe('Opens or closes when a switch on its channel is flipped.');
walls.uses(CanCollide);
walls.uses(OnAChannel);
walls.expects(rule.traitRef('Is a Switch'), 'can open this', 'What');
walls.uses(ListensOnItsChannel);

export const IsASwitchedWall = rule.traitRef('Is a Switched Wall');

/** Raised on the wall when it comes back, and when it goes. */
const opened = walls.event(['opens']);
const closed = walls.event(['closes']);

/**
 * The wall's STARTING state is not a property here: a wall that begins open is
 * one the level has already set `passes through things` on, which is the same
 * switch this rule throws.
 */
export const opens = walls.block({
  returns: 'none',
  description:
    'Let things through this wall, and raise "opens". Does nothing if it is open already.',
  say: ['opens'],
  simple: true,
  body: () => [
    when([
      [
        not(passable.of(thisActor())),
        [passable.set(thisActor(), yes()), opened({}, thisActor())],
      ],
    ]),
  ],
});

export const closes = walls.block({
  returns: 'none',
  description:
    'Stop things passing through this wall, and raise "closes". Does nothing if it is closed already.',
  say: ['closes'],
  simple: true,
  body: () => [
    when([
      [
        passable.of(thisActor()),
        [passable.set(thisActor(), no()), closed({}, thisActor())],
      ],
    ]),
  ],
});

const stander = rule.local('stander', 'Actor');
const wall = rule.local('wall', 'Actor');
const pressed = rule.local('pressed', 'Boolean');
const touched = rule.local('touched', 'Actor');

export const flips = switches.block({
  returns: 'none',
  description:
    'Flip this switch: on if it was off and off if it was on, opening every closed wall on its channel and closing every open one.',
  say: ['flips'],
  body: () => [
    isOn.set(thisActor(), not(isOn.of(thisActor()))),
    doc(
      'EVERY WALL ON MY CHANNEL, each flipped from wherever it was — see the header: two walls, one open and one shut, are a corridor a switch swaps rather than a pair it opens.',
    ),
    forEach(wall, {
      from: filter(wall, {
        from: allWithTrait(IsASwitchedWall),
        where: equals(channel.of(wall.get()), channel.of(thisActor())),
      }),
      body: [
        when(
          [[passable.of(wall.get()), [closes({}, wall.get())]]],
          [opens({}, wall.get())],
        ),
      ],
    }),
    when(
      [[isOn.of(thisActor()), [switchedOn({}, thisActor())]]],
      [switchedOff({}, thisActor())],
    ),
  ],
});

switches.step('flip when walked over', 'react', [
  doc(
    'Anything ON it that has a way of moving. Not "the player": a room where an enemy can shut a wall behind you is worth walking through carefully, and a wall or a coin cannot press one because neither has any way of arriving. A lever is worked by a key instead, and stepping on it does nothing.',
  ),
  pressed.let(
    both(
      not(byKey.of(thisActor())),
      moreThan(
        countOf(
          filter(stander, {
            from: contacts.of(thisActor()),
            where: hasTrait(stander.get(), CanMove),
          }),
        ),
        n(0),
      ),
    ),
  ),
  doc(
    'THE MOMENT IT ARRIVES, not every frame it stays — see the header on the difference between a switch and a strobe.',
  ),
  when([
    [
      both(pressed.get(), not(wasPressed.of(thisActor()))),
      [flips({}, thisActor())],
    ],
  ]),
  wasPressed.set(thisActor(), pressed.get()),
]);

// ── Whoever works a lever ────────────────────────────────────────────────────

const flipper = rule
  .trait('Flips Switches')
  .describe(
    'Flips a switch worked by a key, by pressing the action key while touching it.',
  );
flipper.uses(CanCollide);
flipper.expects(rule.traitRef('Is a Switch'), 'can be switched', 'What');
// The game's action key, whichever it is (`rules/input`).
flipper.uses('Input#UsesTheActionKeyTrait');

flipper.reacts('world_on_Input_PressesTheActionKeyEvent', [
  doc(
    'Every lever it is touching, so two levers side by side both flip; a plate is stepped on, not worked.',
  ),
  forEach(touched, {
    from: filter(touched, {
      from: contacts.of(thisActor()),
      where: both(hasTrait(touched.get(), IsASwitch), byKey.of(touched.get())),
    }),
    body: [flips({}, touched.get())],
  }),
]);

// SETTLE, once contacts are known for the frame: what a press now would flip.
flipper.step('offer', 'settle', [
  when([
    [
      canBeReached(thisActor()),
      [
        forEach(touched, {
          from: filter(touched, {
            from: contacts.of(thisActor()),
            where: both(
              hasTrait(touched.get(), IsASwitch),
              byKey.of(touched.get()),
            ),
          }),
          body: [offerAction(thisActor(), touched.get())],
        }),
      ],
    ],
  ]),
]);

export const FlipsSwitches = rule.traitRef('Flips Switches');

export default () => moduleFor(rule, 'switches');
