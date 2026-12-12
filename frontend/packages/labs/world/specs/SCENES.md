# Plan: scenes in the world

STATUS: RETIRED in part. `create actor in scene`, which §1 to §3 describe, is
deleted: an arrangement that belongs to one world is that world's MAIN SCENE,
a `scene` beside the `blocks` in its file, edited on the scene canvas
(specs/SCENE_FIRST.md, specs/MAIN_SCENE_PLAN.md, specs/RETIREMENTS_PLAN.md).
The argument of §1 — that such an arrangement belongs in the world's file
and not beside it — is the one the main scene rests on, and is why this is
kept. What is said here of `.scene` files, of placements, of references
between them and of `start scene` stands.

And the main scene is itself the old shape now. A game's level is
`scenes/main.scene`, a `.scene` like any other, shown by the Viewport on its Main
Screen; the screen is a scene document of its own (specs/SCREEN_SCENE_PLAN.md).
What a world's main scene was, a Main Screen is, and the level moved out of
it into a file — which is §6's question answered the other way.

A world places actors two ways today. `add actor` places one, with its
per-instance values set by blocks chained under it; `start scene` places everything
a `.scene` file describes, which is where an arrangement of twenty coins belongs
because twenty `add actor` stacks is not an arrangement, it is a wall of blocks.

A `.scene` is a file of its own, and the whole point of the file form is that it
is shared: an arrangement several worlds load. An arrangement that belongs to
ONE world — this level's floor, this room's walls — has no reason to be a file
beside it, and twenty `add actor` stacks is not the answer either.

So: **`create actor in scene`** — a block in the world's body that places many
actors of one type, with a field that opens the scene editor scoped to that type.
Sugar over `add actor`, in the same sense a scene file is sugar over twenty of
them, and the arrangement lives in the world rather than beside it.

## A scene's EVENTS are proposed to move — PLANNED

What is said below of `.scene` files, placements and `start scene` stands. What is
changing is where a scene's events are DECLARED: `specs/SCENE_EVENTS_PLAN.md`
proposes that a world declares them and a scene says which it raises, for the
reason a scene already places actor kinds it does not declare. A hundred level
scenes minting a hundred different `complete` events is the case that found it.

## 1. The scene is not a file

The placements are part of the `.world` file — its Blockly serialization —
rather than a `.scene` of their own.

This is a constraint, not a preference, and it follows from what the actors are.
An actor defined in a world exists only in that world (BACKGROUNDS.md's
neighbor: `specs/INTERFACE.md` on files as the unit of sharing). A file
describing where those actors sit would be a file that only one world can read,
sitting in a folder whose whole promise is that anything in it can be used
anywhere. The arrangement of a world's own actors is part of that world in
exactly the way its rules are.

It also removes a class of breakage nobody would enjoy: a `.scene` renamed,
deleted or moved while a world still names it. There is nothing to keep in step
when there is nothing beside it.

## 2. Where it lives: the scene field's value

Each `create actor in scene` block carries its placements as the VALUE of a scene
field (`fields/FieldScenePlacements`, built on the same `createReactField` the
vector field uses). Blockly serializes a field's value with the block, so the
arrangement is in the `.world` file with nothing of ours in that path.

```jsonc
// inside the `.world` workspace, on one `world_create_in_scene` block
{
  "type": "world_create_in_scene",
  "id": "mk1",
  "fields": {
    "ACTOR": "actors/coin",
    "PLACEMENTS": [
      {
        "id": "p1",
        "properties": {"positional": {"position": {"x": 48, "y": 80}}},
      },
      {
        "id": "p2",
        "properties": {"positional": {"position": {"x": 112, "y": 80}}},
      },
    ],
  },
}
```

One block, one actor type, its own placements. Three consequences worth stating:

- **Deleting the block deletes its actors**, and nothing else's. There is no
  shared document to garbage-collect, and no way to leave orphans behind.
- **Undo is Blockly's**, and so is copy: duplicating the block duplicates the
  arrangement, because it is a field value like any other.
- **The `.world` file grows with the placements.** A hundred actors is a few KB
  of JSON — small beside the project's images. A thousand would be a different
  conversation; §7.

Each entry omits `type`: the block's ACTOR field says which actor these are, and
storing it twice is storing it wrong. The generator supplies it (§3).

Ids are `p1`, `p2`, … , the lowest free number, rather than random: they become
instance ids in the running world, and an id that changed on every edit would be
an actor the hot reloader cannot recognise as the one already there.

## 3. The block, and what it generates

```
create [Coin ▾] in scene  (edit…)      ← a statement in the world's body
```

The ACTOR dropdown is `actorFieldOptions` — the project's actor modules and the
world's own actors, the same list `add actor` offers. `(edit…)` opens the popup.

The generated code needs no engine change, because `loadScene` already does this
job: it resolves each entry's `properties[ownerId][propId]` against the world's
property registry, stamps the actor's `type`, and disambiguates instance ids
(`WorldBuilder.loadScene`, `resolveInstanceId`).

```js
// a world's own actor: the template is a const in this same module
world.define('Coin', actor_Coin_mk1);
world.loadScene({
  actors: [
    {
      type: 'Coin',
      id: 'mk1:c1',
      properties: {Space: {position: {x: 64, y: 96}}},
    },
    {
      type: 'Coin',
      id: 'mk1:c2',
      properties: {Space: {position: {x: 128, y: 96}}},
    },
  ],
});
```

```js
// a module actor: imported, exactly as `add actor` imports one
import Coin from "actors/coin";
world.define("actors/coin", Coin);
world.loadScene({actors: [{type: "actors/coin", id: "mk1:c1", …}]});
```

Notes on the shape:

- **Each block loads its own literal**, so there is no coordination problem —
  the "who emits `loadScene`" question that a shared document would have forced,
  and no chance of loading the same scene twice (`loadScene` is additive).
- **Instance ids are prefixed with the block's id.** They must be unique across
  the world and stable across rebuilds — stable because that is what lets the
  reconciler tell "the same actor moved" from "a different actor"; prefixed
  because two blocks may both have a `c1`.
- **`world.define` is emitted even though the literal could carry the builder**,
  because the type string is what a placed actor is known by: `is a` compares
  against it, and so does anything asking for actors of a kind.

**Done — the block is implemented.** `world_create_in_scene`, its
`scenePlacementsMutator` (extraState, so the arrangement is saved with the
workspace, copied with a duplicated block, and undone by Blockly's own undo),
its generator, and the `edit…` button that will open the canvas. The button
carries the count — `edit… (3)` — because a block whose content is somewhere
else should at least say how much of it there is, and it writes back through one
`BlockChange` mutation event: extraState changes fire nothing on their own, and
an edit the workspace never hears about is neither saved nor compiled.

It emits nothing at all until something is arranged, so a block dragged out and
left alone is inert rather than broken — checked in the editor, where a world
holding one keeps running with no console errors.

## 4. The popup: a field dropdown, and one act

Clicking the field opens a grid of the world's tiles in Blockly's dropdown —
ten by ten, 22 pixels a cell, about the size of a color picker. Click an empty
cell and this block places one there; click a cell it placed in and that one
goes. That is the whole interaction.

- **No palette**: the block's dropdown already said which actor these are.
- **No camera**: the world is 320 pixels and the grid shows all of it.
- **No inspector**, which is the one thing given up — see below.
- **The rest of the world is drawn behind**, dimmed and not clickable: the other
  `create actor in scene` blocks' placements, read straight off the workspace
  through the field's `sourceBlock`. A coin's place is worth judging against the
  ground under it.

**The block face shows the scene.** A 30-pixel square of the world with a dark
mark at each of this block's placements, on a light ground — the same preview
the old Sprite Lab put on its block, and for the same reason: it says WHERE,
which is what the block is about. No count beside it; the marks are the count. Thirty rather than the
eighteen a field is normally tall because ten cells across a smaller box gives
each cell under two pixels, and an arrangement nobody can read is not worth
drawing. Only the occupied cells are drawn; an empty scene is an empty box.

Actors are drawn with the thumbnails the sandbox renders, pushed into a registry
the field reads (`blockly/actorThumbnails`) because a Blockly field is not in the
React tree and cannot ask the runtime context itself — the same arrangement the
project dropdowns use. A cell whose thumbnail has not arrived draws a plain
marker, which still says it is taken.

**What this gives up.** An earlier draft of this plan opened the full scene editor
scoped to one actor, so a learner could set each instance's properties without
blocks. Placement-only drops that: an actor placed here gets the position of its
cell and whatever its definition gives it. Positions are what an arrangement of
twenty coins is actually about, and a dropdown that does one thing is worth more
than a window that does five; per-instance properties remain available where
they always were, in a `.scene` file and its editor.

That editor is unchanged, and `SceneStage` — the canvas and inspector extracted in
step 2 — is now back to one caller. The extraction still pays for itself in
`SceneEditor` being 125 lines instead of 1103, but it is fair to say the second
caller it was made for no longer exists.

## Drawn at the size it will be

Every kind used to be drawn at one nominal tile, fitted to its thumbnail's
aspect. That is right for the 32-pixel sprites everything ships with and wrong
for anything else: a 64-by-8 health bar came out 32 by 4 — the right shape at
the wrong scale, a quarter of the width it will have beside a player.

A DRAWING declares its canvas, and that canvas IS the actor's size — its click
box and its collision box are worked out from it (specs/DRAWING.md). So the
sandbox reports it per kind alongside the thumbnails and the schemas, and the
canvas draws, outlines and hit-tests at it.

**Only the kinds that say.** A sprite-backed actor's size is its image's, and
the image is not measured here — a frame names a sprite and carries no
dimensions. Those keep the nominal tile, which is a measurement to add rather
than a shape to guess.

**The hit box has a floor and the outline does not.** A health bar is eight
pixels tall and would otherwise be an eight-pixel target. The outline hugs the
true shape, because that is what the actor is; only the reach is generous.

The PLACEMENTS field is a grid of cells rather than a canvas — one actor per
tile, `object-fit: contain` — so nothing there is squashed and nothing there
has a size to honour.

## An actor-typed property: a placement naming another

A placement may hold a REFERENCE to another placement — the stock Health Bar's
`subject` is one, and it is what lets a bar be pointed at the player in the scene
editor rather than in a block.

A scene is JSON and JSON holds no actors, so what is stored is the other entry's
ID and `WorldBuilder.loadScene` resolves it. In a SECOND PASS, once every entry
exists, which is what lets a reference point forwards or in a circle.

**Ordering the entries instead would have been cheaper to describe and wrong
twice.** Placement order is DRAW order within a layer — `renderSnapshot` walks
`actorList` as it was filled — so sorting a scene to put references first would
silently restack anything sharing one. And a cycle has no order to be put in.

**By ENTRY id, not by the actor's.** `resolveInstanceId` disambiguates a taken
id to `base#2`, and scenes stack — a level and a HUD — so looking a name up in
the world could find an actor from another scene, or the wrong one of two. What a
placement means by "Player" is the Player in THIS scene.

**A reference to nothing is left unset.** A placement may point at one that has
since been deleted, and refusing the scene over it would take a whole level away
for a bar pointed at a missing enemy. That is what a scene already does with a
property it cannot resolve. Rewriting references when a placement is deleted or
renamed — the way `renameRule` rewrites rule names — is the better answer and is
not built.

A SET of actors is still not offered: `contacts` is what a rule works out at
runtime and there is nothing sensible to pick.

**Two ways to say who, and both are needed.** The dropdown names any placement
in the scene; the button beside it arms a click on the canvas, and the next click
chooses whatever it lands on. The dropdown is exact and unreadable the moment a
level has thirty things in it; pointing is the gesture the canvas is already
for, and is the one anybody with a pointer will use.

Neither replaces the other. A canvas click cannot be reached from a keyboard,
so an affordance that was the only way to set a reference would put the feature
out of reach — the dropdown is what keeps it available.

While a pick is armed the cursor is a crosshair and the hovered actor wears the
REFERENCE color rather than the hover one, because the click will point at it
rather than select it. The click never changes the selection: doing so would
take away the very actor whose property is being set. Escape disarms, a click
on empty space disarms without clearing the value — undoing a reference is what
the dropdown's "(none)" row is for, and a missed click should not be
destructive — and selecting another actor disarms too, since the armed property
belonged to the one that was selected when the button was pressed.

## A block naming a placement: `the actor named ⟨…⟩`

A scene gives each placement an id — the inspector's name field, `Resume` — and
until this block nothing outside the scene could say it. A hat names a KIND, so
two placements of one kind could not be told apart: a pause menu's Resume and
Quit are both Buttons, and "when the Resume button is clicked" had nowhere to
be written except as a Resume Button kind of its own, which is what the first
stock menu did.

`the actor named ⟨Resume⟩` is an actor value with a dropdown of every name
the project's scenes give a placement (`projectPlacementNames`, refreshed with
the other project dropdowns). It reads two ways, as `any ⟨kind⟩` does:

- **As a hat's subject** it is something to register on that reaches the
  actor placed now AND any placed later, since a menu's buttons arrive when
  its scene is loaded. In a world file it generates `world.named("Resume")`;
  the assembler puts such a hat after the world block, because the binding
  it needs is the one the block makes. In an actor file there is no world at
  module scope, so it generates `actor.named("Resume")`: the template keeps
  the handler and the world registers it the first time it places an actor
  of that kind (`ActorBuilder.named`, `World.useActorKind`). Once per kind
  and per world, not per instance, so two menus do not answer one click
  twice.
- **Anywhere else** it is the actors so named — `world.actorsNamed("Resume")`,
  a list like every actor value, and usually of one. A statement over it
  broadcasts as over `any ⟨kind⟩`.

**By NAME, not by id.** A scene loaded twice numbers its second Resume
`Resume#2` (`resolveInstanceId`), and a handler about "Resume" means both;
`World.actorsNamed` strips the ordinal. This is the opposite choice from an
actor-typed property above, which resolves by entry id within ONE scene: a
property says which placement in this scene, a block says which name in the
world, and a project that loads the menu twice is asking for two menus that
both work.

**What it costs.** Rename the placement in the editor and every block naming
it goes quiet, as a rule renamed under a `use rule` would; the dropdown shows
the new name and the old block keeps the old one. Rewriting blocks on a
rename is the same unbuilt answer the actor-typed property gives above. And
the kind a hat is ABOUT is not known from a name (`actorAbout`), so the
property blocks inside such a hat offer no kind-specific shadow; `parent of
this actor` and the general blocks are what the pause menu's hats use.

## 5. What once blocked this: a world-local actor had no schema

The inspector is driven by `schemas[type]`, which the sandbox builds by
introspecting real actor instances — and it builds them from the **thumbnail
manifest**, which imports actor modules by path. When a world could define
actors of its own, those were not modules and could not be imported, so the
popup would have drawn a canvas and an empty inspector for exactly the actors
this block was built to serve. The fix was a `localActors` export on every
world module, which the manifest spread in beside the imported ones.

That model is retired: every actor is a file (`specs/ENHANCEMENTS.md`, the
closing note), the manifest imports every actor module, and the export is
gone. What this section was for is done by there being nothing to do.

## 6. What happens to `.scene` files

Nothing, for now. `start scene` and `scenes/*.scene` keep working and keep their reason
to exist: an arrangement several worlds load, authored in a file, is a real
thing — the starter project's `level1.scene` is one.

The two forms answer different questions. A file says "this arrangement is a
thing in its own right"; a block says "this world has these actors in these
places". A project may use both, and the popup draws the file's actors as
context too if the world loads one (§4, second bullet) — worth having, not worth
blocking on.

If in-world scenes turn out to cover everything a learner actually does, the file
form becomes a levelbuilder feature rather than a learner one. That is a
conclusion to reach from use, not from this document.

## 7. Costs, and what is deliberately not solved

- **Size.** The placements ride in the `.world` file, which rides in the project
  save. A hundred actors is a few KB; ten thousand tiles would not be, and this
  is not a tilemap — a floor is one wide Ground actor, as the starter project
  already has it.
- **No sharing.** Two worlds cannot use the same in-world arrangement. That is
  what the file form is for, and copying a block between worlds copies its
  placements with it.
- **One type per block.** Arranging a scene means several blocks, each opened in
  turn. The alternative — one popup that edits everything — is the scene file
  editor, which exists. This block is deliberately the narrow one: it makes
  "twenty of these, here" a single act.
- **Tile size** is the lab's (`runtime/viewport.TILE_SIZE`), not the scene's. The
  `.scene` file carries a `tile` because a file has to say; a block in a world does
  not, and a per-block grid would be a setting with no consequence outside the
  editor.

## 7a. An unrelated thing this turned up — since fixed

A block dragged into a `.world` file did not come back after a full page reload:
the saved file had it (the compiler read the same file and placed its actors),
but the editor's workspace came up showing the STARTER contents. It happened to a
plain `add actor` exactly as it did to `create actor in scene`, so it was neither
this feature's nor new.

The cause: every custom editor seeded itself from `initialContents` once, at
mount, and the project finishes loading AFTER that — `onLevelLoad` replaces the
sources through the context (which is why the compiler had the saved file), but
nothing told an already-mounted editor to look again. So the workspace showed a
project nobody had any more, and half a minute later would have saved it back
over the real one.

Three changes: one that stops the situation arising, and two that make the
system honest about it either way.

**The sources are now a value, not an event.** `LabWithSources` reads
`state.lab.initialSources` from redux and passes it to `SourcesProvider`, which
was always shaped to take it (`getInitialSources` prefers it; the provider
reinitializes when it changes) and never got it. Before, the loaded project
reached the context only through `LevelLoadCompleted` — which a provider that
mounts AFTER the load never hears, leaving it on the level's start sources with
nothing to correct it. `Lab` renders nothing while `isLoadingProjectOrLevel`, so
that order is a real one.

**Each editor re-seeds when its file changes underneath it.** It keeps the
contents it is in step with — what it was seeded from, plus everything it has
written since — and reloads when anything else arrives: `BlocklyFileEditor`,
`SceneEditor`, `AnimationEditor`, and Codebridge's text editor, which had it too.

**And nothing mounts before the sources are known.** `LabHost` gated on
`!levelPropertiesMap || !appOptions` — the level METADATA. `loadLab`, which
fetches the sources, goes out from an effect a render later, so the lab mounted,
rendered the level's start sources, and swapped them for the learner's project a
moment later. That flicker is the situation these guards were catching.

The gate is now a positive signal, `hasLoadedProjectFor(levelId)`, recorded where
the sources become known (`onLevelChange`, which every path reaches — including
levels with no project at all) and cleared when a new load starts. Positive
because the absence of a load in flight is not the same as a load having
happened: `isLoadingProjectOrLevel` is false before the dispatch as well as
after it lands, so a host waiting on the flag still gets one render with no
sources. A spinner that says nothing yet beats a lab that says the wrong thing
and corrects itself.

Measured, by disabling each in turn against the same reload:

|                       | dragged block after a reload |
| --------------------- | ---------------------------- |
| none of the three     | gone (8 blocks)              |
| provider change only  | gone (8 blocks)              |
| per-editor guard only | back (9 blocks)              |
| loading gate only     | back (9 blocks)              |

So the gate is what makes the common case correct, and the guard is what catches
the rest: sources are replaced under a mounted editor by a version restored, a
Start Over, and a level switch (Lab2 does not reload the page between levels).

## 8. Testing

- **Pure, in vitest**: the block's generator (both actor kinds, empty state, a
  deleted definition), `saveExtraState`/`loadExtraState` round-tripping, id
  prefixing and uniqueness, and the manifest's new export.
- **The scoped editor**, in jsdom: it places only its own type, draws its
  siblings' placements, refuses to select them, and writes back exactly the
  placements it was given plus the new one.
- **In the browser** (Playwright against `dev:isolated`): place three actors in
  the popup, close it, and see three actors in the preview — then reload and see
  them still there, which is the test that the state really did land in the
  `.world` file.

## 9. Order of work

1. **The manifest gap** (§5). Done, and since retired with the world-defined
   actor: every actor is a module the manifest imports.
2. **Extract** the scene editor's canvas + inspector from `SceneEditor.tsx`, with
   the file editor as its first caller and no behavior change. (Done — §4.)
3. **The block**: `world_create_in_scene`, its scene field, its generator.
   (Done — §3.)
4. **The popup**: a field dropdown that places and unplaces. (Done — §4.)
5. **Context**: the siblings' placements are drawn (§4); the loaded `.scene`'s
   are not yet.
