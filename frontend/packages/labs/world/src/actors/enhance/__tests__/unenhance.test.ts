// Taking an enhancement away: what it wrote goes, and nothing else does.

import {describe, expect, it} from 'vitest';

import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {fileIdAt} from '../../../runtime/projectFiles';
import {STARTER_VERBS} from '../../../starterMode';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {enhancementById, enhanceWith} from '../enhancements';
import {hasEnhancement, withoutEnhancement} from '../unenhance';

const project = () => {
  const one = importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!);
  return importStockActor(one.source, stockActorById('coin')!).source;
};
const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};
const coinOf = (source: ReturnType<typeof project>) =>
  JSON.parse(source.files[fileIdAt(source, 'actors/coin.actor')!].contents);

/** Given the enhancement, told the first thing it may ask for. */
const given = (source: ReturnType<typeof project>, id: string) => {
  const answer = enhancementById(id)?.asks?.options(source, COIN)[0]?.value;
  return enhanceWith(source, COIN, {
    picked: [id],
    answers: answer === undefined ? {} : {[id]: answer},
  });
};

describe('taking an enhancement away', () => {
  // An actor's. The game's are taken from its screen (`endings.test`).
  it.each(
    STARTER_VERBS.map(verb => verb.id).filter(
      // Not the one a Coin has as it comes (`sceneEditor/starterVerbs.test`).
      id =>
        enhancementById(id)?.subject === 'actor' && id !== 'can-be-collected',
    ),
  )('leaves the actor as it was before %s', id => {
    const before = project();
    const withIt = given(before, id);
    const one = enhancementById(id)!;
    expect(hasEnhancement(withIt, COIN, one), 'given').toBe(true);

    const after = withoutEnhancement(withIt, COIN, id);

    expect(hasEnhancement(after, COIN, one), 'taken').toBe(false);
    const was = coinOf(before);
    const is = coinOf(after);
    expect(is.traits ?? []).toEqual(was.traits ?? []);
    expect(is.properties ?? []).toEqual(was.properties ?? []);
    expect(is.values ?? []).toEqual(was.values ?? []);
    expect(is.blocks?.blocks?.blocks ?? []).toEqual(
      was.blocks?.blocks?.blocks ?? [],
    );
    expect(is.blocks?.variables ?? []).toEqual(was.blocks?.variables ?? []);
  });

  it('keeps what another enhancement the actor has also wrote', () => {
    const both = given(given(project(), 'platformer-controls'), 'falls');
    const falls = enhancementById('falls')!;
    const walks = enhancementById('platformer-controls')!;
    const after = withoutEnhancement(both, COIN, 'falls');
    // Walking and jumping falls by itself, so the trait stays.
    expect(hasEnhancement(after, COIN, walks)).toBe(true);
    expect(coinOf(after).traits).toEqual(coinOf(both).traits);
    expect(falls.applied(after, COIN)).toBe(true);
  });

  it('keeps a handler that has been changed since', () => {
    const withIt = given(project(), 'says-things');
    const id = fileIdAt(withIt, 'actors/coin.actor')!;
    const data = JSON.parse(withIt.files[id].contents);
    const roots = data.blocks.blocks.blocks;
    // The learner's own block, under the handler that hides the bubble.
    roots[roots.length - 1].next.block.next = {
      block: {type: 'world_remove_actor'},
    };
    const edited = {
      ...withIt,
      files: {
        ...withIt.files,
        [id]: {...withIt.files[id], contents: JSON.stringify(data)},
      },
    };
    const after = coinOf(withoutEnhancement(edited, COIN, 'says-things'));
    expect(after.blocks.blocks.blocks).toHaveLength(1);
    expect(after.traits ?? []).not.toContain('Speech#SpeaksTrait');
  });

  it('does nothing to an actor that has not got it', () => {
    const source = project();
    expect(withoutEnhancement(source, COIN, 'falls')).toBe(source);
  });
});
