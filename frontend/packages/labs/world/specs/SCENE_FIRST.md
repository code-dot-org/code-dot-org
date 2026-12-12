# Proposal: the scene as the front door

STATUS: BUILT, all six steps — scene scripts on `.scene` files, the main scene in
the world's file, the Viewport, layers in the editor, the retirements, and the
curriculum (specs/SCENE_SCRIPTS_PLAN.md, specs/MAIN_SCENE_PLAN.md,
specs/VIEWPORT_PLAN.md, specs/LAYERS_PLAN.md, specs/RETIREMENTS_PLAN.md and
specs/CURRICULUM_PLAN.md record the commits and what they taught). All six
have been seen working in the browser. The last of them left one question,
since answered: the first lessons move onto the canvas (specs/CANVAS_FIRST.md,
PROPOSED). What follows is the design as it was argued, written after the
pause menu showed where the current shape strains (UI_ACTORS.md, "The second
axis"; SCENES.md, "A block naming a placement").

SUPERSEDED IN ONE PART: everything below about a scene DECLARING its own events
was inverted afterwards. A scene declares no events now — the world declares
them and a scene says which of them it RAISES, under a `define scene` root
(specs/SCENE_EVENTS_PLAN.md). What the scene's workspace is FOR, and that it is
opened with nothing selected, is unchanged.

The question: what does World Lab look like if a project opens on its SCENE
rather than on its world's block workspace? You place actors on a canvas, set
their properties in an inspector, and attach behavior to the things you can
see. The world's workspace becomes the script of that scene. Other scenes are the
dialogs that appear over it and the levels that are loaded into it.

## Where the lab stands

A project opens on `worlds/main.world`, pinned when there is nothing to browse
(`layout/WorldLayout`). That file is a block stack: `define world`, then
`start scene ⟨level1⟩`, then a few `set` rows, then hats about KINDS — `when
⟨any Coin⟩ is collected`. The arrangement itself is a `.scene`, a document with
no behavior, opened from the Scenes menu or from the `start scene` block's field.

Behavior has three homes and none of them is a place:

- an ACTOR file says what a kind always does, everywhere;
- a RULE file says what an elected trait does;
- the WORLD file says what the game does, about kinds and world events.

What no file can say is what THIS coin does, or this switch, or this button.
Every unique thing must become a kind: the first pause menu shipped a Resume
Button and a Quit Button, two files whose whole content was a caption and one
handler. The named-actor block replaced them with a global namespace over
every scene in the project, which fixed the two files and introduced a worse
thing: a Player in level one and a Player in level two are the same name, and a
hat about one is about both.

Levels are `clear world` then `start scene`, in a handler, which empties the
score readout and the pause menu along with the bricks. Menus are scenes loaded
on top, with an actor that presumes the buttons its scene places.

INTERFACE.md's "Simple World" paragraph asked for this years early: "just have
the World view with PlatformActors where one can change their appearance only
and add events to the World view per Actor". That is the scene editor with a
workspace per placed actor.

## The shape

**Every world has a main scene, and they are one file.** The `.world` holds the
world's laws (its rules, its own properties), its main ARRANGEMENT (the
placements the scene editor edits), and its SCRIPT (the hats). Opening a world
opens the scene editor on its main scene. The scene editor is the basic point of
view of a world; the world's workspace, where world events are handled, is a
MODE of that editor, one switch away, and the world's properties are set in
the editor's properties window as an actor's are.

SCENES.md §1 already decided the half of this that matters: an arrangement only
one world reads belongs in that world's file, not beside it. `create actor in
scene` put one kind's placements into the `.world` as a field value for exactly
that reason. The main scene is the same decision applied to the whole
arrangement rather than to one block's worth, and it retires that block.

**A `.scene` is an arrangement plus a script.** Every other scene in the project
keeps its own file and gains the same modes. A dialog is a scene whose first
placement is the parent of the rest; a level is a scene with no root. Both are
loaded into a running world, both bring their behavior with them, and both are
edited in the same editor as the main scene. There is one editor for "things
arranged in space and what they do", and the world is the one that also has
laws and is the entry point.

**A script is about its own placements.** An actor file says what a kind
does everywhere; a scene says what one INSTANCE does here, in a workspace of
that instance's own, opened from the scene editor. In it the hats are the
kind's events with the subject implicit — `when this actor is pressed`, as
in an actor file — and the body may name any other placement of the same scene
as a value: `open ⟨the Door⟩`. Names are unique within a scene, which the
editor already enforces, and mean nothing outside it. The world's workspace
holds what is about the world: its events, and hats about kinds —
`when ⟨any Coin⟩ is collected`. A dialog's button may say `unload this scene`
and `emit ⟨quit⟩`, an event the scene declares and the world listens for as it
listens for an actor's.

A script compiles to a function that runs once per load, closed over the
actors that load placed. Load the pause menu twice and each Resume closes its
own menu. There is no registry, no global name, and nothing left behind on
unload.

## What a scene script looks like

Three scripts, as they read. A level with a switch and a door,
`scenes/level3.scene`. The Switch's workspace:

```
when this actor is pressed
  open ⟨the Door⟩
  play sound ⟨click⟩
```

The Player's workspace, in the same scene:

```
when this actor touches ⟨the Exit⟩
  emit ⟨finished⟩ for this scene
```

And the scene's properties window, with nothing selected: `camera follows
⟨Player⟩`, a field rather than a block, because the thing it names is in the
same file.

The pause menu, `scenes/pauseMenu.scene`, a Panel and two Buttons. The scene's own
workspace declares `define event ⟨quit⟩`. The Resume button's workspace:

```
when this actor is clicked
  resume the game
  unload this scene
```

The Quit button's:

```
when this actor is clicked
  emit ⟨quit⟩ for this scene
```

And the world's workspace, in Breakout, which is the main scene's:

```
when ⟨p⟩ is pressed
  pause the game
  load scene ⟨pauseMenu⟩

when ⟨pause menu⟩ quit
  load scene ⟨level1⟩ into ⟨the Game⟩
```

Three things to notice. An instance's workspace reads exactly like an actor
file — `this actor`, the kind's events, no subject to choose — and differs
only in being about one placement. `the ⟨Door⟩` is a placement of this file
and nothing else. And the world's workspace keeps its world events and its
kind hats, since it is the world's; what it loses is any need to name a
level's contents.

**An instance's workspace knows the kind.** A placement has a type, so the
Switch's workspace is a Button's: its events are the Button's, `this actor`
is the Switch, and the Button's own property blocks are offered and shadow
correctly. The named-actor block could do none of that, because a name said
nothing about a kind.

### The file

A placement gains a workspace of its own, serialized as an actor file's is,
and the scene gains one for what is the scene's:

```jsonc
{
  "type": "scene",
  "size": {"width": 10, "height": 10},
  "tile": {"width": 32, "height": 32},
  "layers": [{"id": "game", "factor": {"x": 1, "y": 1}, "background": "sky"}],
  "camera": {"follows": "Player"},
  "actors": [
    {
      "type": "actors/button",
      "id": "Switch",
      "properties": {},
      "blocks": {"blocks": {"blocks": []}},
    },
    {"type": "actors/door", "id": "Door", "properties": {}},
  ],
  "blocks": {"blocks": {"blocks": []}},
}
```

Each `blocks` is a whole workspace serialization, the shape an actor file
holds, so the editor loads and saves it with the same calls. A placement
with no `blocks` has no script, which is most of them. For the
main scene the same `actors`, `layers` and `camera` live under a `scene` key
beside the world file's `blocks` — not on the `define world` root as a
field, which an earlier draft said and specs/MAIN_SCENE_PLAN.md explains —
and the world's workspace is the file's workspace. One shape, two homes.

### What it compiles to

A scene module exports its data and a script function:

```js
export const scene = {size, tile, layers, camera, actors};
export const events = {quit: {id: 'quit', ownerId: 'scenes/pauseMenu'}};
export function script(world, placed, self) {
  placed.Resume.on(ClickedEvent, (world, actor) => {
    world.resume();
    self.unload();
  });
  placed.Quit.on(ClickedEvent, () => self.emit(events.quit));
}
```

Each placement's workspace compiles to registrations on that placement's
entry in `placed`, the table `loadScene` already builds for actor-typed
references. `loadScene` calls `script` once per load with a handle for
`this scene`, and points the space's camera at `camera.follows` before the
first frame. Two loads are two closures. Unloading removes what that load
placed, and the handlers go with the actors. A world hat `when ⟨pause menu⟩
quit` registers on the scene's events as it registers on an actor kind's.

### The palettes

An INSTANCE'S workspace offers what an actor file offers, less the
definition rows, and with three additions:

- the kind's events as hats, with `this actor` as their subject and no world
  events, which belong to the world's workspace;
- `this actor`'s properties to get and set, and the world's properties to get
  and set, since a switch may well add to the score;
- `the ⟨placement⟩` as an actor value, its dropdown read from this file, and
  `this scene` with `unload this scene` and `emit ⟨event⟩ for this scene`.

The SCENE'S own workspace, opened with nothing selected, holds `define event`
and hats on `this scene`: `loads` and `unloads`. Most scenes never open it.

The WORLD'S workspace is today's world file less what moved into the
properties window and the scene: world events, kind hats, `define property`,
`use rule` where a project still says it, and `start scene … into ⟨viewport⟩`.

A fourth file kind, `scene`, beside `actor`, `world` and `rule`
(`blockly/fileKind`), and within it the instance workspaces, which are
generated with the placement's type as the kind `this actor` is about.

### The editor's modes

The scene editor is one editor with three views of one file, and a switch in
its toolbar that says which:

1. **Scene**, the default: the canvas, the palette of kinds, the properties
   window. Selecting nothing shows the WORLD'S properties for the main scene —
   its name, its own properties, its camera, its layers and their backgrounds
   — and the scene's for any other. `set target score to 30` is a field here.
2. **World**, on the main scene: the world's workspace. One click from the scene
   and one click back. A level or a dialog has a **Scene** workspace in this
   position instead, for `define event` and the `this scene` hats.
3. **Actor**, entered from a placement: selecting one shows a **Script**
   button in its properties window beside the values, and the button switches
   the editor to that instance's workspace, titled with the placement's name
   and kind. Escape, the switch, or clicking the canvas thumbnail returns to
   the scene with the placement still selected.

**An icon on the placement.** A placement whose workspace holds any block
wears a small glyph at its corner on the canvas, so a scene can be read for
where its behavior is without opening anything. A toolbar option hides or
shows the icons, for a screenshot or a crowded level.

**A store per placement, on purpose.** An earlier draft of this section kept
one workspace per scene and made "this placement's script" a filter over it,
to keep a level readable top to bottom. It is reversed here because the
instance workspace reads as an actor file for one thing, which every learner
who has opened an actor already knows, and because the subject then never
has to be chosen. What the scene-wide read loses, the icons carry; a listing
of every scripted placement in the scene, one row each, is the later addition
if the icons are not enough.

**Wires on the canvas**, later: a hat with a one-block body that names
another placement, drawn as a line from the one to the other. Sugar over the
instance workspace, not a second store.

### What the editor needed built, and what it got

The instance workspace is a component of its own
(`sceneEditor/PlacementScriptEditor`), not the file editor over a different
file: `BlocklyFileEditor` is keyed to a FILE — its palette, its rename
machinery, its body surfaces, the singletons it installs — and a placement
is a subtree of a document that is no workspace. What is shared is what can
be: the block definitions, the palette builder, the theme, the localization
and the stand-ins. It takes one placement's `blocks` and writes back through
the scene's own `onChange`; the scene's workspace is the same component with
kind `scene`. The Script button is a row in the inspector's head, the Scene
script button sits on the stage toolbar beside Reset view, the mark is a
disc at the placement's top-right corner drawn in screen pixels, and the
Icons toggle beside it hides the marks. The world's properties on empty
selection, the Events section, and the World mode are step 2's.

### Two edges

- **Several placements in one subject** is not a question here, since a
  subject is always the one instance. `any ⟨Button⟩ in this scene` is the
  world's workspace's, and covers "every switch in the level".
- **A deleted placement takes its workspace with it**, which is what a
  workspace belonging to the placement means. Duplicating a placement
  duplicates its blocks. Renaming one rewrites the `the ⟨…⟩` values in every
  workspace of the scene that names it (`renamePlacementReferences`). The
  confirmation before deleting a placement whose workspace is not empty is
  not built; the scene editor has no confirming dialog yet, and a browser
  prompt is not the lab's.

## Levels: the Viewport

This is the part that has no precedent in the lab. Three answers were
weighed; the third grew into something better than the one first written
here, and this section records where it ended.

**Clear and load, as today.** `clear world; load scene ⟨level2⟩`. It works
because Breakout has nothing on screen it wants to keep. A game with a score
readout, a lives display and a pause key loses all three and rebuilds them
from the main scene, if it can. It also has no place to stand between levels:
the main scene is what was cleared.

**A world per level.** A title screen "is a scene you load into a world of its
own" (INTERFACE.md, "User Interfaces"), and a world per level extends that.
It duplicates the laws per level, restarts everything on a switch, and there
is no `go to world` block; there is one entry world. Wrong grain.

**A slot in the main scene**, first written as an empty parent whose children
were the loaded scene's actors. A parent is a frame, so a level's positions
became locals in the slot's frame and the spec had to insist the frame be the
identity. That caveat was the sign the primitive was wrong. What was wanted
was not a parent but a WINDOW.

### What a Viewport is

A **Viewport** is a stock actor placed on the main scene. It is a rectangle on
the screen, and it holds a scene. What it holds lives in a coordinate space of
its own: a level's positions are level positions wherever the Viewport sits,
and the only thing between the level and the screen is the Viewport's camera,
applied when the level is drawn and when a pointer lands on it. A Viewport is
not a frame in PARENTING.md's sense; nothing inside it is its child.

Its inspector has one property that matters: the scene it holds, offered as the
project's scenes, `New`, or `Import…` from the shelf. It draws that scene's
placements inside itself, dimmed and unselectable, so the main scene reads as
the game rather than as a readout floating over an empty box; a double-click
opens the scene in its own tab. It has a camera, with the pose properties
VIEWPORT.md gives a camera, and a default that shows the scene's top-left at
1:1, which is what the implicit camera does today.

`start scene ⟨level2⟩ into ⟨the Game⟩` replaces what a Viewport holds; `unload
⟨the Game⟩` empties it. The same Viewport shows `title.scene`, then `level1`,
then `level2`, and what is outside it stays. `clear world` goes.

### What it makes structural

The main scene is SCREEN SPACE and is the interface; anything that scrolls is
inside a Viewport. VIEWPORT.md reached the same division with a `fit` flag on
a layer, so a score would not scroll with the camera. Here the division is a
box on the canvas rather than a property on a layer, and the box is what a
learner points at when asked where the game is.

This departs from VIEWPORT.md in one place, on purpose. There, a viewport
SELECTS from the world's layers and contents belong to the world, so that
"which viewport did I put the player in" can never be asked. Here a Viewport
CONTAINS its scene, and that question is exactly the one a box on the canvas
answers. What the selection model was for comes back as one property: a
Viewport either holds a scene or **mirrors** another Viewport's contents with
its own camera. A minimap is a second Viewport mirroring the first, zoomed
out. Split screen is two Viewports, the second mirroring the first and
following the other player. A Viewport may not mirror itself, and that is the
only rule. A scene held by a Viewport may hold Viewports of its own, which is
how a level carries a minimap of itself.

### The simple case

A project with no Viewport puts its characters on the main scene. The main scene
keeps its implicit camera, so a beginner's larger scene scrolls with zero new
concepts, exactly as today; a score on it scrolls too. The Viewport is taught
as how you get an interface that stays put, and `fit` can go quietly once it
has. A 10 by 10 scene fills the window and never meets the question.

### What it costs in the engine

In order of size:

- **Pairwise rules stay inside a space.** Collision and nearness pair every
  actor with every other today. A brick in the level and a label on the main
  scene must never touch, so the pairwise steps partition by the space an actor
  is in. Per-actor rules, gravity among them, do not care.
- **Pointer input scenes through a Viewport.** A click lands on the screen,
  finds the Viewport under it, and goes through that camera's inverse to
  become a point in the level. Keys stay global.
- **Scene bounds move to the space.** The held scene's size is what the Viewport's
  camera clamps to, not a world-wide value.
- **Loading gains a target and an undo.** `loadScene` places into a space and
  records what it placed, so unloading removes exactly that.
- **The driver is on our side.** Phaser has several cameras per scene, each
  with its own screen rectangle and an ignore list, which is one Phaser camera
  per Viewport actor. The constraint that comes with it: a Viewport draws
  axis-aligned. A rotated or scaled parent does not rotate or scale what is
  inside a Viewport, and render-to-texture is the later answer if anyone wants
  that.

BUILT, with one departure the build found and specs/VIEWPORT_PLAN.md
explains. The driver is one Phaser camera per Viewport as said, after a
detour through a masked container that this Phaser's WebGL renderer
ignores. The rules were not partitioned one by one: the world keeps an ACTOR
IN HAND — the
subject whose handler is running, the actor a step or a loop is at, the
candidate a predicate is asked about — and answers the scene's size, the
mouse's place, what is near a point and where a spawn lands for that actor's
space. Every stock rule kept its source.

### Camera-follow is the level's property

The main scene's properties window cannot say "follows the Player", because
the Player is in the level's file and the main scene has no name for it. The
level's own can: `camera follows ⟨Player⟩` is a field in the level's
properties window, with nothing selected, and `loadScene` points the space's
camera at that placement before the first frame. A script that wants to
change it at run time has `camera of this scene` in the pose blocks. This is
the reason the `set actor to follow ⟨camera⟩` block stops living in the
world file.

### Layers, backgrounds and foregrounds belong to the scene

A layer is a depth slice of one space with a parallax factor and its own
background and foreground (VIEWPORT.md, "Layers"). Under this proposal a
space is a scene's, so its layers are the scene's too, and they are edited in the
scene editor rather than declared with `define layer` blocks in the world: a
layer strip in the editor, a background and foreground per layer set from the
inspector, and a placement's layer chosen where the placement is. A scene
loaded into a Viewport brings its layers with it; the main scene has its own.

It is not clear layers earn much beyond depth and a scrolling backdrop, and
the editor is where that will be found out: a learner who never opens the
layer strip should have one layer, a background and a foreground, and nothing
to name. The `define layer` block and the layer effect blocks stay for what a
script needs to change at run time, and the scene editor becomes the place a
layer is made.

BUILT (specs/LAYERS_PLAN.md), with one line drawn that this section did not
draw. A scene's layers take effect in two places and not in a third. The MAIN
scene's are declared into the world by the world's module, since the world's
layer list is fixed when it is built and the generator can read the main
scene. A scene loaded into a VIEWPORT brings them as the space's own. A scene
loaded into the root by `start scene` while the game runs cannot add any; its
placements' layers resolve against the world's, and one that names none is
on the layer the block says.

### Backgrounds, foregrounds and parallax under this model

(FOREGROUNDS RETIRED, Oct 2026: a layer has one image slot, its background. A foreground was the background of a layer one further forward by another name, so something in front of the actors is a layer above them, made in the scene editor; specs/LAYERS_PLAN.md, "Foregrounds retired".)

VIEWPORT.md's layer model is kept whole: a layer has a background slot drawn
behind its actors and a foreground slot drawn in front, each with repeat or
stretch and an offset, and the layer has a per-axis parallax factor. What
moves is whose the layers are and which camera the factor is a factor of.

**The scene editor makes them.** Every scene, the main one included, has a layer
strip. Selecting a layer shows its two slots and its factor in the inspector;
a placement's layer is chosen where the placement is. A level's mountains at
0.2, hills at 0.5, game at 1.0 and fog at 1.2 are four rows in the level's
file and nothing in the world. Images stay in the `backgrounds/` pool, and a
slot names one.

**The camera is the Viewport's.** The composition stands unchanged:

```
image position = (camera position - camera rest) (*) layer factor + slot offset
```

with the camera the one viewing that space and the rest the middle of the
scene's rectangle. Three things follow. At rest every layer draws where it was
authored, so a scene that never moves its camera looks as it does in the
editor. A Viewport that mirrors another applies its own camera to the same
layers, so a minimap shows the level's parallax at its own zoom with no extra
state. And the main scene's camera cannot move a level's layers, because they
are not in its space.

**Compositing across spaces is depth.** A Viewport is an actor on some layer
of the main scene and draws its whole space at that depth, each of its layers
in order — background, actors, foreground — clipped to its rectangle. The
main scene's background is behind it and its foreground in front of it. A level
whose bottom layer has no background is transparent there, so the main scene's
backdrop shows through and a game sits inside a themed frame without a copy
of the art. Fog over the level is the level's top foreground; a vignette over
the whole screen, HUD included, is the main scene's.

**Drift stays a runtime value**, a handler writing a slot's offset each tick,
which the snapshot patches rather than restarts. The blocks that do it are
scene-scoped: `set background offset of ⟨layer⟩` in a scene's script means that
scene's layer, and in the world's script the main scene's. `set background to
⟨sky⟩` keeps meaning the default layer's background of the scene the script
belongs to.

**Stretch covers the scroll.** An image stretched to the scene's rectangle is
larger than the view by the margin the camera can travel, and a layer at any
factor below one moves less than the camera does, so the visible window never
leaves the image. Repeat is for art smaller than the scene, and repeat with
offset is the pair to teach for drift.

**`fit` retires, and not first.** It exists so a score on a scrolling world
stays put. Once the scrolling world is inside a Viewport, the score is on the
main scene, which does not scroll, and the flag has nothing left to do. It
stays while the main scene keeps its implicit camera for the simple case and
goes when the Viewport is what lessons teach for an interface.

**The editor must show parallax, or nobody will author it.** The canvas
draws the rest pose. A look-through mode, in which dragging pans the camera
rather than the canvas and each layer moves at its factor, is the one
addition the editor needs; without it a factor is a number in a field whose
effect is visible only in the running game.

**The driver has the primitives.** Phaser's per-object scroll factor is a
per-axis parallax multiplier, a tile sprite is a repeating background, and
one camera per Viewport with an ignore list keeps spaces apart. Each layer's
slots become two game objects at the layer's depth with the layer's scroll
factor.

Two things deliberately not done. No background effects per Viewport: the
layer's slot takes effects and a Viewport inherits them by drawing the layer.
No per-placement parallax: a thing that scrolls at a rate other than its
layer's is a thing on another layer.

## Where the world's properties are set

The properties window with nothing selected shows the world's own
properties on the main scene — the ones `define property` declares in the
world's workspace, with their starting values as fields — beside its name,
its camera, and its layers with their backgrounds and foregrounds. That is
where `set target score to 30` goes, and it is a field rather than a block;
the `set` block remains for a value that changes at run time. (BUILT, with
one word corrected: a rule's property has no declaration in the world's
file to carry a default, so the field is the FRONT of a `set` row rather
than a replacement for one — it writes the row, and writing the rule's own
value back takes the row away. specs/WORLD_RULE_FIELDS_PLAN.md.) Every other
scene's window shows the same on empty selection, minus the laws: a level has
a camera, layers and a background of its own.

THE WORLD BLOCK'S JOBS, moving out of the code view one at a time. The aim
is that a world is made in this window and `define world` need not be
opened for anything it holds. Built so far: the name; a rule's property as
a field; the background image (the back layer's) and the background color
(the `set background color` row), specs/LAYERS_PLAN.md; and the rules in
play — a button counting them as the block does, opening the same panel,
which is the lab's now rather than the code editor's so that it can be
opened while no code is (`library/LibraryImports`, `blockly/rulesConfig`).
And the theme: a world's main scene has no theme apart from the world's, so
the Theme field here is the world's `use theme` row, and choosing one takes
away any theme the main scene held of its own — it overrode the world's
silently, which made two answers to one question.

BUILT for the name and the properties (`sceneEditor/WorldInspector`): a
number, string or boolean is a field, a point is two, and a vector or an
angle is the block's own dial with the block field's editor behind it —
the arrow grid, the ring of common angles (`DialInput`); an
edit rewrites the row's DEFAULT in the file without opening the blocks
(`worldProperties`). Colours and lists are shown and not edited. A RULE's
world-scoped properties are
listed under the world's own, grouped under the rule's name as a
placement's traits are, and written as a `set` row
(specs/WORLD_RULE_FIELDS_PLAN.md). The camera and
the layers arrive with steps 3 and 4.

## Against the current shape

What the current shape does better:

- **One kind of editor at the front.** A learner meets Blockly and only
  Blockly until they choose to open a scene. Scene-first puts a canvas, a palette,
  an inspector and a mode switch on the first screen. The mitigation is that
  three of those four are already the scene editor, which has been built and
  tested (NEXT.md §5), and a lesson about one thing can hide the rest.
- **Everything the world does is readable top to bottom** as one block stack.
  Scene-first splits it: the arrangement is a picture, the values are in an
  inspector, the behavior is in a workspace per placement. Reading a world
  means looking at several places. The icons on the canvas and the one-click
  mode switch are what make that bearable.
- **The curriculum is built on it.** Every level pins `main.world`, every tile
  in the catalogue unlocks blocks, and the progression assumes the workspace is
  where a learner's hands are (PROGRESSION.md). Unlocking editor affordances
  (the inspector, the palette, the modes) is a new kind of tile. (Built
  as a new kind of UNLOCK, `affordance`, that ordinary tiles grant:
  specs/CURRICULUM_PLAN.md.)
- **Testing.** A block stack is a JSON document a test can compile and run.
  The scene editor is a canvas jsdom cannot paint, and its arithmetic lives in
  pure modules for that reason. Moving the front door onto the canvas moves
  more of the first-run experience out of reach of vitest.

What scene-first does better:

- **The first act is placing something and seeing it.** Not reading a block
  that loads a file that holds the thing. Every beginner tool that has lasted
  starts from the picture.
- **Values are set where the thing is.** `set target score to 30` is a field
  on the world. A coin's value is a field on the coin. The `set` block still
  exists for the case where a value changes at run time, which is what a
  block is for.
- **Behavior attaches to things you can see.** This switch, this door, this
  button. No kind per unique thing, no global names, no actor that presumes
  its surroundings. It also gives the "Simple World" of INTERFACE.md a home
  without a second mode: a project that never opens an actor file is the
  simple view.
- **Dialogs, levels and the main scene are one concept.** A scene is an
  arrangement plus a script; the world is the scene that also has laws. The
  pause menu becomes one `.scene` with a Panel, two Buttons and four hats, and
  nothing on the actor shelf.
- **Hot reload gets better, not worse.** The preview already repaints as a scene
  is edited (tier 3, UI_ACTORS.md). A main scene edited in place is the same
  path; a world edited as blocks restarts the game.

## What this changes in the files

- `.world`: gains a `scene` beside its `blocks`, the shape a `.scene` holds,
  which the file editor carries through every save (`documentExtras`).
  BUILT. `create actor in scene` is deleted, with no migration: nothing has
  shipped, so no file holds one (specs/RETIREMENTS_PLAN.md).
- `.scene`: each placement may carry a `blocks` workspace, and the scene one of
  its own, serialized as an actor file's is; a scene gains a `camera`. It
  compiles to a module exporting the arrangement and a script function.
  Scene-owned events appear in world hat dropdowns as actor events do.
- The named-actor block becomes the scene script's `the ⟨Resume⟩`, scoped to its
  file. `World.named`, `World.actorsNamed`, `ActorBuilder.named` and the
  placement-name registry go.
- `Viewport` joins the stock actors, with the scene it holds as its property.
  BUILT. `scene ⟨…⟩`, `start scene ⟨…⟩ into ⟨viewport⟩` and `unload ⟨viewport⟩`
  join the world's blocks; `start scene` alone keeps meaning the main scene's own
  space, which is what a dialog wants. A scene's `camera.follows` is read when
  it is loaded into a Viewport, and set in the scene's inspector with nothing
  selected. `clear world` is deleted. Mirroring is not yet; the world's
  follow blocks stay, being a stock rule's and how the WORLD's camera is
  steered (specs/RETIREMENTS_PLAN.md).
- `.scene` gains layers, each with a background and a foreground, edited in the
  scene editor. BUILT. `define layer` in a world stops being how a layer is
  made, and stays for what a script changes while the game runs.
- VIEWPORT.md's selection model for viewports is superseded by containment
  with mirroring; its layer and camera sections stand.
- The Pause Menu actor goes. The stock pause menu is a scene with a script.

## Order of work

1. **Scene scripts.** BUILT (specs/SCENE_SCRIPTS_PLAN.md). The instance
   workspace, the Script button, the icons and their toggle, and the scene's
   own workspace, on `.scene` files. It stands on its own, replaced the
   named-actor commit, and is what the pause menu needed.
2. **The main scene.** BUILT (specs/MAIN_SCENE_PLAN.md), less the migration
   of `create actor in scene`: the scene beside the world's blocks, the world
   editor opening on it with the World view one switch away, the world's
   name and properties on empty selection.
3. **The Viewport.** BUILT (specs/VIEWPORT_PLAN.md), less mirroring: the
   stock kind, the three blocks, spaces in the engine, a camera per
   Viewport in the driver, and the dimmed preview of a held scene in the
   editor.
4. **Layers in the editor.** BUILT (specs/LAYERS_PLAN.md), less the
   look-through mode: the layer strip, backgrounds and foregrounds per layer
   in the inspector, a placement's layer set where it is placed, the canvas
   drawing them in order, and both runtimes — the world's layers from the
   main scene, a space's from the scene a Viewport holds.
5. **Retirements.** BUILT (specs/RETIREMENTS_PLAN.md), less the `fit`
   layer flag, which stays until lessons teach the Viewport for an
   interface: the Pause Menu actor and the global name registry went in
   step 1; `create actor in scene` and `clear world` are deleted, the engine's
   `clearActors` with them; Breakout's level and the two-rooms lesson's
   rooms are held by Viewports; the starter project's level is its main
   scene.
6. **Curriculum.** BUILT (specs/CURRICULUM_PLAN.md): a lesson says which
   view its world opens on, and every lesson but the three about the scene
   opens on its workspace; a gated lab's shelf reaches the scene editor — a
   scene's layers (`place/layers`, retold in the editor) and scripts on a scene
   (`place/script`, a new tile). Neither view of a world is ever withheld.
   Moving the first lessons onto the canvas is specs/CANVAS_FIRST.md,
   PROPOSED.

Step 1 is worth doing even if the rest is refused. Steps 2 and 3 are the
proposal; 4 is where the layer question gets its answer.

## Open

- **A scene loaded twice.** Two scripts, each about its own placements. A world
  hat about the scene's events hears both. That is what two menus should do; it
  is also what two levels in two Viewports would do, which nobody has asked
  for.
- **How much a layer is worth.** Depth and a scrolling backdrop are certain;
  whether anything else survives the editor is not. Settled by building step
  4 and watching what gets used.
- **Kinds that exist only in a scene.** A switch that appears in one level with
  one behavior is a Button placement with a script today. When the same switch
  appears in six levels, it wants to be a kind, and the move from placement
  with a script to kind with the same script is the "transform" INTERFACE.md's
  Simple World describes. Not designed here.
- **Where `use rule` goes.** Today a project holds a rule by having the file
  (constants.ts, `MAIN_WORLD`). The World mode can show the rule rows if a
  lesson wants them said; the world inspector can list them; either is fine and
  neither is decided.
- **The title screen.** Settled in the small: the Viewport holds `title.scene`
  first and `level1` after, so there is one entry world and the title's laws
  are the game's. Whether a game ever wants a title with different laws is
  left to the first one that does.
