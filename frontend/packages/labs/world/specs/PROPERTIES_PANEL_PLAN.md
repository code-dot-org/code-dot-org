# Plan: Properties and the Toolbox, and the World on the map

STATUS: BUILT, November 2026, less the map's own overrides of the World's
values (PROPOSED, below) and the Main Screen's own globals (follow-up).

The column beside the Screen and Map editors' stage was the Actor Palette,
which a selection's inspector took over while something was selected, and
a screen's or map's own properties sat in a third tab beside Game and
Interface. The World's properties, the game's values and rule settings,
were shown only on the Main Screen, though they are only apparent once a
map is in play. This plan gives the column two views, Properties and the
Toolbox, and moves the World to the map.

## The column

- **Properties | Toolbox**, a segmented toggle at its top. A page opens on
  the Toolbox, which is what is placed from.
- **The Toolbox** is the Actor Palette as it was. On a map its Game |
  Interface toggle filters the list; a screen holds an interface and only
  that, so it lists interface actors with no toggle (`fixedTab`).
- **Properties** on a map are chosen at their head: World, Map, and what is
  selected, by name. Choosing World or Map lets the selection go. On a
  screen there is nothing to choose, so the head says whose they are: a
  generic screen icon and "Screen", or the selected actor's picture and
  name.
- **Selecting on the stage shows Properties**, the selection chosen. Placing
  from the Toolbox does not: a click that places selects nothing. Letting go
  (Escape on the map, a click at nothing) shows the page again.
- **A lesson's link to the palette** lets the selection go and shows the
  Toolbox; its link to the game's properties opens the level map and shows
  the World.

The stage draws whatever Properties show through one portal into the
column (`MapStage.propertiesSlot`): the selection's inspectors while there
is one, else the page's, the World's or the map's as `page` says. It tells
the editor what is selected (`onSelection`, a name and a placement's kind),
and the editor asks it to let go (`letGoAsked`). Alone, as in a test, the
stage draws them at its own foot instead. The inspectors' own title line is
left off in the column, where its head already says it; a selection's head
stays, for its actions.

## The World, on every map

The World is global: the defaults for every map. Its values, events and
rule settings are held by the Main Screen's data (WORLD_AS_DATA_PLAN.md),
so a map's World page reads the Main Screen's file and writes its edits
back to it (`MapEditor`, `writeMainScreen`): its values with their starting
values, Add and Delete, Rules, Enhance, and the map the World starts on.
Not the name, the theme or the background, which are the screen's and each
map's own.

A World edit goes through the project's sources, not the map's own
history, so the map editor's Undo does not take it back.

## The Screen

A screen's properties keep game logic out: its background, background
color and theme, and on the Main Screen its name, which is the game's. No
rule settings, values or Enhance, and no World, even where the project has
no map; an interface-heavy app does not need one.

## PROPOSED: a map's overrides of the World

A map would hold `overrides: {name: value}` for World values that differ
on that map; the World's values are the defaults, and loading the map
applies its overrides. Its Map page would list the World's values beside
an override control each. Not built.

## Follow-up: the Main Screen's own globals

Globals and events are to be revisited. The Main Screen should take some
of them on, which would give a project with no map a way to its values
again; until then such a project edits them in code.
