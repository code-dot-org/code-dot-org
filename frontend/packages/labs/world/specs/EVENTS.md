# Exploration: the event model, for interfaces

STATUS: PROPOSED, and deliberately a list of ideas rather than a design.
Ideas 1 and 2 have since been built (specs/EVENT_VALUES_PLAN.md); the rest
stand as written.
Written beside specs/UI_ACTORS.md, which argues that an interface element
is an actor, and after specs/APPS.md, which found six things an app wants
that a game did not. This one asks a narrower question: what would an event
have to be able to SAY for an interface to be built comfortably out of
actors — and which of those answers a game would want too.

## What an event is today

- **It carries one thing.** `emit(event, actor, detail?)` and
  `emitToWorld(event, detail?)` (`engine/core/World.ts`); the queue holds
  `{event, actor?, detail?}` (`engine/core/EventQueue.ts`). A handler reads
  it with `event value`, whose output type is `null` — it fits any socket
  — or with `object actor`, which is the same one thing typed as an Actor
  (`event actor` until specs/PROPERTY_SUBJECTS_PLAN.md renamed it).
- **It is declared, not invented.** `define event ⟨quit⟩` in an actor, a
  scene or a rule; a rule's own events are the world's, a trait's are an
  actor's (`EventMeta.scope`). There is no string-keyed bus.
- **A hat may filter on a choice.** specs/ENUMS.md gave `define event` a
  designed phrasing whose parameters are enums, so `when ⟨space⟩ is
pressed` is one block instead of a hat and an `if`. Some hats filter on a
  KIND as well — `when ⟨any Door⟩ starts touching ⟨Player⟩`.
- **It happens after the tick, and settles in it.** The queue is flushed
  after every step has run, in rounds: what is queued, then what those
  handlers raised, until nothing is left, so a pick-up, the bag that keeps
  it and the door it opens settle in one frame. Bounded at sixteen rounds
  (`EventQueue.MAX_ROUNDS`): handlers that keep raising each other leave
  the rest for the next tick, and the console names the events going
  round. It was one round per tick, an event raised by a handler heard a
  frame later, until 2026-12-11.
- **Every handler runs.** There is no order among them, no way for one to
  say it has dealt with it, and no way for a handler to answer.

### Whose event — BUILT

A handler about an actor's event says whose it is in words, from one
stored field, `SUBJECT` (`blockly/eventSubject`):

- **In an actor file, and in one placed actor's code on a scene**, it is
  the actor the code is about: `when this actor starts falling`, and never
  anyone else (specs/ACTOR_SUBJECT_PLAN.md). Nothing is stored, and the
  handler registers on `actor`.
- **In a screen's own code** it is every actor of a kind: `when any ⟨Coin▾⟩
is clicked`. The kind's module path is stored. In the game's code the
  handler registers on the kind's template, so the coins placed later hear
  it too; in another screen's it is held by the World and goes with the
  screen.

It used to be a socket, taking any actor value. Every project the lab
had held one of the two above in it, by file, and nothing else: no actor
in a variable, no single placed actor (a placed actor's own code is the
home for that). What else the socket took was meaningless — a variable is
read once, when the world is built — or broken: `this actor` in a world
names an actor nothing declares, and stopped the project as it loaded.

The words are two inputs of the block, `this actor` and a chip with the
menu, of which one is shown; a hidden FIELD would still take its share of the
row's spacing. The stored value decides which, so a block says the right
thing however it was loaded; which kind of file it is in decides only
what a new handler starts as, and whether a pasted one belongs
(`misplacedBlocks`): a world's handler with no kind, or an actor's naming
one, is disabled until its dropdown is set right.

`this actor` is drawn as the `this actor` block is, though it is not one
(`blockly/fields/thisActorChip`): a chip in the actor colour, its words
white, and `this` beside the actor's picture where the file's actor has
one, else `this actor`. A socket would have said the handler takes an
actor; the chip says which one it is about. It is not saved. Pressing it
and moving takes out a `this actor` block under the pointer, as a value's
chip gives up its getter (`fields/dragGetterOut`'s `beginBlockDrag`); a
press that does not move takes out nothing. Let go in no socket, the block
goes, as any loose block in an actor's code does (`useSectionWorkspace`).

Where the subject can be changed — a screen's own code, and an actor's code
holding a pasted kind, whose menu offers only the way back — the menu is
drawn the same way
(`blockly/fields/kindChip`): a chip in the actor colour holding the word
and the choice, `this ⟨picture▾⟩` or `any ⟨Coin▾⟩`. The chip is two
surfaces. The word ahead of the choice is the
block's: it wears the grab cursor a block wears, pressing and moving there
takes out the block the choice stands for (`this actor` for this actor,
`subject actor` for a kind), and a click there does nothing.
The box holding the choice is the dropdown's: its own cursor, and a click
opens the menu. Under the pointer each surface says which it is: the part that
is a block to take out (all of `this actor`'s chip and of a named value's,
a dropdown chip's word) wears the flyout's hover, Blockly's selected stroke
(`#fc3`, 3px), and the box alone a dropdown's white outline
(`fields/thisActorChip`, `worldChipOverWord`).

The one actor an event carries, where it carries only that, is a chip too:
`when this actor collects ⟨some Coin▾⟩`, its empty choice reading `some
actor`. Pressing and moving takes out `object actor`, which under a hat
whose event names that actor reads as the name (`collects` gives
`collected ⟨picture⟩`), and `object actor` elsewhere (`actorAbout`). Until it
is let go the block stands in the hat it came from, so it shows the hat's
kind while it is dragged.

A value the hat filters on is one chip in the same way, worded and
painted as the value's getter with its filter inside: `presses ⟨key
space▾⟩`, `is clicked with ⟨button (any)▾⟩`. A click opens the filter's
menu; pressing and moving ahead of the filter takes out the getter for
the hat's own variable (VARIABLE_OWNERSHIP_PLAN.md), whose field the hat
keeps in an input it hides.

With `levelData.chipGrips` every chip on a hat in the workspace (not the
flyout, and not read-only) wears a grip at its front, two columns of dots
in its words' white with the grab cursor, which says that part of it can
be picked up (`chipGripRoom`, `fields/thisActorChip`). Fields have no
context to read a level from, so the section workspace sets it before they
render and marks them to draw again when it changes.

Unless `levelData.chipStacks` is `false`, under the same conditions, each
chip sits on two copies of itself, each 2px further straight down and darker,
which says there are more where it came from (`chipStackDepth`,
`fields/thisActorChip`). The copies are `<use>` elements of the chip's own
rectangle, so they follow its size and colour. The chip is raised by the
stack's depth, so the lowest copy sits where the chip would; the stack
takes no room in the hat's layout. It is on by default, since November
2026; the two settings are independent.

That is a good model for a game, and its limits are visible in the lab's
own interface kit: **five stock controls each hand-roll a change event** —
Text Input and Text Area raise `changed`, Slider raises `changed`, Toggle
raises `turned on` and `turned off`, Dropdown raises `chosen`. Five kinds,
five bespoke announcements of the same idea, each written out in blocks.

## What an interface asks that a game did not

A game's events are about things HAPPENING: a touch, a landing, a key. An
interface's are mostly about a value BEING DIFFERENT, about WHICH of many
identical things, and about whether something is allowed. Those are three
sentences the model cannot say.

## Ideas

Each with what it buys, what it costs, and whether a game wants it too.

### 1. An event carries named values

BUILT — specs/EVENT_VALUES_PLAN.md.

`define event ⟨changed⟩ with ⟨text was⟩ ⟨text now⟩`, and the hat hands both
over. Today a handler gets one unnamed thing, so an event that is about two
things either picks one and loses the other, or smuggles a pair through as
an actor.

The signature machinery already exists: `define block` takes typed
arguments, and `define event` uses the same designer with only the `choice`
item offered (`domainBlocks`, `SIGNATURE_ITEMS`). Letting an event's
signature take value items as well as choices is mostly a decision about
what the hat looks like — a variable per value, the way a `for each` loop
hands over its item, rather than a socket.

- **Buys:** "which row, and what is in it". Every list, every field.
- **Costs:** the hat grows; `event value` has to keep meaning the first one
  for every event already written.
- **A game too:** "damaged by ⟨who⟩ for ⟨how much⟩" is the same shape, and
  today the amount is lost.

### 2. Those values are typed

BUILT — specs/EVENT_VALUES_PLAN.md.

`event value` reports `null`, which fits every socket: plug the Text
Input's `changed` into a number and nothing complains until it runs.
Typing follows free from idea 1, since the signature items carry types.

- **Buys:** the connection check does the teaching, which is how the rest
  of the language works.
- **Costs:** every existing event's value is untyped and must stay
  pluggable, so this is a property of NEW signatures, not a retrofit.

### 3. A hat that filters on more than a choice

Enums and kinds can be filtered on. An interface wants two more: **which
one** (this Button, not any Button) and **only when** (a guard). The first
is the more valuable — `when ⟨the Save button⟩ is clicked` is the sentence
a learner writes, and today they either write a placement script or an `if`
about `this actor`.

Placement scripts already answer it per instance (specs/SCENE_SCRIPTS_PLAN.md
— the whole reason the scene-first work happened). So this is a smaller idea
than it looks: it is a hat that filters on a PLACEMENT NAME, in a world's
file, for people who would rather keep their behavior in one place.

- **A game too:** "when ⟨the Boss⟩ is damaged".

### 4. When a value changes

The big one. `when ⟨text⟩ of ⟨this actor⟩ changes`, raised by the engine
when a property is set to something different — and its declarative twin,
**keep ⟨the Label's text⟩ as ⟨join ⟨"Lives: "⟩ ⟨lives⟩⟩**, which is a
standing instruction rather than a handler.

An app is mostly this: a value changes, something on screen follows. So is
a game's HUD — `memory/world-state` exists because two Labels disagreed
about a number, and its answer was "read it from the world", which still
leaves somebody writing the row that copies it into the text.

- **Buys:** the five hand-rolled change events collapse into one idea; a
  HUD stops being handwritten; data binding becomes sayable without the
  word.
- **Costs:** less than this first said for the event, and more for the
  binding. Looked at properly (Sep 2026), and each of these was read
  rather than assumed:
  - **There is no hook, by decision.** `Actor.set` funnels every actor
    write into one private method, so there is a place to put one; there
    was one, and it is gone. A property could carry watchers called with
    the value before and after, and one rule used it to notice an actor
    leaving the scene. That rule uses a step now, which turned out to be
    both cheaper and more correct, and the hook was retired with it. So
    this idea starts from a plain write.
  - **A step is the shape that worked.** Leaving the scene is decided once
    a tick, on the position the tick ended with, against a private map of
    where each actor was last tick. No slot on the actor, nothing to
    sweep, and no event raised on an intermediate value that a later step
    undoes. What it gives up is a value that changes and changes back
    inside one tick, which nothing draws and nobody sees.
  - **The world's properties are a second store.** `World.set` writes
    its own scene through its own copy of `coerce`. There are two `coerce`
    functions in the engine, one in `Traited` and one in `World`, which
    is worth reconciling whatever is built on top. A step over the
    world's properties would have to compare the whole set each tick,
    where an actor's step compares one value per actor.
  - **A camera's writes bypass it too**, going straight to the trait.
  - **The comparison is mandatory and is not `===`.** Coercion copies on
    write — a vector is rebuilt, a list is copied — so every write to one
    of those looks like a change. `sameValue` is the helper that exists;
    it is private to `core/lists` and does not compare lists, so it needs
    exporting and extending.
  - **`keep` wants a step too, and always did.** A standing instruction
    has to re-run when anything its expression reads changes. Finding
    that out from the block tree is real analysis; re-evaluating each
    tick is none, costs work proportional to the number of bindings
    rather than to the number of writes, and cannot recurse.
  - Care that a standing instruction cannot loop. The queue's
    one-round-per-tick rule is what keeps that safe, and is worth keeping.
  - **So the two halves can be split**, and both are steps. "When a
    value changes" for an actor's properties is one; the world's
    properties are a second; `keep` is a third.
- **The risk worth naming:** a binding that is cheap to write is cheap to
  write a hundred of. It wants a way to see what is bound (idea 10).

### 5. Events that travel, and can be handled

A row in a list is a Panel with a Label and a Button in it (parenting —
specs/PARENTING.md). Tap the Button and the Button hears it; tap the row
and the row hears it; tap the Button and the ROW hears nothing. An
interface wants the tap to travel up the parent chain, and wants the
Button to be able to say it has dealt with it.

- **Buys:** lists, cards, anything nested. It is the missing half of
  parenting.
- **Costs:** a decision about direction (up only, probably), and
  `handled` — which is the first thing in this model that lets one handler
  affect another, so it needs an order to be meaningful.
- **A game too:** a click on a HUD over the level should not also be a
  click on the level.

### 6. Events that wait

`when typing stops for ⟨0.5⟩ seconds`, `after ⟨2⟩ seconds`, `every ⟨1⟩
second while ⟨…⟩`. The Time rule has timers, so the machinery exists as a
rule; what is missing is saying it about an event — debounce and throttle,
without those words.

- **Buys:** search-as-you-type, autosave, "hold to confirm".
- **Costs:** small, if it is a rule rather than a change to the queue.

### 7. Events that can be refused

`before ⟨text⟩ of ⟨this⟩ changes → refuse when ⟨…⟩`. A validation is the
one place an interface genuinely wants a handler's ANSWER, and the model
has no channel for one.

- **Buys:** a field that will not take letters; a form that will not
  submit.
- **Costs:** the most invasive idea here. A refusable event cannot be
  queued-and-flushed — the setter has to wait for the answer — so it is a
  different mechanism wearing the same word. **Recommend not doing this as
  an event.** A `may ⟨…⟩` query on the actor, asked by the control, says
  the same thing inside the model that exists.

### 8. Gestures are events

Tap, long press, drag, swipe. specs/APPS.md puts a finger first for its own
reasons; from here the point is that they should arrive as declared events
with values — `when ⟨this⟩ is swiped ⟨left⟩` is a choice parameter (idea 3)
and `when ⟨this⟩ is dragged` carries a place (idea 1).

- **A game too:** every touch game.

### 9. Subjects that are not actors

An event is about an actor or about the world. An app has things that are
neither: a save, a request, a screen. A SCENE already declares its own events
(specs/SCENE_SCRIPTS_PLAN.md — the pause menu's `quit`), which is the
precedent: the subject can be a thing that is not an actor, and the hat
says whose it is.

- **Buys:** "when the save finishes", "when this screen appears".
- **Costs:** modest, and mostly naming.

### 10. Seeing them

A panel that lists what was raised this tick, by whom, with what values,
and which handlers ran. Every idea above makes the event model richer and
therefore harder to picture; this is the one that keeps it teachable, and
it is also the best debugging tool the lab could have.

- **A game too**, emphatically.

## What not to build

- **A string-keyed event bus.** Everything here keeps events DECLARED, so
  a dropdown can offer them, a rename can find them, and a typo is not a
  silent no-op.
- **In-tick cascades.** One round of handlers per tick is what makes a
  world explicable and a binding safe. Every idea above fits inside it.
- **A second mechanism called events.** Idea 7 is the example: when the
  thing wanted is an answer, the language already has queries.

## Where to start

1. **Named, typed values on an event** (1 and 2). It is the smallest change
   that makes the other ideas expressible, and the signature designer is
   already there.
2. **When a value changes**, and `keep ⟨…⟩ as ⟨…⟩` (4). The largest gain
   for both apps and game interfaces, and the one that removes five
   hand-rolled events from the stock kit.
3. **Travel and handled** (5), which lists need.
4. **Gestures** (8), with the finger work in specs/APPS.md.
5. **Waiting** (6) and **non-actor subjects** (9), both small.
6. **The event log** (10) — early, if any two of the above land.
