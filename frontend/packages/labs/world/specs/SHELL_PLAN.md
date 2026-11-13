# Plan: the editor shell (SIMPLE_INTERFACE.md, phase two)

STATUS: BUILT. Every step is in, with two departures recorded under step 4. The working record, as the other plans are.

The second phase of the simple interface. Phase one (SCREEN_MAP_PLAN.md)
made Screens and Maps files and put the game in a Viewport. This phase
puts the editors that already exist inside the shell SIMPLE_INTERFACE.md
describes: one place at a time with a breadcrumb back, the Actor Palette
down the side, and a toolbar over the Screen or Map. Nothing about what a
file holds changes; that is the Actor Editor's phase.

## What exists

- **The file tabs are Codebridge's.** `Workspace` draws them
  (`codebridge/src/components/Workspace.tsx`). Which files are open and
  which is in front is kept in the project source itself (`openFiles`,
  `files[id].active`) and changed with `activateFile`. Everything that
  moves the learner to another file calls that: the folder menus, a block
  naming a module (`blockly/openModule`), the map editor's `openKind`, and
  Show me (`WorldLayout`'s revealer).
- **The folder menus sit before the tabs.** One icon button per folder
  (`files/FileMenus.tsx`, `files/folderMenus.ts`); the World button opens
  the Main Screen.
- **One editor per file kind** (`config.editorComponents`). A Screen is the
  map editor with the screen document (`ScreenEditor`).
- **A placed actor's code, or the map's own, replaces the map editor**
  while it is open: `MapEditor` keeps a `script` state and renders
  `PlacementScriptEditor`, whose header has a "← Map" button.
- **The actor strip runs along the top of the map editor**: the map's width
  and height, one picture per actor kind, and "New actor…", which opens the
  actor creation wizard (`actors/create/ActorCreator`). A click on a
  picture takes that kind as the brush; a click on the map places one.
- **The stage toolbar** (`MapStage`) has zoom, Reset view, Code marks,
  Layers, Cameras, and the map's or screen's code.
- **There is no undo** in any editor but Blockly's own.
- **Nothing draws a Screen or a Map** as a picture; the thumbnails are of
  actors only (`runtime/thumbnailManifest`).

## What is being built

One commit each.

### 1. One place, with a breadcrumb

The tab strip is gone. Above the editor is a breadcrumb naming the steps
from the Main Screen to what is open:

    Main › Level 1 › Hero

Each step but the last is a button back to it.

**The trail is kept by the layout, and follows the active file.** Nothing
that opens a file has to know about it: every way of opening one already
ends in `activateFile`. When the active file changes, the trail:

- is unchanged, if the last step is that file;
- is cut back to that file, if it is an earlier step;
- gains that file as a new step, otherwise;
- is cut back to the entry and then gains it, if it was opened, made or
  cloned from the switcher (step 4): a place chosen there sits beside the one in
  front, not inside it.

The entry file (the Main Screen, or a world) is always the first step. A
step whose file has been deleted is dropped. The trail is not saved: a
project opens with the entry, and the active file after it if that is
another.

**A placed actor's code is a step too**, within its map's file: Main ›
Level 1 › Hero, where Hero is the code of the placement called Hero, and
Main › Level 1 › Code for the map's own. `MapEditor` reads which script is
open from the trail rather than from state of its own, so going back a
step closes it. Rendered without the layout (as tests render it), the map
editor keeps its own state as now. The script header keeps its title and
loses "← Map", which the breadcrumb replaces.

**Each step is named as the rest of the lab names it**: a file by
`config.fileLabel`, as its tab was; a placement by its name.

Codebridge's `Workspace` takes what to draw in place of the tabs
(`tabStrip`); a lab passing nothing keeps its tabs. The folder buttons stay
where they were, before the breadcrumb, until the Actor Editor can reach
what only they reach now: effects, animations, sprites, styles and sounds.

The trail's rules are a pure module with tests; the breadcrumb is checked
in the browser.

BUILT. `layout/trail.ts` (`follow`, `withScript`, `scriptOf`), kept by
`WorldLayout` and handed down through `TrailContext`; `MapEditor` takes its
open script from `useScriptStep`. The breadcrumb's separator is the
character `›`, not an icon. In the browser: opening the level from the
Maps menu, then its code, then going back a step at a time, closes the
code and returns to the Main Screen.

### 2. The Actor Palette

The actor strip becomes a column down the left of the map editor:

- two tabs, **Game** and **Interface**;
- one picture per actor kind under the chosen tab;
- under the actor in hand, **Open** (its file, as the folder menu opens it)
  and **Delete** (out of the project, after saying where it is placed and
  which files name it);
- **Add New Actor** fixed at the bottom, opening the wizard.

A second click on the actor in hand puts it down, and so does Escape, on
its tile or on the stage. In hand, a click on a placement of the same kind
takes it away, so a brush nobody can put down is an eraser waiting. The
map's size moves to the toolbar (step 4).

While something is selected (a placement, its camera, a layer) its
inspector takes the palette's column, which has nothing to do then; over
the map it covered what it was about. The column keeps the palette's
width, so the map does not move. **Actors** at its top, Escape on the map,
or a click at nothing lets go and gives the palette back, and a lesson's
link to a palette tile does the same (`MapStage.inspectorSlot`).

The screen's or map's own properties, which the stage showed with nothing
selected, are the column's third tab beside Game and Interface: Screen on
a screen, Map on a map, holding the Main Screen's world properties where
it has them. They are no longer over the map, and there is nothing to
fold. A lesson's link to the game's properties chooses the tab
(`MapStage.propertiesSlot`, `ActorPalette.propertiesLabel`).

The tabs need to know what each actor is for. A stock actor says so
(`StockActor.for`: `game`, `interface` or `both`), and importing one writes
it into the actor file as a top-level key, beside the workspace. An actor
file that says nothing is a game actor, which is what the wizard makes from
nothing; a copy keeps its original's flag. An actor for both is under both
tabs. The flag's other uses (which wizard, what each import dialog offers)
are a later phase.

A Screen opens on the Interface tab, a Map on the Game tab.

BUILT. `mapEditor/ActorPalette`; the flag is `actors/actorPurpose` and
`StockActor.for`, written by `importedContents`. Delete is asked of the
file menus, which own the prompts (`actors/actorDelete`), and says where
the actor is placed and whose code names it (`files/actorUses`). It writes
with `replaceSources`, so the open map reads its file again rather than
keeping the placements it took away. Building it found that renaming an
actor missed `.screen` placements and the code kept inside maps; that is
fixed (`WORKSPACE_FILE`). The size fields stay over the stage until step 4. In the browser: the starter's Main Screen shows the Viewport under
Interface; its level shows the eight game actors; deleting the Ball takes
it off the palette, the stage and the running game.

### 3. Painting with the brush

With an actor in hand, a press on an empty cell places one and a drag
places one in each cell it crosses. A press on a placement of the same kind
removes it, and a drag that began that way removes along its path. Alt
still places off the grid, one at a time. With nothing in hand, a press
selects, as now.

The cell arithmetic is in a pure module (`stageGeometry`); the strokes are
checked in the browser.

BUILT. `MapStage`'s stroke (`strokeRef`, `brushAt`), with `strokePoints`
and a `hitTest` that asks after one kind only, so a coin under a ground
block is still a coin to erase. A click with no press before it is a
stroke of one cell. In the browser: a drag with Ground in hand painted a
row across the starter's level, a drag from inside the row took three
cells out, and the running game followed each stroke.

### 4. The toolbar

Over the stage, shared by the Screen and the Map:

- **the name**, drawn as a dropdown. It opens the switcher: a dialog with
  a section of Screens and a section of Maps, each listing its files by
  name with an Add button. Choosing or making one opens it as the step
  after the entry, as does Clone in the actions menu.
- **an actions menu** beside the name: Rename, and Delete after a
  confirmation. The Main Screen can be renamed but not deleted.
- **the size**: tiles for a Map, as now; pixels for a Screen.
- **Code**, which opens the Screen's or Map's own code (now on the stage
  toolbar).
- **Reset view.**

The stage keeps zoom, Code marks, Layers and Cameras.

The switcher lists names. Pictures of Screens and Maps need a renderer and
a place in the project to keep them, and are later work.

BUILT, with two departures. **Code and Reset view stay on the stage's own
toolbar**, beside the zoom and the layers: they act on the stage's camera
and the stage's script view, which the stage owns, and moving them up a
row would only have put a wire between the two. **A Screen's size is
still in tiles.** It is stored in tiles, as a map's is, and showing pixels
over a value kept in tiles would round whatever was typed; a Screen sized
in pixels, or by device, is a change to what the file holds.

`mapEditor/PlaceHeading` (the name and the actions menu) and
`mapEditor/PlaceSwitcher`. Make, Rename and Delete are asked of the file
menus through `files/fileActs`; a new screen is made from `SCREENS_MENU`,
which has no folder button. A screen now renames as one: its module path
is what other files name (`renameThing`'s `CODE`), and the Main Screen's
name is written into its own `name` key. The file label moved out of
`config` into `files/fileLabel`, which the map editor reads without
importing the lab's config. In the browser: the switcher opened the
starter's level, made a screen called Title, and renamed it Pause, with
the breadcrumb following each.

Later, the switcher stopped adding to the trail. Choosing Level 3 while
on Level 2 read as Main › Level 2 › Level 3, a path into Level 2, and a
learner making maps in a row grew a trail that never shortened. Its
choices now land after the entry (`TrailContextValue.openBeside`). A
made one lands after its name prompt, and a cancelled prompt leaves the
trail as it was. Clone does the same, and answers its copy's id as
`make` does (`files/fileActs`).

### 5. Undo and redo

Each Screen and Map editor keeps a history of its file's contents: every
write the editor makes is a step, and a run of writes from one gesture (a
drag, a typed number) is one. Undo and redo are buttons on the toolbar and
the usual keys while the stage has focus. Adding an actor or a rule to the
project is not in the history, as SIMPLE_INTERFACE.md says. The history is
a pure module with tests.

BUILT. `mapEditor/editHistory` (`record`, `undo`, `redo`), kept by
`MapEditor` around its one `writeFile`. A write names its gesture, and a
write of the same gesture within 1.5 seconds joins its step; the size
fields name theirs, and the stage already writes once per drag or stroke.
The history lasts while the editor is open and is forgotten when the
document is replaced from outside (a rename, a deleted actor, a restored
version). It holds the whole file, so code edited in a placement's
workspace is a step too, undone from the map once the code is closed.
The buttons follow the size; the keys are Ctrl or Cmd with Z, and with
Shift or Y for redo, while the stage has focus, which a stroke now gives
it. In the browser: a painted row went with Ctrl+Z and came back with
Redo, in the stage and in the running game.

### 6. Add Rules in the code workspaces

The toolbox of every code workspace ends with an **Add Rules** button that
opens the rule import dialog (`requestRuleImport`), as the Actor Palette
ends with Add New Actor.

BUILT. A toolbox item of its own kind (`TOOLBOX_ADD_RULES`, registered
beside the heading), appended by `withAddRules` after every filter, in the
file editor and in a placement's or map's workspace. It is an ordinary
button, reached by Tab. In the browser: the Player's code, opened from the
palette, ends with Add Rules, and pressing it opens Add a rule.

### 7. Documents, fixtures and the browser

SIMPLE_INTERFACE.md, FILES.md and MAPS.md are brought into line; every
fixture is opened and edited in the browser through the shell alone.

BUILT. FILES.md says how a project is got around now; SIMPLE_INTERFACE.md
names the two plans; MAPS.md describes the map block of a world and needed
nothing. In the browser, every fixture opened on its Main Screen (or its
world, for tapper and novel) with the breadcrumb at its first step and the
palette on the Interface tab, opened its first map from the switcher onto
the Game tab, and went back by the breadcrumb, with no page errors.

## Modes

SUPERSEDES the first-step rule of step 1 and the switcher's "beside" of
step 4. The lab has four MODES: Screens, Actors, Rules and Effects. Each
has its own PAGES: a screen, a map or a world is a page of Screens; an
actor, a rule and an effect are each a page of their own mode. A page's
header is one row, and its first control is the mode:

    [←] [Screens ▾] [Platform World ▾] ⋯ | Width  Height | undo redo
    [←] [Actors ▾]  [Player ▾]  ⋯ | Game actor           Code
    [←] [Rules ▾]   [Gravity ▾] ⋯                          JS
    [←] [Effects ▾] [Ripple ▾]  ⋯

The second control is the page's name, opening its mode's picker: the
Screens and Maps switcher; the actor picker (game actors and interface
actors, each with New); the rule picker (the project's `.rule` files, with
New and the stock shelf); or the effect picker (likewise). Actors, rules
and effects are rows of names in columns rather than tiles (`Switcher`'s
`list`), an actor's or an effect's with a 40-pixel picture before the name;
screens and maps keep tiles, where a larger picture says more. A picker of
one section does not repeat its title over it.
An effect's row has a 40-pixel picture of its first frame, drawn in the
browser since the learner may have changed it (`useEffectPreviews`), and
runs the effect while pointed at or focused, one row at a time; with
reduced motion asked for, or no WebGL, it stays still. ⋯ is Rename,
Clone and Delete on a screen, a map, a rule or an effect, and Rename and
Delete on an actor. A rule another rule needs is refused at Delete
(`rules/deleteGuard`). The Effect Editor's own name field is not drawn
under the header (`EffectEditor`'s `showName`); its description is.

**A page has no breadcrumb.** Its header is the way between pages, and
there is nothing before it to go back to, so Codebridge's tab bar is not
drawn (`Workspace`'s `hideTabBar`). What is opened INSIDE a page — its
code, a placement's code, a drawing, a tween, a rule's member or step —
is a step after it, and the breadcrumb is drawn while one is open:

    Gravity › Affected by Gravity › (one of its steps)
    Platform World › Code

A rule's trait chosen in the Rule Editor's own panel is the page showing
more of itself, not a step inside it: no breadcrumb, and focus stays on
the trait (`onItsPage`). An actor's code is the same: it is switched to
by the Editor | Code toggle in the actor's header, which stays, and is
still a step on the trail (`codeIsAViewOf`), so the address keeps it.

**The trail starts at the page in front.** When the active file changes:

- if the last step is that file, nothing changes;
- if it is an earlier step, the trail is cut back to it;
- if it is a page (`isTopFile`), the trail is that file alone;
- otherwise it gains the file as a new step.

A trail left with no step starts at the entry. The mode is the kind of the
trail's first file (`modeOf`).

**A mode comes back as it was left.** The layout remembers each mode's
last page this session. Choosing Screens goes back to the screen or map
last open, else the Main Screen; choosing Actors goes back to the actor
last open, else opens the actor picker, and Escape there stays in Screens.
Opening an actor from a screen (the palette's Open) is going to it in
Actors; opening a trait's rule or an effect from an actor is going to it
in Rules or Effects. The mode switch brings the learner back.

**Back goes to the page last left**, as it was left, trail and all: from
Gravity, opened by Player's trait, back to Player. It is the arrow before
the mode, named for where it goes ("Back to Player"), always drawn, and
disabled while there is no page behind. The layout keeps the last 20 pages left this
session, dropping any whose file has gone; going back is not leaving, so
there is no forward. The browser's own Back is not used: the lab is one
page of studio, and its history is the level's (see "The address").

**Focus follows what opens** (`layout/trailFocus`): to the breadcrumb's
last step on a step inside a page, and to the page's name in its header
(`data-trail-home`) on a page. Not on the first page.

**There is no workspace bar.** The panel's header — its name, Code,
Preview and Split View, and JavaScript — is gone: the editor and the
preview are always side by side, and JavaScript is in the header of the page
it reads (`debug/JavaScriptButton`), at the end of the Screen/Map toolbar,
of the Actor Editor's header, or of the breadcrumb's bar, for the four kinds
written in blocks. Both toolbars are one row exactly as tall as the
preview's header (2.5rem and its rule), so the two read as one band: the
map's Width and Height carry their labels beside their boxes, not over
them. The breadcrumb's bar is Codebridge's 40-pixel row, which draws no rule
under it, and is a pixel short of the band.

BUILT. `layout/trail.ts` (`isTopFile`, `modeOf`, `follow`, `onItsPage`),
`layout/ModeSwitcher` (with Back), `layout/Switcher` (the picker every mode
uses), `layout/PageHeading` (the actor's, rule's and effect's head),
`actors/switch/ActorSwitcher` and `ActorHeading`, `rules/switch/RuleSwitcher`
and `RuleHeading`, `effect/EffectSwitcher` and `EffectHeading`; Codebridge's
`Workspace.hideTabBar`, and `FileMenus` moved from the tab bar into the
workspace's children so the file acts stay mounted without it. The actor
picker asks the sandbox for any picture not yet known, and the map editor
now shares the ones it has (`addActorThumbnails`). In the browser: the
Main Screen with no breadcrumb row; Player opened from the palette in
Actors, focus on its name; its Code as Player › Code with focus on the
step; back by the step to the actor with focus on its name; Screens back
to Platform World; Actors back to Player; Actors from a fresh session
opening the picker with every actor's picture, and Escape staying in
Screens; the screen's code as Platform World › Code. Rules and Effects:
Player's Gravity trait opening Gravity in Rules with Back to Player and
no breadcrumb; a trait chosen in its panel keeping both; Back to Player in
Actors; Effects opening its picker, then Ripple; Rules back to Gravity; the
rule picker listing the project's rules. Both heads are 41 pixels.

## The address

The view in front is named in the address bar's fragment, after the
level's own address, which studio owns: `…/levels/2#/actors/pilot/code`.
Reloading opens that view, and the address can be passed around as a link
to it.

A ROUTE is a slash and then the trail spelled out (`layout/route.ts`). The
slash marks the fragment as a route: a fragment is otherwise the id of an
element to scroll to. Each step's file is its path without the extension,
unless another file the learner can open has the same stem, when the
extension stays (`actors/pilot.actor` beside `actors/pilot.js`); a hidden
companion (`.picture`, `.sheet`) does not count. What is open within a file
follows it:

    /screens/main                     the Main Screen
    /screens/main/code                its own code
    /maps/level-1/Coin7/code          a placed actor's code
    /actors/pilot/code                an actor's code
    /actors/pilot/members/<id>        one of its events or blocks
    /actors/pilot/steps/<id>          one of its steps
    /actors/pilot/drawing             its drawing
    /actors/pilot/drawing/tweens/<id> one of its tweens
    /rules/gravity/traits/<name>      one of a rule's traits
    /rules/gravity/traits/<name>/members/<id>
    /effects/radial-ripple            an effect

Each segment is URI-encoded, so a trait called `Has Gravity` is
`traits/Has%20Gravity`. A path may also be given with its extension, and a
route without its slash is read the same. A route is read as far as it
names files and scripts there are; what follows is dropped, and a route
whose first file is not there opens nothing, leaving the Main Screen. The
ids a script names (a placement, a member) are taken as written, as they
are for a trail Back restores.

The fragment is WRITTEN with `replaceState` whenever the route changes,
keeping the history entry's state (`layout/address.ts`). It is never
pushed. Studio's own handler for the browser's Back and Forward
(`code-studio/browserNavigation.js`) takes an entry carrying a level for a
change of level, and a lab history laid over the level's would go back
through every view before leaving it. Studio's move to another level
writes the level's path and query, dropping the fragment, which is right:
the next level is another project. The fragment is cleared when the lab
goes.

It is READ when the project is first in front and again whenever it is
replaced (`sourcesEpoch`), which on the development server happens once
more just after the first render; the write in the same commit as a read is
skipped, or it would overwrite the name with the view the read is
replacing. A fragment changed by hand (`hashchange`) is read as going to a
page, so Back returns to the one left. That change is the browser's own new
entry; going back through it reaches the level's entry, which studio's
handler takes for a move to the same level. What that does in studio has
not been tried.

BUILT. `layout/route.ts` (`routeOf`, `trailOf`), `layout/address.ts`
(`useAddress`), WorldLayout's `visit` (which Back now also uses), and
`files/hiddenFiles.ts` (the hidden kinds, shared with `config`). In the
browser: each mode's page written as it opens, with the history's length
unchanged; a fresh load of `#/rules/gravity`, `#/actors/player/code`,
`#/screens/main/code`, `#/effects/ripple`, and
`#/rules/gravity/traits/Affected%20by%20Gravity` each opening that view;
`#/maps/nowhere` opening the Main Screen and writing `#/screens/main`; a
fragment typed by hand opening Player › Code, and Back on Player then
naming Gravity.

## Not in this phase

- The Actor Editor, and an actor as data and events.
- Docking and the grid layout.
- Pictures of Screens and Maps.
- Taking the folder buttons away.
