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
  `every ⟨Player⟩` is `world.actors.ofType('k3f9a2c1')`, and a map's
  placements are loaded as stored, with nothing to translate.
- **Member block types are minted from it.**
  `world_get_K3f9a2c1_IdProperty`. A rename no longer changes a block type.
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
  references naming nothing. Proposed: as a missing layer or map does now,
  the game stops with an error that says which reference and what kinds
  there are; the Actor Palette's Delete already lists the uses first
  (`files/actorUses`).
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

1. Random ids for the files the lab makes, and the manifest lookups: a
   kind's file, path and name from its id, and the reverse.
2. The runtime: an actor's type is the id; `ofType`, placement loading and
   errors use it.
3. The generator and the dropdowns store and emit ids; member block types
   are minted from the id.
4. `buildProject`, the stock imports and the lesson checks translate paths
   into ids.
5. The rename stops rewriting references to a kind; the reference walk
   remains for maps, screens and effects until they move too.

No migration: the lab has not shipped.

## Cost

Code that writes or reads an actor path is in about 40 source files, and
about 170 test files and 60 places in the lessons name one. Most change from
writing a path to writing an id, or looking one up.
