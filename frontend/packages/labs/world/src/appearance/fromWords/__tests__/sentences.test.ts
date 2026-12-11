import {describe, expect, it} from 'vitest';

import {EMPTY_WORD_ID} from '../imageCache';
import {
  chainedSlotIds,
  chosenBodyPlan,
  isComplete,
  promptText,
  sentenceFor,
  sentenceWordIds,
  slotsToOffer,
  withLead,
} from '../sentences';

const CHARACTER = sentenceFor('character');

describe('the sentences a picture is built from', () => {
  it('has the four Quest Builder draws, each with a required word', () => {
    for (const kind of ['character', 'object', 'block', 'place'] as const) {
      const sentence = sentenceFor(kind);
      expect(
        Object.values(sentence.slots).some(s => s.required),
        kind,
      ).toBe(true);
    }
  });

  it('offers the required word first', () => {
    expect(slotsToOffer(CHARACTER).map(s => s.id)).toEqual([
      'creature',
      'adjective',
      'clothing',
    ]);
  });

  it('is not complete until the required word is chosen', () => {
    expect(isComplete(CHARACTER, {adjective: 'spooky'})).toBe(false);
    expect(isComplete(CHARACTER, {creature: 'cat'})).toBe(true);
  });

  it('reads as words, leaving out a phrase with nothing in it', () => {
    expect(promptText(CHARACTER, {creature: 'cat'})).toBe('A cat');
    expect(
      promptText(CHARACTER, {
        adjective: 'spooky',
        creature: 'cat',
        clothing: 'hat',
      }),
    ).toBe('A spooky cat wearing a hat');
  });

  it('says to the model what the learner did not choose', () => {
    expect(promptText(CHARACTER, {creature: 'witch'})).toBe('A witch');
    expect(
      promptText(CHARACTER, {creature: 'witch'}, {modelFacing: true}),
    ).toBe('A green-skinned witch');
  });

  it('names the cache folder by word, with a mark for each empty slot', () => {
    expect(
      sentenceWordIds(CHARACTER, {creature: 'cat'}, EMPTY_WORD_ID),
    ).toEqual(['_', 'cat', '_']);
    expect(
      sentenceWordIds(
        CHARACTER,
        {adjective: 'pink', creature: 'robot', clothing: 'cape'},
        EMPTY_WORD_ID,
      ),
    ).toEqual(['pink', 'robot', 'cape']);
  });

  it('chains a phrase’s slot after the sentence’s', () => {
    expect(chainedSlotIds(CHARACTER)).toEqual(['clothing']);
  });

  it('knows how a creature stands', () => {
    expect(chosenBodyPlan(CHARACTER, {creature: 'axolotl'})).toBe('quadruped');
    expect(chosenBodyPlan(CHARACTER, {creature: 'robot'})).toBeUndefined();
  });

  it('puts a verb in front for showing', () => {
    expect(withLead([{text: 'A '}, {slot: 'x'}], 'Make')).toEqual([
      {text: 'Make a '},
      {slot: 'x'},
    ]);
  });
});
