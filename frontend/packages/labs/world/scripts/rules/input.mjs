import {
  allWithTrait,
  canBeReached,
  defineRule,
  doc,
  equals,
  filter,
  forEach,
  forEachKey,
  forEachTyped,
  moduleFor,
  param,
  when,
} from './dsl.mjs';

const KEY = 'enum:Engine#Key';

const rule = defineRule({
  name: 'Input',
  ability: 'Reads the Keyboard',
  purpose: `**Input** turns the keyboard into events.

Nothing else here reads keys directly. A key going down and a key coming up
each raise an event, once, for whoever cares — so two rules can both answer the
space bar without fighting over it.

Give an actor **Takes Keyboard Input**, or handle the world-level event when no
one actor owns the key.

The game's **action key**, E unless it says otherwise, is the one key for
doing something where you stand: flipping a lever, using a pad. Give an
actor **Uses the Action Key** to hear it. Its **jump key**, space unless it
says otherwise, is the one for jumping, heard through **Uses the Jump Key**.`,
  header: `// "Reads the Keyboard" — what turns a keyboard into events.
//
// It runs in \`sense\`, the first moment of the frame, so everything that reads
// a key this tick reads one that is up to date. That used to be "when tick",
// which left it unordered against every rule that reads the keys and worked
// only because this rule happened to load first.
//
// It declares its key events TWICE, which is the point of the rule. On the rule
// they are the WORLD's: a key going down is not about anybody, so it is raised
// once and handled with no actor. Under the trait they are an ACTOR's, and only
// the actors that elected it are told — one player rather than every coin in
// the level. Before events had a scope there was only the second kind, so this
// step walked every actor in the world every frame a key changed just to have
// somebody to raise them for.
//
// AND A THIRD KIND OF EVENT, which is not a key at all. A key is held or it is
// not, and \`a\` is \`a\` whether or not shift is down; what was TYPED is a
// sequence of characters, and shift, a dead key, an IME and a paste all make
// one with no key edge anybody could name. A text field needs the second and a
// control scheme needs the first, so both are here and neither pretends to be
// the other (specs/UI_ACTORS.md).`,
});

const pressed = rule.event([param('key', KEY), 'is pressed']);
const released = rule.event([param('key', KEY), 'is released']);
/**
 * `⟨a⟩ is typed` — one character, as it was actually typed.
 *
 * A `string` and not a Key: the choices a Key offers are the keys a keyboard
 * has, and what arrives here is a letter, which may be uppercase, accented or
 * pasted. Naming it a Key would offer a dropdown that cannot hold most of what
 * this carries.
 */
const typed = rule.event([param('character', 'string'), 'is typed']);

/**
 * The game's one key for doing something where you stand: a lever, a pad.
 * The game's, not an actor's, so a rebinding is one setting and the keys a
 * game uses are found in one place.
 */
const actionKey = rule.property({
  name: 'action key',
  type: 'string',
  value: 'e',
});
const actionPressed = rule.event(['the action key is pressed']);
/** …and its one key for jumping, held as well as pressed: a jump can be cut short. */
const jumpKey = rule.property({
  name: 'jump key',
  type: 'string',
  value: 'space',
});
/**
 * Whether the game shows the action key over what pressing it would act on:
 * a lever, a pad (specs/ACTION_PROMPTS.md). The game's to turn off, since
 * the prompt is drawn in it.
 */
rule.property({name: 'shows button prompts', type: 'boolean', value: true});
const jumpPressed = rule.event(['the jump key is pressed']);
const jumpReleased = rule.event(['the jump key is released']);

const takesInput = rule
  .trait('Takes Keyboard Input')
  .describe('Hears keys being pressed, held and let go.');
const presses = takesInput.event(['presses', param('key', KEY)]);
/**
 * `repeats ⟨down arrow⟩` — held long enough to start firing again.
 *
 * NOT A SECOND `presses`. A key's first fire is its press and this is only
 * what comes after it, so a jump, a shot or a dialog advance is untouched by
 * holding the key: they listen to `presses` and hear one. Something that
 * should go on happening — a list walked with the arrows, a field emptied with
 * backspace — listens to BOTH, which reads as "do it, and keep doing it".
 *
 * NO WORLD-LEVEL TWIN, unlike `pressed` beside it. A repeat is a typing idiom
 * and belongs to whatever has the focus; a control scheme that wants "while
 * held" already has `is key down` read every frame, which is what walking a
 * character is. Nobody has asked for the other one.
 */
const repeats = takesInput.event(['repeats', param('key', KEY)]);
const releases = takesInput.event(['releases', param('key', KEY)]);
const types = takesInput.event(['types', param('character', 'string')]);

const usesAction = rule
  .trait('Uses the Action Key')
  .describe(
    'Hears the game’s action key, whichever key that is: what a lever or a pad answers.',
  );
usesAction.uses(rule.traitRef('Takes Keyboard Input'));
const pressesAction = usesAction.event(['presses the action key']);

const usesJump = rule
  .trait('Uses the Jump Key')
  .describe(
    'Hears the game’s jump key, whichever key that is, going down and coming up.',
  );
usesJump.uses(rule.traitRef('Takes Keyboard Input'));
const pressesJump = usesJump.event(['presses the jump key']);
const releasesJump = usesJump.event(['releases the jump key']);

/**
 * When `key` is the game's `named` key, `gameEvent` for the game and
 * `actorEvent` for each actor wearing `trait`, screened as every key is.
 */
const asNamed = (named, gameEvent, trait, actorEvent) =>
  when([
    [
      equals(key.get(), named.of()),
      [
        gameEvent(),
        forEach(each, {
          from: filter(listening, {
            from: allWithTrait(rule.traitRef(trait)),
            where: canBeReached(listening.get()),
          }),
          body: [actorEvent({}, each.get())],
        }),
      ],
    ],
  ]);

const each = rule.local('each', 'Actor');
const listening = rule.local('listening', 'Actor');

/**
 * Who hears the keyboard: the actors that elected it, minus the ones a screen
 * in front is covering.
 *
 * A dialog over a game means the game stops hearing keys — otherwise the
 * player walks around behind the dialog they are reading
 * (specs/MODALITY_PLAN.md). The world-level events below are NOT filtered:
 * they are not about anybody, and a project handling "space is pressed" with
 * no actor is saying it wants the key however the screen is arranged.
 */
const audience = () =>
  filter(listening, {
    from: allWithTrait(rule.traitRef('Takes Keyboard Input')),
    where: canBeReached(listening.get()),
  });
const key = rule.local('key', 'String');
const character = rule.local('character', 'String');

/** Tell the world, then the actors that asked to hear it. */
const announce = (worldEvent, actorEvent, paramName) => [
  worldEvent({[paramName]: key.get()}),
  forEach(each, {
    from: audience(),
    body: [actorEvent({[paramName]: key.get()}, each.get())],
  }),
];

rule.step('keyEvents', 'sense', [
  doc(
    'The world knows which keys are held. What it also knows, and nothing else can work out, is which ones CHANGED this frame.',
  ),
  forEachKey('PRESSED', key, [
    ...announce(pressed, presses, 'key'),
    doc(
      'And, when it is one of the game’s named keys, said again as that, to the game and to whoever hears it.',
    ),
    asNamed(actionKey, actionPressed, 'Uses the Action Key', pressesAction),
    asNamed(jumpKey, jumpPressed, 'Uses the Jump Key', pressesJump),
  ]),
  forEachKey('RELEASED', key, [
    ...announce(released, releases, 'key'),
    asNamed(jumpKey, jumpReleased, 'Uses the Jump Key', releasesJump),
  ]),
  doc(
    'And the keys held long enough to fire AGAIN — the world counts the delay and the rate, because it is the one holding the frame clock (`World.repeatingKeys`).',
  ),
  forEachKey('REPEATING', key, [
    forEach(each, {
      from: audience(),
      body: [repeats({key: key.get()}, each.get())],
    }),
  ]),
  doc(
    'And what was TYPED, which is not the same list. Shift, a dead key, an IME and a paste all make a character and no key edge; `a` with shift held is the key `a` and the character `A`.',
  ),
  forEachTyped(character, [
    typed({character: character.get()}),
    forEach(each, {
      from: audience(),
      body: [types({character: character.get()}, each.get())],
    }),
  ]),
]);

export default () => moduleFor(rule, 'input');
