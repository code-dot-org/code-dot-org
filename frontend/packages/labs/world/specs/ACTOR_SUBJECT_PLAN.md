# Plan: an actor's code hears only that actor

STATUS: BUILT, November 2026. Retires specs/PROPERTY_SUBJECTS_PLAN.md and
specs/OWN_SUBJECTS_PLAN.md.

A handler in an actor's code is about that actor: `when this actor is
damaged`. That holds in an actor file and in one placed actor's code on a
scene or a screen. Its subject is never a kind and never a property. A
handler about any actor of a kind lives in a screen's own code, which is
there to wire actors together.

## Why

The two earlier plans let a hat in an actor's code be about someone else:
`when any ⟨Coin⟩ is collected` in one Gate's code, `when ⟨current player⟩
is hurt` in a Health Bar's. The handler then lives in a file nobody reads
when asking what happens to the actor it is about. Reading the Player's
code no longer says everything that hears the Player, and a handler left on
a placement that is later deleted goes with it, silently. The rule "a
handler in X's code is about X" closes that.

What the property subject bought, a bar that follows whichever actor a value
holds, is said as plainly by `any ⟨Player⟩` in the screen's code, since a
game has one Player. Where each actor needs its own bar, the actor moves its
own bar from its own code.

## What there is

- **The subject menu.** In an actor file and a placement's code the subject
  is the words `this actor`, with no menu (`eventSubject.subjectOptions`).
  A kind that arrives there by a paste shows the chip, so it reads as what
  it is, and its menu offers only `this actor` and that kind. In a screen's
  own code the menu offers the kinds, as before.
- **Misplaced.** A kind in an actor's or a placement's code is marked, and
  says to choose `this actor` or move the handler to a screen's code
  (`misplacedBlocks`). A placement's code is offered only the hats its kind
  can hear, as an actor file always was; one that arrives anyway is marked.
- **Compiling.** A kind's hat in an actor file or a placement's code
  generates nothing (`domainBlocks`, the hat's generator, which reads the
  generator's `__placement`, set per placement by `generateWorkspaces`). In
  a scene's or a screen's own code a kind is held by the World
  (`World.onSubject`), read when the event happens, and goes with the load.
  In the Main Screen's code, the game's, a kind registers on the kind's
  template, as it did.
- **Retired.** `ActorBuilder.onOwnSubject`, the actors that carried them and
  the World's index of them; the property rows of the subject menu and their
  registry; the `subject-properties` affordance; the console note for a
  property holding nobody; a property rename rewriting hats.
- **The Health Bar** is a Progress Bar with the health icon and no code
  (`actors/stock/healthBar`). It no longer requires Health.
- **The Health enhancement** writes `when this actor is damaged` and `when
this actor is healed` into the actor, each setting the fraction of the
  actor's own `health bar` property. It imports Health itself, which the bar
  used to bring.
- **The starter** keeps no `current player` and no `player arrived`. The
  Main Screen's own code hears `any ⟨Player⟩` being created, damaged and
  healed, and sets `the ⟨HealthBar⟩`, the HUD's, to what is left (see
  below).
- **The lesson** `story/watch` has the learner add `when any ⟨Player⟩ is
damaged` to the Main Screen's code. It unlocks `subject actor` and nothing
  else.

## Naming a placement from the code

Built after the rest, November 2026. A screen's own code names one of its
placements with `the ⟨placement⟩`, as a scene's code always could, so the
starter fills `the ⟨HealthBar⟩` rather than every Progress Bar.

- **Where.** `the ⟨placement⟩` belongs in a scene's, a screen's and a
  placement's code (`fileKind.ROOT_HOMES`).
- **The name is typed** (`fields/placementName`). While it is edited the
  input carries a `<datalist>` of the ids of the screen or scene the code
  belongs to, which the browser offers as one types. When editing ends the
  text completes to an id: itself, the one it spells in other case, or the
  first it starts. Text that starts no id is kept and names nobody. A new
  block starts naming the first placement.
- **The game's code.** The Main Screen's own code is compiled outside its
  scene's script and has no `placed`. There the block generates
  `world.mainScreenPlacement(id)`, which answers the Main Screen's actor of
  that id as a list of one, or none before the Main Screen is loaded: the
  editor's pictures are made in a world that runs the game's handlers
  without one. In a scene's or screen's script it is `placed[id] ?? []`, so a
  name nobody has is none there too. The block counts as one actor or none
  (`manyActors`), so a statement over it runs over what is there.
- **Picking on the stage.** A crosshairs button beside the name, its
  tooltip "Pick the actor on the screen" or "…on the scene"
  (`extensions/placementPickButton`, `placementPick`). Pressing it saves the
  workspace, so the
  block's id is in the saved blocks, and the code gives way to the stage
  with a banner: "Click an actor on the screen to name it in the code", and
  Cancel. A click on an actor with an id writes that id into the block by
  its id (`sceneModel.withPlacementPicked`) and opens the same code again; a
  click on nothing, Escape, or Cancel opens it unchanged.
