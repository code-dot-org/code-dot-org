# Plan: naming a kind by its file id (PROPOSED)

An actor kind is named everywhere by its module path, `actors/player`: in
block dropdowns, in each placement of a `.map` or `.screen`, in a Viewport's
camera values, in the type the running game gives each actor, and in the
member block types minted from it (`world_get_ActorsPlayer_IdProperty`). A
rename moves the file, so every one of those has to be found and rewritten
(FILES.md, "Rename means the THING"). That means opening every workspace, map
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
  `every ⟨Player⟩` is `world.actors.ofType('7')`, and a map's placements are
  loaded as stored, with nothing to translate.
- **Member block types are minted from it.** `world_get_K7_IdProperty`.
  A rename no longer changes a block type.
- **Names come from the manifest.** A dropdown, the Map Editor and an error
  message say a kind's name by looking its id up in `source.files` and
  titling the file's stem, which a rename keeps in step with the declared
  name. No file is opened to say what a kind is called.
- **A rename rewrites one file**: the kind's own, for its declared name, and
  the manifest entry, for its file name. Nothing that refers to it changes.

What this leaves open, and does not have to build now: since every name is in
the manifest, a project can be opened without reading its maps, and a map
read only when the game loads it.

## Where ids come from

- **A new file** gets the next id from `getNextFileId`, as now.
- **The starter project and fixtures** are written by path for people to
  read. `buildProject` already numbers their files; it also rewrites each
  path reference in their contents into the id it gave that file
  (constants.ts, `buildProject`).
- **A stock import** gives the imported files fresh ids. A stock thing that
  refers to another (a stock screen placing a stock actor) is written by its
  stock path, and the import rewrites that into the id the imported file got,
  as it already walks what a stock actor depends on (`importStockActor`).
- **A lesson's check** reads files by path. It finds a kind's id through the
  manifest when it needs to recognize a reference.

## Decisions to take

- **An id used again after a delete.** `getNextFileId` is the highest id
  plus one, so deleting the newest file and making another gives the new
  one the deleted file's id, and every reference left to the deleted kind
  now names the new one. Proposed: deleting a kind clears its references,
  which the Actor Palette's Delete already finds and reports
  (`files/actorUses`), so no reference to a deleted id is left to be picked
  up. Alternatively, the lab keeps the highest id it has handed out and
  allocates past it, which needs somewhere in the project to keep that number.
- **What a reference to a missing id does.** Proposed: as a missing layer or
  map does now, the game stops with an error that says which reference and
  what kinds there are.
- **Copying a map or screen to another project.** Its references are ids of
  the old project. Proposed: OPEN until the lab can do it at all.

## Scope

Actors first. Maps, screens and effects are referred to by path in the same
way (the World's starting map, `load map`, `show screen`, `add effect`) and
take the same change after it, which also settles what a name such as
`load map "Level Two"` matches. Sprites and sounds are named by file name;
whether they follow is not decided. Rules are named by their declared name
and have their own rename (`blockly/renameRule`); they are out of scope.

## Order of work

1. The manifest lookups: a kind's file, path and name from its id, and the
   reverse.
2. The runtime: an actor's type is the id; `ofType`, placement loading and
   errors use it.
3. The generator and the dropdowns store and emit ids; member block types
   are minted from the id.
4. `buildProject`, the stock imports and the lesson checks translate paths
   into ids.
5. The rename stops rewriting references to a kind; the reference walk
   remains for maps, screens and effects until they move too.
6. Delete clears a kind's references.

No migration: the lab has not shipped.

## Cost

Code that writes or reads an actor path is in about 40 source files, and
about 170 test files and 60 places in the lessons name one. Most change from
writing a path to writing an id, or looking one up.
