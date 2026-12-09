# Plan: no each frame on an actor

STATUS: OPEN, December 2026. Nothing stock has a step on an actor. The
step itself is still there.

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

OPEN:

- **The step itself.** `steps` in an actor's data, its section in the Actor
  Editor (shown only for an actor that has one), its head block and its
  compile path are still there. The lesson `each frame` on the Coin
  (`progression/lessons`) teaches it, and needs something to teach in its
  place before the step can go.
- The Text Input does not hear its box change width, which is Boxed's
  property and not its own: a field resized while scrolled stays as it was
  until its text or caret next changes.
- The lean of Kart's Kart is the same blocks in six handlers. An actor may
  define a block of its own (`define block`), which would hold them once.
