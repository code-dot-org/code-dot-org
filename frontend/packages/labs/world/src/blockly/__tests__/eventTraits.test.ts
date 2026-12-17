// An event offers only the kinds that can take part in it, and a hat naming
// one that cannot says so (specs/EVENT_TRAITS.md).

import {afterEach, describe, expect, it} from 'vitest';

import {canBeCollectedEnhancement} from '../../actors/enhance/canBeCollected';
import {collectsEnhancement} from '../../actors/enhance/collects';
import {importStockActor} from '../../actors/importStockActor';
import {stockActorById} from '../../actors/stock';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {collectRule} from '../../rules/stock/collect';
import {projectFiles} from '../../runtime/projectFiles';
import {registerSubjectTrait} from '../eventSubject';
import {
  eventTraitProblem,
  registerFilterTrait,
  traitWords,
} from '../extensions/eventTraits';
import {projectKindTraits} from '../kindTraits';
import {
  actorOptionsWearing,
  setKindNames,
  setKindTraits,
  setProjectActors,
} from '../moduleOptions';
import {actorOwnMeta} from '../ownProperties';
import {parseRuleMeta} from '../ruleMeta';

const COLLECTS = 'Collection#CollectsTrait';
const COLLECTIBLE = 'Collection#CanBeCollectedTrait';

afterEach(() => {
  setProjectActors([]);
  setKindTraits({});
  setKindNames({});
});

describe('what an event says its actors wear', () => {
  it('is the trait it belongs to, and the trait each actor value wears', () => {
    const meta = parseRuleMeta('rules/collect', collectRule)!;
    const collects = meta.events.find(event => event.name === 'collects')!;
    expect(collects.ownerTrait).toBe(COLLECTS);
    expect(collects.parts).toContainEqual(
      expect.objectContaining({kind: 'param', wears: COLLECTIBLE}),
    );
  });
});

describe('what each kind wears', () => {
  it('is what its file lists, and what those require', () => {
    let source = importStockActor(
      EMPTY_APP_PROJECT,
      stockActorById('player')!,
    ).source;
    source = importStockActor(source, stockActorById('coin')!).source;
    const player = {kind: 'actor' as const, path: 'actors/player', name: 'P'};
    const coin = {kind: 'actor' as const, path: 'actors/coin', name: 'C'};
    source = collectsEnhancement.apply(source, player);
    source = canBeCollectedEnhancement.apply(source, coin);
    const worn = projectKindTraits(projectFiles(source));

    expect(worn['actors/player']).toContain(COLLECTS);
    expect(worn['actors/player']).not.toContain(COLLECTIBLE);
    expect(worn['actors/coin']).toContain(COLLECTIBLE);
    // Required by Can Be Collected, and so worn without being listed.
    expect(worn['actors/coin']).toContain('Collisions#CanCollideTrait');
  });
});

describe('a dropdown of kinds for a value that wears a trait', () => {
  const project = () => {
    setProjectActors([
      ['Coin', 'actors/coin'],
      ['Player', 'actors/player'],
      ['Rock', 'actors/rock'],
    ]);
    setKindTraits({
      'actors/coin': [COLLECTIBLE],
      'actors/player': [COLLECTS],
      'actors/rock': [],
    });
    setKindNames({'actors/rock': 'Rock', 'actors/coin': 'Coin'});
  };

  it('offers only the kinds that wear it', () => {
    project();
    expect(actorOptionsWearing(COLLECTIBLE).map(([, v]) => v)).toEqual([
      'actors/coin',
    ]);
    expect(actorOptionsWearing(undefined)).toHaveLength(3);
  });

  it('offers a placeholder when no kind wears it, as Blockly needs one', () => {
    project();
    expect(actorOptionsWearing('Nothing#WornTrait')).toEqual([
      ['(none yet)', ''],
    ]);
  });

  it('keeps the kind it already names, which would not load otherwise', () => {
    project();
    const field = {getValue: () => 'actors/rock'};
    expect(actorOptionsWearing(COLLECTIBLE, field).map(([, v]) => v)).toEqual([
      'actors/coin',
      'actors/rock',
    ]);
  });

  it('warns on a hat naming one that does not wear it', () => {
    project();
    const HAT = 'world_on_test_collects';
    registerSubjectTrait(HAT, COLLECTS);
    registerFilterTrait(HAT, 'FILTER0', COLLECTIBLE);
    const hat = (subject: string, object: string) =>
      ({
        type: HAT,
        getFieldValue: (name: string) =>
          name === 'SUBJECT' ? subject : name === 'FILTER0' ? object : null,
        workspace: {},
      }) as never;

    expect(eventTraitProblem(hat('actors/player', 'actors/coin'))).toBe(
      undefined,
    );
    expect(eventTraitProblem(hat('actors/player', 'actors/rock'))).toMatch(
      /^Rock does not have “Can Be Collected”/,
    );
    expect(eventTraitProblem(hat('actors/coin', ''))).toMatch(
      /^Coin does not have “Collects”/,
    );
  });

  it('says a trait as a person would', () => {
    expect(traitWords(COLLECTIBLE)).toBe('Can Be Collected');
    expect(traitWords('Teleport#IsATeleportPadTrait')).toBe(
      'Is A Teleport Pad',
    );
  });
});

describe('an event a learner designs', () => {
  it('carries what its actor value wears to the hat it is minted into', () => {
    const own = actorOwnMeta('actors/door', {
      name: 'Door',
      members: [
        {
          id: 'm',
          kind: 'event',
          parts: [
            {kind: 'label', text: 'is opened by'},
            {
              kind: 'param',
              type: 'actor',
              var: '',
              name: 'opener',
              wears: COLLECTS,
            },
          ],
        },
      ],
    } as never);
    expect(own.events[0]?.parts).toContainEqual(
      expect.objectContaining({kind: 'param', wears: COLLECTS}),
    );
  });
});
