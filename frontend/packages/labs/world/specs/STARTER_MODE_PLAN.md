# Plan: a starter mode, the whole project behind a narrower way in

STATUS: PROPOSED. Nothing here is built. This says what a mode for younger
learners would offer, what it would write, and what the lab lacks to build
it. The choices marked OPEN are the user's to make before any of it is
built.

Not SIMPLE_INTERFACE.md, which is the shell every learner has now. This is
a second, smaller way in to the same project.

## The problem

The lab's smallest lesson still opens an editor with a map, a palette, an
inspector, an Actor Editor of several pages and a toolbox of drawers. The
progression (PROGRESSION.md) answers "which of these thirty rules" by
handing them over one at a time. It does not make the editor itself
smaller: a learner on their first tile sees the same chrome as one on their
sixtieth.

Sprite Lab and Sprite Lab 2 are what a seven-to-ten-year-old is given
today. Both are one screen, a handful of verbs and a handful of events. A
learner who outgrows them starts World Lab from nothing, and nothing they
made comes with them.

The proposal is the reverse of a separate lab: **the starter mode writes an
ordinary World Lab project.** Every tick and every block lands in the file
the full editor would have put it in. Leaving the mode is a setting, not a
conversion, and the project opens in the full editor as it is.

## What the two Sprite Labs offer

Read from `apps/src/p5lab/spritelab` and its `lab2`.

| Offered                      | Sprite Lab                                | Sprite Lab 2                                    | World Lab's own                                |
| ---------------------------- | ----------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| A place to put things        | a location picker on a block              | a World tab: a grid of cells                    | the map editor                                 |
| A thing                      | a sprite with a costume                   | an image, a character or an object              | an actor and its placements                    |
| Doing something always       | behaviors: wandering, patrolling, chasing | player actions, platform physics                | traits, ticked in Enhance (ENHANCEMENTS.md)    |
| Doing something when         | when clicked, when touching, when key     | the same, per scene                             | event pages in the Actor Editor                |
| Several screens              | a title screen block                      | scenes                                          | maps and Screens                               |
| Pictures                     | a costume library and a paint tool        | generated and painted images                    | the appearance shelf, the image editor         |
| How much of it a level shows | one toolbox per level                     | level kinds: code, world, play, image, freeplay | `levelData` flags, the shelf gate, App Builder |

Two things in that table carry the design.

**Sprite Lab's behaviors are World Lab's enhancements.** "Wandering" is a
named thing a sprite is given, with no code shown. `Enhance ⟨actor⟩…` is the
same offer: `Moves in all four directions`, `Walks a beat`, `Chases
somebody`, each a tick that elects traits and brings the rules they need.

**Sprite Lab 2's level kinds are the right grain.** A level there is about
placing, or about code, or about playing, and shows only that. World Lab
has the pieces (`worldView`, `hiddenToolboxCategories`, `gateShelf`,
`mode: 'app'`) and no single setting that says "this level is for a younger
learner".

## The bargain

The same one App Builder makes (`appBuilder.ts`, APPS.md), and for the same
reasons.

- **Offers, not files.** The mode narrows what the editor offers. It never
  refuses a file. A project holding a layer, a camera or a rule the mode
  does not offer loads, draws and runs.
- **Left out, not withheld.** A control the mode does not offer is absent,
  not disabled. There is no lesson behind it to point at.
- **Allowlists.** A verb, an event or a block is in the mode because a list
  names it. Something added to the stock library tomorrow stays out until
  somebody decides it belongs.
- **One format.** No file kind, block or property exists only for the mode.
  If the mode needs a thing the full lab lacks, the full lab gains it.

## The interface

Three surfaces, one visible at a time on a small screen and side by side on
a wide one.

### Stage

The map editor, with one map the size of the window.

Kept: the palette of the project's actors as pictures; click to pick one up
and click to put it down; drag to move; an eraser; undo and redo; the
keyboard cursor that places a cell at a time.

Left out: the breadcrumb and switcher, layers, cameras, the layer view
toggle, docking, the map's size fields, the inspector's trait fields, the
World page, placement scripts, resize and turn grips (OPEN, below).

### Card

What replaces the Actor Editor: one card for the actor in hand, opened by
picking it in the palette. Three parts, in this order.

1. **Looks like.** Its picture. Choose from the shelf, or paint one.
2. **Can.** The verbs it has, as a checklist of sentences (the Enhance
   checklist, narrowed). A verb with a number says it in words: a speed is
   slow, medium or fast.
3. **When.** A short list of events. Each opens a small stack of blocks.

A new actor is the first two parts asked in order, which is the Actor
Creator (ACTOR_CREATION_WIZARD.md) with its first and last steps taken
out.

### Play

The preview at full size, with Restart. On a touch screen, the on-screen
arrows and a button, since the verbs offered are driven by keys.

## What is offered

Suggestions. Each list is short on purpose; the ceiling is "what fits on
one card without scrolling".

### Verbs

From the enhancement shelf (`actors/enhance/enhancements.ts`), by group.

| Sentence on the card      | Enhancement                     |
| ------------------------- | ------------------------------- |
| Moves with the arrow keys | `topDownControlsEnhancement`    |
| Walks and jumps           | `platformerControlsEnhancement` |
| Falls                     | `fallsEnhancement`              |
| Is solid ground           | `holdsThingsUpEnhancement`      |
| Collects things           | `collectsEnhancement`           |
| Walks back and forth      | `patrolsEnhancement`            |
| Chases ⟨somebody⟩         | `chasesEnhancement`             |
| Has health                | `healthEnhancement`             |
| Hurts what it touches     | `dealsDamageEnhancement`        |
| Disappears after a while  | `expiresEnhancement`            |
| Shoots                    | `shootsEnhancement`             |
| Shows the score           | `scoreboardEnhancement`         |

Not offered: surfaces, conveyors, carrying, teleport pads, switches,
jetpack, driving, wrapping, camera follow. Each is one lesson's worth of
idea and none is a first game.

The sentences are the mode's own words over the same enhancement. Whether
the full lab should take the shorter sentences too is OPEN.

### Events

| On the card                | What it is                                           |
| -------------------------- | ---------------------------------------------------- |
| When the game starts       | the actor's `is created`                             |
| When clicked               | Mouse, `is clicked with ⟨button⟩`, the button hidden |
| When ⟨key⟩ is pressed      | Input, `presses ⟨key⟩`                               |
| When it touches ⟨kind⟩     | Collisions, its starts-touching event                |
| When it collects something | Collection, its collects event                       |
| Every ⟨n⟩ seconds          | Time, `timer fires`, with the timer set for them     |
| When it runs out of health | Health, `runs out of health`                         |

Adding an event elects the trait that raises it and brings its rule, as
Enhance does. A learner never sees `use trait`.

Not offered: `frame ends`, own-property changes, `stops touching`, key
repeats and releases, the pointer moving, gestures.

### Blocks under an event

About twenty, in one flat list with no drawers.

- Move: move ⟨steps⟩ ⟨direction⟩, go to ⟨place on the stage⟩, turn.
- Look: set picture, play animation, show, hide, set size.
- Say: show words over the actor for a moment (missing; see below).
- Sound: play sound (`world_play_sound`).
- Things: make a ⟨kind⟩ here, remove this actor.
- Score: add ⟨n⟩ to the score.
- Game: go to the next map, start again.
- Waiting: wait ⟨n⟩ seconds (missing; see below).

No expressions beyond a number, a dropdown and a place picked on the
stage. No variables, conditions or loops at this tier.

### Pictures and sound

The appearance shelf and the image editor as they are, the editor with its
simple colors (`simpleColors`). Generated pictures only where
IMAGE_GENERATION.md is built; it is not.

## Tiers

A level picks one. Each is the one before it with more offered.

| Tier       | Offers                                           | Like                       |
| ---------- | ------------------------------------------------ | -------------------------- |
| **place**  | Stage and Play. The card shows the picture only. | a Sprite Lab 2 world level |
| **verbs**  | The card's Can list.                             | Sprite Lab's behaviors     |
| **events** | The card's When list and its blocks.             | Sprite Lab                 |
| **full**   | The lab as it is, gated or not.                  |                            |

OPEN: a fifth tier between events and full, adding `if`, `repeat`, random
numbers and one number of the actor's own. Recommended, since the jump
from events to the full toolbox is the largest of the four.

## What each gesture writes

Nothing here is a new write path.

| In the mode               | In the project                                                    |
| ------------------------- | ----------------------------------------------------------------- |
| Put an actor on the stage | a placement in `main.map`                                         |
| Make a new actor          | an `.actor` file, as the Actor Creator writes it                  |
| Choose a picture          | the actor's Main look                                             |
| Tick a verb               | the enhancement's patch: traits on the actor, rule files imported |
| Add an event              | a handler in the actor's document, and the trait that raises it   |
| Add a block under it      | that handler's blocks                                             |
| Add a second stage        | a second `.map` file, and the first map's link to it              |

So a starter project opened in the full editor shows a Main Screen, a
Viewport, a map, actors with traits and handlers, and the rules they use.
It reads as a small project made the long way.

## What the mode cannot show

A project made in the full editor may hold what the card has no row for: a
trait no listed verb elects, a handler of an event not listed, a block not
in the twenty.

- A trait or handler the card does not list is kept and runs. The card
  says "and N more things" under the list, which opens nothing in this
  mode.
- A block not offered still renders in a stack, and can be moved and
  deleted. That is how the toolbox gate behaves now.
- A verb is shown ticked only where everything its enhancement writes is
  present. Half of one is "more things", not a tick.

## What exists, and what is missing

Exists: the map editor and its keyboard placing; the Actor Palette; the
Enhance checklist and its patches (`actors/enhance`); the Actor Creator;
event pages and handlers as data; the shelf gate and its block and
category unlocks (`progression/types`); App Builder's allowlists; sound
blocks; simple colors.

Missing, each checked against the code:

1. **A mode setting.** `levelData.mode` is `game` or `app`, which says what
   is made. This says how much editor there is, and an app could want it
   too. A second key, `interface: 'place' | 'verbs' | 'events'`, absent
   meaning full.
2. **The card.** A new view. Its Can list is `EnhancementChecklist` with an
   allowlist and other sentences; its When list is new.
3. **Reading a verb back.** Enhance writes a patch and does not say later
   whether an actor still has it. The card needs "is this enhancement
   wholly present", per enhancement.
4. **An event that brings its trait.** Adding a handler from a list has to
   elect the trait and import the rule. Enhance does this for verbs
   (`needsRules`); events do not.
5. **Words for numbers.** Slow, medium and fast over a speed, per
   enhancement choice.
6. **Say.** Sprite Lab's most used block. The lab has the Speech Box, an
   interface actor with a subject, and no "say ⟨words⟩ for a moment" on an
   actor. A stock enhancement could add one from existing parts; to be
   assessed.
7. **Wait.** No block pauses a stack. A timer and a second handler is the
   lab's answer and is too much for this tier. To be assessed; it may be a
   reason to leave waiting out.
8. **Touch controls on Play.** For tablets, which is where this age group
   works.
9. **A flat toolbox.** One list with no drawers, from an allowlist of
   block types.

## Accessibility

To be recorded in ACCESSIBILITY.md as each part is built. Known now:

- The card is a form and should need no drag: a checklist, a list of
  events, and stacks edited from the keyboard as any workspace is.
- Words for numbers must be a real choice control, not a styled slider.
- Reading level is part of the interface. Every sentence on the card is
  read aloud on request; OPEN whether that is built with the mode or
  after.
- Play's touch controls need names, and must not be the only way to play.

## Build order

1. The setting, and the **place** tier: the map editor with its chrome
   left out. No new view. Seen in a browser on a tablet-sized window.
2. Reading a verb back, then the card with Looks like and Can: the
   **verbs** tier.
3. Events that bring their traits, the When list, the flat toolbox: the
   **events** tier, without Say and Wait.
4. Say and Wait, each after its own assessment.
5. One short course of levels written for the mode, to find what the lists
   got wrong.

## Open

- **Who it is for.** The lists above assume readers of about eight to ten.
  A pre-reader mode is a different design (pictures for verbs, no text
  blocks) and is not this one.
- **Resize and turn on the stage.** Sprite Lab has a size block and no
  handles. Handles are easy to hit by accident; a size choice on the card
  (small, medium, big) may be better.
- **One map or several.** Scenes are Sprite Lab 2's best idea for story
  projects. Several maps cost a switcher, which the Stage otherwise
  leaves out.
- **Whether the mode is a level's or a learner's.** A level setting is
  simplest. A learner's own project would need the choice at New Project
  and a way to leave it ("Open in the full editor"), which is one-way in
  practice even though nothing converts.
- **The progression.** A starter course could be its own catalogue
  (`levelData.catalogue`), with tiles that grant verbs and events to the
  card rather than rules to the shelf.
- **Free-form text.** Whether a learner at this tier types an actor's
  name, or picks from words.
