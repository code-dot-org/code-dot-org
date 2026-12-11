// The sentences a learner builds a picture from, out of word chips: a row of
// segments, each fixed text, a slot that takes one word, or a phrase whose
// words show only when its slot is filled. A required slot must be filled
// before the sentence names a picture.
//
// Copied from Quest Builder (apps/src/p5lab/spritelab/lab2/views/sentence),
// with its word list, `sentences.json`. The list must stay the one the
// pictures were drawn from: a word the cache has no folder for draws nothing
// (`fromWords/imageCache`, IMAGE_CACHE_VERSION).

import manifestJson from './sentences.json';

/** How a creature is built, which decides the poses its frames show. */
export type BodyPlan = 'upright' | 'quadruped' | 'bird';

export interface Word {
  id: string;
  text: string;
  /** Sent to the model in place of `text`, for a detail the learner did not
      choose and should not be told they wrote: the witch's green skin. */
  modelFacingText?: string;
  /** A Font Awesome icon beside the text; decoration, not read aloud. */
  icon?: string;
  /** A plain colour, shown as a dot beside the text in place of an icon. */
  color?: string;
  bodyPlan?: BodyPlan;
}

export interface Slot {
  id: string;
  /** Shown in the empty slot: "creature". */
  label: string;
  /** The kind of word the slot takes, above its words: "Noun". */
  heading?: string;
  words: Word[];
  required?: boolean;
}

export type Segment =
  | {text: string}
  | {slot: string}
  /** Fixed words around a slot that form one phrase: dimmed while the slot
      is empty, left out of the prompt. */
  | {phrase: Segment[]};

export interface Sentence {
  id: string;
  segments: Segment[];
  slots: Record<string, Slot>;
}

/** What a sentence makes, and the manifest's id for it. */
export type BuildKind = 'character' | 'object' | 'block' | 'place';

/** The word chosen for each slot, by slot id. */
export type Choices = Record<string, string | undefined>;

/** The drag payload's type: a JSON {slot, word} carried from a word chip. */
export const WORD_DRAG_TYPE = 'application/x-world-build-word';

interface ManifestSlot {
  label: string;
  heading?: string;
  words: string | Word[];
  required?: boolean;
}

interface Manifest {
  wordSets: Record<string, Word[]>;
  sentences: Record<
    string,
    {segments: Segment[]; slots: Record<string, ManifestSlot>}
  >;
}

function loadSentences(manifest: Manifest): Record<string, Sentence> {
  return Object.fromEntries(
    Object.entries(manifest.sentences).map(([id, entry]) => [
      id,
      {
        id,
        segments: entry.segments,
        slots: Object.fromEntries(
          Object.entries(entry.slots).map(([slotId, slot]) => {
            const words =
              typeof slot.words === 'string'
                ? manifest.wordSets[slot.words]
                : slot.words;
            if (!words) {
              throw new Error(
                `sentences.json: sentence "${id}" slot "${slotId}" names an unknown word set "${String(slot.words)}"`,
              );
            }
            return [slotId, {...slot, id: slotId, words}];
          }),
        ),
      },
    ]),
  );
}

const SENTENCES = loadSentences(manifestJson as Manifest);
(['character', 'object', 'block', 'place'] as const).forEach(id => {
  if (!SENTENCES[id]) {
    throw new Error(`sentences.json: no "${id}" sentence`);
  }
});

/** The sentence that makes `kind`. */
export const sentenceFor = (kind: BuildKind): Sentence => SENTENCES[kind];

/**
 * The segments with a verb in front, for showing: "A cat" reads "Make a cat".
 * The prompt is built from the sentence's own segments, without it.
 */
export function withLead(segments: Segment[], lead: string): Segment[] {
  const [first, ...rest] = segments;
  if (!first || !('text' in first)) {
    return [{text: `${lead} `}, ...segments];
  }
  const lowered = first.text.charAt(0).toLowerCase() + first.text.slice(1);
  return [{text: `${lead} ${lowered}`}, ...rest];
}

/** The slot ids in the order the sentence reads them, phrases included. */
export function sentenceSlotIds(sentence: Sentence): string[] {
  const ids: string[] = [];
  const walk = (segments: Segment[]) =>
    segments.forEach(segment => {
      if ('slot' in segment) {
        ids.push(segment.slot);
      } else if ('phrase' in segment) {
        walk(segment.phrase);
      }
    });
  walk(sentence.segments);
  return ids;
}

/** The slots in the order they are offered: required first, then the rest. */
export function slotsToOffer(sentence: Sentence): Slot[] {
  const slots = sentenceSlotIds(sentence).map(id => sentence.slots[id]);
  return [...slots.filter(s => s.required), ...slots.filter(s => !s.required)];
}

export function wordFor(
  sentence: Sentence,
  slotId: string,
  wordId: string | undefined,
): Word | undefined {
  return wordId
    ? sentence.slots[slotId]?.words.find(w => w.id === wordId)
    : undefined;
}

/** Whether a phrase's slots are all filled, so its words show and count. */
export function phraseFilled(
  sentence: Sentence,
  phrase: Segment[],
  choices: Choices,
): boolean {
  return phrase.every(
    segment =>
      !('slot' in segment) ||
      !!wordFor(sentence, segment.slot, choices[segment.slot]),
  );
}

/**
 * The chosen word ids in slot order, as the cache's folders are named. An
 * optional slot left empty, or one in an unfilled phrase, is `empty`.
 */
export function sentenceWordIds(
  sentence: Sentence,
  choices: Choices,
  empty: string,
): string[] {
  const unfilled = new Set<string>();
  const walk = (segments: Segment[]) =>
    segments.forEach(segment => {
      if ('phrase' in segment) {
        if (!phraseFilled(sentence, segment.phrase, choices)) {
          segment.phrase.forEach(inner => {
            if ('slot' in inner) {
              unfilled.add(inner.slot);
            }
          });
        }
        walk(segment.phrase);
      }
    });
  walk(sentence.segments);
  return sentenceSlotIds(sentence).map(id => {
    const word = unfilled.has(id)
      ? undefined
      : wordFor(sentence, id, choices[id]);
    return word ? word.id : empty;
  });
}

/** Whether every required slot has a word. */
export function isComplete(sentence: Sentence, choices: Choices): boolean {
  return Object.values(sentence.slots).every(
    slot => !slot.required || !!wordFor(sentence, slot.id, choices[slot.id]),
  );
}

/** The slots inside phrases, in order: they open one after another and clear
    from the back, so a sentence is always a prefix of its phrases. */
export function chainedSlotIds(sentence: Sentence): string[] {
  const ids: string[] = [];
  const walk = (segments: Segment[], inPhrase: boolean) =>
    segments.forEach(segment => {
      if ('slot' in segment) {
        if (inPhrase) {
          ids.push(segment.slot);
        }
      } else if ('phrase' in segment) {
        walk(segment.phrase, true);
      }
    });
  walk(sentence.segments, false);
  return ids;
}

/**
 * The sentence as plain words: "A cat wearing a crown". With `modelFacing`,
 * each word's `modelFacingText` where it has one, which is what the model
 * was sent and what a character's key colour was chosen from.
 */
export function promptText(
  sentence: Sentence,
  choices: Choices,
  {modelFacing = false}: {modelFacing?: boolean} = {},
): string {
  const parts: string[] = [];
  const add = (segments: Segment[]) => {
    segments.forEach(segment => {
      if ('text' in segment) {
        parts.push(segment.text);
      } else if ('slot' in segment) {
        const word = wordFor(sentence, segment.slot, choices[segment.slot]);
        if (word) {
          parts.push((modelFacing && word.modelFacingText) || word.text);
        }
      } else if (phraseFilled(sentence, segment.phrase, choices)) {
        add(segment.phrase);
      }
    });
  };
  add(sentence.segments);
  return parts
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.])/g, '$1')
    .trim();
}

/** The body plan of the chosen creature, when the sentence has one. */
export function chosenBodyPlan(
  sentence: Sentence,
  choices: Choices,
): BodyPlan | undefined {
  return wordFor(sentence, 'creature', choices.creature)?.bodyPlan;
}
