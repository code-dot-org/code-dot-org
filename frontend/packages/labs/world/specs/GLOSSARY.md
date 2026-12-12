# Glossary

This is a set of official terms for common concepts within the system.

## World

A **World** is the encapsulation of all laws that exist in the simulated environment, together with
the Actors living under them. It is the whole of a running game: the Rules in play and every
Actor placed.

There is no separate "scene" concept. An arrangement of Actors is a Scene, and a World loads as many
Scenes as it likes — one for the level, another for the UI — so a Scene serves the role a Scene would
have. Splitting the laws from the arrangement bought nothing: everything a Scene could do was an
operation on the World it held.

## Actor

An **Actor** is any entity that can act in the World.

An actor is **for a game or for an interface**, never both. A game actor wears pictures; an
interface actor is drawn by a drawing routine, the size of its box, and is shown in the palette by
an icon.

An actor's file is **data and events**. The data is what it is — what it is for, what it acts like,
whether it is a record, its traits and their values, its own properties, its effects, its
animations, and its **members** — and is made in the Actor Editor. The events are what it does:
its handlers, its every-frame work and its drawing, in its code.

A **member** is an event or a block an actor adds to the language: the hat that hears it and the
block that raises it, or the block that calls it. It is designed from chips — words, values and
line breaks — on its own page in the Actor Editor; a block's page is its implementation, written
under a head that is the block itself (ACTOR_BLOCKS_PLAN.md). What it does on being made
is its **is created** handler, which runs once it exists and before it is first drawn. No actor is
written as a `define actor` block; that is only how the compiler reads one.

## Rule

A **Rule** is a law of the world. It is data, made in the Rule Editor: its properties, its
**traits** with theirs, and the events, blocks and steps each adds, each written on a page of
its own (RULE_EDITOR_PLAN.md).

## Property

A **Property** is some value or data that is owned by either the World or the Actor.

## Action

An **Action** is a method that is placed on an Actor by a Trait that helps modify
property state. Often this has a `name` field that can be a localized string useful
for rendering simpler/friendlier Blockly interfaces.

## Accessor, Mutator, Query

Not necessarily terms that are used concretely in the system from the creator's perspective, but
useful to capture the differences between methods that access (retrieve a value from a property),
mutate (set a value of a property) and query (determine the state of an Actor via their properties.)

Properties and Actions have a `name` property that determines how their Blockly-based versions and
helpers look. These are localizable names.

## Trait

A **Trait** is a concept that is applied to an Actor that determines how it interacts with the World.

## Event

An **Event** is a kind of signal to do something in response to something that has happened either
in the World or relating to the given Actor.

## Tick

A **Tick** is the unit of time that the World is updated. Each Rule generally affects the state of
the world in some unique way each Tick.

## Step

Rules update the world by offering an implementation routine that runs once per tick. These rules
can have more than one such routine as necessary. Each routine is a **Step** which can run before
or after a Step in another dependent Rule (or explictly ordered at the beginning or end, for
certain rules.)

## Sprite

A **Sprite** is a single image. These are combined to create animations. A single image may
represent multiple sprites via a **Spritesheet**.

## Animation

An **Animation** is an actor's own: a timeline of keys, each saying at some moment which picture
(or which rectangle of one) to show, where it is drawn against the actor, how large, turned how
far, how solid, and which effects are on. Between two keys a number is worked out; a picture is
held. The one called **Main** plays when the actor is made, and a still picture is a Main of one
key. A flipbook and a tween are the same thing.

## Scene

A **Scene** is a description of initial instances of Actors that can be loaded into a World. This
allows an easier editing of level data that can be swapped in to a general World as needed.

Loading is additive, so a World can stack several: a level Scene and a UI Scene, say. A Scene may hold UI
Actors as readily as game ones — a dialog is a Scene you load on top of what is already there. Special
editors can exist to make editing a Scene more pleasant; the tile-based scene editor is the first.
