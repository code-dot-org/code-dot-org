# Plan: no each frame on an actor

STATUS: BUILT, December 2026. An actor has no step: not in its data, the
Actor Editor, the compiler or the engine.

An actor reacts: it has handlers and animations. What happens every frame
is a rule's. Where an actor needed to watch a value, the rule that owns the
value raises an event from its own step when the value changes, and the
actor handles that.

## What stood in for each step

| Actor                    | Its step did                              | Now                                                                                                                   |
| ------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Kart's Kart              | pose, hop, shake, glow                    | looks played on key events; Hop and Shake animations; a handler of Kart Drive's `charge changes` (specs/KART_PLAN.md) |
| Jetpack's Pilot          | dug while `z` was held                    | handlers of `presses z` and `repeats z`                                                                               |
| Jetpack's switched walls | read `passes through things` into opacity | handlers of Switches' `opens` and `closes`                                                                            |
| Jetpack's Shuriken       | turned 9 degrees a frame                  | a looping Main whose `drawnTurn` track goes once round                                                                |
| Jetpack's Door           | asked whether any gem was left            | the Pilot's handler of `collects ⟨gem⟩` sets the Door's picture                                                       |
| Jetpack's Fuel Bar       | read the Pilot's fuel                     | the Pilot's handler of Jetpack's `fuel changes` sets the bar                                                          |
| Tapper's Crosshair       | went to the pointer                       | a handler of Mouse's `sees the pointer move`                                                                          |
| Shoots whenever it can   | asked to zap every frame                  | a handler of Zapping's `has recharged`                                                                                |

## What the rules gained

- **Kart Drive**: `stops drifting`, `charge changes`.
- **Jetpack**: `fuel changes`, raised on each frame `fuel` is not what was
  last said, the first frame included. `fuel said` is the rule's note.
- **Mouse**: `sees the pointer move`, on Takes Mouse Input. The place is
  the pointer's in the World, so it is raised when the camera moves under
  a still mouse.
- **Time**: the trait Hears Each Frame and its event `frame ends`, below.
- **Zapping**: `has recharged`, once each time the recharge runs out, the
  first frame included. The rule had no step before; it has one now, for
  every actor that Zaps.

## What changed for a player

- The shovel digs once on the press and again at the key's repeat rate,
  where it dug on every frame the key was down.
- The Door opens when the Pilot takes the last gem. A gem removed any other
  way no longer opens it.
- The Shuriken's picture turns and the actor does not: its `rotation` stays
  where it was set.

## An own property's change

Every property an actor declares has an event, `⟨name⟩ changes`, with a
hat and no `emit`: `when ⟨this actor⟩ text changes`. The World raises it
(`ActorBuilder.defineChange`, `World.raiseChanges`).

- Each frame, after the steps and before the handlers, each actor's value
  is compared with what it was when last looked at. Where it differs the
  event is raised for that actor, carrying the new value.
- An actor seen for the first time says nothing. `is created` is for that.
- A change a handler makes is heard on the next frame, since handlers run
  after the comparison.
- A vector or a list set to an equal one is no change.
- A kind that acts like another is told of the other's properties too: a
  Text Input hears `text changes`, which is the Label's.
- A kind that names an event of its own `⟨name⟩ changes` keeps its own, and
  no second one is made.
- A rule's property has no such event. The rule raises its own, as Jetpack
  does for `fuel`.

It is compared for every actor of a kind with own properties, heard or
not.

## The lessons

Fourteen lessons gave an actor a step, or had the learner add one. Each
now starts from one of three things. None of them is new to the engine.

| Lesson                                                            | Now                                                                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `motion/speed`                                                    | the shuffle is a trait of `rules/shuffle.rule`, which the learner removes                                                                  |
| `arcade/paddle`                                                   | the hand-written fence is a trait of `rules/fence.rule`, which the learner removes                                                         |
| `making/rule`                                                     | the bob is written twice, in a rule for the Fish and a rule for the Bird; the learner writes one both elect                                |
| `logic/if`, `logic/and-or`, `look/knob`, `arcade/bricks`          | the actor Hears Each Frame and has a handler of `frame ends`, which the learner writes under                                               |
| `simulation/emergent`, `simulation/dials`, `simulation/neighbors` | the loops are under the actor's `frame ends`; they stay on the actor because `dials` reads a value of the Main Screen, which a rule cannot |
| `platformer/pads`                                                 | `presses ⟨down arrow⟩`                                                                                                                     |
| `platformer/digging`                                              | `presses` and `repeats ⟨down arrow⟩`                                                                                                       |
| `platformer/walls`                                                | Switches' `opens` and `closes`                                                                                                             |
| `platformer/hunter`, `platformer/flier`                           | `is created` says who to chase                                                                                                             |

## Hears Each Frame

A trait of the Time rule. An actor that elects it is raised `frame ends`
once a frame, carrying the frame's length in seconds: `when ⟨this actor⟩
frame ends`.

- The rule's step raises it, in `decide`, for each actor with the trait. A
  paused game ends no frames.
- Its handler runs with the frame's other handlers, after every step. What
  it changes is acted on in the next frame.
- The seconds are carried because a handler has no frame time of its own:
  a rate is that rate times the seconds.
- It is a trait apart from Has a Timer, so an actor with a timer is not
  told of every frame.

It is what an actor has where it would have had a step, and it differs in
three ways: it is elected, it has no choice of phase, and it is an event.

The check of `making/rule` asks that the Fish and the Bird elect the same
trait with a step in it, and no other such trait. The check of
`motion/speed` asks that the Hero no longer elects Shuffles Right.

## What was removed

- `steps` in an actor's data (`ActorData`, `ActorSpec`), and
  `actors/actorSteps`.
- The step's page and the Every frame list in the Actor Editor.
- The step piece of an actor's sheet and `actor.defineStep` in what it
  compiles to.
- `ActorBuilder.defineStep`, `ownSteps` and the part of
  `World.useActorKind` that scheduled them. The World's step order is the
  rules' alone and is fixed when the World is made.

A file that still holds `steps` loads, and the key is ignored.

OPEN:

- The Text Input does not hear its box change width, which is Boxed's
  property and not its own: a field resized while scrolled stays as it was
  until its text or caret next changes.
- The lean of Kart's Kart is the same blocks in six handlers. An actor may
  define a block of its own (`define block`), which would hold them once.
- `logic/if` is the second lesson of the progression and starts from an
  actor that Hears Each Frame, a trait of a rule the learner has not met.
  The starter elects it and writes the hat, so the lesson does not teach it.
- specs/DRAWING_PAGE_PLAN.md and specs/ACTORS_AS_DATA_PLAN.md describe the
  step as built. They are records of when it was.
