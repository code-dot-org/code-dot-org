# Event dropdowns offer the kinds that can take part

BUILT, 2026-12-12, from a conversation with the user.

`when ⟨Player⟩ collects ⟨Coin⟩` can only happen to a kind that collects,
and only with a kind that can be collected. An event's dropdowns offer
only those kinds. A kind missing from a list is the cue that it lacks a
trait, and a hat that already names such a kind says so.

## What an event says

- **Its subject** wears the trait the event is declared on: `collects`
  belongs to Collects. Rule metadata records it as `ownerTrait`,
  written `Rule#Trait` as an actor file lists traits
  (`blockly/ruleMeta`). This holds for a learner's rule as for a stock
  one; an actor's own event has no such trait, being that actor's.
- **An actor value** may say what it wears:
  `param('collected', 'actor', {wears: CanBeCollected})` in a rule
  script, stored as `wears` on the event's part. A value that says
  nothing offers every kind, as before.

- **A learner's own event** says it the same way. In the event's design
  (the Blocks tab of an actor, or a rule's page), an Actor value has a
  Wears choice beside its Type; `(any kind)` says nothing. It lists the
  actor traits of the rules the design depends on: for a rule, that
  rule and those it uses; for an actor, the rules of the traits it
  lists. Not those rules' own dependencies. With nothing to list the
  choice is not shown, and a trait worn that is no longer listed stays
  shown so it can be taken off. It is stored as `wears` on the part, and
  changing the value's type drops it.

Stock events that say so: `collects` / `is collected by`, `starts` /
`stops touching` (Can Collide), `stomps` / `is stomped by`, `uses a
thing` (Can Be Carried), `damages` (Has Health), and a pad's `sends` /
`receives` (Uses Teleport Pads). `notices` and `bumps into` say
nothing: anything may be chased, and anything may be in the way.

## What each kind wears

`blockly/kindTraits` works it out from the project: the traits a kind's
file lists, those they require in turn, and those of the kind it acts
like. The editor hands the table to the dropdowns with the kind list
(`projectDropdowns`); the gamepad reads the same table.

## The dropdowns

- The subject's offers the kinds wearing the event's trait.
- Each actor filter offers the kinds wearing its value's trait.
- `(any)` stays. A kind the field already names stays too, since
  Blockly refuses a value its menu does not hold; the warning below says
  what is wrong with it.
- A kind the table knows nothing of is offered, so a missing table hides
  nothing.

## The warning

A hat whose subject, or whose filter, names a kind without the trait
carries a warning: "Rock does not have “Can Be Collected”, so this never
happens. Give it that trait, or pick another." In an actor's own file
the subject is that actor. Checked when a field changes, when the file
loads, and when the project changes (`extensions/eventTraits`).

## Blocks

BUILT. A rule's action or question says the same of its actors
(`blockly/memberTraits`).

- Its subject wears the trait the block is declared on: `spends` is
  Carries', so its subject has a bag.
- A kind argument says what it wears as an event's value does:
  `param('what', 'kind', {wears: CanBeCarried})`. Its dropdown offers only
  those kinds. So does an actor argument, `make ⟨who⟩ jump`, for the two
  points below.

`every ⟨kind⟩` in a subject socket offers only the kinds that subject
wears.

**The default inside an event.** A block's subject, and each actor
argument still holding its default, starts as whichever of the event's
actors wears the trait: the subject if it does, else the object if it
does, else the subject as before. Under `when ⟨Key⟩ starts touching
⟨Hero⟩`, `spends` starts on the object actor. An actor is judged by its
kind where the hat names one, else by what the event promises of it.
Chosen again when the block or its hat changes, and only while the socket
holds a default: a block put there is an answer given.

**The warning.** "Wall does not have “Carries”, which this needs. Give it
that trait, or pick another." Raised for a kind in a field, for `every
⟨kind⟩`, and for `this actor`, `subject actor` and `object actor` where
the surroundings name the kind. Any other block in a socket (a variable,
`first actor of`) is not judged: nothing is known of it until the game
runs.

Marked in the stock rules: Inventory, Collection, Jumping, Climbing,
Jetpack, Conversation, Speech, Driving, Zaps, Motion, and Collisions' `is
touching`.

## Not done

- A property block (`things of ⟨actor⟩`) is not checked.
- A learner's own block has no way to say what a kind or actor argument
  wears; the Rule Editor's Wears dropdown is on an event's values only.
- An empty list reads `(any)` alone, not "nothing can be collected yet":
  the empty value is `(any)`'s, and a second empty row was taken out of
  these menus on purpose.
