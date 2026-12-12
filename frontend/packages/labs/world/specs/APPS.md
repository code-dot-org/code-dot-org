# Assessment: apps in this engine, and a progression for them

STATUS: PROPOSED. Nothing here is built. What it would take for World Lab
to build a mobile APP rather than a game, what the lab already has, what is
missing in the order it blocks, and what a separate progression for app
design would cost. Written when the curriculum work was put aside in favour
of the engine.

## Why this is a fair question and not a new lab

The lab's interface half is further along than a game engine's usually is,
because of one decision made early: **an interface element is an actor**
(specs/UI_ACTORS.md). There is no widget layer, no DOM, no second scene
graph. What follows from it is most of an app builder already:

- **Eleven interface kinds are built**: Label, Button, Panel, Text Input,
  Text Area, Dropdown, Toggle, Slider, Progress Bar, Speech Box, Viewport
  (`src/actors/stock/`). Each is an `.actor` a learner can open and change.
- **A screen is a scene.** `start scene` puts one over what is there, `start scene
⟨…⟩ into ⟨…⟩` replaces what a Viewport holds, `unload this scene` takes one
  away. The stock pause menu (`src/scenes/stock/pauseMenu.ts`) is a panel, a
  title and two buttons, each button carrying its own script — which is
  exactly the shape of a screen in an app.
- **A control carries its own behavior.** A placement's script is per-
  instance blocks (specs/SCENE_SCRIPTS_PLAN.md): "this button, this one, does
  this". An app is mostly that.
- **The scene editor is a layout canvas.** Place, drag, and a field for every
  property of every trait a kind elects — which is how a control is
  configured.
- **A phone shape already runs.** A Main Screen 10 by 18 tiles is that
  shape, and `src/fixtures/interfaceKit.ts` is one.
- **Focus and tab order are a rule** (`tabNavigation`), with Escape
  reserved, so keyboard access was designed in rather than bolted on.

So "build an app here" is not a new engine. It is a different set of
defaults and about six missing ideas.

## What an app wants that a game does not

1. **A shape it did not choose.** A game picks its view and the canvas is
   letterboxed to it. An app meets whatever phone it is on.
2. **Screens, and a way back.** Not "a menu over the level" but a stack
   with a history.
3. **Lists.** Most app screens are a repeated row over data.
4. **Data that outlives the run.** A note-taking app that forgets is a
   drawing of a note-taking app.
5. **A finger.** Tap, drag, swipe, long press, scroll.
6. **Text entry that behaves.** A hint, a kind, a "done", something that
   says a value is wrong.

## What is missing, in the order it blocks

### 1. A finger

BUILT, for one finger — specs/GESTURES_PLAN.md. The paragraph below is
what was true before it, and one sentence of it was wrong: the smallest
honest step turned out to need no pointer change at all, because a rule
can already read the button edges, the pointer's place and the clock. The
`Gestures` rule raises drag, swipe and hold, and the Slider stopped
faking. Multi-touch and telling a finger from a mouse are still absent.

`src/engine/core/pointer.ts` knows three MOUSE BUTTONS and nothing else.
The driver reads `this.input.activePointer` once a frame: one pointer, no
ids, no `addPointer`. The Mouse rule offers pressed, released and clicked;
there is no drag, swipe, long press, double tap or hover, and the Slider
fakes dragging by asking every frame whether the button is down.
specs/UI_ACTORS.md says it plainly: "nothing in the lab has met a FINGER".

This blocks everything else, because a control that cannot be dragged
cannot be a list that scrolls. The smallest honest step is a pointer that
reports where it came from and a rule that raises drag and swipe; multi-
touch can wait, since one finger is what an app's controls use.

### 2. Anchoring

BUILT — specs/ANCHORS_PLAN.md, and its own proposed answer is what was
built: an anchor on the interface layer's placements rather than on the
actors.

specs/UI_ACTORS.md defers layout on purpose — "No layout engine, and no
anchoring to the viewport" — and names the exact trigger for building it:
one interface shared between two worlds of different shapes. **An app is
that trigger.** Its own proposed answer is worth keeping: an anchor on the
interface layer's PLACEMENTS rather than on the actors, so a kind stays a
kind and an arrangement says where it sits.

Without it, an app authored on one phone is wrong on the next, and the
canvas will not help: the view is fixed-aspect per world, so a narrow
window scales the whole thing down rather than reflowing.

### 3. A list that scrolls

BUILT, for a list of WORDS — specs/LIST_PLAN.md. What made it possible was
not the finger alone but the finding underneath it: a clip comes from a
camera or from an actor's own canvas, so a control that draws its own rows
scrolls and a container that holds children does not. A list whose rows are
actors still wants the Viewport's camera.

The only many-of-a-thing control is the Dropdown. There is no list view,
no scroll view, no table. Value lists exist (`numbers`, `words`, `vectors`
— specs/LISTS.md), so the data half is there; what is missing is a control
that draws a row per item and scrolls. This is the single biggest gap in
what an app can SHOW, and it needs the finger first.

### 4. Data that survives

BUILT — specs/SAVING_PLAN.md, and on the condition the world-state spec
set: what a saved thing IS was said before one was built. It is the
world's own properties and value lists, under a name the project chooses,
written when a block says so.

There is none. specs/WORLD_STATE.md ends by saying so: "nothing here
persists across a reload". Nothing in the engine, the blocks or the rules
touches storage. The smallest step that makes apps honest is a world's own
properties and value lists saved per project, and a block that says when to
save.

### 5. Navigation as an idea

BUILT — specs/SCREENS_PLAN.md. And the assessment below was right that it
is a rule over what already works, with one correction: it needed two
small language additions first, because a rule could neither load a scene by
a path it worked out nor take a scene as an argument at all.

Screens exist as scenes; "which screen is showing" is whatever scenes are
loaded, and there is no back. A stack — go to, go back, replace — is a
rule over what already works, not new machinery.

### 6. Text entry

BUILT, keyboard and all — specs/FIELDS_PLAN.md and
specs/KEYBOARD_PLAN.md. (Since: the stock keyboard scene is gone, and the
Notes app has none; it waits for a screen that lets input through to the
one under it, specs/SCREEN_STACK_PLAN.md.) A hint, a number kind, a "looks wrong" a project
sets, and Enter saying the answer is finished; and `scenes/keyboard`, five
rows of Buttons that type.

The guess below was half right. The keyboard IS a stock scene, and no
new kind of actor was wanted — but it took two engine additions after
all, neither of them the one anybody would have guessed. `type ⟨…⟩` and
`press the ⟨…⟩ key` exist because a click handler runs after the step
that reads what was typed, so what the world types has to belong to the
NEXT frame; and `takes the keyboard` exists because a Button takes the
focus when it is clicked, which would have taken the keyboard away from
the field on the first keystroke.

The old note read: no placeholder, no input kind, no validity, no "done"
or "next", no on-screen keyboard — and the last one is not optional on a
phone.

## What would NOT have to change

Worth saying, because it is most of the lab: the file model, the actor
model, rules and traits, the scene editor, placement scripts, drawing,
effects, sound, the sandbox, the generator. An app is a world with
interface actors in it.

## A progression for app design

A separate catalogue, not more regions on this one: the audience arrives
wanting a different thing, and the first lesson of a game ("a world with
something in it") is not the first lesson of an app.

Six regions, five or so tiles each, by the same shape the game tree has —
foundations first, then what is built out of them:

| Region         | What it is about                                          |
| -------------- | --------------------------------------------------------- |
| **Screen**     | a phone-shaped world; placing controls; anchoring         |
| **Controls**   | label, button, field, toggle, slider, dropdown            |
| **Navigation** | a screen is a scene; going to one; coming back; a tab bar |
| **Data**       | state; a list; a list view; saving it                     |
| **Feel**       | touch, feedback, transitions, sound                       |
| **Making**     | a control of one's own — an actor file, then a rule       |

Every one of those depends on something in the missing list, except
Controls, which could be written today.

## What "separate" costs in the lab — PAID

The progression module assumed ONE catalogue: `TILES` was imported by
`progression/index.ts`, `TILES_BY_ID`/`GRANTED_BY`/the shelf were
module-level constants built from it, `progressStore` had one localStorage
key, and a level said whether it gated the shelf but never WHICH tree it
was on.

All three are done. A `Catalogue` is `{id, name, version, tiles}`
(`progression/catalogues`); the questions asked of one are functions of it
(`indexOf`, `tileIn`, `tileStateIn`, `shelfOf`, `grantedByIn`,
`earnedBlocksOf`), memoized per catalogue rather than computed once for a
global. The store is keyed `world-lab.progression.<id>` and checks the
CATALOGUE's version, so two trees keep their progress apart and editing one
does not invalidate the other. A level names its tree with
`levelData.catalogue`, defaulting to the original.

What made it a day rather than an afternoon is the callers. The scene already
took its `tiles` as a prop; the dialog and the list did not, and now do. The
two callers that are not components — the flyout's "How this works" button
and the rule library's region grouping — read an `activeCatalogue()` seam the
provider sets as it mounts, which is the same shape `lessonSeam` already uses
for the same reason.

The old exports are still there (`TILES_BY_ID`, `tile`, `tileState`,
`GRANTED_BY`, `grantedBy`, `shelf`, `EARNED_BLOCKS`), defined in terms of the
default catalogue. A test, a story and the headless generator all want the
world tree, and saying so once beats saying it in forty places — what changed
is that a caller which SHOULD care can now take a catalogue.

NOT DONE, and not needed yet: a learner on two trees at once, one tree
requiring another, and any UI for choosing between them. There is one
catalogue; the second is now possible rather than present.

## Recommendation

**Build the engine first, in this order**, and write the progression after:

1. **The finger** — DONE for one finger (specs/GESTURES_PLAN.md), and it
   needed no pointer change: drag, swipe and hold are a rule over what the
   world already answers.
2. **Anchoring** — DONE (specs/ANCHORS_PLAN.md): a placement holds on to
   one of nine named places, resolved against the window at load.
3. **A list view** — DONE for words (specs/LIST_PLAN.md); a row per item
   of a value list, scrolling. Rows made of ACTORS are still open.
4. **Saving** — DONE (specs/SAVING_PLAN.md): the world's own memory under
   a name the project chooses. Per NAME rather than per project, which is
   the one thing that came out differently.
5. **Navigation** — DONE (specs/SCREENS_PLAN.md): go to, go back,
   replace, and which screen is showing.
6. **Text entry** — DONE (specs/FIELDS_PLAN.md, specs/KEYBOARD_PLAN.md):
   a hint, a number kind, a validity a project sets, a done key, and a
   keyboard to type it all on. The keyboard is a stock scene, and what it
   needed from the engine was a frame's worth of ordering rather than a
   new control.

Then the progression, and the parameterising that a second one needs.

8. **Records** — PLANNED, not built (specs/RECORDS_PLAN.md). An app keeps
   records, and a project can save a list of WORDS and nothing else, which
   is why Notes files each entry as `2000-01-01  milk`. The record already
   exists — it is an actor — so what is missing is a way to KEEP one, and
   the identity question that blocked it splits: a collection needs none,
   a saved game does.

9. **A clock** — DONE (specs/CLOCK*PLAN.md): what time it is out there, its
   parts, and a date written so it sorts. Not on the original list, and it
   should have been: `time` is seconds since the world started, so until this
   there was no way to ask what DAY it is, and every app whose point is \_when*
   was out of reach — a timer, a journal, a streak, "due tomorrow".

**One cheap thing worth doing first, whatever the order — DONE:** an APP
template and a phone-shaped starter (`{kind: 'template', id: 'app'}` — every
other template is a game genre). `fixtures/app`, the Notes scenario: two
screens, a form, the keyboard, a list, anchoring and saving, in one artifact.

It was priced at "a fixture", and as a piece of work that was right. What it
was WORTH was not the fixture; it was what assembling the six found, which no
one of them could have found alone.

## App Builder — BUILT

A level that makes an app says so, `levelData.mode: 'app'`, and the editor
leaves out what only a game wants. Notes and the Interface Kit are two
(`fixtures/scenarios`). A
level and not a project: a curriculum author decides what the editor offers,
as with `worldView` and `gateShelf`, and an app started from New Project is
in App Builder only if its level says so.

LEFT OUT, NOT WITHHELD. The progression's gate draws a control disabled
beside the lesson that grants it; here no lesson grants a game rule to an
app, and a disabled control beside nothing reads as broken. So the offer
goes. And only the offer: a project that already holds a game rule, a layer
or a camera loads, draws and runs, and its blocks still render.

What is offered is a set of ALLOWLISTS (`appBuilder`), so a rule or actor
added to the library tomorrow stays out of apps until somebody decides:

- **Rules** (the import dialog, and what the AI tutor may send for): Input,
  Mouse, Gestures, Tab Navigation, Screens, Time, History.
- **Actors** (the import dialog and the Actor Creator's templates): Label,
  Button, Toggle, Slider, Dropdown, Text Input, Text Area, Speech Box,
  List, Progress Bar, Panel, Image, Scroll View. Not the Health Bar or
  Portrait, which are a game's and a story's; not the Viewport, whose
  import brings the camera rules; none of the game pieces. A test holds that
  no offered actor requires a rule outside the rule list.
- **Enhance**: types out text. Every other row makes a character.
- **Scene editor**: no Layers button, no strip, no Layer on a placement, no
  Cameras section in an inspector; a lesson pointing at the strip is told
  no.
- **Toolbox**: the layer, camera and Viewport blocks leave the toolbox — the
  whole Cameras drawer, and the layers out of Backgrounds (specs/TOOLBOX_TOPICS.md)
  (`toolboxFilter.withoutBlocks`).

Both app scenarios hold EVERY actor on that list, placed or not, so a
learner opening one starts with the whole set of controls in the project
rather than in a library.

A name in those lists that matches nothing would fail silently — a rule left
in, a block left over — so a test holds every one of them to something that
exists.

## What the first app found

**A world's body could not start a screen.** `go to screen ⟨scenes/home⟩` as the
first row of a `.world` did nothing at all — no throw, no empty scene, a blank
world that looked deliberate. A body's rows are DEFERRED and replayed when the
world is built (`WorldBuilder.defer`), and the replay ran before the builder
handed over the actor templates and the scenes it had been told about. So any
deferred call that needed one quietly got nothing: a rule action that loads a
scene by path, or an `add actor` of a defined kind. The handover moved ahead of
the replay (`WorldBuilder.instantiate`), and `builderDefers.test` pins it.

This is the bug an app was always going to hit first, because a game's world
body says `start scene` — a method on the builder — and an app's says `go to
screen`, which is a rule ACTION. Nothing before this fixture took that path.

**A screen did not block the screen underneath it — FIXED.** Two scenes stacked
means two sets of actors, and a click went to EVERY actor under the pointer
(`rules/mouse`, `clickTargets`), so a key on the on-screen keyboard also
pressed the NEW NOTE button on the home screen behind it and opened a second
copy of the form, mid-word.

A scene now says whether it covers what is under it, and input stops at the
topmost one that does — the pointer, the tab route and the keyboard all ask
(specs/MODALITY_PLAN.md). Notes' write screen says yes and its keyboard says
no, which is the case that decides the design: measured from the top of the
stack instead, the keyboard would have locked out the form it types into.

The Notes layout was bent around the bug for a while — NEW NOTE moved up off
the foot of the screen, the list shortened to clear the form. It is back where
it belongs, and `appPlays` taps the key that sits exactly over NEW NOTE to
prove the dodge is unnecessary.

**`save` and `recall` report rather than act**, which is right, and means they
cannot be chained as statements — the answer has to go somewhere. Notes keeps
two booleans of its own, `saved` and `remembered`, which is what the blocks are
for and reads better than discarding them. Worth knowing before writing the
lesson: there is no "just save it" row.

**A shipped block can be reachable by nobody.** `toolboxShelf` gates a drawer
the moment the catalogue grants anything in it — once one World block is
earned, every other World block is hidden until some tile grants it too. That
is the right rule and it has a silent failure: saving and the on-screen
keyboard were built, tested, specced and finished, and their five blocks sat in
the World drawer where no learner could reach them, with every test in the repo
passing.

They are granted now, on `story/form` for want of a better tile — saving is not
what that lesson teaches, and a high score is a game wanting it as much as an
app is. An app progression should re-home them.

The guard is a LEDGER rather than a rule (`shelfCoverage.test`), because the
honest count is 98 more: every hidden block is listed with its drawer, and a
new one must be either granted or written down. Most are things no lesson has
been written for yet; some are plainly missing, and the list is how anybody
would know which — `world_time`, `math_random_int`, `math_constrain` and
`text_length` are all on it. It is the cheapest survey of what the progression
does not cover.

**A stock actor's defaults show through until something fills it.** The List
came up holding the rows it was born with on a first run, because the fill was
inside `if ⟨recall⟩`. An app fills its list either way.
