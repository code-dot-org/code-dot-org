import {position, setPosition} from './builtins.mjs';
import {CanCollide, contacts} from './collisions.mjs';
import {
  add,
  anyOf,
  atLeast,
  atMost,
  axisOf,
  both,
  defineRule,
  doc,
  filter,
  forEach,
  give,
  hasTrait,
  isIn,
  lessThan,
  minus,
  moduleFor,
  moreThan,
  n,
  not,
  noActors,
  note,
  over,
  param,
  pick,
  pushActor,
  thisActor,
  time,
  times,
  vector,
  vectorLength,
  vectorMinus,
  when,
} from './dsl.mjs';

const rule = defineRule({
  name: 'Health',
  ability: 'Has Health',
  purpose: `**Health** is things being damaged, and running out.

Two abilities, like Collection's. A player, a crate or a boss elects **Has
Health**; a spike, an energy ball or a patrolling crawler elects **Deals
Damage**. Neither has to know about the other.

Being hurt and running out are both events, so what happens next — a flash, a
sound, a game over — is yours.`,
  header: `// "Has Health" — things can be damaged, and can run out.
//
// TWO abilities, like Collection's, and for the same reason: being damaged has
// two sides and a game names them separately. A player, a crate and a boss
// elect "Has Health"; a spike, an energy ball and a patrolling crawler elect
// "Deals Damage".
// Neither has to know about the other, which is what makes "these things are
// dangerous" sayable at all.
//
// This rule exists because two others already led nowhere. Zapping could send
// an energy ball and nothing could be damaged by it; Collisions could say what
// was touching what and the only thing in the library that reacted was
// Collection. "Thing meets thing, thing loses, thing runs out" is the loop
// under most action games, and it was the one thing every project had to write
// by hand.
//
// IT DOES NOT REMOVE ANYTHING. Running out raises \`runs out of health\` and
// stops there — what that means is the game's business, and games disagree: remove
// the actor, play an animation and then remove it, respawn at a checkpoint,
// end the level, show a score. Gravity makes the same bargain with
// \`starts falling\`, and it is what keeps a rule a mechanic rather than a
// policy.
//
// MERCY TIME is what makes contact damage usable. Damage is dealt from ongoing
// contacts, not from the frame one begins, and the difference matters: touching
// a crawler for half a second is sixty frames, and taking sixty damage is not
// what anybody means. So a damaged actor cannot be damaged AGAIN until its
// mercy time has passed — which gives all three cases the one mechanism
// handles: an energy ball lands once and is gone, a crawler you are pressed
// against takes a readable amount, and standing in lava keeps costing for as
// long as you stand in it.
//
// Set mercy time to zero and damage is per frame, which is a thing a learner
// may want and can now say.
//
// It reads \`contacts\` — who is touching NOW, written in \`touch\` — rather than
// \`newly touching\`, which is written in \`react\` where this also runs. Steps in
// one phase are unordered and must commute, so reading another rule's \`react\`
// output would be a race that works until the day the load order changes
// (the same reasoning Collection's header sets out).`,
});
rule.uses('Collisions');

const hurtable = rule
  .trait('Has Health')
  .describe('Can be hurt, and says when its health runs out.');
hurtable.uses(CanCollide);
hurtable.expects(rule.traitRef('Deals Damage'), 'can hurt this', 'What');
const dangerous = rule
  .trait('Deals Damage')
  .describe('Hurts anything with health that touches it.');
dangerous.uses(CanCollide);

export const HasHealth = rule.traitRef('Has Health');
export const DealsDamage = rule.traitRef('Deals Damage');

/** How much more damage this can take. At zero it has run out. */
export const health = hurtable.number('health', 3);

/**
 * The most it can have — what a full one is.
 *
 * Health is a number that goes down, so nothing needed a ceiling until two
 * things did. HEALING needs one, or a potion is a way to become invincible;
 * and a BAR needs one, because "half health" is not a fact about a number, it
 * is a number divided by what full means. There is no way to draw one without
 * this and no way to ask for one either.
 *
 * A separate property rather than health's own default, because they are two
 * different statements: how much a kind of thing can take, and how much this
 * one has left. A boss with 20 and a scratch on it is `most health` 20 and
 * `health` 19, and neither number is derivable from the other.
 *
 * NOT ENFORCED ON `health` ITSELF. Setting health to a hundred is a thing a
 * learner may write and this does not undo it — a rule that silently rewrote
 * a number a block had just set would be worse than the mistake. What it
 * bounds is HEALING, which is the operation that means "up to full".
 */
// A starter level's card counts it up and down, and health with it, so an
// actor starts full (specs/STARTER_MODE_PLAN.md).
export const mostHealth = hurtable.number('most health', 3, {simple: true});

/**
 * Seconds of not being damaged again after being damaged.
 *
 * Half a second by default, which is roughly what a platformer gives you: long
 * enough to get out of the way, short enough that standing in the fire is still
 * a mistake.
 */
const mercyTime = hurtable.number('mercy time', 0.5);

/**
 * The world time this can be damaged again at.
 *
 * Read-only, and a TIME rather than a countdown, so nothing has to tick it
 * down. Zero is the default and means "now": the world's clock starts at zero,
 * so an actor can be damaged from the first frame without a sentinel.
 */
const safeUntil = hurtable.number('safe until', 0, {readonly: true});

/** How much this takes off, when it touches something that has health. */
const damage = dangerous.number('damage', 1);

/** `when ⟨Player⟩ is damaged` — raised however the damage arrived. */
const isDamaged = hurtable.event(['is damaged']);

/**
 * `when ⟨Player⟩ runs out of health` — raised once, when the last of it goes.
 *
 * SAID THAT WAY ROUND, rather than `dies`. What running out MEANS is the
 * game's to decide — a life lost, a level ended, a crate broken open — and an
 * event that named one of those would be deciding for it. It also keeps the
 * library's words plain: this is a number reaching zero.
 */
const runsOut = hurtable.event(['runs out of health']);

/**
 * `when ⟨Player⟩ is healed` — raised when a heal gives health back, so a
 * display filled by events sees health go up as well as down.
 */
const isHealed = hurtable.event(['is healed']);

/** `when ⟨Spike⟩ damages ⟨Player⟩` — the dangerous thing's side. */
const damages = dangerous.event([
  'damages',
  param('other', 'actor', {wears: rule.traitRef('Has Health')}),
]);

/**
 * `⟨Player⟩ has health remaining?` — whether there is any of it left.
 *
 * The question a game asks constantly, and one a learner would otherwise write
 * as `health of ⟨…⟩ > 0` every time. `health of` is still there for the ones
 * that want the number.
 */
hurtable.block({
  returns: 'boolean',
  description: 'Whether this actor still has health remaining.',
  say: ['has health remaining?'],
  body: () => [give(moreThan(health.of(thisActor()), n(0)))],
});

/**
 * `⟨Player⟩ take ⟨1⟩ damage` — the one place damage is applied.
 *
 * One place, so that health cannot go negative, `runs out of health` cannot be
 * raised twice, and a fall or a trap costs by exactly the same route a spike
 * does. The step below calls this too.
 *
 * IT IGNORES MERCY TIME, and that is deliberate: mercy is about repeated
 * CONTACT, and this block is an instruction. A learner who writes
 * `take ⟨1⟩ damage` in a handler means it, and a rule that quietly declined
 * would be a rule arguing with the blocks on the screen.
 */
const left = rule.local('left', 'Number');

export const takeDamage = hurtable.block({
  returns: 'none',
  description:
    'Take damage. Raises “is damaged”, and “runs out of health” if that was the last of it.',
  say: ['take', param('amount', 'number'), 'damage'],
  body: ({amount}) => [
    note('Already empty? Nothing to take, and the event has been said once.'),
    when([
      [
        moreThan(health.of(thisActor()), n(0)),
        [
          doc(
            'Never below zero: health remaining is not a debt, and a game that showed “-4 health” would show a number nobody meant.',
          ),
          left.let(minus(health.of(thisActor()), amount.get())),
          health.set(
            thisActor(),
            pick(moreThan(left.get(), n(0)), left.get(), n(0)),
          ),
          isDamaged({}, thisActor()),
          when([
            [atMost(health.of(thisActor()), n(0)), [runsOut({}, thisActor())]],
          ]),
        ],
      ],
    ]),
  ],
});

/** Somewhere to work the sum out, as `left` is for taking it away. */
const gained = rule.local('gained', 'Number');

export const heal = hurtable.block({
  returns: 'none',
  description:
    'Get some health back, up to full. Raises “is healed”. Does nothing once health has run out — coming back is a bigger decision than a potion.',
  say: ['heal', param('amount', 'number')],
  body: ({amount}) => [
    doc(
      'Already empty? A heal does not bring anything back: the event has been said, and a game that wants a comeback says so itself.',
    ),
    when([
      [
        moreThan(health.of(thisActor()), n(0)),
        [
          note('Up to full and no further, which is what the ceiling is for.'),
          gained.let(add(health.of(thisActor()), amount.get())),
          health.set(
            thisActor(),
            pick(
              lessThan(gained.get(), mostHealth.of(thisActor())),
              gained.get(),
              mostHealth.of(thisActor()),
            ),
          ),
          isHealed({}, thisActor()),
        ],
      ],
    ]),
  ],
});

/**
 * `⟨who⟩ be safe for ⟨n⟩ seconds` — mercy time, granted on purpose.
 *
 * The same window a hit already opens, opened by something else. Mercy exists
 * so that one touch is one hit rather than sixty; that it is a WINDOW rather
 * than a flag is what makes it reusable, and this is the block that reuses it:
 * a respawn, a power-up, a cutscene, the moment a teleporter is carrying
 * somebody between two pads (`rules/teleport`).
 *
 * IT ONLY EVER EXTENDS. Asking for a second of safety while three seconds
 * remain is a request that would otherwise take two away, and nothing that
 * hands out mercy means "and cancel the rest of it".
 */
const until = rule.local('until', 'Number');

export const staySafe = hurtable.block({
  returns: 'none',
  description:
    'Cannot be damaged for this many seconds. Extends any safety already running rather than replacing it.',
  say: ['be safe for', param('seconds', 'number'), 'seconds'],
  body: ({seconds}) => [
    until.let(add(time(), seconds.get())),
    when([
      [
        moreThan(until.get(), safeUntil.of(thisActor())),
        [safeUntil.set(thisActor(), until.get())],
      ],
    ]),
  ],
});

/**
 * What this is not hurt by on its next check for contact damage, whatever
 * else is true. Emptied by that check, so a rule that spares must spare again
 * on every frame it means to: Stomping does so for as long as a stomper is on
 * top of what it stomped, and Health knows nothing of why.
 */
const spared = hurtable.actors('spared this frame', {readonly: true});
const kept = rule.local('kept', 'Actor');

export const spare = hurtable.block({
  returns: 'none',
  description:
    'Is not hurt by touching this one, the next time touching is checked. Asked again each frame, it lasts.',
  say: ['is spared from', param('spareFrom', 'actor'), 'this frame'],
  body: ({spareFrom}) => [
    kept.let(spared.of(thisActor())),
    pushActor(kept, spareFrom.get()),
    spared.set(thisActor(), kept.get()),
  ],
});

const source = rule.local('source', 'Actor');

/**
 * Shoved away from whatever hurts it by touching it, by so many pixels: the
 * knock that says a hit landed, and that gets a player out from under the
 * thing still touching it.
 */
const knockedBack = rule
  .trait('Is Knocked Back')
  .describe('Is shoved away from what hurts it by touching it.');
knockedBack.uses(rule.traitRef('Has Health'));

const knockBack = knockedBack.number('knock back', 16, {
  simple: true,
  words: {small: 8, medium: 16, big: 32},
});

const knockedFrom = rule.local('knockedFrom', 'Vector');
const knockedFar = rule.local('knockedFar', 'Number');

hurtable.step('take contact damage', 'react', [
  note('Anything touching this that deals damage, if mercy time has passed.'),
  forEach(source, {
    from: filter(source, {
      from: contacts.of(thisActor()),
      where: both(
        hasTrait(source.get(), DealsDamage),
        not(isIn(source.get(), spared.of(thisActor()))),
      ),
    }),
    body: [
      when([
        [
          both(
            moreThan(health.of(thisActor()), n(0)),
            atLeast(time(), safeUntil.of(thisActor())),
          ),
          [
            doc(
              'Start the mercy window before the damage, so a second one in the same frame cannot land as well.',
            ),
            safeUntil.set(thisActor(), add(time(), mercyTime.of(thisActor()))),
            takeDamage({amount: damage.of(source.get())}, thisActor()),
            note('And what dealt it is told what it touched.'),
            damages({other: thisActor()}, source.get()),
            doc(
              'Shoved away from what hurt it, if it is something that is. A MOVE rather than a speed: whatever steers this sets its speed again next frame, and a knock that lasted one frame would be no knock. Solid stops it at a wall as it stops anything.',
            ),
            when([
              [
                hasTrait(thisActor(), rule.traitRef('Is Knocked Back')),
                [
                  knockedFrom.let(
                    vectorMinus(
                      vector(position.x(thisActor()), position.y(thisActor())),
                      vector(
                        position.x(source.get()),
                        position.y(source.get()),
                      ),
                    ),
                  ),
                  knockedFar.let(vectorLength(knockedFrom.get())),
                  when([
                    [
                      moreThan(knockedFar.get(), n(0)),
                      [
                        setPosition(
                          thisActor(),
                          add(
                            position.x(thisActor()),
                            times(
                              over(
                                axisOf('x', knockedFrom.get()),
                                knockedFar.get(),
                              ),
                              knockBack.of(thisActor()),
                            ),
                          ),
                          add(
                            position.y(thisActor()),
                            times(
                              over(
                                axisOf('y', knockedFrom.get()),
                                knockedFar.get(),
                              ),
                              knockBack.of(thisActor()),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ]),
                ],
              ],
            ]),
          ],
        ],
      ]),
    ],
  }),
  note('Spared for this check only: whoever spares must spare again.'),
  spared.set(thisActor(), noActors()),
]);

/**
 * A bar about somebody it does not ride on: the HUD's, at the top of the
 * game, showing the Hero's health while the Hero is in the scene below.
 *
 * WHOSE is a KIND, read as its first actor, as a camera follows one
 * (`cameraFollow`). The bar fills itself from that actor each frame, so no
 * handler anywhere keeps it true and a game's code says nothing about it.
 */
const showsHealth = rule
  .trait('Shows Health')
  .describe(
    'Fills, each frame, to the health of the actor it names over its most health.',
  );
const whose = showsHealth.actor('whose health');
/** What the bar draws: whose health over their most, 1 while there is none. */
const shownHealth = showsHealth.number('shown health', 1);

showsHealth.step('show their health', 'react', [
  doc(
    'The share of their health they have left, for the bar to draw. With nobody of that kind in the game it stays where it was.',
  ),
  when([
    [
      anyOf(whose.of(thisActor())),
      [
        shownHealth.set(
          thisActor(),
          over(
            health.of(whose.of(thisActor())),
            mostHealth.of(whose.of(thisActor())),
          ),
        ),
      ],
    ],
  ]),
]);

export default () => moduleFor(rule, 'health');
