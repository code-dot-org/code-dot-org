# Plan: build a map only when the game loads it

STATUS: PROPOSED, December 2026.

A project's maps and screens are named by file id, and the manifest holds
each one's name beside its id (KIND_IDS_PLAN.md). The editor can list, name
and picture every map without reading one (THUMBNAIL_CACHE_PLAN.md). The
game cannot: the world module imports every map, so every edit to any map
rebuilds one bundle holding all of them. This plan takes the maps out of the
bundle, so a map is data the game asks for, and a map's edit no longer
compiles anything.

## What exists

- **One request for everything.** Codebridge keeps a project as one
  sources file, `/v3/sources/<channel>/main.json`; every file's contents
  arrive together. Fetching a map only when it is needed would take a
  storage change in Codebridge; nothing here depends on one.
- **Every map is a module.** The world module emits, for each map and
  screen, `import M from "<id>"`, `world.define` for each kind it places, and
  `world.defineMap(<id>, M, "<name>")` (`domainBlocks`, `registered`). The
  compiler loads a `.map` as JSON into the bundle (`virtualFsPlugin`).
- **One bundle, cached whole.** esbuild emits one module; any changed input
  is a new key (`compile/buildCache`). Generated JavaScript is cached per
  file (`runtime/generatedFiles`), so a map edit regenerates nothing but
  still rebundles.
- **Loading is synchronous.** `World.loadMap(map)` and
  `World.showScreen(key)` return the actors they placed, and the code after
  `load map` reads them on the same tick.
- **A screen has code.** A `.screen` is placements plus a workspace that
  generates JavaScript; a `.map` is placements alone.

## Measurements

The `many-maps` scenario is Depths with 49 more levels of 200 placements
each (`fixtures/manyMaps`). Timed in headless Chromium on the dev server,
from the `world:` performance marks (`WorldRuntimeContext`); an edit is a
rename of the Main Screen, which rebuilds the bundle as a map edit does.
Milliseconds, the middle of three runs.

                        Depths    Many Maps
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
an edit's compile is the bundler's. Each map of 200 placements adds about
36 ms to every edit's compile, 6 ms to its start and 80 KB to the bundle.
The first load gains less, since loading esbuild itself dominates it.

What this says:

- A project the size of today's lessons, a handful of maps, pays a few
  hundred milliseconds per edit for its maps; 50 large ones pay nearly two
  seconds.
- Every map edit compiles today, whatever the project's size: a map's
  contents are in the project's signature. Depths pays 0.9 s for moving one
  actor; a map sent as data would pay nothing to bundle. That, more than
  size, is the case for step 2.

## Design

1. **Measure first.** Done; above.
2. **Maps travel as data.** The world module registers a map by id and
   name only, `world.defineMap(<id>, "<name>")`. The host sends the maps'
   contents beside the bundle, keyed by id, in the message that starts the
   game, and again alone when one changes. A map edit then swaps data, as an
   image change already does, without a compile. Every actor kind the
   project holds is defined, not only the placed ones, since which kinds a
   map places is no longer known to the bundle.
3. **Screens stay in the bundle, their placements do not.** A screen's code
   is compiled as now; its placements travel with the maps. Screens are few
   and their code is what costs.
4. **Loading stays synchronous.** Every map is in the sandbox before the
   first frame, so `load map` finds one at once. What is saved is the
   compile, not the transfer: the data was already in the one sources file.
5. **Later, and not here: true laziness.** Once Codebridge can store a file
   apart from `main.json`, the host can send a map on first load, and
   `load map` becomes a wait. That changes what a block after it may assume,
   and needs its own plan.

## Steps

1. The 50-map fixture and its timings, recorded here. Done.
2. `World.defineMap(key, name)` with contents supplied by
   `World.supplyMaps(byId)`; the generator stops importing maps and
   defines every kind.
3. The host's start message carries the maps; a map-only change sends
   `supplyMaps` and restarts the scene without compiling.
4. Screen placements the same way; screen code unchanged.
5. The thumbnail sandbox (`getActorInfo`) takes the same data, so drawing a
   place needs no compile either.

## Tests

- The world module names no map file and imports no `.map`.
- A map edit changes the maps sent and not the bundle's key.
- `load map` by id and by name finds a supplied map; one never supplied
  is the same error as an unknown name.
- Fixtures run as before, in the browser (Depths, Breakout).

OPEN:

- Whether a map-only change can keep the running scene, as the map editor's
  live edits do, or must restart it.
- How much of an edit's start would remain once no compile precedes it:
  the scene still reloads unless the map editor's live edit is reused.
