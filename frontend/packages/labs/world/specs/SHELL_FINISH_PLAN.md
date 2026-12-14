# Plan: finishing the shell (SIMPLE_INTERFACE.md, phase six)

STATUS: BUILT. The working record, as the other plans are.

The sixth phase of the simple interface. SIMPLE_INTERFACE.md opens with
the aim of hiding the file tabs and folder buttons, so the Screen or Scene
editor fills the workspace. Phase two (SHELL_PLAN.md) built the shell
around the editors and left four things for later: pictures of Screens and
Scenes, taking the folder buttons away, and (by omission) the spec's layer
and camera sections. This phase does those four, in an order that makes
the last one safe.

## What exists

- **The file tabs and the file tree are already gone.** `WorldLayout`
  passes `hideFileBrowser`, and the breadcrumb stands where the tabs were
  (`tabStrip`). The folder buttons are the last way to browse files
  (`tabBarStart={<FileMenus menus={browsable} />}`), shown unless a level
  sets `showFileBrowser: false`.
- **FileMenus is also the host of every file seam.** With the buttons off
  it stays mounted and draws nothing, and the seams it answers still work:
  `fileActs` (make, rename and delete for screens and scenes), actor create
  and delete, the import shelves. So the buttons can go without the acts
  going, as long as each act has another door.
- **What only the folder buttons reach** (an audit of `FileMenus`, October
  2026):
  1. Opening four editors: the image editor (sprites and backgrounds), the
     animation editor, the effect editor and the theme editor. No block,
     field or panel opens them.
  2. Making from nothing: a sprite, a background, an animation, an effect,
     a theme, a rule.
  3. Uploading anything: sprites, backgrounds, sounds.
  4. An AI-drawn background (a sprite can also be drawn in the wizard).
  5. Rename, clone and delete for rules, sprites, backgrounds, animations,
     sounds, effects and themes. Screens, scenes and actors have other doors
     (the switcher, the palette, the Actor Editor); clone has none for scenes.
  6. Opening a rule that no block on screen names.
  7. A list of everything of one kind: all rules, sounds, effects, themes.
- **The switcher lists names.** Nothing draws a Screen or a Scene as a
  picture (`PlaceSwitcher`).
- **Layers** are a strip toggled from the stage's toolbar (`LayerPanel`),
  with the selected layer's properties in the base inspector. Every layer
  is drawn while one is edited, and a Screen offers the toggle though the
  spec says Screens have no layers.
- **Cameras** are a strip on the stage (`CameraPanel`). The world's are
  edited there (`CameraInspector`, `worldCameraCode`); a Viewport's are
  read-only, declared in its placement's code. Since phase one the game's
  camera is a Viewport's, so the editable list is the one that matters
  least.

## Decisions

- **Each kind gets a door where it is used**, as the spec's opening asks
  ("where those objects generally live naturally"): a picture from the
  actor or field that shows it, an effect from the Effects tab, a theme
  from the Theme field, a background from the Background field, a rule from
  the code workspace. No new general file browser.
- **One seam for the acts.** `fileActs` grows to make, rename, clone,
  delete and upload for every kind, answered by FileMenus as now, so each
  door is a button that asks rather than a second implementation.
- **An opened asset is a step on the trail.** Opening an actor's picture
  from the Actor Editor puts "Player › its picture" on the breadcrumb, and
  the crumb before it is the way back, as with a placement's code.
- **A picture of a Screen or Scene is a project file**, written when the scene
  editor leaves a place it changed, and hidden from every list as a sheet
  is. The spec asks for it to be saved "for recall later and use in
  imports across projects", which a cache in the browser would not be.
- **The folder buttons are removed, not hidden.** Nothing has shipped
  (no migrations), and a flag that brings them back is a second shell to
  keep working. `showFileBrowser` goes with them, and the lessons that set
  it say nothing instead. FileMenus stays, as the headless host it already
  is when the buttons are off.

## What is being built

One commit each, or a few where a step names several kinds.

### 1. Pictures of Screens and Scenes

The switcher shows each Screen and Scene as a picture above its name. The
picture is drawn from the place's document, fitted, small, by the same
drawing the stage does, when the editor leaves a place whose document
changed, and written beside it as a hidden PNG. A place with no picture
yet shows its name on a plain tile.

BUILT. The stage's painting is one function (`SceneStage.paint`), which the
stage calls DECORATED — the grid, the border, the selection, the marks,
the ghosts — and the picture calls plain: the place as the game shows it,
a Viewport's contents undimmed. It is painted 240 pixels on its longer
side a second and a half after the place last changed, so a burst of
edits is one picture and the actors' own pictures, which arrive after the
first paint, are in it; and written only when it differs.

Where it is kept departs from the decision above in one respect: not a
PNG, which in this project is an upload behind a URL, but a hidden text
file of the image as a data URL, `main.picture` beside `main.scene`
(`sceneEditor/placePicture`). It follows its place through a rename and a
delete as a `.sheet` follows its image; that reconciling is now one
helper for both (`files/companions`). It is no part of the program
(`projectFiles` leaves it out), so writing one does not recompile the
game. In the browser, Breakout's Screen and both its Scenes showed as
pictures after each was opened once, and the preview did not restart.

### 2. Layers as the spec has them

- No Layers toggle on a Screen.
- While a layer is selected on a Scene, the layers in front of it are not
  drawn; those behind it are. "Show all" in the strip draws every one.

BUILT, then changed: hiding the layers in front, and the strip's "Show
all layers" box, are gone. With more than one layer, only the selected
layer's placements can be clicked, selected with the arrow keys, or taken
away by the brush; the layers in front of it are drawn at 35% opacity, and
each layer behind it darker, by 0.75 a step down to 0.45
(`sceneModel.layerShade`). The selected layer is the strip's, whether the
strip is open or not. A button on the toolbar steps through three views
of the other layers: dimmed, as above, which is the default; hidden; and
shown plainly, where every layer can be clicked. A
place's picture always draws every layer plainly. A Screen has no Layers
button. In the browser, on Depths: with Main selected, Back's platforms
and coins are darker; with Back selected, Main's ground is faded and a
click on it selects nothing; hidden, Back's coins and platforms are gone;
shown, the click on Main's ground selects it.

### 3. Cameras on the Viewport

A selected Viewport's inspector has its cameras: the Main Camera always,
and Add New Camera. A camera opens in the camera inspector, with its
traits, what it follows, and its enhancements, as the world's do now; what
is set is written into the Viewport placement's code by the same writer
the world's cameras use. The stage's camera strip goes; the world's own
cameras, on a project still shaped as a world, keep the inspector they
have.

BUILT. Most of this was there already, and "What exists" above misread
it: a Viewport's cameras were edited, not read-only — kept as data on its
placement (`placement.cameras`) since SPACE_CAMERAS_PLAN.md step 9b, with
the same `CameraInspector` the world's use. What was wrong was where: a
strip behind a toolbar button, apart from the Viewport it belonged to.
The list is now a section of the inspector of what has the cameras
(`CameraList`): a selected Viewport's, above its traits, and the world's,
at the foot of the world's inspector. The main camera is always its first
row, marked when it is the one looked through at the start; Add a camera
makes one and opens it. A row opens that camera's inspector in place of
the owner's, and its Close comes back; Remove this camera is in the
camera's inspector, since the list no longer has a selected row. A
placement that is not a Viewport shows the section only when its code
declares a camera. The toolbar's Cameras button and the strip are gone,
and a lesson can no longer point at a cameras panel (`callouts/places`).
In the browser: the starter's Viewport listed its main camera; Add a
camera opened Camera 2, Close showed it in the list, and Remove took it
away. Tapper, still a world, lists the world's in its inspector.

### 4. Doors for every kind

`fileActs` widened first (make, rename, clone, delete, upload, for any
folder). Then, by kind:

- **Pictures and animations**, from the Actor Editor: beside the look,
  "Edit" opens the picture or animation in its editor, as a trail step;
  the look's picker gains New, Upload, Build from words, Rename and Delete.
- **Backgrounds**, from the Background field: Edit, and the same picker
  acts.
- **Effects**, from the Actor Editor's Effects tab: Edit opens the effect
  editor; New makes one; Rename and Delete on its row.
- **Themes**, from the Theme field: Edit and New.
- **Rules**, from the code workspace: Rules in Play (`RulesInPlayDialog`,
  which already lists every rule and deletes) gains Open, Rename, Clone
  and New, and is reached from the toolbox beside Add Rules.
- **Sounds**, from the sound shelf: Upload, and the project's own sounds
  with Rename and Delete.
- **Scenes**: Clone in the switcher's actions.

BUILT, door by door; each line below is a commit.

- **The seam.** `fileActs` takes `make` in any folder that makes something
  (of a given extension where a folder makes more than one), `upload` into
  any that takes uploads, and `open`, `rename`, `clone` and `delete` of any
  file. `make` answers the new file's id, so the door that asked can take
  it. `upload` answers at once, since the browser's picker says nothing
  when it is cancelled. `open` is the one act a read-only project keeps.
- **Pictures and animations.** Under the Actor Editor's "Looks like",
  Edit picture (or Edit animation) opens the file it looks like, a step
  on the trail ("Player › Game"), and a Pictures menu has New picture,
  New animation, Upload a picture, Build a picture from words, and Rename and
  Delete of the one it looks like. A picture or animation made or drawn
  there is what the actor then looks like. Two acts were added for it:
  `make` may leave the new file closed (`open: false`), and `draw` asks
  for a picture in words (`DrawPictureDialog`, the panel the Actor
  Creator uses) and answers the kept file's id. The actor takes its new
  look in the render whose project has the file (`useAfterImport`), and
  only once that is saved is the picture opened; `open` reads the project
  as it is now, so it cannot write over the save. In the browser: Edit
  animation opened the Player's, and New picture made Crab, opened it in
  the image editor as "Player › Crab", and the Player looked like it.
- **Backgrounds.** The Background field — in a layer's inspector, the
  scene's, and the world's — has Edit background, which opens the chosen
  one, and a Backgrounds menu: New background, Upload a background, Build
  a background from words, and Rename and Delete of the chosen one. A new or
  drawn one is the one shown. For it the acts take a file by its path as
  well as its id (the field holds file names, not a project), and `make`
  and `draw` can answer the new file's name; `open` now opens on the file
  menus' next render, so a door may save and open in one breath, and the
  Actor Editor no longer waits for its save itself. In the browser: New
  background on the starter's Main scene made Dark Cave, opened it as
  "Main › Dark Cave", and the scene's background was `darkCave.png`.
- **Effects.** Each effect on the Actor Editor's Effects tab is headed by
  its square (its first frame, running while the row is pointed at or
  focused) and name, then Open, which opens it in the effect editor, and
  Remove, which takes it off this actor. Renaming, cloning and deleting
  the effect itself are in the effect editor's heading. Add Effect gains
  New effect, which makes one, adds it to the actor and opens it. In the
  browser: New effect on the starter's Player made Glow, opened it as
  "Player › Glow", and the Player had it.
- **Themes.** The Theme field, the scene's and the world's, has Edit theme
  for the chosen one and New theme (since in a Themes menu, below), which
  makes one, gives it to the scene and opens it in the theme editor. A placement's own Theme dropdown is
  left as it was. In the browser: New theme on the starter's Main scene made
  Dusk, opened it, and the scene's theme was `styles/dusk`.
- **Scenes.** The place's actions beside its name, a Scene's or a Screen's,
  gain Clone, which asks a name and opens the copy. In the browser: Clone
  on the starter's Main scene, named Level Two, opened the copy.
- **Rules.** Rules in Play has Open on each rule, and a More menu with
  Rename and Clone, beside Remove; Write a new rule makes one and opens
  it. A project handed out to read still opens its rules. The panel is
  reached from the toolbox too, a Rules in Play button under Add Rules,
  which opens it to change unless the workspace is read only. Rename comes
  back to the panel; Open, Clone and New end on the rule's file. In the
  browser, from the Player's code: the panel listed Moves with Arrow Keys,
  Rename asked for its name and Cancel came back, and Open opened it.
- **Sounds.** The sound shelf lists the project's own sounds first, "In
  your project", each to hear, to use as it is, to rename and to delete,
  and has Upload a sound. In the browser: after Coin was imported, the
  shelf listed `coin.mp3` under the project's, and Rename asked its name.
- **What the audit still found.** Read against the audit's list, the
  doors above left Clone without a door for pictures, animations,
  backgrounds and effects, and Rename, Clone and Delete for themes. The
  look's Pictures menu, the Backgrounds menu and an effect's row menu
  gain Clone; the Theme field's New theme became a Themes menu with New,
  and Rename, Clone and Delete of the chosen theme.

### 5. The folder buttons go

FileMenus draws no buttons; `showFileBrowser` and its lesson settings are
removed; folderMenus.ts's description of the menus is rewritten for what
remains (the seam host and its dialogs). A test walks the audit's list
and finds a door for every item.

BUILT. `FileMenus` takes no props and draws nothing: it is the host of the
file acts, the actor create and delete seams, the Actor Creator and the
drawing dialog, still mounted where the buttons were because it needs what
the workspace provides. The folder menu, the row menu and the three grids
only the buttons opened (`ActorPickerDialog`, `AnimationPickerDialog`,
`BackgroundPickerDialog`) are deleted, and with them the sprite picker's
`chooseOnPress`, which was the Sprites button's way of opening a picture.
`folderMenus.ts` is now the list of kinds: what `make` makes in each folder,
whether `upload` may write there, and the icon, which the unlock list still
reads; the shelves and the enhance flag the menus needed are gone.

`showFileBrowser` is gone from the schema, `levelData`, the layout and the
lessons, as are `ONE_FILE` and the eight lessons' `showFileBrowser: true`.
The lessons that sent a learner to a file now say how to get there: Rules
in Play for a rule (`making/read`, `making/change`, `making/property`,
`making/rule`, `making/trait`, `making/block`), and for `look/sprite`, whose
Hero is still written in blocks and so has no look to press Edit on, a new
door: `set sprite` carries the open button `use trait` has, and opens the
picture it names in the image editor (`openSourceButton`; `.png` joined
`OPENABLE_EXTENSIONS`, and the project's pictures are among the openable
modules). The lesson tests that held the browser's absence became one that
holds every lesson naming a file to also name a way to it.

The audit test is `files/__tests__/doors.test.ts`: each item of the list
above with the source that now does it. Each door has its own behaviour
test besides; this one fails, by name, if a door is taken away. The file
menus' own tests moved to the acts and the Actor Creator's seam, and those
that were about the buttons and grids went with them. In the browser: the
starter, Tapper and Breakout open with no folder buttons.

### 6. Documents, the browser, and the ledger

BUILT. SIMPLE_INTERFACE.md lists this phase with the others, corrects its
decisions table (a Viewport's cameras are a section of its inspector, not
a tab, and says why), and gains a table of where each kind of file is
reached. LAYOUT.md and CANVAS_FIRST.md note that `showFileBrowser` is
gone. ACCESSIBILITY.md has this phase's gaps under "Finishing the shell".

In the browser every scenario opened with no page errors; the switcher
and the breadcrumb walked to a scene and back; and once a place had been
opened, the switcher showed it as a picture. The pass found one bug, in
the App's scenes, which never got a picture: the scene editor asked the
sandbox for a picture of the Note records, which it cannot make, and
counted each empty answer as a change, so it asked again every few
hundred milliseconds and the stage never sat still long enough to paint.
An answer that adds nothing now changes nothing (`SceneEditor.withAnswers`),
with a test that fails without it.

## What it left

- **A placement's own Theme dropdown** has no Edit or New; the scene's and
  the world's Theme field have both.
- **No single list of pictures or effects.** Each is reached through what
  uses it. A picture nothing uses yet is reached by making an actor look
  like it; the ledger has this.
- **Focus after a door opens a file** stays on the page, and nothing is
  said (ACCESSIBILITY.md).
- **Not driven in the browser:** Build from words, any upload (both need what
  the demo has not got: a drawing service, a file chosen by hand), and
  Clone for pictures, backgrounds and effects. Each is covered by tests of
  how it is wired.
- **The corner where two dividers meet**, from DOCKING_PLAN.md step 8,
  still moves one at a time.

## Not in this phase

- Importing a Screen or Scene from another project, which the pictures
  make possible.
- Animations kept on the actor rather than in the project, and the
  timeline, which are the next phase.
- Effects on a whole Screen or Scene, and the World/Scene properties toggle.
