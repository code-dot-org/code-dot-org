# Plan: naming a kind by its file id (BUILT for actors, scenes and screens)

An actor kind is named everywhere by its module path, `actors/player`: in
block dropdowns, in each placement of a `.scene` or `.screen`, in a Viewport's
camera values, in the type the running game gives each actor, and in the
member block types minted from it (`world_get_ActorsPlayer_IdProperty`). A
rename moves the file, so every one of those has to be found and rewritten
(FILES.md, "Rename means the THING"). That means opening every workspace, scene
and screen in the project, and any place the walk does not know about breaks
silently; the camera did.

## The model

A kind is named by the id Codebridge already gives its file. The id is in
the project's manifest, `source.files[id]`, beside the file's name and
folder, and it does not change when the file is renamed or moved.

- **References hold the id.** A dropdown's value, a placement's `type`, a
  camera value, a property of type actor: each stores the file id, not
  the path.
- **The running game uses it.** An actor's type is its kind's file id, so
  `every ⟨Player⟩` is `world.actors.ofType('k3f9a2c1')`, and a scene's
  placements are loaded as stored, with nothing to translate.
- **Member block types are minted from it.**
  `world_get_K3f9a2c1_IdProperty`. A rename no longer changes a block type.
- **Names come from the manifest.** A dropdown, the Scene Editor and an error
  message say a kind's name by looking its id up in `source.files` and
  titling the file's stem, which a rename keeps in step with the declared
  name. No file is opened to say what a kind is called.
- **A rename rewrites one file**: the kind's own, for its declared name, and
  the manifest entry, for its file name. Nothing that refers to it changes.

What this leaves open, and does not have to build now: since every name is in
the manifest, a project can be opened without reading its scenes, and a scene
read only when the game loads it.

## Where ids come from

An id the lab makes is random, never a count: a letter followed by
characters of `crypto.randomUUID()`, so it is never handed out twice and a
reference to a deleted kind is never inherited by a new one.

Codebridge does not need its ids to count. Its schema takes any string
(`FileIdSchema` is `z.string()`), it keys, lists and compares them and does
nothing else, and the server stores a source without reading them.
`getNextFileId`, the highest integer id plus one, is the one thing that
assumes integers, and it skips ids that are not. A file made through
Codebridge's own `createFile` or upload still gets an integer; because a
random id holds a letter, the two never collide.

- **A new file** the lab makes (`projectWrite`, `files/newThing`) gets a
  random id.
- **The starter project and fixtures** are written by path for people to
  read. `buildProject` already numbers their files, and keeps doing so, so
  a test's ids do not change between runs; it also rewrites each path
  reference in their contents into the id it gave that file (constants.ts,
  `buildProject`).
- **A stock import** gives the imported files fresh random ids. A stock
  thing that refers to another (a stock screen placing a stock actor) is
  written by its stock path, and the import rewrites that into the id the
  imported file got, as it already walks what a stock actor depends on
  (`importStockActor`).
- **A lesson's check** reads files by path. It finds a kind's id through the
  manifest when it needs to recognize a reference.

## Decisions to take

- **What a reference to a missing id does.** A deleted kind leaves its
  references naming nothing. Proposed: as a missing layer or scene does now,
  the game stops with an error that says which reference and what kinds
  there are; the Actor Palette's Delete already lists the uses first
  (`files/actorUses`).
- **Copying a scene or screen to another project.** Its references are ids of
  the old project. Proposed: OPEN until the lab can do it at all.

## Scope

Actors first. Scenes, screens and effects are referred to by path in the same
way (the World's starting scene, `start scene`, `show screen`, `add effect`) and
take the same change after it, which also settles what a name such as
`start scene "Level Two"` matches. Sprites and sounds are named by file name;
whether they follow is not decided. Rules are named by their declared name
and have their own rename (`blockly/renameRule`); they are out of scope.

## Order of work

1. Random ids for the files the lab makes, and the manifest lookups: a
   kind's file, path and name from its id, and the reverse.
2. The runtime: an actor's type is the id; `ofType`, placement loading and
   errors use it.
3. The generator and the dropdowns store and emit ids; member block types
   are minted from the id.
4. `buildProject`, the stock imports and the lesson checks translate paths
   into ids.
5. The rename stops rewriting references to a kind; the reference walk
   remains for scenes, screens and effects until they move too.

No migration: the lab has not shipped.

## Cost

Code that writes or reads an actor path is in about 40 source files, and
about 170 test files and 60 places in the lessons name one. Most change from
writing a path to writing an id, or looking one up.

## As built

Actors, Dec 2026; scenes and screens followed (below).

- **The id table.** `projectFiles` adds one entry, `.ids` (`FILE_IDS`),
  holding every file's path by id, sorted so the same project gives the same
  text (`runtime/fileIds`). A place's picture is left out of it, as it is
  left out of the files. `refFor(files, path)` and `pathFor(files, ref)` read
  it; `refAt` and `pathAt` do the same from a `MultiFileSource`. A map of
  files with no table, which only a test writes, names each kind by its path.
- **The generator passes ids through.** Dropdown values are ids
  (`projectActorOptions`), so `ofType`, `world.define`, `acts like` and the
  imports are emitted with the id as written. The compiler resolves an import
  that is an id to its file (`virtualFsPlugin`), so no id is turned back into
  a path in generated code. An actor's own `OwnMeta.modulePath` is its id,
  and its member block types are minted from it: `world_get_F2_IdProperty`
  for the file numbered 2. `pathSlug` puts a letter before a slug that would
  begin with a digit.
- **Installed for code with no files in hand.** `refreshProjectDropdowns`
  installs the table (`setProjectFileIds`); `projectRef` and `projectPath`
  read it, for the generator and the blocks' extensions.
- **New ids are random.** `newFileId`, an `f` and twelve hex digits, for
  every file the lab writes: an import, a new file, a sheet, a place's
  picture. `buildProject` still numbers a starter's files, so a test's ids are
  the same between runs.
- **Path to id, once.** `files/referByIds` rewrites each actor's references
  by path into its id, with the rename's own walk (`renameReferences`). It
  runs at the end of `buildProject`, of `importStockActor` and
  `importStockScene`, of `enhanceWith`, and of the fixtures that write a screen
  after their imports. The walk now covers all of an actor's data, its
  drawing and steps included, and every member block prefix (`emit`, `cut`,
  `add`, `remove`, `clear`).
- **A rename touches one file.** `renameThing` no longer walks the project
  for an actor; it still does for a scene, a screen, an effect and an asset.
- **Readers.** The Scene Editor, the Actor Editor, the Actor Switcher, the
  drawing readers, `actorUses`, the Delete handler, the Camera Follow,
  Scoreboard and Types Out Text enhancements, and the lesson checks resolve
  an id where they had a path.

OPEN:

- A placement of a deleted kind stops the load with the engine's existing
  "scene references unregistered actor type" error, which names the id rather
  than the kind; `every ⟨deleted⟩` finds none, and a field naming one is a
  compile error naming the id. None of these says the kind's name.
- A lesson's unlock that grants an actor's own block by type
  (`world_set_ActorsProgressBar_FractionProperty`, `adventure/tasks`) names
  a path-minted type no project has now; it grants nothing, which its comment
  says it never did.
- Copying a scene or screen to another project, as proposed.

## Scenes and screens, and names in the manifest (BUILT)

A scene and a screen are named by id as an actor is: the World's starting scene,
`start scene`, `show screen`, a Viewport's scene. `start scene` shows a dropdown of
the scenes by name whose value is the id. A string block in its place is a
name: the game finds the scene called that and loads it by its id, and stops
with an error naming the scenes there are when none is called that
(`World.sceneKeyFor`).

To say a name without opening the file, the manifest carries it. Each file's
entry holds its id, its file name and the name of the thing it declares —
"Level Two" beside `levelTwo.scene` — written whenever the declaration
changes (a rename, a new file, an import). The id table `projectFiles`
makes then holds names as well as paths, and a dropdown, a lookup by name
and the game's table of scenes are all built from the manifest alone.

That is the step toward loading less: with every scene's id and name known
up front, a scene need not be compiled or loaded until the game loads it, and
other content can follow later.

Decided: the name is kept on Codebridge's file record, an optional `title`
in `ProjectFileSchema` that every other lab may ignore; parsing a source on
load and on save drops a key the schema does not list.

### As built

- **Titles.** `files/titles.titled` sets each file's `title` to the name its
  contents declare, reading a file only when its record changed. Every World
  component reads and writes its project through `useWorldSources`, which
  titles each write; `buildProject` titles a starter. The id table holds
  each file's name beside its path (`nameFor`, `idsNamed`): the record's
  `title`, or, for a file added since the last write and so without one,
  the name its contents declare (`titleOf`). Both give the same name, so
  the write that titles a file leaves the table, and the game, alone.
- **Scenes and screens by id.** The scene and screen registries are keyed by
  id, and their dropdowns are labeled by name (`projectPlaceNames`,
  `placeName`). The world module registers each with its name,
  `world.defineScene(id, scene, "Level Two")`; `show screen`, `start scene` and
  the World's starting scene hold the id. `World.sceneKeyFor` finds a scene by
  id, then by name, then by the last part of its key.
- **Path to id.** `referByIds` covers scenes and screens, leaving a screen's
  own block types alone: they are minted from its path, the Main Screen's
  never moves, and another screen's are only in its own file, which a rename
  rewrites (`ownTypesRenamed`). Nothing else changes on a rename.
- `importStockScene` hands back the new file's id, as `importStockActor` does.

OPEN:

- Every scene is still compiled and registered with the game up front;
  loading one only when the game asks is the next step the manifest allows.
- Effects are still named by path, and sprites and sounds by file name.
