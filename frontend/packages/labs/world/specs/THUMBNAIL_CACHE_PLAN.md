# Plan: pictures kept in the project (BUILT)

An actor's picture is drawn by the sandbox after each compile and held in
memory (`blockly/actorThumbnails`), so every load draws every actor again,
and a palette or a dropdown opened before the first compile shows names. A
scene's or a screen's picture is a text file of a data URL beside it
(`sceneEditor/placePicture`), written only when the scene editor draws that
place, so a place never opened has none.

## The model

Every actor, scene and screen has a picture kept in the project as an uploaded
PNG, the same as any image a learner uploads: a file record whose `url` is
the project's asset store, hidden from every list, following its owner
through a rename or a delete as a `.sheet` follows its image
(`files/companions`).

- **Found by id.** The asset's file name is made from the owner's file id,
  `picture-<id>.png`, so anything holding a reference (specs/KIND_IDS_PLAN.md)
  knows the picture's URL without reading the project.
- **Known to be current.** The record keeps a fingerprint of what the
  picture was drawn from. A picture whose fingerprint matches is shown as it
  is; one that does not, or is missing, is drawn again.
- **Drawn behind the learner's back.** When the world has compiled, the lab
  asks the sandbox for the pictures that are missing or stale, and uploads
  each. A scene or a screen is drawn the way an actor is: the thumbnail
  manifest (`runtime/thumbnailManifest`) imports it beside the actors, and
  the sandbox's thumbnail renderer places it in a throwaway world, apart
  from the running game, and draws one frame of it (`driver/frameThumbnail`).
- **Uploaded when it settles.** A scene being edited changes on every stroke;
  its picture is uploaded when the learner leaves it, not on each change.

## What a fingerprint covers

- **An actor:** its file, the files it acts like, the project rules whose
  traits they elect, and the images they name. A built-in rule ships with the
  lab and cannot change under a picture. A rule that only another rule
  requires, or one that reaches the actor without a trait, is not covered;
  the picture catches up when the actor next changes.
- **A scene or a screen:** its file, and the fingerprints of the actors it
  places.

## What uses the pictures

- The actor dropdowns, the palettes and the Actor Switcher, at once on load.
- `start scene` and `show screen`: the chosen place's picture beside its name,
  and the field opening the Scenes or Screens picker instead of a menu, as
  `set sprite`'s opens the picture picker (`extensions/spritePickField`).
  The picker offers New scene or New screen; the screen picker keeps Import.
- The Scenes and Screens pickers.

## Order of work

1. The picture records: name, fingerprint, upload, and following an owner.
   `.picture` text files are removed (no migration: the lab has not
   shipped).
2. Actors: cached pictures shown on load; missing and stale ones drawn
   after the compile and uploaded.
3. Scenes and screens drawn by the sandbox.
4. The `start scene` and `show screen` fields and their pickers.

## Decisions to take

- **Where a project has no asset store** (a level's start sources, a test,
  a read-only view), a picture cannot be uploaded. Proposed: draw it, show
  it for the session, and keep nothing.
- **Pictures of the starter and the stock shelf.** Proposed: drawn on first
  load like any other; shipping them pre-drawn is a later saving.

## As built

Dec 2026, in the order above.

- **Records.** `pictures/pictureFiles`: a `.picture` record beside its
  owner, `url` the asset, `contents` the fingerprint (`pictures/fingerprint`,
  two 32-bit FNV-1a hashes). The record is left out of the files the
  compiler sees, the id table, the project's signature (so keeping one does
  not restart the game), the preview's assets and every list of images
  (`isPicture`). The upload's address is `/v3/assets/<channel>/picture-<id>.png`
  with `?v=<fingerprint>` after it, so a browser holding an old picture asks
  again.
- **The keeper.** `pictures/PictureKeeper`, mounted once beside the layout.
  On load it shows the kept pictures, and an actor's in every dropdown and
  palette before the first compile. Once the world has compiled and the
  project has been still for three seconds, it draws what is missing or
  stale and uploads it; uploading when the project is still rather than when
  a scene is left was simpler and keeps no more than one upload per pause.
  Where there is no channel, or the project is read-only, a picture is shown
  for the session and nothing is kept (`pictures/pictureRegistry`).
- **Scenes and screens.** The sandbox draws each placement as it draws an
  actor (`ActorInfo.placements`), and `pictures/drawPlace` lays them out where
  the place puts them, back layer first, over its color. Docking, backgrounds
  and effects are not drawn. The scene editor's own drawing is the better
  picture and is offered to the keeper whenever the editor draws
  (`setDrawnPicture`), so a place that has been opened keeps that one.
- **The fields.** `blockly/fields/placeField`: a dropdown that draws the
  chosen place's picture inside the field, ahead of its name, in a field
  taller than a line of words, shaped like the place. Pressed anywhere it
  opens the Scenes or Screens picker (`pictures/PlacePicker`, mounted once, so
  a field in any editor has it); New makes a place unopened and chooses it,
  and the screen picker keeps Import. `start scene`'s `world_scene_name` and
  `show screen` use it.
- **Random ids, everywhere the lab makes a file.** Codebridge's
  `createNewFile` numbers a file one past the highest id; the file acts now
  give what it adds a random id (`projectWrite.withRandomIds`).

A deleted owner's image is removed from the asset store, from the tree's
delete and the palette's alike (`config.reconcileSource` tells
`PictureKeeper`). A version restored afterward brings back a record whose
image is gone; every kept image is tried once a session, and one that does
not load is drawn again as if stale.

OPEN:

- Nothing yet ships the starter's and the stock shelf's pictures pre-drawn.
