# Plan: build a scene only when the game loads it

STATUS: BUILT, December 2026.

A project's scenes and screens are named by file id, and the manifest holds
each one's name beside its id (KIND_IDS_PLAN.md). The editor can list, name
and picture every scene without reading one (THUMBNAIL_CACHE_PLAN.md). The
game cannot: the world module imports every scene, so every edit to any scene
rebuilds one bundle holding all of them. This plan takes the scenes out of the
bundle, so a scene is data the game asks for, and a scene's edit no longer
compiles anything.

## What exists

- **One request for everything.** Codebridge keeps a project as one
  sources file, `/v3/sources/<channel>/main.json`; every file's contents
  arrive together. Fetching a scene only when it is needed would take a
  storage change in Codebridge; nothing here depends on one.
- **Every scene is a module.** The world module emits, for each scene and
  screen, `import M from "<id>"`, `world.define` for each kind it places, and
  `world.defineScene(<id>, M, "<name>")` (`domainBlocks`, `registered`). The
  compiler loads a `.scene` as JSON into the bundle (`virtualFsPlugin`).
- **One bundle, cached whole.** esbuild emits one module; any changed input
  is a new key (`compile/buildCache`). Generated JavaScript is cached per
  file (`runtime/generatedFiles`), so a scene edit regenerates nothing but
  still rebundles.
- **Loading is synchronous.** `World.loadScene(scene)` and
  `World.showScreen(key)` return the actors they placed, and the code after
  `start scene` reads them on the same tick.
- **A scene can have code.** A `.scene` is placements plus, sometimes, a
  workspace of its own, its effects, and on a placement blocks, a camera or
  effects; all of it generates the module's `sceneData.script`
  (`assembleSceneModule`). A `.screen` is the same, with its own values and
  events besides.

## Measurements

The `many-scenes` scenario is Depths with 49 more levels of 200 placements
each (`fixtures/manyScenes`). Timed in headless Chromium on the dev server,
from the `world:` performance marks (`WorldRuntimeContext`); an edit is a
rename of the Main Screen, which rebuilds the bundle as a scene edit does.
Milliseconds, the middle of three runs.

                        Depths    Many Scenes
    bundle               196 KB     4.1 MB
    first load:
      generate              226        268
      compile              1855       2318
      start                 231        380
    each edit:
      generate                6         59
      compile               875       2668
      start                 170        491
    JS heap               188 MB     239 MB

Gathering assets runs beside the bundling and takes about 0.2 s in both, so
an edit's compile is the bundler's. Each scene of 200 placements adds about
36 ms to every edit's compile, 6 ms to its start and 80 KB to the bundle.
The first load gains less, since loading esbuild itself dominates it.

What this says:

- A project the size of today's lessons, a handful of scenes, pays a few
  hundred milliseconds per edit for its scenes; 50 large ones pay nearly two
  seconds.
- Every scene edit compiles today, whatever the project's size: a scene's
  contents are in the project's signature. Depths pays 0.9 s for moving one
  actor; a scene sent as data would pay nothing to bundle. That, more than
  size, is the case for step 2.

## Design

1. **Measure first.** Done; above.
2. **A scene's placements travel as data; its code stays compiled.** The
   compiler is given each scene cut to what its code is generated from
   (`sceneScript`): nothing for a scene without code, and for one with code,
   that code and every placement's id, since a block may name one. The
   world module registers `world.nameScene(<id>, "<name>")`, and imports a
   scene's cut module, for `M.script`, only when the scene has code: the bundler
   pays about 40 ms a module however small, so fifty empty ones would cost
   two seconds an edit. The host sends the scenes'
   placements beside the bundle, keyed by id, and `nameScene` joins the two.
   Every actor kind the project holds was already defined, so the kinds a
   scene places need not be.
3. **Screens stay in the bundle, their placements do not.** A screen's code
   is compiled as now; its placements travel with the scenes. Screens are few
   and their code is what costs.
4. **Loading stays synchronous.** Every scene is in the sandbox before the
   first frame, so `start scene` finds one at once. What is saved is the
   compile, not the transfer: the data was already in the one sources file.
5. **Later, and not here: true laziness.** Once Codebridge can store a file
   apart from `main.json`, the host can send a scene on first load, and
   `start scene` becomes a wait. That changes what a block after it may assume,
   and needs its own plan.

## Steps

1. The 50-scene fixture and its timings, recorded here. Done.
2. Scenes as data. Done; as built below.
3. A scene-only change reloads without compiling. Done; as built below.
4. Screen placements the same way; screen code unchanged. Done; as built
   below.
5. The thumbnail sandbox (`getActorInfo`) needs no compile for a placement
   edit. Done before this plan, and kept; as built below.

## As built

- **The cut.** `runtime/projectScenes`: `sceneScript` is what compiles,
  `compiledFiles` hands the generator and the compiler every file with its
  scenes cut, and `projectScenes` is the placements, without their code, by id.
  `projectSignature` reads a scene through `sceneScript`, so a move, a property
  change, or an add on a scene without code leaves it unchanged.
- **The lending.** `WorldBuilder.lendScenes`, beside `lendStorage`: the
  preview lends the scenes while it imports a game or a check
  (`worldPreviewWorkerManager.importLent`), since `nameScene` reads them as
  the module is evaluated. A scene not lent, as in the thumbnail compile, is
  an empty one.
- **A scene-only change.** `WorldRuntimeContext` keeps the bundle it loaded
  and the scenes it lent. When only the scenes change, it loads a fresh
  instance of the same bundle with the new scenes
  (`reloadScenes`); the preview reconciles it against the running game, as
  after any rebuild, so the change is patched in live or the game restarts.
  A compile under way lends whatever scenes are current when it loads, so the
  reload stands aside for it.
- **The generator** no longer reads what a scene places
  (`moduleOptions.sceneActorTypes` is gone). The generation environment keeps
  which scenes there are and which have code (`scriptedScenes`,
  `moduleOptions.sceneHasScript`), so a scene gaining or losing its code is the
  one scene edit that regenerates the world module.
- **The test compiler** (`__tests__/support/compileProject`) cuts and lends
  as the lab does.
- **Screens.** `screenScript` is what of a screen compiles: everything but
  its placements, and of each placement its id, kind, blocks, camera and
  effects, which is all the generator reads of one. Its top-level keys are
  sorted, since the scene editor writes them in its own order. `projectScenes`
  lends each screen's placements by its id. `WorldBuilder.defineScene` takes
  the lent placements in place of the compiled ones, so a screen the game
  shows is whole when registered; the Main Screen, never registered, is
  loaded as `world.loadScreen(world.lentScreen(<id>, mainScene))`.
  `scenesSignature` reads a screen's placements alone, so a change to them
  reloads as a scene's does, and a change to its code only compiles.
- **Thumbnails.** The manifest compile already stubs every scene and screen
  (`thumbnailManifest.manifestFiles`): a scene keeps its own workspace, a
  screen all but its placements, and no placement is kept at all, since the
  manifest draws placements from its request. A placement edit leaves its
  inputs as they were and the build cache answers it. Its own cut is kept
  rather than `compiledFiles`: it compiles from its own entry, so it would
  share no bundle with the game, and `sceneScript` keeps a scripted scene's
  placement ids, which would make adding a placement compile it.

## Measured, as built

The same runs as above, each edit timed alone from its own marks (a compile
superseded before it finishes leaves no `compile-done`, so pairing the
n-th start with the n-th end across several edits misreads).

                                  before        after
    Many Scenes bundle               4.1 MB       154 KB
    Depths bundle                  196 KB       149 KB
    Many Scenes, an edit elsewhere:
      compile                        2668          950
      start                           491          220
    A scene edit, Enter to the game
    restarted (300 ms debounce in):
      Depths                        ~1400         1000
      Many Scenes                     ~3500         1100

A scene edit compiles nothing: the compile marks do not move, and the preview
imports the same bundle afresh (`?restart=`). Meteors, the one scenario
whose scene has code, runs its placements' scripts as before.

A screen edit is the same: in Depths, a property of the Main Screen's
Viewport, which has a stored camera and so code, changed in the
inspector, compiles nothing and is applied live.

Moving a placement on Depths' scene sends the game no compile, and sends the
thumbnail sandbox the same inputs it had on load, which the build cache
answers.

## Tests

- `projectScenes.test`: what compiles is unchanged by a move, with and
  without code; only a scene with code is imported; what is lent is the placements by id; `nameScene` joins them
  and finds a scene by name; a scene not lent is empty.
- `projectScenes.test`, for screens: what compiles is unchanged by a move,
  by what a placement with code is set to, and by key order; what is lent
  is the placements by id; a registered screen takes them and keeps its
  script.
- `screensCompile.test`: a shown screen's placements are not in the
  bundle and arrive whole.
- `projectSignature.test`: moving a placement, on a scene or a screen,
  leaves the signature alone.
- Fixtures run as before, in tests and in the browser (Depths, Breakout).

OPEN:

- A scene with code still compiles when a placement is added or removed,
  since its code may name one.
- A scene edit restarts the game rather than patching it live; whether the
  scene editor's live edit can be reused for this is open.
- The mock backend cannot keep Many Scenes' sources in localStorage (quota);
  only the scenario's saving is affected.
- Adding, removing or changing the kind of a screen's placement still
  compiles, since the screen's code may name it.
