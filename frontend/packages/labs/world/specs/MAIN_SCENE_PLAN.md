# Plan: the main scene (SCENE_FIRST.md, step 2)

STATUS: BUILT, less the migration of `create actor in scene` and the starter's
level, and seen in the browser in November 2026, where what still holds
worked; the rest is superseded (WORLD_AS_DATA_PLAN.md). The second build step of
specs/SCENE_FIRST.md, after specs/SCENE_SCRIPTS_PLAN.md: every world has a main
scene, held in its own file; opening a world opens the scene editor on it, with
the world's workspace one switch away; the world's properties are set with
nothing selected. The working record, as the first step's was: the plan
before building, each commit as it lands, and what was decided or learned.

## What is being built

- **The main scene, in the world's file.** A `.world` gains a `scene` beside its
  `blocks`: the same shape a `.scene` holds — size, tile, placements each with
  an optional workspace. The generator compiles it into the world module and
  loaded it after the world's own rows, so it drew over whatever `start scene`
  rows placed. (Since reversed: it loads BEFORE the rows, so a row can name
  a placement — specs/SCENE_BEFORE_ROWS_PLAN.md.) A world with no `scene`, or
  an empty one, compiles as it did.
- **The world editor.** Opening a `.world` opens the scene editor on its main
  scene. A switch at the top shows two views of the one file: Scene, the canvas,
  palette and inspector; World, today's Blockly workspace. Both write the
  same file, and neither loses what the other holds.
- **The world's properties on empty selection.** The inspector, with nothing
  selected, shows the world's name and the properties its `define property`
  rows declare, with their starting values as fields. A change writes the
  row's DEFAULT in the workspace's serialization.
- **A placement's workspace in the main scene** is the same third view step 1
  built, with the world's own drawer at home.

## Decisions taken before building

- **A top-level `scene` key, not a field on `define world`.** SCENE_FIRST.md
  said the arrangement lives on the root block as a field value, as
  `create actor in scene` stores its own. Read against the editor's shape —
  two views over one document, the Scene view holding no Blockly instance —
  a field would put a JSON blob on a block that has no use for it, and
  Blockly would need a field type only to keep it through a save. Blockly's
  workspace loader ignores keys it has no serializer for, so `scene` beside
  `blocks` costs the world's workspace nothing; what it costs is that the
  file editor must carry the key through its own saves, which is one merge
  at the one place it reads a workspace back. SCENES.md §1's constraint — the
  arrangement of a world's own actors lives in the world's file — holds.
- **The main scene loads after the world's rows.** (REVERSED since, for the
  reason this paragraph did not weigh: a row could not name a placement.
  specs/SCENE_BEFORE_ROWS_PLAN.md.) `use rule` must precede any
  load, and the rows chained under `define world` may hold `start scene`s of
  their own; the main scene's load is emitted after the whole root chain, so
  rules are in force and the main scene draws over a loaded level, which is
  what a readout over a level wants. Its script binds `placed` and `scene` as
  a `.scene`'s does, through the same generator helper.
- **A placement's script in the main scene is at home in the world.** Its
  palette hoists the world's own drawer (`ownSceneModule` is the world's
  path), so a placed button may add to the world's score.
- **The scene view is the door.** A `.world` opens in Scene view, whatever
  opened it. A block that opens the world file lands there too; the World
  view is one click.
- **The thumbnail manifest stubs the world's scene as it stubs a `.scene`.**
  Otherwise every placement edit in the main scene would recompile the
  manifest, which stubbing existed to prevent.
- **Not in this step.** Migrating `create actor in scene` into the main scene,
  and moving the starter project's level into its main scene: content, after
  the mechanics work. Layers, backgrounds, the camera and the Viewport are
  steps 3 and 4.

## Order of work

1. Generator: `scene` in a `.world`, compiled and loaded; the manifest stub;
   tests through the generated text and through a compiled project.
2. Editor: the file editor keeping `scene` through a save; the world editor
   with its two views; the scene editor over a document rather than a file;
   the config routing; tests with the heavy halves mocked.
3. The world's properties on empty selection.
4. Specs: SCENE_FIRST.md brought in step.

## Commits

- `35468572937` — this plan.
- `d59021f0ef8` — generator: a world's `scene` compiled into its module and
  loaded after the world's rows; the manifest stubs its placements.
- `843893ad6d6` — editor: the world editor with Scene and World views over
  one file; the scene editor over a document adapter; the Blockly editor
  keeping a file's other keys through a save; worlds routed to it.
- `a073df9206f` — the world's name and properties on empty selection
  (`WorldInspector`, `worldProperties`).

## Learned while building

- **A world with a main scene and no `start scene` row is a world the starter
  project is not yet.** The mechanics work on any world; the starter still
  loads `scenes/level1`. Moving its level into the main scene is content, and
  the fixtures test pins the files a starter holds, so it is a change of
  its own.
- **Two views, one file, and the ref beside the state.** The scene editor
  writes from a ref of the last file text, since several commits may land
  in one tick, and keeps a state beside it for what is drawn from the file
  rather than from the scene — the world's header. The world editor holds
  the file too, so the view that mounts next opens on what the other last
  wrote.
- **A miss must not be a rewrite.** The first `writeWorldPropertyDefault`
  re-stringified the file even when no row matched, which pretty-printed a
  compact file and made "unchanged" false; a change now says whether it
  changed anything.
- **The test project needs a world file to name the world's module.** The
  scene editor test's mocked project had only a scene; the world adapter
  strips `.world`, so opening a world under a scene's file id kept the scene's
  path. The mocked project gained a `worlds/main.world`.
