# New blocks

When something a learner does in the simple lab puts blocks in the game
code's drawers that were not there before, a dialog says so: "Your game
has new blocks!". Giving an ability is the usual cause, since a trait's
events and actions are offered only once some actor wears it. Importing
an actor that brings a rule does it too.

## What it shows

The new blocks, grouped by the drawer they are in (When, Do, Where, What,
Change, Ask), each drawer under its own icon and name. Each block is drawn
as the drawer draws it, sockets filled the same way (`MemberPicture`),
with a description beneath:

- an action's or question's own description, from its rule;
- otherwise, for an event or setting, the description of the trait it
  belongs to.

The line under the heading names the rules the blocks came with.

A light passes over each block once, one after another, when the dialog
opens. It does not repeat. Under `prefers-reduced-motion: reduce` it does
not run at all.

## Buttons

- **Show me**, one per drawer: closes the dialog, switches to the code
  view, opens that drawer and rings its first new block (`reveal` with
  `{kind: 'toolbox'}`, answered by the game code's workspace).
- **Got it**: closes the dialog.
- **Don't show new blocks again**: a checkbox. Its value is kept when the
  dialog closes, by either button or by Escape.

## When it is shown

`offeredBlocks(files)` lists every block the game code's drawers offer.
It depends on the project's rule files and actor files only, so placing,
moving or removing actors in a scene never announces anything.

A block is announced the first time the game offers it. The block types
a game has been offered are kept in the browser, by the game's channel.

- The first time a game is opened in a browser, everything it offers is
  recorded and nothing is announced.
- While the game is being set up (the opening question, or the questions
  about the player), what it offers is recorded and nothing is announced.
- While another dialog is open (a "who can…" question, How does this
  work?, or this dialog itself), announcing waits. The wait also covers a
  question an ability opens just after it is given.
- With announcing turned off, new blocks are still recorded, so turning
  it back on announces only blocks offered after that.

## Storage

localStorage key `world-lab.newBlocks`:

    {off?: boolean, seen?: {[channel]: string[]}}

Reading never throws: unreadable storage reads as empty, so blocks are
announced again. Nothing is kept on the server.

## Where

- `src/sceneEditor/newBlocks.ts`: `offeredBlocks`, `gameBlocks`,
  `wornInProject`, and the store.
- `src/sceneEditor/NewBlocksDialog.tsx`: the dialog.
- `src/sceneEditor/SceneEditor.tsx`: the watcher, shown in the scene view
  and in the code view.

## Not done

- The full lab never announces.
- Blocks that leave the drawers (an ability taken off) are not mentioned;
  if they come back later, they are not announced again.
