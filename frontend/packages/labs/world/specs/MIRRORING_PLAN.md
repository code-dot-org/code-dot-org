# A Viewport onto the world's own scene

STATUS: BUILT, October 2026. A Viewport declares what it mirrors with
`mirrors the world` or `mirrors`, is bound to that scene with no copy of its
own, routes the pointer through its camera, the driver draws the scene it
mirrors into its box, the editor draws it there too (step 5), a Viewport's
camera zooms (step 7), and a layer may say mirrors leave it out (step 8).
The browser checks (steps 6 and 9) were looked at, not exhaustively.
specs/VIEWPORT_PLAN.md lists
"mirroring" as not built; this is what it would take, written after a Viewport
was given cameras of its own (specs/SPACE_CAMERAS_PLAN.md) and after the first
person to build one asked for it: a minimap, a second shot of the same level,
a box on a menu screen showing the game already in play.

SUPERSEDED, all but the zoom (specs/ONE_WORLD_PLAN.md). There is one World,
and every Viewport is a window onto it, so there is nothing to choose to
mirror: `mirrors the world`, `mirrors`, chains of mirrors, a layer's
`inMirrors` and the editor's mirror preview are gone. What survives is the
drawing path, a Viewport drawn through the World's container, and step 7's
zoom, which is now the zoom of a Viewport's one camera.

## What a Viewport is today, and why that is not this

A Viewport OWNS a space. Its `scene` names a level, `showHeldScene` loads that
level into the space, and every actor the load places is in that space and no
other — "the only thing between two spaces is nothing at all"
(`engine/core/Space`). Load the same level into the world and into a Viewport
and there are two copies: two Pilots, two sets of coins, two games. That is
right for a level in a box and wrong for a minimap, whose whole point is to
show the one game there is.

The driver is built the same way. Each space gets a host: a container of its
own, a Phaser camera of its own, and `ignore` lists so that the world's camera
never draws a space's container and a space's camera never draws the world's
or another space's (`runtime/driver/PhaserBinding`). Once a frame, the space's
camera is given its Viewport's rectangle and pointed at the space's own camera
— `setViewport`, `setZoom`, `centerOn(space.camera)`.

## The shape of the answer

**A Viewport may show another scene instead of a scene of its own.** Two
properties say which — BUILT THIS WAY, replacing the word in `scene` the first
build used, since `scene` means "which scene I hold" and the world is not one:

- **`mirrors the world`**, a boolean. The Viewport is bound to the ROOT space.
- **`mirrors`**, another Viewport. The Viewport is bound to THAT one's space.
  Not only the world, because the app progression puts the game itself in a
  box on a menu screen, so a minimap of that game mirrors the box. A mirror of
  a mirror shows what the end of the chain shows; a chain that comes back to
  itself shows nothing, which is the honest answer to a question with none.
  Takes precedence over the boolean when both are set.

While either is set the Viewport loads nothing and `scene` is what it would show
if it stopped. Its cameras look at the target space and are seen through its
own window, and it shows the target's scene through the one it elects. Two
properties rather than one string because the world is not an actor; a string
that meant either would be the third sibling-reference dropdown in the
inspector, which is the point at which that abstraction should be built.

Nothing changes about what a Viewport is otherwise. It is still a placement
with a rectangle, still anchored, still covered by a modal screen above it,
still a thing a tab route walks past. What changes is which scene is behind
its rectangle.

## The engine

- **A Viewport's space may be the root.** `Space.owner` is the Viewport for a
  space it owns; a mirror owns no space, and `viewportSpaceOf(actor)` answers
  the root for it. The two cases want a name — `mirrors: true` on the
  Viewport's binding — so that `unloadViewport` unloads nothing (there is
  nothing of its own to unload) and `growSpaceToFit` grows nothing.
- **Its cameras stay its own, and look at the root.** BUILT THIS WAY rather
  than as first written. The draft moved a mirror's cameras into the world's
  `cameraList`; what was built keeps the Viewport's own `Space` object, flagged
  `mirrors`, with its cameras in that space's list as before — and sets each
  camera's `space` to the ROOT. `CameraCollection` already walks every space's
  cameras, so the camera rules reach them unchanged; `cameraNamed` and `shows
through` are untouched; and every query with a mirror's camera in hand
  (`in this space`, `scene size`) answers about the root because `spaceOf` reads
  `Camera.space`. Less machinery moved, and the `mirrors` flag is one place to
  ask rather than a property of where the cameras happen to be listed.

  ONE THING THIS SPLIT: `Camera.window`. A mirror's camera looks at the root but
  is seen through the Viewport's rectangle, so `view size` with it in hand
  must measure the box and not the world's view — which `Confined to the Scene`
  depends on. A camera now knows its window as well as its space; for a box
  with a level of its own the two agree.

- **`mousePosition` keys on the Viewport, not on the space.** Today a click
  inside a Viewport is mapped through "the space's camera". Two cameras will
  now share the root space, so the mapping has to ask WHICH Viewport the
  pointer is over and go through that Viewport's camera. This is the one
  place the "one camera per space" assumption is load-bearing, and it is where
  specs/SPACE_CAMERAS_PLAN.md said mirroring would reopen it.
- **Modality is unchanged.** Input stops at the topmost modal LOAD, and a
  mirror is not a load. A click in a minimap over a live game reaches the
  game's actors through the minimap's camera, which is what a minimap is for;
  a project that wants the minimap inert puts a covering scene over it, or a
  Panel.

## The driver

Phaser's own minimap pattern, and the host machinery already does most of it.
A mirror's host has no container of its own — it draws the world's — so its
camera is added over the world's display list rather than over an `inner`
that the world's camera ignores. The `ignore` bookkeeping inverts for it: the
mirror's camera ignores every OTHER space's container and the interface
layers the world's camera draws on top, and nothing ignores the mirror's,
because it has none. The per-frame placement is identical: rectangle, zoom,
`centerOn` the camera the Viewport shows through.

What is drawn in front of a Viewport in the root — a Panel over a minimap —
is drawn in front of it by the world's camera, as today. What the mirror's
camera draws is the root scene and nothing else.

## What this is NOT

- **Not zoom, in steps 1 to 6.** A minimap wants to show more of the level
  than the game does, and a camera has no zoom, so a mirror shows the same
  scale in a smaller box. Zoom is a property on a camera, not on this; it is
  proposed below, as step 7.
- **Not a Viewport showing another Viewport.** A mirror of a mirror is a
  Phaser camera over a container that another camera also draws, and nothing
  has asked.
- **Not a change to a scene.** A scene still says nothing about cameras.

## Zoom and masking — BUILT

The two pieces that make a minimap a minimap: seeing more of the level than
the game does, and not seeing what the game draws over it.

### Zoom is a camera's

A camera is a pose (`core/Camera`), and how much of the scene it takes in is
part of the pose: `zoom`, a number, 1 by default, larger showing less. It is
the camera's and not the Viewport's, for the reason the plan gave: a Viewport
cuts between cameras, and a wide shot and a close one are two cameras, not
one camera and a setting on its window.

What it touches, which is why it is a step and not a field:

- **The engine.** `Camera.zoom`, held as `position` is, and a `ZoomProperty`
  that `get` and `set` route to it, so `set zoom of ⟨this camera⟩` is the
  ordinary setter and a camera rule may ease it. What a camera takes in is
  its window divided by its zoom: `view size` with a camera in hand answers
  that, so `Confined to the Scene` and `Ignores Small Moves`, which measure by
  it, are right at any zoom with no change of their own. The pointer is
  mapped through it (`mousePosition`).
- **Layers.** A layer at parallax `(0, 0)` zooms; a `fit` layer does not
  (`core/Camera`, "NO ZOOM YET"). The model already says so and the driver
  has to: a fit layer's container is scaled back by the zoom.
- **The driver.** `setZoom(RENDER_SCALE × scale × zoom)` for each host's
  camera and the root's, where it is `RENDER_SCALE × scale` today.
- **The editor.** A camera's inspector gains a Zoom field, the main camera's
  too, stored with the camera as its traits' values are. The stage draws a
  held or mirrored scene at the zoom of the camera its Viewport shows
  through, so a minimap reads as one before the game runs.

### Masking is a layer's

Since the game moved onto its Main Screen, a game's HUD is usually the
screen's — the Scoreboard docked above the Game Viewport — and a minimap
mirrors the Game Viewport, which never shows it. What masking is still for
is a layer inside the scene a mirror shows: a level's own fixed layer of
hearts, or the whole screen for a mirror of the world.

Recommended: **a layer says whether mirrors show it** — `shown in mirrors`,
on by default, a checkbox in the layer's inspector, carried in the layer
snapshot. A mirror's host camera ignores the layers that say no, as it
already ignores other spaces' containers, and a layer whose answer changes
is taken down and made again, as a box whose `mirrors` changes is.

Rather than a list on each mirror of the layers it hides, which is more
general and costs a placement property naming another scene's layers — a
reference across files the inspector has no picker for. Every minimap
asked for so far wants the same layers hidden; a per-mirror list waits for
one that does not.

### Order

7. **Zoom. BUILT, for a Viewport's added cameras.** `Camera.zoom`, from
   `defineCamera({zoom})`, and kept above zero. `view size` with a camera in
   hand is its window over its zoom, and the pointer is mapped through it.
   The driver zooms a Viewport's camera by it, measures that space's layers
   from the corner the zoomed camera shows, takes the zoom back off its fit
   layers, and tiles its backdrops over what is seen. A camera's inspector
   has a Zoom field, stored with the camera and written into its
   `defineCamera`; the stage draws what a Viewport holds or mirrors at the
   zoom of the camera it looks through, about the box's middle. Three
   departures, each until something asks:
   - **No `zoom` block.** A camera's position is the actor's own
     `PositionProperty`, which it answers; nothing every camera has could
     carry a zoom, and a built-in camera trait for one field is the bespoke
     machinery this lab avoids.
   - **Not a main camera's.** A Viewport's main camera takes its kind's
     traits and has no stored camera to hold a zoom; a minimap adds a camera
     and looks through it.
   - **Not the root's.** The world's own camera is drawn by shifting each
     layer rather than by moving Phaser's camera, so zooming it is a scale of
     every layer about the view's middle and a wider tiling of its
     backdrops. Nothing can give it a zoom, so nothing draws one.
8. **`shown in mirrors`. BUILT.** A layer's `inMirrors`, true unless the
   scene says `false`, made whole by `layersOfScene` for a Viewport's scene and
   declared for the Main Screen's own (`mainSceneLayers`), and carried in
   both snapshots. The driver hides a layer that says no from the camera
   of every mirror of its scene — the root's layers for a mirror of the
   world, the target box's for a mirror of a box — as the layer's container
   appears, since one may be made after the mirror's host; a layer shown
   again takes the host down, to be made next frame, as Phaser cannot take
   an ignore back. The layer's inspector has a "Shown in mirrors" box.
9. **The browser check** of step 6, after these: a minimap on the Jetpack
   level, zoomed out, following the Pilot, without the level's fixed layer.

## Order of work

1. **Engine: a Viewport bound to another scene. BUILT, twice.** First with a
   word in `scene`; now with the property pair above, and generalised: the
   target is the root or another Viewport's space, resolved through a chain
   with a cycle guard, and `mirrorUnderPointer` catches pointers for whichever
   scene a mirror shows. Tests: a mirror holds no copy and sees the target's
   actors through its camera; measures the scene by the target and the view by
   its own window; a level in a box still gets a copy; a minimap of a boxed
   game sees the box's scene and routes clicks into it; a chain resolves and a
   cycle shows nothing.
2. **Engine: a mirror's cameras.** FOLDED INTO 1 — nothing moved, see "Its
   cameras stay its own" above.
3. **Engine: the pointer through the right camera. BUILT.** `mousePosition`
   asks which mirror OF THE SUBJECT'S SCENE is under the pointer, topmost
   first, and scenes through it; a camera a Viewport owns is asked through its
   own window whichever scene it looks at; a box's own corner is measured
   through the world's camera and never through a mirror, or a mirror under
   the pointer would be asked for its corner through itself, without end —
   which the first version did.
4. **Driver. BUILT.** Not a host without a container — a host WITH one, kept
   empty, so the host stays one shape and the removal path stays one path —
   and the ignore lists inverted at creation: a mirror of the root does not
   ignore the world's layer containers and ignores every box's container, its
   own included; a mirror of a box ignores the world's containers and every
   box's but the target's, and the target's camera does not ignore the mirror
   back. `band` hands root objects only the main and `over` bits, so a root
   mirror's camera sees all of them for free. Phaser keeps ignores as bits on
   the objects and offers no un-ignore, so a box whose `mirrors` changes is
   taken down and made again — which the removal path already knew how to do.

   Two things the engine tells the driver for it: which space a box mirrors,
   by id, and whether that is the ROOT — a flag rather than the root's id
   compared against a constant, because a root id spelled on both sides of the
   snapshot is the silent-name failure this lab keeps meeting. And a mirror
   reports no layers of its own, or the driver would build a second set of
   backdrops inside the box over the scene it shows.

5. **Editor. BUILT.** Nothing for the properties — `mirrors the world` is a
   checkbox and `mirrors` a placement reference, both of which the inspector
   already draws. The stage draws a mirror's scene dimmed inside its box, as
   it draws a held level: the held scene at the end of its chain, found as the
   engine finds it, or the Main Screen for one that mirrors the world
   (`sceneEditor/mirrorPreview`). On a game, a minimap mirrors the Game
   Viewport, since the world's own scene is the screen the game is shown on.
6. **Specs**, and the browser: a minimap on the Jetpack level, following the
   Pilot at the same scale, until zoom lands.
