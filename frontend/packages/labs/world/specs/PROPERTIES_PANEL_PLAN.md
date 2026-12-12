# Plan: Properties and the Toolbox, and the World on the scene

STATUS: BUILT, November 2026, less the scene's own overrides of the World's
values (PROPOSED, below) and the Main Screen's own globals (follow-up).

The column beside the Screen and Scene editors' stage was the Actor Palette,
which a selection's inspector took over while something was selected, and
a screen's or scene's own properties sat in a third tab beside Game and
Interface. The World's properties, the game's values and rule settings,
were shown only on the Main Screen, though they are only apparent once a
scene is in play. This plan gives the column two views, Properties and the
Toolbox, and moves the World to the scene.

## The column

The column is as wide as the Actor Editor's, 15rem.

Revised November 2026: the column is the Toolbox while nothing is selected,
and the selection's Properties and Effects while something is.

- **Its head** is the lab's panel head (`PanelContainer`), the height and
  type of every other panel's. It says "Toolbox" with nothing selected and
  "Modifying World", "Modifying Scene" or "Modifying Screen" with a page selected,
  and "Modifying" with a placement, which its inspector names. A button at its right lets go and
  shows the Toolbox again; it is named for what is selected: "Unselect
  Progress Bar" for a placement, by its kind, or "Unselect World", "Unselect
  Scene", "Unselect Screen". What else to modify is picked from the Toolbox.
- **The toggles under the head** stay in one place: Game | Interface over
  the Toolbox on a scene (none on a screen, which holds an interface and only
  that: `fixedTab`), and Properties | Effects over a selection.
- **The Toolbox** is the Actor Palette, with the pages ahead of the actors as
  tiles of their own (`ActorPalette.pages`): the World and the Scene on a scene,
  the Screen on a screen. Picking one selects it.
- **Properties** are the inspector they were. **Effects** is the Effects
  panel the Actor Editor uses (`useEffectsPanel`): a placement's own, or the
  page's, which are the world's on a scene and the screen's on a screen
  (VIEWPORT.md, "Effects on a Camera").
- **Selecting on the stage** selects the placement. Placing from the
  Toolbox does not: a click that places selects nothing. Letting go of a
  placement (Escape on the scene, a click at nothing) goes back to the page if
  the page was picked, else to the Toolbox.
- **A lesson's link to the palette** lets go and shows the Toolbox; its
  link to the game's properties selects the World.

The stage draws the selection's face through one portal into the column
(`SceneStage.propertiesSlot`, `facet`): for Properties, the placement's
inspectors while one is selected, else the page's, the World's or the scene's as `page` says. It tells
the editor what is selected (`onSelection`, a name and a placement's kind),
and the editor asks it to let go (`letGoAsked`). Alone, as in a test, the
stage draws them at its own foot instead. The inspectors' own title line is
left off in the column, where its head already says it; a selection's head
stays, for its actions.

## The World, on every scene

The World is global: the defaults for every scene. Its values, events and
rule settings are held by the Main Screen's data (WORLD_AS_DATA_PLAN.md),
so a scene's World page reads the Main Screen's file and writes its edits
back to it (`SceneEditor`, `writeMainScreen`): its values with their starting
values, Add and Delete, Rules, Enhance, and the scene the World starts on.
Not the name, the theme or the background, which are the screen's and each
scene's own.

A World edit goes through the project's sources, not the scene's own
history, so the scene editor's Undo does not take it back.

## The Screen

A screen's properties keep game logic out: its background, background
color and theme, and on the Main Screen its name, which is the game's. No
rule settings, values or Enhance, and no World, even where the project has
no scene; an interface-heavy app does not need one.

## PROPOSED: a scene's overrides of the World

A scene would hold `overrides: {name: value}` for World values that differ
on that scene; the World's values are the defaults, and loading the scene
applies its overrides. Its Scene page would list the World's values beside
an override control each. Not built.

## Follow-up: the Main Screen's own globals

Globals and events are to be revisited. The Main Screen should take some
of them on, which would give a project with no scene a way to its values
again; until then such a project edits them in code.
