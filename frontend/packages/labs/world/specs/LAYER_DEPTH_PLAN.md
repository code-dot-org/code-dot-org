# Plan: a layer's depth (BUILT)

A platformer whose player walks through a door in the foreground and comes
out on a level behind it, drawn smaller and scrolling slower, in the same
scene. Today a layer can scroll slower (`parallax`) but cannot be drawn
smaller, an actor cannot change layer while the game runs, and collision
does not look at layers, so the back level's platforms would hold up the
front's player (LAYERS_PLAN.md, "Not built, and known").

## The model

A layer has one number, its **depth**: how far it is from the camera, with
the default layer at 1. A layer at depth 2 is twice as far: drawn half size
about the middle of the view, and moved half as far when the camera moves.
A layer at 0.5 is nearer: twice the size, twice the speed. Both follow from
one rule, applied to every point `p` of a layer at depth `d`:

    on screen = middle of the view + (p − camera) × zoom ÷ d

It replaces `parallax`. A plane further from the camera both shrinks and
slows by the same factor, so a layer whose speed and size disagree looks
wrong, and one number cannot disagree with itself.

Positions, sizes, speeds and gravity are the same at every depth: depth is
drawing and nothing else. A player who jumps three tiles high on the front
jumps three of the back level's tiles high on the back, which only looks
smaller. A rule needs no knowledge of depth.

The camera needs none either. Under the rule above, an actor at `p` is in
the middle of the view when the camera is at `p`, whatever its depth, so
`follows` keeps working after the player moves to another layer.

## What is built

- **Depth on the layer.** The scene's layer gains `depth`, absent meaning 1;
  `parallax` is removed from the scene document, the engine, the driver, the
  `world_layer_parallax` block and the layer inspector, where a Depth
  field takes its place. No migration: the lab has not shipped. The engine's
  existing `depthOf` (a layer's draw index) is renamed `drawIndexOf`, so the
  word means one thing.
- **The driver draws it.** Each layer's container is scaled by `1 ÷ d` about
  the middle of the view and shifted by `camera ÷ d`. A layer's background
  slot follows: stretched, it still fills the view at any depth; tiled, its
  texture is scrolled and scaled by the same factor (`backdropPlacement`).
- **Collision within a layer.** Touching, overlapping and solids consider
  only actors on the same layer. An actor on another layer passes through
  and goes unreported, as if it were not there.
- **Moving an actor to another layer.** A block, `move ⟨actor⟩ to layer
⟨layer▾⟩`, sets its layer while the game runs; its children go with it,
  as they already take their parent's layer when attached. It is a change
  to the scene graph, so the driver moves the actor's game object into the
  new layer's container rather than restarting.
- **A door in Jetpack or a new fixture.** A back layer at depth 2 holding a
  second level, and a door that moves the player onto it and back, with a
  test that the player cannot stand on the other layer's platforms.
- **Pointer hits through depth.** A click or a pointer event on a layer at
  depth `d` is turned back into that layer's coordinates, so pressing a
  button drawn on the back layer finds it.

## Decisions to take

- **What the Scene Editor shows.** Drawn flat, each layer at its real
  coordinates, placing on a back layer is placing where the game puts it,
  but the editor no longer looks like the game. Drawn at depth, it looks
  like the game, but where a placement lands depends on where the editor's
  camera is. Proposed: flat, as now, with the look-through mode
  LAYERS_PLAN.md already lists as unbuilt drawing it at depth.
- **Whether anything may collide across layers.** Proposed: nothing, until
  a game needs it. A trait or setting for it can come later without
  changing what a layer is.
- **Confined to the Scene.** The camera rule keeps the view inside the
  scene's extent as the default layer draws it. A layer at depth 2 shows a
  scene's worth of level in half the screen, so its edges come into view
  before the camera stops. Proposed: leave it, and confine to the layer of
  what the camera follows only if a game shows the gap.

## What is lost

- **A sky that slides across but not down.** `parallax` could be `(0.2,
0)`, a background that shifts as the player walks and stays put when they
  jump. Depth moves both axes alike. A sky that must not move vertically is
  a stretched image on a deep layer, which moves little enough, or a
  background on a Screen.
- **A layer that stays put but zooms**, `parallax (0, 0)`. Depth cannot be
  infinite. Weather that ignores the camera belongs on a Screen.
- **The Hills lesson's check** reads `parallax.x < 1`; it becomes
  `depth > 1`, and its wording "moves less than the camera" becomes "is
  further away".

## Order of work

1. Depth in the scene document, the engine and the driver's drawing, with
   `parallax` removed; the inspector's field; the Hills lesson's check.
2. Collision within a layer.
3. The move-to-layer block, and the driver moving a game object between
   containers.
4. Pointer hits through depth.
5. The door fixture and its tests, and a look in the browser.

Accessibility: the inspector's Depth field is an ordinary labelled number
field. Which layer an actor is on, and that it moved, is not yet said to a
screen reader while the game runs (ACCESSIBILITY.md, to be noted in step 3).

## As built

All five steps, Dec 2026, with the three decisions as proposed: the Scene
Editor draws layers flat, nothing collides across layers, and Confined to
the Scene keeps to the default layer's view of the scene.

- A layer's depth is drawn by `runtime/driver/backdropPlacement`, which
  gives a layer's container its scale and origin (`layerTransform`) and
  places its background slot in the layer's own coordinates. The screen's
  containers take the camera's whole travel; a space's are given none,
  since its camera scrolls.
- Collision within a layer is a filter in `World.actorsNear`, beside the
  one for spaces: the actor in hand's layer, or any layer with nothing in
  hand. Collisions finds its candidates there, and so does `within`.
- `World.moveToLayer` moves an actor and what it carries. The driver
  already puts each drawn object in its layer's container every frame, so
  the actor is drawn at its new depth with no restart, in front of what is
  on that layer.
- `mousePosition` scales the pointer's distance from the middle of the
  view by the depth of its subject's layer.
- The Depths scenario (`fixtures/depths.ts`) is the door, played in
  `__tests__/depthsPlays.test.tsx`.

### Names as values

A layer or a scene is named by words, so code can work one out.

- Every LAYER and SCENE socket takes a string, and wears a dropdown block as
  its default: `world_layer` says the chosen layer's name, `world_scene_name`
  the chosen scene's id. Any string block can go in its place. The blocks
  are `move ⟨actor⟩ to layer`, `⟨actor⟩ is in layer`, `all actors in
layer`, `start scene`, and a rule parameter of type `scene`.
- `layer of ⟨actor⟩` gives the name of the layer an actor is on.
- `World.layerNamed` finds a layer of a space by name, then id, then name
  ignoring case and surrounding space. The default layer is called Main.
  `World.sceneKeyFor` finds a scene by its id, then by what it is called,
  then by file name, ignoring case and spaces (specs/KIND_IDS_PLAN.md).
- A name nothing has stops the game with an error naming what there is,
  e.g. `There is no layer called “Frnt”. The layers are “Back”, “Main”.`
  The same holds for a scene path a project has lost.
- `move ⟨actor⟩ to ⟨actor⟩` (`World.moveTo`) puts one actor where another
  is and on its layer, with what it carries. Both must be in one space. In
  a tween it moves the position only.
- The Teleport rule moves a traveller onto the layer of the pad it arrives
  at, so two pads of one colour on different layers are a door between
  them.

OPEN:

- Two layers with one name: a name finds the first, back to front, and
  `layer of` an actor on the second says a name that finds the first.
- With the camera stopped at the scene's edge, an actor is not in the middle
  of the view, so going through a door moves it on screen: toward the middle
  going back, away from it coming forward. In Depths this reads as stepping
  back toward the horizon; a game that wants no jump keeps its doors where
  the camera can centre on them.
- A layer at depth 2 shows its scene's edge before the camera stops, as
  "Confined to the Scene" above says.
- Only the first Viewport onto the World draws its layers at depth about
  its own camera; a second Viewport onto the same World, a minimap, shows
  them about the first's.
