# Plan: screens, and a way back (APPS.md, missing thing 5)

STATUS: BUILT, and seen in the browser through what replaced it (below,
"Seen in the browser"). What turns the Interface Kit from one screen into an
app. The working record, as the other plans are.

SUPERSEDED (specs/SCREEN_STACK_PLAN.md). Screens are built in, not a rule's:
the `Screens` rule, `load the scene named` and `unload the newest scene` are
gone. A screen is a `.screen` file, `show screen ⟨…⟩` puts one on top of the
stack, and `go back` takes the top one off and never the Main Screen. What
follows is the design as it was built.

SINCE: the screen everything sits on is a FILE now, the Main Screen
(`screens/main.screen`), and what a world's main scene was is that file
(specs/SCREEN_SCENE_PLAN.md). The stack below is unchanged: a scene loaded from
the Main Screen's code goes over the screen, and `unload the newest scene`
takes back the newest load of the space the code runs in — the root from
the screen's code, a Viewport's from a level's (specs/SIMPLE_INTERFACE.md,
"World blocks act where they run"). The "world's own space" below is that
root.

## What a screen already is

- **A screen is a scene**, and the lab has had them all along. `start scene
⟨…⟩` ADDS one over what is there — the comment on the block says so, and
  the stock pause menu is exactly that: a panel, a title and two buttons,
  coming up over a game that is still underneath.
- **A scene loaded twice is two loads.** `SceneLoad` closes over the actors
  one loading placed, so a pause menu's Resume closes its own menu and not
  the other one's, and a space keeps its loads oldest first.
- **`unload this scene` takes one back**, from inside that scene's own script,
  through the binding the script is given.
- **A scene can say what happened to it**: `when this scene unloads` is a hat
  a scene's own script can carry.

So the stack is already there in everything but name: loading pushes, and
each load knows how to take itself back.

## What is missing, and it is one thing

**Nothing can close the screen on top from outside it.** `unload this scene`
needs the binding only a scene's own script has, so a Back button on the
screen BELOW, or a rule managing screens, has no way to say it. That is
precisely what "back" is.

A second, smaller thing sits behind it: **a load that unloads does not
take itself off its space's list.** Nothing has noticed, because the only
other reader splices the whole list and unloading twice is harmless. It
matters the moment anything asks which load is on top, which is what a
stack does.

## What is being built

- **`unload the newest scene`**, a block that closes the topmost load of the
  world's own space. One block, over machinery that exists.
- **A load deregisters itself**, so "the newest" is the newest and not the
  newest thing that has already gone.
- **A `Screens` stock rule**, ability `Shows Screens`:
  - **`screens`**, a world list of the scene paths showing, deepest first —
    the stack, made of the list vocabulary that already exists.
  - **`go to screen ⟨scene⟩`** — load it, and remember it.
  - **`go back`** — close the newest, and forget it.
  - **`replace the screen with ⟨scene⟩`** — go back, then go to.
  - **`the screen showing`** — the last of the list.
  - **`a screen opens ⟨name⟩` and `a screen closes ⟨name⟩`**, world
    events carrying which.
- **A second screen in the Interface Kit**, and a way to and from it, so
  the template is an app rather than a screen. This is the apps spec's
  "one cheap thing worth doing first", finished rather than begun.

## Decisions taken before building

- **The stack is a list of PATHS, not of loads.** A load is a runtime
  object with no name, and a project wants to ask "which screen is
  showing" and get something it can compare and print. The load is the
  engine's business and the path is the project's.
- **Back closes the NEWEST, not a named one.** A stack has one end that
  moves. Closing a named screen from the middle is a different idea, and a
  list of paths cannot even say which of two loads of one scene it meant.
- **Go to does not unload what is under it.** That is what makes it a
  stack rather than a channel, and it is already what `start scene` does — a
  menu over a game leaves the game there.
- **No transitions.** A screen appears and is there. Sliding one in is a
  tween over a whole scene's actors, which is its own piece of work and
  wants the anchoring question answered first.

## Order of work

1. This plan.
2. The engine: a load deregisters, and the world closes its newest. Tests.
3. The block. Tests.
4. The `Screens` rule. Tests.
5. The Interface Kit's second screen.
6. The shelf: library entry, demo, tile.
7. Specs: APPS.md's fifth thing, and this record.

## Commits

- `d021f8ea403` — this plan.
- `64b4e381021` — a load takes itself off its list, and anything can close
  the newest scene.
- `2761d841f84` — loading a scene by PATH, a `scene` parameter type, and the
  `Screens` rule.
- `e826e5f1a41` — the demo the shelf asks for, the tile that grants it,
  and this record.

## Learned while building

- **The stack needed two things the plan had not counted.** A rule's `go
to screen ⟨…⟩` takes the scene as an argument, and neither half of that
  existed: `start scene` names one in a dropdown and cannot take a path a
  rule worked out, and a parameter could not BE a scene at all. Both are
  small and both are useful past this rule — a level chosen by number
  wants the first, and anything that takes a screen wants the second.
- **Every scene is already registered by path**, because a Viewport names
  one in a property and no import can follow that. So loading by path
  needed no bookkeeping whatever; the registry was built for somebody
  else and was waiting.
- **A `scene` parameter is a FIELD at a call site and a SOCKET on an
  `emit`**, which is the exception an enum already makes and for the same
  reason: an `emit` supplies the path the code worked out. Missed, the
  rule failed at workspace load with a socket nothing could fill.
- **A demo that comes home looks like a demo that did nothing.** Every
  demo answers to a check that compares the first frame with the last, so
  the obvious script — go in, come back — passes through every
  interesting state and ends in the one it started in. Two forward and one
  back is the shortest run that shows both directions and still ends
  somewhere new.
- **The rule DSL binds an unknown parameter type to a Number.** So the
  moment a `scene` parameter existed, its getter refused to connect — at
  workspace load, not where it was written. A fallback that guesses is
  worse than one that refuses, and the comment there now says so.

## The floor moved, because a world got a scene under it

`go back` used to refuse to pop the LAST screen. The reasoning was sound at
the time: the engine would happily close it and leave an empty world, and a
stack with a floor under it is what a project means by "back".

It stopped being sound when an app's home became the world's own scene
(specs/MAIN_SCENE_PLAN.md). Home is then never pushed and never popped — it is
what the stack SITS ON — so a rule keeping a second floor meant the last
screen a project put up could never be taken down. The Notes fixture is
exactly that shape, and the symptom is a write form with no way to close it:
`go back` from `[write]` saw a count of one and did nothing.

So the floor is now an EMPTY stack, and nothing else. A project that pushes
all of its screens, home included, can pop the last of them and see whatever
its world holds underneath — which is the honest answer, because what is
underneath is the world's business and is a thing to be looked at rather than
a state the rule pretends is impossible.

## Not built, and known

- **No transitions.** A screen appears and is there. Sliding one in is a
  tween over a whole scene's actors and wants the anchoring question
  answered first.
- **Nothing pauses the screen underneath.** A menu over a running game is
  the existing idea and still works; a project that wants the game to stop
  says `pause the game` itself.
- **Going back is the only way off the stack.** There is no "back to the
  first screen", which a deep flow wants.
- **The stack is the world's**, so a Viewport showing screens of its own
  is not this. That is `start scene into`, which has its own meaning.

## What to look at in the browser

Two scenes and three blocks. `go to screen ⟨the second⟩` should bring it up
over the first, with the first still there underneath. `go back` should
take it off and leave the first exactly as it was, including anything the
player had changed on it — that is the whole difference between a stack
and reloading.

`go back` on the last screen should do nothing at all rather than leaving
an empty world.

`the screen showing` should say the second while it is up and the first
after.

## Seen in the browser

October 2026, in the Notes app, after the rule was gone: the three checks
above put to `show screen` and `go back`, which replaced it.

- **NEW NOTE shows the write screen over home**, and home is drawn under
  it, since the write screen's background is transparent.
- **Only the top screen hears a click.** NEW NOTE pressed again through the
  write screen shows nothing more: one CANCEL afterwards is home.
- **SAVE goes back with the note listed; CANCEL goes back without it.**
  Home is as it was left, the earlier note still in its list.
- **`go back` with only the Main Screen showing does nothing.** A second
  `go back` added under the Main Screen's `when cancel` runs right after
  the first has taken the write screen off: home stays, and NEW NOTE still
  answers.
- **A screen taken off loses what it held.** Text typed and cancelled is
  not in the next write screen's field.

Not seen: `the screen showing` has no successor, so there is nothing to ask
which screen is up.
