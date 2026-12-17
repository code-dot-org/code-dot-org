import {
  ListensOnItsChannel,
  OnAChannel,
  SendsOnItsChannel,
  channel,
  layerOf,
  moveToLayer,
  position,
  setPosition,
} from './builtins.mjs';
import {CanCollide, collisionSizeOf, contacts} from './collisions.mjs';
import {
  absolute,
  add,
  allWithTrait,
  anyActor,
  axisOf,
  both,
  canBeReached,
  countOf,
  defineRule,
  doc,
  either,
  equals,
  filter,
  firstActor,
  hasTrait,
  lessThan,
  minus,
  moduleFor,
  moreThan,
  n,
  no,
  not,
  offerAction,
  over,
  param,
  sameActor,
  thisActor,
  time,
  vector,
  when,
  yes,
} from './dsl.mjs';
import {CanMove, held, placed, velocity} from './motion.mjs';

const rule = defineRule({
  name: 'Teleport',
  ability: 'Has Teleport Pads',
  purpose: `**Teleport** is a way across a room that is not a way through it.

Every other way of getting somewhere here is continuous — you walk, you fall,
you climb. A pad breaks that: two pads on the same channel are one place,
however far apart they are.

Give pads **Is a Teleport Pad** and travelers **Uses Teleport Pads**.`,
  header: `// "Has Teleport Pads" — a way across a room that is not a way through it.
//
// Every other way of getting somewhere in this library is CONTINUOUS: you walk,
// you fall, you climb, you fly. A room built out of those is a room whose shape
// is its difficulty, and a level designer's only lever is the distance between
// things. A pad breaks that. Two pads of the same color are one place, however
// far apart they are drawn, and a room can be folded.
//
// THE CHANNEL IS THE LINK (specs/CHANNELS_PLAN.md), and it is a color rather
// than a number or a name because it is a thing the PLAYER has to read at a
// glance from across the room. The scene editor draws it as a swatch under
// each pad, so a level author paints the network rather than remembering that
// channel two is the blue one.
//
// ANOTHER PAD, NOT THIS ONE, and picked afresh every time — which is what
// \`any actor in ⟨…⟩\` is for, and writing this rule is what found that gap.
// The language could say "the first actor in" and could not say "one of them":
// three red pads with \`first\` in them are two pads and a decoration, because
// the answer never changes. With one pad of a color there is nowhere to go and
// nothing happens, which is the right answer rather than a special case.
//
// IT TAKES TIME, and the time is the point. An instant swap reads as a glitch —
// the eye does not accept that the thing on the left and the thing on the right
// are the same thing — so a traveler stops where it is, waits, and arrives.
// That gap is somewhere for an animation to go (\`starts traveling\` says when),
// and it is also where a project decides what a trip costs. A body held still
// on a pad with an enemy walking towards it is a punishment for using the
// mechanic, so a game will usually want the traveler safe for the duration —
// and that is a HANDLER on \`starts traveling\`, calling Health's own \`be safe
// for ⟨n⟩ seconds\`, not something this rule does.
//
// THIS RULE DOES NOT KNOW ABOUT HEALTH, and did until it was pointed out that
// it had no business to. Teleport moves bodies; whether a body can be hurt is
// not a fact about moving it. Reaching for Health here made every project that
// wanted a pad take on a rule about damage, and decided on their behalf that a
// trip is safe — which is a game's decision and one some games will want the
// other way round. The seam was already there: the event says when a trip
// starts, and a handler is where a project says what that means.
//
// TWO WAYS TO STEP ON ONE, because a player and an enemy want opposite things.
// A player wants to choose: standing on a pad is not using it, or the mechanic
// takes the level away from them. An enemy wants no choice at all, which is
// what makes a room with pads in it unpredictable to move through — JETPACK.md
// asks for exactly that, and it is one boolean.
//
// AND IT DOES NOT LOOP. A traveler that arrived somewhere is standing on the
// pad it arrived at, so a robot that takes any pad it touches would leave, land
// and leave again for ever. \`came from\` is not enough on its own to stop that:
// what stops it is that arriving does not count as touching, which is what the
// wait after landing is — a traveler with no choice must step OFF a pad before
// that pad, or any other, can take it again. One that presses a key may go
// straight back.`,
});
rule.uses('Physics');
rule.uses('Collisions');
rule.uses('Input');

// ── The pad ──────────────────────────────────────────────────────────────────

const pad = rule
  .trait('Is a Teleport Pad')
  .describe('Sends whatever uses it out of another pad on the same channel.');
pad.uses(CanCollide);
pad.expects(rule.traitRef('Uses Teleport Pads'), 'can use this teleport pad');
// Which network it is in: its channel, matched exactly (specs/CHANNELS_PLAN.md).
pad.uses(OnAChannel);
pad.uses(SendsOnItsChannel);
pad.uses(ListensOnItsChannel);

/**
 * `when ⟨pad⟩ sends ⟨traveler⟩` — the PAD's side of a trip.
 *
 * The same two-sidedness `Collection` has, and for the same reason. `starts
 * traveling` says a body is on its way and is about the BODY, so a handler
 * for it lives with the body: to fade five travelers out you write the fade
 * five times, once per kind, and a sixth kind that teleports arrives with no
 * fade and nothing saying why.
 *
 * What a trip LOOKS like is not a fact about the traveler, though. It is the
 * pad's — the pad is the thing doing something to whatever steps on it — so
 * the pad needs an event of its own, and this is it. One handler on one pad
 * covers every traveler there will ever be, and reaches the traveler as
 * `object actor`.
 *
 * BOTH SIDES ARE RAISED, always, because which one a project wants is the
 * project's business. A game where only the player fades wants the traveler's
 * side; a game where every pad flashes wants this one.
 */
const sends = pad.event(
  [
    'sends',
    param('who', 'actor', {wears: rule.traitRef('Uses Teleport Pads')}),
  ],
  {simple: true},
);
/** …and the far pad, which is a different pad and a different moment. */
const receives = pad.event(
  [
    'receives',
    param('who', 'actor', {wears: rule.traitRef('Uses Teleport Pads')}),
  ],
  {simple: true},
);

export const IsATeleportPad = rule.traitRef('Is a Teleport Pad');

// ── The traveler ────────────────────────────────────────────────────────────

const travels = rule
  .trait('Uses Teleport Pads')
  .describe('Can travel from one teleport pad to another.');
travels.uses(CanMove);
travels.uses(CanCollide);
travels.expects(
  rule.traitRef('Is a Teleport Pad'),
  'can be used as a teleport pad',
  'What',
);

export const UsesTeleportPads = rule.traitRef('Uses Teleport Pads');

/**
 * How long the trip takes, in seconds.
 *
 * Not nothing, and not much: long enough that a player sees a departure and an
 * arrival rather than a jump, and short enough that it is not a punishment.
 * The traveler is safe for exactly this long — see the header.
 */
const travelSeconds = travels.number('travel seconds', 0.4);
/**
 * Whether it steps on to any pad it touches, without being asked.
 *
 * Off for a player, because a mechanic that fires whenever you stand somewhere
 * is a mechanic that has taken the level away from you. On for an enemy, which
 * is what makes a room with pads in it a room you cannot plan a route through.
 */
const takesAny = travels.boolean('takes any pad it touches', 'false');

/** Whether it is mid-trip. */
const traveling = travels.boolean('traveling', 'false', {readonly: true});
/** The world time it arrives at. */
const arrivesAt = travels.number('arrives at', 0, {readonly: true});
/** Where it is going — held from the moment it steps on. */
const goingTo = travels.actor('going to', {readonly: true});
/**
 * How it was standing on the pad it left, as an offset from that pad.
 *
 * Carried across, and it has to be. Arriving at the destination pad's own
 * position sounds right and is wrong for the commonest pad there is: one set
 * into the floor. A pad drawn as a plate on the ground has its middle IN the
 * ground, so a traveler put there is inside the floor — and Solid, which
 * cannot know why, does the only thing it can and pushes it out sideways, a
 * tile a frame, until it is somewhere nobody aimed at. Keeping the offset
 * means a traveler that walked on to a pad walks off the other one, standing
 * the same way it was standing.
 */
const cameInAt = travels.point('came in at', {x: 0, y: 0}, {readonly: true});
/**
 * Whether the traveler landed THIS frame, and is therefore still held.
 *
 * A trip ends in `push`, and two rules ask in `react` whether a body got
 * anywhere — Turning, to know whether it hit a wall, and Prowling, to know
 * whether to think again. Both read the distance traveled, and a body that
 * has just been placed has traveled nothing: without this the roller turns
 * round on the frame it arrives.
 *
 * `held still` is the flag that answers both, and Teleport already sets it for
 * the wait. This is what carries it one frame further, to cover the landing —
 * cleared at the top of the next frame's step, so a hold is exactly as long as
 * it needs to be and no rule has to time it.
 */
const landed = travels.boolean('landed', 'false', {readonly: true});
/**
 * Whether it has stepped off a pad since it last arrived on one.
 *
 * The whole of what stops the loop — see the header. Arriving puts a traveler
 * ON a pad, so without this an enemy that takes any pad it touches leaves,
 * lands and leaves again for ever. Asked of that enemy only: a press of the
 * action key is said once, so a chooser cannot loop and may go straight back.
 */
const clear = travels.boolean('clear of pads', 'true', {readonly: true});

/** Raised when it steps on — which is when an animation should start. */
const startsTraveling = travels.event(['starts traveling'], {simple: true});
/** …and when it gets there. */
const arrives = travels.event(['arrives'], {simple: true});

/**
 * Stop going sideways, and leave the vertical alone.
 *
 * The vertical is gravity's: a traveler standing on a pad on a floor is a
 * standing body, and a standing body's downward speed is what Gravity and
 * Solid use between them to keep it standing. Zeroing it would be a second
 * opinion about how a body rests, taken once a frame for the whole of the
 * wait.
 *
 * This used to be load-bearing for another reason — `position before` was
 * worked out from the velocity, so a body with both components at zero read as
 * one that had always stood exactly here, and Solid pushed it sideways out of
 * the floor it stood in, a tile a frame. That was the traveler whipping
 * across the room. Physics records the position now, and the whip is not a
 * thing this shape prevents any more; the shape stays for the reason above.
 */
const holdStill = () =>
  velocity.set(
    thisActor(),
    vector(n(0), axisOf('y', velocity.of(thisActor()))),
  );

const here = rule.local('here', 'Actor');
const there = rule.local('there', 'Actor');
const other = rule.local('other', 'Actor');

/** The pads this actor is standing on — usually none, sometimes one. */
const padsUnder = () =>
  filter(here, {
    from: contacts.of(thisActor()),
    where: hasTrait(here.get(), IsATeleportPad),
  });

/**
 * Whether this actor has reached the CENTER of a pad it touches.
 *
 * ACROSS, always: the pad's middle is within this actor's own width.
 * Touching starts at a pad's edge, half a body before that, and a thing that
 * vanished on the touch would vanish while it still looked beside the pad.
 *
 * UP AND DOWN TOO, unless it is not moving up or down. A pad set into a floor
 * is stood ON, and its middle is below the feet of everything that will ever
 * use it; a body standing there is going neither up nor down. A body walking
 * down onto a pad in a game seen from above is, and waits for the middle.
 *
 * Measured against HALF ITS OWN SIZE rather than a number in this rule: a
 * body has reached the middle of something when the middle is inside it,
 * which is true of a coin and of a robot without either being told a distance.
 */
const overTheCenter = pad =>
  both(
    lessThan(
      absolute(minus(position.x(thisActor()), position.x(pad))),
      over(axisOf('x', collisionSizeOf({sizeActor: thisActor()})), n(2)),
    ),
    either(
      lessThan(
        absolute(minus(position.y(thisActor()), position.y(pad))),
        over(axisOf('y', collisionSizeOf({sizeActor: thisActor()})), n(2)),
      ),
      lessThan(absolute(axisOf('y', velocity.of(thisActor()))), n(0.01)),
    ),
  );

/**
 * The pads this actor may leave by: those whose center it touches. Whether
 * it chose to (\`use the pad\`) or was taken, the pad is the same pad.
 */
const padsReached = () =>
  filter(here, {
    from: contacts.of(thisActor()),
    where: both(
      hasTrait(here.get(), IsATeleportPad),
      overTheCenter(here.get()),
    ),
  });

/** The other pads on `pad`'s channel: where a trip from it can go. */
const elsewhere = pad =>
  filter(other, {
    from: allWithTrait(IsATeleportPad),
    where: both(
      equals(channel.of(other.get()), channel.of(pad)),
      not(sameActor(other.get(), pad)),
    ),
  });

/**
 * `⟨who⟩ use the pad` — the player's half, for a key handler to call.
 *
 * Does nothing off a pad or mid-trip, so a handler can call it on every press
 * without asking either question. It does go from the pad it has just arrived
 * at: a press is a choice, and a chooser may go straight back.
 */
export const usePad = travels.block({
  returns: 'none',
  description:
    'Step through the pad whose center this actor is touching, if there is one. Does nothing otherwise.',
  say: ['use the pad'],
  body: () => [
    doc(
      'One pad is a pad with nowhere to go, which is the right answer rather than a special case — see the header.',
    ),
    here.let(firstActor(padsReached())),
    when([
      [
        both(
          not(traveling.of(thisActor())),
          moreThan(countOf(here.get()), n(0)),
        ),
        [
          doc(
            'Any OTHER pad on the same channel, picked afresh — which is what `any actor in` is for, and what `first actor in` could not say: three red pads read with `first` are two pads and a decoration.',
          ),
          there.let(anyActor(elsewhere(here.get()))),
          when([
            [
              moreThan(countOf(there.get()), n(0)),
              [
                traveling.set(thisActor(), yes()),
                goingTo.set(thisActor(), there.get()),
                doc(
                  '…and how it was standing on the one it is leaving, so that it arrives standing the same way. See the header.',
                ),
                cameInAt.set(
                  thisActor(),
                  minus(position.x(thisActor()), position.x(here.get())),
                  minus(position.y(thisActor()), position.y(here.get())),
                ),
                arrivesAt.set(
                  thisActor(),
                  add(time(), travelSeconds.of(thisActor())),
                ),
                doc(
                  'HELD, and said so rather than merely being still: see `held still` in Physics. A body that is not moving and a body that has been stopped look identical from outside, and `Turning` and `Prowling` both act on the difference — a ball waiting here would otherwise turn round every frame of the wait, and a robot would reconsider every frame of it.',
                ),
                held.set(thisActor(), yes()),
                holdStill(),
                startsTraveling({}, thisActor()),
                doc(
                  'The pad it is leaving hears about it too, so that what a departure looks like can be written once on the pad rather than once per kind of traveler.',
                ),
                sends({who: thisActor()}, here.get()),
              ],
            ],
          ]),
        ],
      ],
    ]),
  ],
});

/**
 * A traveler that chooses: it uses the pad it stands on when the game's action
 * key is pressed (`rules/input`). Its own trait, apart from Uses Teleport
 * Pads, because a traveler with no choice (\`takes any pad it touches\`) must
 * not go too when the player presses it.
 */
const chooses = rule
  .trait('Uses Pads on the Action Key')
  .describe(
    'Uses the teleport pad it is standing on when the action key is pressed.',
  );
chooses.uses(UsesTeleportPads);
chooses.uses('Input#UsesTheActionKeyTrait');
chooses.reacts('world_on_Input_PressesTheActionKeyEvent', [
  usePad({}, thisActor()),
]);
// SETTLE, once contacts are known: whether a press now would go, asked as
// \`use the pad\` asks it, so the game shows the key only when it would.
chooses.step('offer', 'settle', [
  here.let(firstActor(padsReached())),
  when([
    [
      both(
        both(canBeReached(thisActor()), not(traveling.of(thisActor()))),
        both(
          moreThan(countOf(here.get()), n(0)),
          moreThan(countOf(elsewhere(here.get())), n(0)),
        ),
      ),
      [offerAction(thisActor(), here.get())],
    ],
  ]),
]);

// PUSH, one moment before `move`, and the phase is the fix rather than a
// preference. `move` is where velocity becomes position, so a hold written
// there is a hold written after the body has already been moved: the traveler
// slid one frame's worth on the frame it stepped on, every time, which at a
// rolling speed is a visible nudge. Written here the speed is zero before
// anything reads it. Contacts are a frame old at this moment, which costs
// nothing — a pad is somewhere you are standing rather than something you pass
// through, and `Climbing` reads them a frame late for the same reason.
travels.step('travel', 'push', [
  doc(
    'The frame after a landing, which is when the hold ends. Held through the landing itself so that nothing reads a placed body as a stopped one; released here, before anything this frame asks.',
  ),
  when([
    [
      landed.of(thisActor()),
      [landed.set(thisActor(), no()), held.set(thisActor(), no())],
    ],
  ]),
  doc(
    'Standing on nothing? Then whatever pad it last arrived at is behind it, and the next one may take it. See the header: this is what stops an enemy leaving, landing and leaving again for ever.',
  ),
  when([[equals(countOf(padsUnder()), n(0)), [clear.set(thisActor(), yes())]]]),
  when(
    [
      [
        traveling.of(thisActor()),
        [
          holdStill(),
          when([
            [
              not(lessThan(time(), arrivesAt.of(thisActor()))),
              [
                setPosition(
                  thisActor(),
                  add(
                    position.x(goingTo.of(thisActor())),
                    cameInAt.x(thisActor()),
                  ),
                  add(
                    position.y(goingTo.of(thisActor())),
                    cameInAt.y(thisActor()),
                  ),
                ),
                moveToLayer(thisActor(), layerOf(goingTo.of(thisActor()))),
                doc(
                  'Onto the layer of the pad it arrived at, which is how a pad becomes a door to the level behind: it touches only what is on its own layer, so left behind it would fall through the floor it was put on.',
                ),
                traveling.set(thisActor(), no()),
                doc(
                  'THE RECORD OF WHERE IT STARTED THE FRAME WOULD OTHERWISE BE A LIE. Physics writes `position before` in `sense`, before anything moves, and Solid reads it to work out which face a body came in through so it can push it back out that way. A traveler set down here started the frame at the other pad, so Solid pushed it out along the line between them: for a pad above a floor, straight down through it, and only ever for a body that comes to rest — a rocket flies on and that pass never bites. Told the truth, Solid asks which side of the floor this body is on instead, which is the question a placement leaves.',
                ),
                placed({who: thisActor()}),
                doc(
                  'STILL HELD, for this frame. `held still` is cleared at the top of the next one (see `landed`): a body that has just been placed has traveled nothing, and the two rules that read distance in `react` would take that for having been stopped.',
                ),
                landed.set(thisActor(), yes()),
                doc(
                  'It is standing on the pad it arrived at, and that does not count as touching one.',
                ),
                clear.set(thisActor(), no()),
                arrives({}, thisActor()),
                doc(
                  'And the pad it arrived at, which is a different pad from the one that sent it.',
                ),
                receives({who: thisActor()}, goingTo.of(thisActor())),
              ],
            ],
          ]),
        ],
      ],
    ],
    [
      doc(
        'An enemy has no choice, which is what makes a room with pads in it one you cannot plan a route through — but it waits, as a chooser does, until it touches the CENTER of one (`overTheCenter`).',
      ),
      here.let(firstActor(padsReached())),
      when([
        [
          both(
            both(takesAny.of(thisActor()), clear.of(thisActor())),
            moreThan(countOf(here.get()), n(0)),
          ),
          [usePad({}, thisActor())],
        ],
      ]),
    ],
  ),
]);

export default () => moduleFor(rule, 'teleport');
