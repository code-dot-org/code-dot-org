# Scene transitions

How a game goes from one scene to the next: what goes along, and what is
drawn over the change.

## Going to the next scene

BUILT (2026-12-15). An actor that `Goes to the Next Scene` (rule
`Carry Over`, a foundation rule, `engine/rules/carryOver`) is not removed
when `World.startScene` starts another scene. It is the same actor there:
its health, its bag, everything set on it, and every reference to it.

- Where it stands: the first placement of its kind in the new scene, which
  is then not made. Only the placement's position is taken; nothing else
  the scene says of that placement is. With no placement of its kind, it
  stays where it was.
- Starting the same scene again is a restart, and carries nothing: every
  actor is made again as the scene placed it.
- A child goes or stays with what holds it. Only actors without a parent
  are carried.
- A one-shot effect playing on a carried actor keeps playing; every other
  one is dropped, as before.
- It is the new scene's actor from then on: unloading that scene removes
  it unless it is carried again.
- It is there when `the scene starts` is heard.

The simple lab offers it as "Goes to the next scene", under Game. The
opening gives it to the player in every kind of game.

## An effect that follows an actor

BUILT (2026-12-15). An effect setting of type `actor` is a `vec2` to the
shader: where an actor is drawn, 0 to 1 across what the effect is drawn on,
measured as UV is (so y counts up from the bottom). The game writes it
each frame (`EffectRegistry.placed`), so it follows a camera still moving.
With no actor named, or one that is gone, it is the default, the middle.

A block gives it an actor id (`WorldLab.followed`): the first actor of
whatever is plugged in, so a kind means the first of that kind when the
block runs.

Iris Wipe has `center` of this type, and its circle reaches the corner
farthest from the center.

The shelf "Between scenes" holds the transitions, each a pair that covers
the screen and uncovers it:

| Pair                        | Follows an actor |
| --------------------------- | ---------------- |
| Iris Close, Iris Open       | yes              |
| Diamond Close, Diamond Open | yes              |
| Fade Out, Fade In           | no               |
| Wipe Out, Wipe In           | no               |

A wipe runs left to right both ways: Wipe Out covers from the left, Wipe In
uncovers toward the right.

A `play` block grows one socket per actor setting of the chosen effect,
named by the setting, through the mutator `add effect` uses
(`effectParamsMutator`); its other settings stay as the effect sets them.
The sockets are saved with the block, and sit above an `afterwards do`.

In the effect editor, a preview follows the pointer for an actor setting,
and is the default while the pointer is away. Not built: the effect chooser
does not say which effects follow an actor.

## Screen one-shots

BUILT (2026-12-15). `play ⟨effect⟩ on the screen`, and its form with
`afterwards do`, offer the stock one-shots made for the screen
(`World.playScreenEffect`). Timed as an actor's: on for its seconds, then
off and followed. It goes on across a scene change.

A transition is written out:

    play ⟨Iris Close⟩ on the screen, center ⟨subject actor⟩
    afterwards do
      start the next scene
      play ⟨Iris Open⟩ on the screen, center ⟨subject actor⟩

Nothing is drawn between the two: the first comes off, and what follows it
starts the scene and the second, in one step. Because the hero goes to the
next scene, `subject actor` is still it there.

The simple lab's Do drawer holds that stack ready-made, and Iris Open on
its own. The screen blocks open the effect chooser, listing the screen's
one-shots.

## Accessibility

A screen reader hears "Now in ⟨scene⟩" when the scene changes, not when
the game starts in its first. The game sends the name to the page as it
changes (`FromPreviewMessage.SCENE`), and the preview speaks it politely.

An effect may carry a `calmer` document, drawn in its place for a viewer who
asks for less motion. Every transition that moves carries Fade Out or
Fade In, of the same length, so `afterwards do` runs when it would have.
