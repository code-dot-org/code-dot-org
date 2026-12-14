# Effects in the simple lab

BUILT, 2026-12-13, from the conversation of that day: all six steps of
the order below. NOT BUILT: a setting in the lab for less motion (the
browser's own `prefers-reduced-motion` is followed, in the game's frame);
halving a flash; a control in the effect editor that marks an effect a
one-shot or says its `motion`; scene transitions; timing on school
hardware.

Reduced motion as built: an effect document says `motion: 'moves'` or
`'flashes'`. For a viewer who asks for less motion the driver does not
draw one that moves, and draws a play of one that flashes only if a
second has passed since the last flash drawn. The engine is not told, so
a one-shot still ends on time and what follows it still runs.

Rewards as built: a quest's reward may be `{kind: 'effect', id}`. An
effect some quest pays is left out of the `play` block's list, a card's
and a scene's until that quest's reward is accepted; every other effect
is offered from the start. Ouch pays Jolt, Gone in a puff pays Sparkle,
Set the scene pays Rain and Snow. Set the scene has one step, read from
the files (`sceneEffect`), and unlocks on a `play` block in the game's
code, there being no condition for a second scene.

As built: the user's calls on the three OPEN items were the card, per
kind; `play` waits; stock only. The wait was changed on 2026-12-13 (the
user's call): there are two blocks. `play ⟨…⟩ on ⟨actor⟩` does not wait;
the blocks below it run at once. `play ⟨…⟩ on ⟨actor⟩, afterwards do`
holds a stack that runs when the effect is over (`World.playEffectOn`);
the blocks below it run at once too. Both count as one block run,
`world#play effect`.

The effect field of either block, pressed, opens a chooser in place of
its menu (2026-12-13): the full lab's effect library dialog, given the
stock one-shots that fit an actor. Each row is the effect's still, name
and description. The row pointed at or focused plays, again and again
with a rest between. One a quest holds back is listed, locked, with the
quest that pays it, and cannot be chosen.

A kind's effect on its card and a scene's effect beside Background are
each a button that says the effect held and opens the same chooser, given
the looping effects that fit, with a first row for none
(`StarterEffectButton`). On a card each effect is shown on the kind's own
picture. NOT BUILT: a `play` block's chooser shows a sample sprite, not
the actor the block acts on.

The full lab's effects are `.effect` files: a node graph compiled to a
shader, with knobs, added to an actor or a place by blocks
(specs/EFFECT_EDITOR.md, specs/EFFECTS_PLAN.md). The simple lab has none
of it. This is the part of it a learner there gets, and no more.

## Decided

The user's calls, 2026-12-13.

- An effect says whether it is a one-shot. A one-shot reads the time
  since it was added, not the game's clock.
- One block triggers a one-shot on an actor. It offers the one-shots the
  learner holds; a quest can pay in more.
- A scene has at most one effect, chosen where its background is chosen.
  One, for what a full-screen shader costs.
- A kind of actor has at most one effect that stays on, chosen among its
  properties. Any other effect on an actor is a one-shot.
- No blocks that add or remove an effect that stays on. Not yet.
- A setting reduces motion.
- One-shots are to serve scene transitions as well as actors.

## What exists

- Two clocks an effect can read: Time, seconds since the game started,
  and Effect Time, seconds since the effect was added
  (`effect/nodes/ghosts`). `restart` sets the second back to zero.
- Of 45 stock effects two read Effect Time: Flash and Iris Wipe. Sixteen
  read Time, Shake, Pulse and Shine among them: they loop.
- Nothing says how long a one-shot lasts. Flash fades over its `seconds`
  knob and then stays on the actor, drawing nothing.
- An effect document holds no word on any of this (`effect/model/types`).

## A one-shot

An effect document gains one optional field:

```
oneShot?: {seconds: number | {parameter: string}}
```

The length is a number, or the id of a `float` knob of the effect: Flash
names its `seconds`. Present, the effect is a one-shot. The editor
refuses the field on a graph that reads Time or does not read Effect
Time, and offers it on one that qualifies; so "is a one-shot" and "reads
the time since it started" cannot come apart.

Played, a one-shot is added, runs its length, and is taken off by the
engine. Played again on an actor that still has it, it starts over.

A looping effect has no `oneShot` and is unchanged.

## What the learner gets

**The block.** `play ⟨Flash ▾⟩ on ⟨actor⟩`, in the Do drawer. The list is
the one-shots held. No knobs: each plays as its defaults have it. It
generates the full lab's add, so nothing new runs in the engine but the
taking off.

**A scene's effect.** In the bar under the map, beside Background:
`Effect ⟨None ▾⟩`. The list is the looping effects marked as fit for a
scene (Rain, Snow, Vignette, Underwater, Scanlines, Film Grain). One or
none. Stored on the scene.

**A kind's effect.** On the actor's card: `Effect ⟨None ▾⟩`. The list is
the looping effects marked as fit for an actor (Glow, Outline, Frozen,
Shine, Pulse, Wave). One or none. Per kind, as everything on the card is
but the channel.

"Fit for" is a field of the stock entry, not of the document: a
learner's own effect in the full lab is fit for whatever they put it on.

## One-shots to have first

Flash exists. To be written, each reading Effect Time:

| Effect  | What it does                  | For      |
| ------- | ----------------------------- | -------- |
| Flash   | one color, fading back        | an actor |
| Jolt    | a short shake that dies away  | an actor |
| Pop     | swells and settles            | an actor |
| Sparkle | a glint crossing it once      | an actor |
| Vanish  | dissolves away and stays gone | an actor |
| Appear  | the reverse                   | an actor |

Vanish ends with nothing drawn, and the actor is still there. Its use is
inside `afterwards do`, with a `remove actor` in it.

## Reduced motion

One setting, on by default where the browser asks for it
(`prefers-reduced-motion`), and in the lab's settings for whoever is
playing. With it on:

- a scene's effect that moves is not drawn (Rain, Snow, Underwater);
  one that does not is (Vignette);
- a one-shot that displaces (Jolt, Pop) is not played; one that only
  changes color (Flash) plays at half strength and no faster than three
  flashes a second (WCAG 2.3.1);
- "moves" and "displaces" are fields of the stock entry.

The game's own motion is not touched. The setting is the viewer's, not
the game's: it is not saved in the project.

## Scene transitions

NOT in the first build. A one-shot for a place rather than an actor
(Iris Wipe is one) played as a scene ends or starts:
`start the next scene with ⟨Iris Wipe ▾⟩`. It needs the engine to hold
the old scene until the effect is over, which nothing does today. The
`oneShot` field is what it would read.

## Quests

A reward is a stock actor only (`quests/catalogue`). An effect becomes a
second kind of reward: the gate that withholds a paid actor withholds a
paid effect from the three lists above.

- Free from the start: Flash; Vignette; Glow.
- "Ouch": unlocks with Has health. block: `play` under `is damaged`.
  ran: `play`. Pays Jolt.
- "Gone in a puff": unlocks when Squash or Treasure hunter is done.
  block: `play Vanish` in the game's code. ran: it. Pays Sparkle.
- "Set the scene": unlocks with a second scene. has: two scenes, each
  with an effect, not the same one. Pays Rain and Snow.
- Again and again pays Sparkle with its Star, as first drafted.

`play` is counted as a block that ran, as `remove actor` is. "A scene has
an effect" is a new condition for the validator.

## Order of building

1. `oneShot` in the document, the schema and the editor's check; the
   engine takes a finished one-shot off.
2. The one-shots: Flash marked, five written. Each tried in the browser
   on the slowest machine to hand.
3. `play ⟨…⟩ on ⟨actor⟩` in the Do drawer.
4. A kind's effect on the card; a scene's beside Background.
5. Reduced motion.
6. Effects as quest rewards; the three quests.

## OPEN

- **Where a kind's effect is chosen.** "Among its properties": the card,
  as above, or the bar under the map that holds Size, Facing and Turn.
  The card is per kind; the bar would make it per placement.
- **Vanish and removal.** Whether `play Vanish` followed by
  `remove actor` waits, or the learner is given `then` (a block that runs
  what is under it when the one-shot ends).
- **Cost.** The Phaser filter path was little tried
  (specs/EFFECTS_PLAN.md). No stock effect has been timed on school
  hardware. Step 2 is where it is found out.
- **A learner's own one-shots.** The full lab can mark one; whether the
  simple lab's list shows a project's own effects or stock only.
