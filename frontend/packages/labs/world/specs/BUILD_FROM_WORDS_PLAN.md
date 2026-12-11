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
     keyed and cropped. A place is laid on black. A character is five frames
     with one crop round all of them, in square cells, standing on the
     cell's floor.
   - `prompts.ts`: the words the model was sent, copied word for word.
   - Tried in a browser on the real bucket: a coin, a fiery coin, a grass
     block, a cat, a pink robot in a cape, a forest. Each took under 1.6
     seconds.
2. **The chips, and a Build tile.** OPEN.
3. **Characters that move.** OPEN.
4. **Place, for backdrops.** OPEN, asked for by the user as the step after
   these.

## Open

- **Sounds.** Quest Builder ticks for a word and chimes for a finished
  sentence, on its own synth. The copy is silent.
- **One word list in two places.** Extracting the sentences and the pipeline
  into a package both labs import would end the copying. Quest Builder is
  live, so that is a change to schedule, not to make in passing.
