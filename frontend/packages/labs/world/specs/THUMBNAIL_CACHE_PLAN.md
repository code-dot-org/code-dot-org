# Plan: pictures kept in the project (PROPOSED)

An actor's picture is drawn by the sandbox after each compile and held in
memory (`blockly/actorThumbnails`), so every load draws every actor again,
and a palette or a dropdown opened before the first compile shows names. A
map's or a screen's picture is a text file of a data URL beside it
(`mapEditor/placePicture`), written only when the map editor draws that
place, so a place never opened has none.

## The model

Every actor, map and screen has a picture kept in the project as an uploaded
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
  each. A map or a screen is drawn the way an actor is: the thumbnail
  manifest (`runtime/thumbnailManifest`) imports it beside the actors, and
  the sandbox's thumbnail renderer places it in a throwaway world, apart
  from the running game, and draws one frame of it (`driver/frameThumbnail`).
- **Uploaded when it settles.** A map being edited changes on every stroke;
  its picture is uploaded when the learner leaves it, not on each change.

## What a fingerprint covers

- **An actor:** its file, the files it acts like, and the images they name.
  A rule whose change alters how the actor is drawn is not covered; the
  picture catches up when the actor next changes.
- **A map or a screen:** its file, and the fingerprints of the actors it
  places.

## What uses the pictures

- The actor dropdowns, the palettes and the Actor Switcher, at once on load.
- `load map` and `show screen`: the chosen place's picture beside its name,
  and the field opening the Maps or Screens picker instead of a menu, as
  `set sprite`'s opens the picture picker (`extensions/spritePickField`).
  The picker offers New map or New screen; the screen picker keeps Import.
- The Maps and Screens pickers.

## Order of work

1. The picture records: name, fingerprint, upload, and following an owner.
   `.picture` text files are removed (no migration: the lab has not
   shipped).
2. Actors: cached pictures shown on load; missing and stale ones drawn
   after the compile and uploaded.
3. Maps and screens drawn by the sandbox.
4. The `load map` and `show screen` fields and their pickers.

## Decisions to take

- **Where a project has no asset store** (a level's start sources, a test,
  a read-only view), a picture cannot be uploaded. Proposed: draw it, show
  it for the session, and keep nothing.
- **Pictures of the starter and the stock shelf.** Proposed: drawn on first
  load like any other; shipping them pre-drawn is a later saving.
