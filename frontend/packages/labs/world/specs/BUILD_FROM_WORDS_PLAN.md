# Plan: building a picture from word chips

A learner fills a sentence with word chips — "A ⟨spooky⟩ ⟨cat⟩ wearing a
⟨hat⟩" — and gets a picture an image model drew from those words. The
pictures were all drawn ahead of time. Nothing is drawn while the learner
waits.

Copied from Quest Builder, Sprite Lab 2's Hour of AI 2026 project type
(`apps/src/p5lab/spritelab/lab2`, on `staging`). World Lab is a `frontend/`
package and cannot import `@cdo/apps`, so the pieces are copied, not shared.
Each copied file says what it came from.

## What Quest Builder has

- **Four sentences** (`sentences.json`): Character, Object, Block, Place. Each
  has one required slot and optional ones. Character's last slot sits in a
  phrase, "wearing a ⟨clothing⟩", that shows only once it is filled.
- **The chips** (`views/sentence/WordMenus`): the sentence as prose with the
  chosen words as coloured chips, and the words to choose from below.
- **A cache** (`ai/images/imageCache`). Every filling of every sentence was
  drawn eight times and published under
  `curriculum.code.org/media/spritelab/generate/images/v1/`, one folder per
  word, `_` for an empty optional slot. A character is five files, one per
  frame: `base`, `idling`, `walking`, `jumping`, `landing`.
- **A local pipeline**. A cached file is the model's raw output, about 1024
  pixels square. The browser keys out the backdrop, finds the art's pixel
  grid and keeps one pixel per art pixel, and lays a character's frames into
  one strip.
- **Behind the scenes** (`views/images/teaching`): the prompt the chips
  became, and the prompts for a character's other poses.

## Facts that decided the design

- **No proxy is needed.** The bucket answers any origin
  (`Access-Control-Allow-Origin: *`), in the dev server and in the dashboard.
- **Only pixel style is published.** Smooth answers 404, so the copy has no
  style choice.
- **A raw picture is about 0.9 MB, a character about 4.5 MB**, fetched once
  each. What is kept is 26 to 150 pixels across and 2 to 64 KB, the size of
  the lab's stock sprites.
- **The word list is the cache's.** A word added to the copy has no folder,
  and a sentence using it draws nothing. Changing it means a new cache
  version, made by Quest Builder's image script.

## Build order

1. **The pipeline.** BUILT, December 2026 (`appearance/fromWords`).
   - `sentences.ts` and `sentences.json`: the four sentences and their
     words, as Quest Builder has them.
   - `imageCache.ts`: a random variant of the filled sentence, passing over
     the one on show while another exists.
   - `keyOut.ts`: the backdrop keyed out, from the corner for one picture
     and by its named colour for a character's frames (`keyColor.ts`).
   - `buildPicture.ts`: the picture at its art size. An object or a block is
     keyed and cropped. A block is then stretched to a square of its longer
     side, pixel for pixel, so it fills a tile. A place is laid on black. A character is five frames
     with one crop round all of them, in square cells, standing on the
     cell's floor.
   - `prompts.ts`: the words the model was sent, copied word for word.
   - Tried in a browser on the real bucket: a coin, a fiery coin, a grass
     block, a cat, a pink robot in a cape, a forest. Each took under 1.6
     seconds.
2. **The chips, and a Build tile.** BUILT, December 2026.
   - `words/`: Quest Builder's chip menus and their stylesheet, in the
     clusters layout: every open slot's words down the pane. The other words
     open once the required one is chosen, and a phrase's slot once the slot
     before it is filled, as in Quest Builder. Changed from it: no sounds, and
     the empty slot is outlined for a light dialog.
   - `BuildPicture`: what it is (Character, Object, Block), the sentence and
     its words, Make it, Another one for a different variant of the same
     words, and Keep this one. A character shows standing, with its frames
     under it.
   - "How was this made?", closed until opened: that a model drew the
     picture earlier, eight for every set of words, and nothing was drawn
     just now; the learner's words; a word the model was told that the
     learner was not ("green-skinned witch"); the whole prompt; for a
     character, the prompt every later frame shared and each pose; that the
     lab took away the flat colour and shrank the picture; and one of Quest
     Builder's tips about image-making AI.
   - A Build tile in the picture picker, offered wherever a
     picture can be kept. A picker with no keep of its own asks the file
     host's through a seam (`appearance/pictureKeep`), so a starter level's
     Change picture and a block's picture field have it.
   - The Actor Creator's picture step offers it as "Or build one from
     words…", for an Object or a Block; characters came with step 3.
   - A kept character is its strip and a `.sheet` beside it. Picked, it is
     the standing cell, which a starter card writes as the actor's Main.
   - FIXED on the way: a picker answered as soon as its keep resolved, and a
     host that writes from its last render (the starter card) wrote over the
     file the keep had just made. The picker now holds its answer until the
     kept file is among the pictures it was given.
   - Tried in a browser: a spooky cat wearing a hat, built from the Bat's
     card, kept, and drawn standing on the stage, in the palette, on the card
     and in the running game.
   - REVISED, December 2026, at the user's word, to work as Quest Builder's
     Images tab does. See "As Quest Builder lays it out" below.
3. **Characters that move.** BUILT, December 2026.
   - `characterAnimations`: a kept character brings three animations from
     its strip, timed as Quest Builder plays them (at 30 a second). Main
     loops between the idling and standing frames, 20 cycles each, so a
     character put down is already moving. Walk loops between standing and
     mid-stride, 8 each. Jump plays rising then falling once, 8 each, and
     the actor's look comes back after it. Each repeats its last frame one
     beat later, since a timeline ends at its last key.
   - The picker carries them on what it answers (`PickedSprite.animations`).
     A starter card writes them in place of Main and beside the actor's
     other animations. A block's picture field takes the standing frame
     only.
   - The Actor Creator takes a character as a look carrying its animations,
     and measures one frame, not the strip, for the scale.
   - Tried in a browser: a spooky cat in a hat from the Bat's card (Main,
     Walk and Jump written to `bat.actor`), and a fox through New actor,
     whose palette tile and card show one fox.
   - OPEN: nothing plays Walk or Jump when the actor moves. A `play
animation` block can, by name. Choosing by motion, as Quest Builder's
     engine does, would be a rule.
   - OPEN: the Actor Creator's grid draws a kept character as its whole
     strip, five small frames in one tile.
4. **Place, for backdrops.** BUILT, December 2026.
   - `files/BuildPictureDialog`: the builder in a dialog of its own, for a
     door with no grid of pictures to put it under. Asked for a background
     it offers Place alone; asked for an actor's picture it offers
     Character, Object and Block. Keep this one writes the file and tells
     the door its name.
   - Reached by the file act `build`: Build from words… in the simple lab's
     background chooser, Build a background from words… in the full lab's
     Background field, and Build a picture from words… on the Actor
     Editor's look.
   - The background chooser steps aside while the builder is open, and
     comes back if the builder is left with nothing kept.
   - Tried in a browser: a forest, built from the simple lab's chooser,
     kept, drawn behind the scene, and listed first in the chooser.
5. **Describing a picture is gone.** REMOVED, December 2026, at the user's
   word: the lab draws no picture to order. Removed with it: the Describe
   tile, the Actor Creator's describe step and its tiles-across-and-up
   question, the file act `draw`, `appearance/generate`, the dev server's
   image proxy, and the specs IMAGE_GENERATION.md and
   AI_IMAGE_GENERATION.md. Every picture a learner makes from words is one
   drawn ahead of time and published.

## As Quest Builder lays it out

BUILT, December 2026. Asked for by the user: more like a wizard, and as
like the original as can be.

1. **What do you want to make?** Character, Object and Block as cards with
   Quest Builder's icons (face, key, cube) and a line each. Picking one goes
   on. A host offering one kind skips the question.
2. **The frame and the pane.** A square frame on the left; on the right the
   pane, as Quest Builder's make pane:
   - the kind as a way back to the first question, and Behind the scenes
     once there is a picture;
   - the sentence pinned on a brand panel, led by "Generate";
   - the words in a box of their own that scrolls.
3. **The picture comes by itself.** BUILT, December 2026: there is no
   Generate button. The pictures are made already, so once the sentence
   has the word it needs, one of the pictures drawn for it is fetched and
   shown, chosen at random, and again whenever a word changes. The frame
   shows a spinner until it arrives. The words stay live meanwhile. Words
   that no longer name a picture empty the frame, and the host has nothing
   to keep.
4. **The result.** A picture fills the frame, revealed in coarse blocks and
   a burst of sparks, once. A character plays its poses, Idle, Walk and
   Jump, its pose named in the corner. Under the frame, "Picture 3 of 8"
   between two arrows: which of the pictures drawn for these words is on
   show, and the way to the next and the last, round from one end to the
   other. The count is of the pictures that are there, found by asking for
   each when the words change.

   REMOVED, December 2026: Generate and Regenerate, the tips shown during
   the wait, and "How did AI do?", which recorded nothing.

5. **Behind the scenes** is Quest Builder's dialog: the picture, the words
   the model was sent, and for a character a second view of the words every
   pose shared. Its words say the pictures were drawn ahead of time, eight
   for every set of words. "How AI made this" leads on to Quest Builder's
   panels on how image-making AI works.

The host's confirm keeps the picture: Use this picture in the picker, Next
or Create it now in the Actor Creator. There is no Keep this one.

Left out of Quest Builder's: the Animated switch (a character is only ever
cached animated), Draw my own, the Advanced popover, and the story told
unasked after a level's first picture.

The Actor Creator's buttons are no longer crushed: the design system's
`Button` has a fixed height, and its picture tiles, its doors and
Describe's kind buttons are given theirs back. The tiles are one width.

## Open

- **Sounds.** Quest Builder ticks for a word and chimes for a finished
  sentence, on its own synth. The copy is silent.
- **One word list in two places.** Extracting the sentences and the pipeline
  into a package both labs import would end the copying. Quest Builder is
  live, so that is a change to schedule, not to make in passing.
