# Saving things, not just numbers

An app keeps RECORDS. A todo is words, a tick and a date; a contact is a name
and a number; a recipe is a title and a list of lines. Today a project can
save a list of words and nothing else, which is why the Notes fixture files
each entry as `2000-01-01  milk` — one string with a date glued to the front,
because a string is all there is (specs/SAVING_PLAN.md, specs/APPS.md).

That works for one field and collapses at two. Deleting row three means
deleting it from three parallel lists kept in step by position, and the first
thing anybody does with a todo list is tick something.

## The record already exists

It is an actor. An actor has named typed fields (`define property`), an editor
that edits them (the scene inspector), blocks that read and write them, and a
picture. Inventing a second thing with named fields — a `record` value type,
its own blocks, its own inspector — would be a second way to say what the lab
already says, and everything downstream would have to learn both.

So: **no new value type.** What is missing is not a way to describe a record,
it is a way to keep one.

## The question SAVING_PLAN left open, answered by splitting it

"No actors. What a saved GAME is stays unanswered, deliberately: it wants a
vocabulary for identity across runs that this language does not have."

That is one sentence covering two different problems, and separating them is
the whole of this design.

**Restoring a COLLECTION.** Fifty notes, a contact list, the rows of an
inventory. These had no identity to lose: there were no notes before, and
afterwards there are fifty. Nothing has to be matched to anything. This is
what an app needs, and it needs no vocabulary the lab lacks.

**Restoring a PARTICULAR actor.** The player, who exists already, whose
position should be put back rather than a second player made. This needs to
say WHICH actor a stored record is about, across two runs of a program, and
that is the hard problem — a name that survives a reload, and what happens
when the scene no longer has that actor.

This plan does the first and does not do the second. That is not a dodge: the
first is the one an app is made of, and the second is a saved GAME, which is a
different feature with different questions (what about actors the scene placed?
what about a level half finished?).

## The shape

Two blocks, beside the two a world already has:

    remember ⟨any ⟨Note⟩⟩ as ⟨"notes"⟩
    bring back what was remembered as ⟨"notes"⟩

**IT TAKES THE ACTORS, NOT A KIND**, and that is not cosmetic. The first cut
of this had a kind dropdown on both blocks, which could only ever keep ALL of
them and could only ever bring back one sort. A socket takes what the lab
already filters by:

    remember ⟨the ⟨Note⟩s where ⟨done⟩ is false⟩ as ⟨"todo"⟩

…and a mixed set, since every row carries the kind it came from. `bring back`
then names no kind at all: it reads what was stored.

**IT ANSWERS THE ACTORS, NOT A COUNT**, which is the same decision read the
other way. A record has nowhere to be and does not care; anything DRAWN has to
be PUT somewhere, and only the project knows where. The first cut added them
at the origin and answered a number, which is right for records and wrong for
every row, card and token. Handing the set over is what lets a project say:

    let row be each actor in ⟨bring back what was remembered as ⟨…⟩⟩
      do set position of row to …

Nothing is lost: `how many actors in ⟨…⟩` and `any actors in ⟨…⟩` already
exist, so the count and "was there anything saved" are each one block away and
neither had to be built into this.

**WHERE THEY GO, AND WHY NO BLOCK WAS NEEDED FOR IT.** They land in the space
the caller is in — `addActor` takes the space of the actor in HAND, the same
rule a bullet a ball spawns already follows — and on the default layer. From
there the project moves them with what it already has, because a STATEMENT
broadcasts over an actor value: `set position of ⟨bring back …⟩` means every
one of them, and so does `set parent of ⟨…⟩ to ⟨…⟩`. A parent carries its
children's layer AND space, so rows brought back into a Scroll View get there
by being parented to something already in it.

**A RECORD CANNOT BE PARENTED, and that is right rather than a gap.** Parenting
is the positional trait's, and `is data` is the absence of that trait: a thing
with nowhere to be has nowhere to be RELATIVE to either. `setParent` answers
false rather than pretending. The kinds that get parented are the DRAWN ones —
rows, cards, tokens — which is the case parenting is for.

**THEY ARE IN THE WORLD when they come back.** An actor outside one has no age
and is found by nothing, so a set of unplaced actors would be a value that
leaks the moment a project dropped it. They are added and then handed over,
and a handler that moves them does so before the frame is drawn.

**IT ADDS, IT DOES NOT REPLACE.** Calling it twice makes two sets. A project
that might is expected to say `remove actor ⟨any ⟨Note⟩⟩` first, which is one
block it already has. The alternative — quietly clearing first — would make
`bring back` destroy actors it was never shown, which is a worse surprise than
duplicates a project can see.

**Order is kept**, because a list's order is part of what was saved.

## The key is the PROJECT and the name, not the name

Today a memory is filed under `world-lab.memory.<name>` — the name and nothing
else — on the sandbox origin, which every project that runs there shares.
specs/SAVING_PLAN.md records that as a known trade: two projects that both save
as `notes` share one memory on one browser.

That is tolerable while a learner has one project and is a BUG the moment apps
are shared, which is the point of saving at all: every published app that keeps
a `score` would be reading and writing the same slot as every other. It has to
be fixed BEFORE anything is built on top, because changing a key's shape later
throws away whatever anybody had saved.

**A CHANNEL ID IS THE ANSWER and it already exists.** A project is identified by
its channel — `/projects/world/<channel>/edit` — and the lab shell already reads
one (`state.lab.channel?.id`, `progression/lessonRoute`). So the key becomes
`world-lab.memory.<channel>.<name>`, and the demo host can mint a stable
per-scenario id the same way it mints scenario tags.

What it costs is a seam, not a mechanism: the channel has to reach the engine
the way the storage and the clock do — lent by the driver at set-up
(`World.useStorage`, `World.useClock`), because this half has no notion of a
project. A world lent no channel files under a shared slot exactly as it does
now, which is the headless case and is what every test already runs on.

## What a record holds

**The actor's OWN properties, and nothing else.** A kind's `define property`
rows are what that kind says its state is. Trait properties are a rule's
business: where it is, whether it has the keyboard, how much health it has.

This is a real line and it has a real consequence: a project that wants
something saved declares it as the kind's own property. That is a forcing
function in the direction the lab already pushes — `subject` is the Health
Bar's because whose health it shows is nobody else's idea
(specs/UI_ACTORS.md).

**Not position.** A note comes back into whatever the screen lays out, not to
the pixel it was at on a different-sized window. A project that genuinely
wants a remembered place declares one.

**Not references.** A property of type `actor` or `actors` holds a live actor,
and across two runs there is nothing for it to point at. `loadScene` resolves a
reference in a second pass because both ends are in the same scene; two runs are
not. These are refused rather than stored as something that will not resolve.

## A record with no place

A record that is a row on screen is an actor and wants to be drawn. A record
that is a saved game, a table of levels or a set of enemy stats is an actor
and wants to be nowhere at all — and today every actor is somewhere, because
the engine SEEDS `Can Be Positioned` and `Has Appearance` onto all of them
(`ActorBuilder`, FOUNDATION_TRAITS).

That seeding was deliberate and the reason is on the record: without it, an
actor with a forgotten `use trait` row existed and could not be seen, and
`renderSnapshot` skipping it looked like a bug rather than a decision. The
mechanism being asked for here is exactly the one that was taken away — an
actor with no positional trait is not drawn, is not in the spatial index, is
not hit-tested and is walked by no step that asks for positioned actors.

**So it comes back as a DECLARATION rather than as an omission.** A kind says:

    define actor Note
      is data
      define property words   text
      define property boolean done

`is data` suppresses the seeding for that kind. The accident case stays fixed,
because forgetting a row still gives you a normal actor; only saying so gives
you one with no place. It names the INTENT rather than the mechanism, which is
the choice worth defending — "has no place" describes what the engine does and
leaves a learner to work out why they would want it.

Everything else about such an actor is unchanged. It has own properties, it
has an age, it raises and hears events, it runs its own steps, and it is in
`all actors` and `filter actors where …` — which is how a project finds its
records at all. It is a live object; it is simply not a LOCATED one.

## One mechanism, not two

An earlier draft of this split it: records you SHOW are actors, values you
merely KEEP are key/value entries. `is data` dissolves that. Records are
actors, drawn or not, and the same `remember every ⟨Note⟩` saves both — which
is the argument for the whole design, because the list example and the saved
game stop being different features.

A saved game, then, is data actors holding what the level knows plus the
world's own properties, and it is written with the blocks an app already uses.

The key/value store over the lab's value types is still worth having for
single named values — a score, a preference, a last-opened date — but it is
now a CONVENIENCE beside this rather than the other half of it, and should be
judged on its own. Much of what it would carry, a world's own properties and
`save what the world remembers` already carry.

## Where a project authors one

A scene is a canvas of positions and a data actor has none, so it cannot be
placed. But a project will want to author some — three starting todos, a table
of levels — and the scene is where a project's authored content lives.

So the scene editor grows **a list beside the canvas** of what this scene holds
that is not anywhere: the same inspector, the same delete, no drag and no
handles. In the file they are placements like any other, minus the position —
which the format allows, since a placement's `positional.position` is an
override and a data kind has nothing to override.

**IT NEEDED ALMOST NOTHING**, which was not the expectation: this was written
down as the piece with the most unknown in it, since everything assuming an
actor has a transform would have to tolerate one that does not.

It turns out they already do. `renderSnapshot` skips an actor with no
positional trait, `loadScene` places a scene's record without complaint, and the
stage's draw loop and its hit test BOTH skip a placement with no stored
position — `if (!positionOf(actor)) continue`, written long before any of
this. A record is therefore invisible and unclickable on the canvas by virtue
of being a record, and nothing had to be taught to ignore it.

So the work was the panel and nothing else: a list beside the canvas, an Add
per record kind, the same inspector on selection, the same delete. What makes
a kind a record, as far as the editor can see, is that its schema has no
`positional` group — the sandbox lists a group per trait the actor HAS, so
that is the same fact said where the editor can read it, with no second flag
to keep in step.

The one thing that did need care was a name. The panel's Remove sits beside
the layer strip's Remove, and a reader hearing two of them cannot tell which
is which; it is `Remove record` to a screen reader and `Remove` on screen,
which keeps a voice command working (WCAG 2.5.3).

## What it costs

Small, which is the point of putting the record on the actor:

- `World.rememberActors(kind, name)` and `World.recallActors(kind, name)`,
  beside `save`/`recall`, writing the same `world-lab.memory.<name>` key
  shape and reporting the same way when a browser refuses.
- Two blocks in the World category, granted by whatever tile grants saving.
- The stored form is the actor's own properties by id, exactly as `save`
  already writes the world's — plus the kind's module path, so `bring back`
  knows what to make.
- **Forgiving on both sides**, as `recall` already is: a property the data
  does not mention keeps its default, and a stored property the kind no longer
  declares is ignored. Saved data outlives edits, and a value nothing can hold
  is not worth taking a project down for.

## What this unlocks, and what it finishes

A todo list, a contact book, a recipe box, a habit tracker, a high-score table
with names — the app ideas that were out of reach with one string per row
(specs/APPS.md).

It also completes the rows-as-actors story from the other end. A Scroll View
shows a scene of real rows (specs/SCROLLING_PLAN.md); this is where those rows
come from and go back to. A todo row is an actor with `text` and `done`, shown
in a Scroll View, remembered by kind.

## Not done, deliberately

- **Saved games.** See above. The identity question is real and unanswered.
- **Actors the SCENE placed.** `bring back` makes new actors; it does not
  reconcile with what a scene already put there. A project saving a kind it also
  places in a scene will get both, and should place none.
- **A record that is sometimes shown.** A high-score table behind a menu is
  either data actors that a screen reads to build rows, or row actors removed
  when the screen closes. Both work and neither is blessed; `is data` is what
  makes the first possible at all.
- **No schema, no versioning, no migration.** Consistent with what saving
  already promises: a saved shape that changes is one a learner clears.
- **No query.** There is no "the notes where `done` is false" — that is
  `filter actors where ⟨…⟩`, which already exists and works on what came back.
- **One browser, one name.** Unchanged, and still the thing to fix before any
  of this is a real product (specs/SAVING_PLAN.md).
- **Nothing is saved automatically.** A block says when.

## Built

The engine and the blocks, in the order the plan argued for:

- **The key carries the project first.** `World.useChannel`, lent like the
  storage and the clock, and `world-lab.memory.<channel>.<name>`. A world lent
  no channel files under the shared slot the lab used before, which is what
  every headless test runs on.
- **`is data`** — `ActorBuilder.isData()` and a row in `define actor`, which
  suppresses the seeded position and appearance for that kind.
- **`remember every ⟨Note⟩ as ⟨…⟩`** and **`bring back every ⟨Note⟩ from
⟨…⟩`**, over each actor's own properties, refusing references, answering
  a count rather than a boolean, and forgiving a field either side does not
  know.

The shelf ledger earned itself again on the way: `is data` was written,
registered and offered, and `shelfCoverage.test` failed because no tile
granted it — which is the exact bug that ledger exists for, caught in the
commit that introduced it rather than months later.

## Notes, rewritten — the demonstration

The fixture kept a list of WORDS and glued the date to the front of each one:
`2000-01-01  milk`, one string doing two jobs because a string was all there
was. It keeps `actors/note` records now — `is data`, a `text` and an `at` —
and the row on screen is built from the two at the moment the list is shown.

What that changes is the direction the truth flows. The records are what is
true; the List's words are a VIEW, rebuilt from them whenever they change. The
row still reads `2000-01-01  milk`, and `appPlays` asserts both halves: that
the row is unchanged, and that the record behind it holds `{text: 'milk', at:
946684800}` with the fields apart. It also asserts that nothing of that kind
is DRAWN, which is what `is data` bought.

**One thing the rewrite found**, and the reshape then settled. `world.define`
was only emitted for kinds a SCENE places, so bringing records back got nothing
on a fresh world while saving worked perfectly. With a kind on the block that
could be answered at the call site, as `start scene` answers it; with no kind on
the block there is nothing to answer it WITH, because the path comes out of a
browser and no import could have followed it.

So the world's preamble registers every actor the project holds, beside every
scene it holds, for the reason already written beside the scenes: a thing the
project HAS, named by a path that no import can follow. `add actor` needs none
of this — it has the template in hand.

## Obligations

- Engine tests for the round trip, for the refusals (references, absent
  kind), and for the forgiving read.
- A play test that makes records, saves, builds a NEW world over the same
  storage, and finds them — as `appPlays` does for the world's own memory.
- Blocks granted by a tile, or they are on nobody's shelf
  (`shelfCoverage.test`).
- Notes stops gluing a date to a string, which is the demonstration that
  this was the missing piece.
