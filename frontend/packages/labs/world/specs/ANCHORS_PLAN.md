# Plan: anchoring a placement (APPS.md, missing thing 2)

STATUS: BUILT, and since seen in the browser — which found one thing, recorded
below ("Found in the browser: once was not enough"). The thing
specs/UI_ACTORS.md deferred on purpose and named a trigger for. The working
record, as the other plans are.

## The trigger, and that it has been pulled

UI_ACTORS.md deferred anchoring and said exactly when it would stop being
optional:

> A position is a position. This is safe TODAY and only today… What would
> pull it is one interface shared between two worlds of different shapes,
> which is exactly what a stock interface SCENE is.

Stock interface scenes exist. The pause menu is on the shelf and is loaded
over whatever world asked for it, and specs/SCREENS_PLAN.md has just made
screens something a project moves between. A panel placed at (304, 16) is
in the corner of one world and the middle of the next.

## What a position is today

- **A placement's position is a property override**, keyed by the trait
  that owns it, and it is a place in the SCENE.
- **A scene knows how big it is** — `size` and `tile`, which is what the scene
  editor's width and height set.
- **A world knows how big its view is** — `viewSize`, which is the world's
  own or a Viewport's drawn size. Fixed for a given world, and different
  between worlds.
- **A layer may be fixed to the screen**, which is what makes an interface
  layer ignore the camera. That is about scrolling, not about shape, and
  it does nothing for a window of another size.

## What is being built

**An anchor on the PLACEMENT**, not on the actor — the answer
UI_ACTORS.md guessed at, and for its reason: a kind stays a kind, and an
arrangement says where things sit.

- **One optional field per placement**, `anchor`, naming one of nine
  places: the four corners, the four edge middles, and the centre. Absent
  means what absent has always meant, which is a position in the scene.
- **Resolved WHEN THE SCENE LOADS**, and never again. A world's view does
  not change while it runs, so there is nothing to keep up to date; what
  differs is which world the scene was loaded into.
- **The offset is measured, not authored.** A placement keeps the position
  it was dragged to. At load, the distance from that position to the
  anchor's point IN THE SCENE is measured, and the placement is put that far
  from the anchor's point IN THE VIEW. So a learner drags a thing into the
  corner and says "bottom right", and it is in the corner of any window.
- **A dropdown in the inspector**, beside the Layer one it is shaped
  after.

## Decisions taken before building

- **Nine places and no numbers.** An anchor with a fractional origin is a
  layout engine's idea and wants a vocabulary this lab does not have. Nine
  named places is what a person means when they say "keep it in the top
  right".
- **The scene's own size is the reference.** It is what the editor draws
  against, so what a learner sees while authoring is the arrangement at
  the scene's shape, and the anchor says what survives a different one.
- **A scene with no size anchors nothing.** There is nothing to measure the
  offset against, and guessing one would move things for no reason. A scene
  block synthesising placements has no size, and that case stays exactly
  as it is.
- **Not a property on the spatial trait**, though that would have come
  with an inspector row for free. Every actor in every world would have
  grown an `anchor`, which is a fact about an ARRANGEMENT and not about a
  thing — and the inspector has a per-placement dropdown already, so the
  free row was not worth the wrong home.
- **No reflow, no layout.** Anchoring moves one placement relative to one
  edge. Two things that must stay beside each other is parenting's
  question (specs/PARENTING.md), and it is answered.

## Order of work

1. This plan.
2. The format and the loader, with the arithmetic in a pure module. Tests.
3. The inspector's dropdown. Tests.
4. The stock interface scenes anchored, so the pause menu is right in a
   world of any shape.
5. Specs: UI_ACTORS.md's deferral answered, APPS.md's second thing, and
   this record.

## Commits

- `7461f62fc5c` — this plan.
- `bd6a3cfc835` — the arithmetic, the format and the loader.
- `83625da1d47` — the inspector's dropdown.
- the stock pause menu anchored to the middle.

## Learned while building

- **The pause menu needed one anchor, not four.** Its panel is in the
  middle and its title and two buttons are its CHILDREN, so anchoring the
  panel carries them — which is the parenting spec's whole argument
  arriving unasked, and the reason a child is deliberately left alone by
  the loader.
- **Where to apply it was the only real decision.** After the reference
  pass, so a parent is known and a child can be skipped; before the
  script, so a scene's own blocks see final positions rather than the ones
  it was drawn with.

## Found in the browser: once was not enough

Anchors were measured at LOAD and never again, and a world's main scene is
loaded between its prologue and its rows so that a row can name what the scene
placed (specs/SCENE_BEFORE_ROWS_PLAN.md). So `set view size` in a world's body
runs AFTER the load: every anchored placement had been fitted to the DEFAULT
320x320 window and was never fitted to the one the world asked for.

Notes showed it. NEW NOTE is anchored to the bottom of a 320x576 scene, was
placed against the default window at y=264, and stayed there when the body
made the window 576 tall — which is the middle of it. The header was fine,
because `top` shifts nothing when the top is the top.

`World.setViewSize` now places them again (`World.reanchor`), from the
position the SCENE gave them rather than from where the last fitting put them —
measuring twice from an already-shifted position would shift twice. **One that
has been MOVED is left where it was put**, which is the rule the cameras in
the same method already followed: a placement a program has dragged somewhere
is somewhere for a reason.

Every test of this had called `setViewSize` before `loadScene`, which is the
order nothing actually runs in. Two now do it the other way round
(`engine/sceneScript.test`), and `appPlays` pins the button itself.

## Since: on a screen only, within its docked region

A level's placements are in the World and its camera scrolls, so a corner
of the window is no place in one; anchoring there moved a placement to a
window-relative point in the World that the camera then scrolled away
from. Only a screen's placements are anchored now (`World.applyAnchors`
skips any space but the root), and the inspector offers "Anchored to" only
on a screen, and not on a docked placement or a child.

The distance is measured within the DOCKED REGION the placement sits over,
as GridBagLayout anchors a component in its cell (`anchors.anchoredIn`). A
button over a HUD bar held to the bar's right stays in the bar when the
screen grows taller; measured against the whole screen it slid down by
half of what was added. With no docking the region is the screen.

EVERY SCREEN IS THE MAIN SCREEN'S SIZE. The game shows any screen at the
Main Screen's size (`World.loadScreen`), so another screen has no Width and
Height of its own: the editor draws it at the Main Screen's, with its
anchored placements moved there (`docking.atSize`), and writes it so. Its
`size` stays in the file as the size it was last arranged at, which is what
the engine measures from when a screen has not been opened since the Main
Screen changed, or comes from the shelf at another size. Resizing the Main
Screen moves its own anchored placements the same way, from where they were
before the typing began.

`reanchor` measures against the screen's size (`World.screenSize`), not
`viewSize()`, which with a docked Viewport is that Viewport's window. Since,
the screen's size is fixed once the game runs (specs/VIEWPORT.md), so what
the editor draws is what the game shows.

## Not built, and known

- **No scaling, only placing.** A panel 200 wide is 200 wide in a window
  of any shape, so a wide thing in a narrow window still overhangs.
  Stretching is a size question and wants a vocabulary for "as wide as
  the window" that this does not invent. Docking is that vocabulary for a Screen: a
  docked placement fills its region of the window, size and all
  (specs/DOCKING_PLAN.md).
- **Nothing anchors to another PLACEMENT.** Beside, above, after — that
  is a layout engine, and parenting answers the part of it worth having.
- **A scene with no size anchors nothing**, which is every scene a `scene`
  block synthesises.

## What to look at in the browser

Two worlds of different shapes, and the stock pause menu in both. Before
this, the panel sat in the middle of a square world and off to one side of
a phone-shaped one. It should be in the middle of each now, with its title
and buttons where they were relative to it.

Then a screen of your own: put a Label hard in a corner, set "Anchored to"
to that corner, and widen the Main Screen. It should be the same
distance from the corner rather than adrift in the middle. Set it back to
"nothing" and it should go back to being a plain position.
