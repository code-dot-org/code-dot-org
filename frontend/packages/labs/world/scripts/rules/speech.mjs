import {
  intrinsicSize,
  position,
  rotation,
  scale,
  setPosition,
  setScale,
} from './builtins.mjs';
import {
  absolute,
  add,
  anyOf,
  atMost,
  axisOf,
  forEach,
  keptBetween,
  lessThan,
  not,
  viewSize,
  atLeast,
  both,
  defineRule,
  doc,
  give,
  moduleFor,
  minus,
  moreThan,
  n,
  no,
  note,
  over,
  param,
  textLength,
  thisActor,
  time,
  times,
  when,
  yes,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Speech',
  ability: 'Speaks',
  purpose: `**Speech** is what an actor is saying, and for how long.

The rule holds the words and the clock. It raises an event when an actor
starts saying something and another when it falls quiet, and draws nothing:
a bubble, a caption or a sound is whatever answers those events.

Give an actor **Speaks**, then **say** something.`,
  header: `// "Speaks" — words an actor is saying, and when it stops.
//
// NOTHING IN THIS ENGINE WAITS, so "say this for two seconds" cannot be a
// block that pauses. It is a time to stop at, kept on the actor, and a step
// that notices the time has come.
//
// THE RULE DRAWS NOTHING. A rule cannot add an actor, and what speech looks
// like is the project's: the Speech Bubble enhancement answers the two
// events with a bubble over the speaker's head, and a subtitle along the
// foot of the screen would answer the same two.
//
// SAYING SOMETHING WHILE SPEAKING REPLACES IT, and raises \`starts saying\`
// again without a \`stops saying\` between: what answers shows the new words,
// and nothing flickers shut.
//
// A BUBBLE IS ITS SPEAKER'S CHILD, so it is in its speaker's space and
// leaves when its speaker does. A child also turns and grows with its parent,
// and a bubble over a spinning coin must stay level: \`Shows Speech\` is what
// a bubble elects to be turned back each frame.
//
// AN EMPTY SENTENCE IS SILENCE. Saying "" stops, so there is one way to be
// quiet and \`is speaking?\` asks one thing.`,
});

const speaks = rule
  .trait('Speaks')
  .describe('Says words for a while, and says when it starts and stops.');

/** What it is saying now; empty while it is quiet. */
const saying = speaks.string('saying', '', {readonly: true});

/** The world's time at which it falls quiet. */
const until = speaks.number('speaks until', 0, {readonly: true});

export const Speaks = rule.traitRef('Speaks');

/** `when ⟨Hero⟩ starts saying ⟨words⟩` — the cue to show them. */
export const starts = speaks.event(['starts saying', param('words', 'string')]);

/** `when ⟨Hero⟩ stops saying` — the cue to put them away. */
export const stops = speaks.event(['stops saying']);

const speaking = who => moreThan(textLength(saying.of(who)), n(0));

const quiet = who => [
  when([
    [
      speaking(who),
      [saying.set(who, {type: 'text', fields: {TEXT: ''}}), stops({}, who)],
    ],
  ]),
];

export const say = rule.block({
  returns: 'none',
  description:
    'Say some words for a number of seconds. Raises “starts saying”, and “stops saying” when the time is up. Saying something else meanwhile replaces it.',
  say: [
    'make',
    param('who', 'actor', {wears: rule.traitRef('Speaks')}),
    'say',
    param('words', 'string'),
    'for',
    param('seconds'),
    'seconds',
  ],
  body: ({who, words, seconds}) => [
    when(
      [
        [
          moreThan(textLength(words.get()), n(0)),
          [
            saying.set(who.get(), words.get()),
            until.set(who.get(), add(time(), seconds.get())),
            starts({words: words.get()}, who.get()),
          ],
        ],
      ],
      [note('No words is silence.'), ...quiet(who.get())],
    ),
  ],
});

rule.block({
  returns: 'none',
  description: 'Stop saying anything. Raises “stops saying” if it was.',
  say: [
    'make',
    param('who', 'actor', {wears: rule.traitRef('Speaks')}),
    'stop saying',
  ],
  body: ({who}) => quiet(who.get()),
});

speaks.block({
  returns: 'boolean',
  description: 'Whether it is saying anything now.',
  say: ['is speaking?'],
  body: () => [when([[speaking(thisActor()), [give(yes())]]]), give(no())],
});

speaks.step('fall quiet when the time is up', 'decide', [
  doc(
    '**The wait.**\n\nNothing pauses, so the end of a sentence is a time to compare against each frame. In `decide`, so what answers `stops saying` hides the words the same frame.',
  ),
  when([
    [
      both(speaking(thisActor()), atLeast(time(), until.of(thisActor()))),
      quiet(thisActor()),
    ],
  ]),
]);

const shows = rule
  .trait('Shows Speech')
  .describe(
    'Stays level over the head of the actor that carries it, however that actor turns or grows.',
  );

/** How far over the carrier's head its foot sits. */
const gap = shows.number('gap', 2);
/** How far along from its middle its tail is drawn, so it points at the carrier. */
const tailAt = shows.number('tail at', 0, {readonly: true});
/** 0 with the tail under it, over the carrier; 1 with the tail on top, under the carrier. */
const tailSide = shows.number('tail side', 0, {readonly: true});
/** How near an end of the bubble the tail may be drawn. */
const tailInset = shows.number('tail inset', 14);

export const ShowsSpeech = rule.traitRef('Shows Speech');

const me = () => thisActor();
/** The actor that carries it: its parent. */
const who = () => ({
  type: 'world_get_Space_ParentProperty',
  inputs: {ACTOR: {block: me()}},
});

const camera = rule.local('camera', 'Actor');
const found = rule.local('found', 'Boolean');
const lift = rule.local('lift', 'Number');
const wide = rule.local('wide', 'Number');
const tall = rule.local('tall', 'Number');
const x = rule.local('x', 'Number');
const y = rule.local('y', 'Number');

const half = which => over(axisOf(which, viewSize()), n(2));
const edge = (which, sign) =>
  sign < 0
    ? minus(position.axis(which, camera.get()), half(which))
    : add(position.axis(which, camera.get()), half(which));
/** Whether the camera's view, taken as level and unzoomed, holds the carrier. */
const sees = () =>
  both(
    both(
      atLeast(position.x(who()), edge('x', -1)),
      atMost(position.x(who()), edge('x', 1)),
    ),
    both(
      atLeast(position.y(who()), edge('y', -1)),
      atMost(position.y(who()), edge('y', 1)),
    ),
  );

shows.step('stay level over its carrier', 'react', [
  doc(
    '**Over the head, level, and in view.**\n\nA child turns and grows with its parent, so each frame this turns it back and puts it where it belongs. These are its place, turn and size in the world, which the engine works back into its parent’s frame.\n\nHalf the carrier’s height up, half its own, and the gap: it clears a tall actor and a short one, and its foot stays put as it grows with the words.\n\nThen it is kept inside the first camera’s view that holds the carrier: slid sideways, with its tail slid back to point at the carrier, and put under the carrier, tail on top, where there is no room above. A view is taken as level and unzoomed, so under a turned or zoomed camera this is a near guess. In `react`, after the carrier has moved this frame.',
  ),
  when([
    [
      anyOf(who()),
      [
        rotation.set(me(), n(0)),
        setScale(me(), n(1), n(1)),
        wide.let(over(intrinsicSize.x(me()), n(2))),
        tall.let(over(intrinsicSize.y(me()), n(2))),
        lift.let(
          add(
            add(
              over(
                times(intrinsicSize.y(who()), absolute(scale.y(who()))),
                n(2),
              ),
              tall.get(),
            ),
            gap.of(me()),
          ),
        ),
        x.let(position.x(who())),
        y.let(minus(position.y(who()), lift.get())),
        tailSide.set(me(), n(0)),
        found.let(no()),
        forEach(camera, {
          from: {type: 'world_all_cameras'},
          body: [
            when([
              [
                both(not(found.get()), sees()),
                [
                  found.let(yes()),
                  when([
                    [
                      lessThan(minus(y.get(), tall.get()), edge('y', -1)),
                      [
                        note('No room above: under the carrier, tail on top.'),
                        y.let(add(position.y(who()), lift.get())),
                        tailSide.set(me(), n(1)),
                      ],
                    ],
                  ]),
                  x.let(
                    keptBetween(
                      x.get(),
                      add(edge('x', -1), wide.get()),
                      minus(edge('x', 1), wide.get()),
                    ),
                  ),
                  y.let(
                    keptBetween(
                      y.get(),
                      add(edge('y', -1), tall.get()),
                      minus(edge('y', 1), tall.get()),
                    ),
                  ),
                ],
              ],
            ]),
          ],
        }),
        note('The tail points at the carrier, as near an end as it may go.'),
        tailAt.set(
          me(),
          keptBetween(
            minus(position.x(who()), x.get()),
            minus(tailInset.of(me()), wide.get()),
            minus(wide.get(), tailInset.of(me())),
          ),
        ),
        setPosition(me(), x.get(), y.get()),
      ],
    ],
  ]),
]);

export default () => moduleFor(rule, 'speech');
