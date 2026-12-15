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

PROPOSED. A new effect setting type, `actor`. The effect reads it as a
point, in pixels of what it is drawn on; the driver writes where the actor
is drawn each frame, so it follows a camera that is still moving. Empty, it
is the middle of what the effect is drawn on. In the effect editor's
preview it follows the mouse.

Iris Wipe gains `center` of this type. Iris Close and Iris Open are two
stock one-shots of it, one closing and one opening.

A `play` block grows one socket per actor setting of the chosen effect,
named by the setting, and none for an effect without one. The sockets are
saved with the block. Switching to an effect without the setting pops out
what was plugged in. A socket takes an actor, or a kind, which is the first
of that kind when it plays.

## Screen one-shots

PROPOSED. `play ⟨effect⟩ on the screen`, and its form with `afterwards`,
timed as an actor's one-shots are.

A transition is written out:

    play ⟨Iris Close⟩ on the screen, center ⟨subject actor⟩, afterwards
      start scene ⟨Level 2⟩
      play ⟨Iris Open⟩ on the screen, center ⟨subject actor⟩

Nothing is drawn between the end of the first and the start of the second,
because `afterwards` and what it starts run in one step. Because the hero
goes to the next scene, `subject actor` is still it there.

The simple lab's Do drawer holds that stack ready-made.

## Accessibility

Not done: a screen reader hears nothing when the scene changes, nor its
name. With reduced motion, a transition should be a short plain fade.
