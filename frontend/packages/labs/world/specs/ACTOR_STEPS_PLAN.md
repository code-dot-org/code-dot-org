# Plan: no each frame on an actor

STATUS: OPEN, December 2026. The fixtures and the enhancement are moved;
the Text Input and the removal of the step itself are not.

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

OPEN:

- **The Text Input** (`actors/stock/textInput`) has the last step. It
  slides its words so the caret stays in the box, after any change to its
  text, its caret or its width, whoever made it. Its properties are its
  own, so no rule can raise an event for them. The choices are an event an
  actor hears when one of its own properties changes, the same blocks
  repeated at the end of each of its handlers, or the sum made in its
  drawing.
- **The step itself.** `steps` in an actor's data, its page in the Actor
  Editor, its head block and its compile path are still there, and nothing
  stock uses them but the Text Input.
- The lean of Kart's Kart is the same blocks in six handlers. An actor has
  no block of its own to put them in.
