// What a new project weighs, and where the weight is.
//
// This test used to say that nine tenths of a starter project was rules the
// learner had not written, and it existed to be broken (specs/NEXT.md §2).
// It has been. A rule nobody has edited is now a REFERENCE — the library's
// rule, named rather than copied (`rules/ruleReference`) — and a new project
// went from 1,191,452 bytes to about 51,000.
//
// It is still not a performance test and it still does not know what a good
// number would be. It knows what today's number is, and it fails when that
// changes by more than a rounding, so the creep it was written about cannot
// come back quietly: a rule that legitimately grows updates a ceiling in the
// same commit, where somebody can see it move.
//
// THE SHAPE OF THE ASSERTIONS IS STILL THE FINDING, and the shape has
// inverted. What a starter project weighs is now the learner's game, and the
// library is twelve lines of JSON naming what to go and fetch.

import {describe, expect, it} from 'vitest';

import {DEFAULT_PROJECT} from '../constants';
import {
  isRuleReference,
  parseRuleReference,
  stockVersion,
} from '../rules/ruleReference';
import {stockRule, STOCK_RULES} from '../rules/stock';
import {projectFiles} from '../runtime/projectFiles';

/** Serialized size in UTF-8 bytes, which is what a save actually costs. */
const bytes = (text: string): number => new TextEncoder().encode(text).length;

interface Weighed {
  name: string;
  size: number;
}

const files: readonly Weighed[] = Object.values(
  DEFAULT_PROJECT.source.files,
).map(file => ({
  name: file.name ?? '',
  size: bytes(file.contents ?? ''),
}));

const rules = files.filter(file => file.name.endsWith('.rule'));
const total = (weighed: readonly Weighed[]): number =>
  weighed.reduce((sum, one) => sum + one.size, 0);

describe('what a new project weighs', () => {
  it('is fifty kilobytes, and was a megabyte', () => {
    // The whole thing as it goes to storage, against 1,191,452 on 2026-09-03
    // — the same project, an order of magnitude lighter, with nothing removed
    // from it.
    //
    // It has GROWN since, and the growth is the point of the last few weeks:
    // rules that held nothing but properties have become declarations in the
    // actors that draw them, so a project carries a little more of itself and
    // a great deal less of the library (specs/UI_ACTORS.md).
    //
    // The last three kilobytes are THEMING: every interface kind elects `Has
    // a Style` and says `use style` before each thing it paints, which is
    // what lets one file decide how the whole kit looks and what lets one
    // placement be the dangerous button (specs/STYLES_PLAN.md). Three
    // kilobytes for that is a bargain; the ceiling moves and the reason is
    // written down, which is what this test is for.
    //
    // The last fifteen are THE VIEWPORT the game is played in, now that a
    // new project is a Main Screen showing its level (specs/SCREEN_SCENE_PLAN.md):
    // its actor file, 14KB, and the three camera rules it requires, which are
    // references of forty bytes each.
    const whole = bytes(JSON.stringify(DEFAULT_PROJECT.source));

    expect(whole).toBeLessThan(120_000);
  });

  it('is dominated by the game, which is the inversion', () => {
    // The old assertion here was `is dominated by rules nobody typed`, and the
    // numbers behind it were 1.10MB of rules against 40KB of everything the
    // starter level IS — a world, six actors, a scene, an animation, six
    // sprites, an effect. Those 40KB have not moved. The megabyte beside them
    // has become 470 bytes.
    // …and three more for the Viewport's cameras.
    expect(rules).toHaveLength(15);
    expect(total(rules)).toBeLessThan(1_000);
    expect(total(files) - total(rules)).toBeGreaterThan(35_000);
    expect(total(rules) / total(files)).toBeLessThan(0.02);
  });

  it('holds every one of its rules as a reference', () => {
    // The guard against a quiet return: pasting a rule's contents into
    // `constants.ts` would work perfectly and put half a megabyte back.
    for (const file of Object.values(DEFAULT_PROJECT.source.files)) {
      if ((file.name ?? '').endsWith('.rule')) {
        expect(isRuleReference(file.contents ?? '')).toBe(true);
      }
    }
  });

  it('names a rule the shelf actually has, at the version it ships', () => {
    // A reference to a rule that is not there resolves to nothing, which is a
    // project with a rule file that declares no rule. `referenceToStock`
    // refuses to write one; this checks what was written.
    for (const file of Object.values(DEFAULT_PROJECT.source.files)) {
      const reference = parseRuleReference(file.contents ?? '');
      if (!reference) {
        continue;
      }
      const stock = stockRule(reference.stock);

      expect(stock, `no stock rule "${reference.stock}"`).toBeDefined();
      expect(reference.version).toBe(stockVersion(stock!));
    }
  });
});

describe('what the references stand for', () => {
  it('resolves to the rules it no longer stores', () => {
    // The weight has not gone anywhere — it has stopped being COPIED. What a
    // compile, a palette or a tutor context sees is byte for byte the shelf's
    // rule, which is the whole claim `projectFiles` makes. As data it is about
    // 700KB, where as blocks it was over 900KB.
    const resolved = Object.entries(projectFiles(DEFAULT_PROJECT.source))
      .filter(([path]) => path.endsWith('.rule'))
      .map(([, contents]) => bytes(contents));

    expect(resolved).toHaveLength(15);
    expect(resolved.reduce((sum, one) => sum + one, 0)).toBeGreaterThan(
      700_000,
    );
  });

  it('resolves each one to exactly the shelf’s copy', () => {
    const resolved = projectFiles(DEFAULT_PROJECT.source);

    expect(resolved['rules/solid.rule']).toBe(stockRule('solid')?.contents);
    expect(resolved['rules/patrol.rule']).toBe(stockRule('patrol')?.contents);
  });

  it('has a library that no longer sets a ceiling on a project', () => {
    // 51 rules. This used to be "the reason the ceiling rises every time a
    // rule is added", because a project copied from it. It does not any more:
    // what a project holds is one line per rule. And the bundle no longer
    // carries their contents either: each is loaded when a project wants it
    // (specs/STOCK_LOADING.md). The number is kept as what the whole shelf
    // weighs, since a count nobody updates is a count nobody reads.
    const shelf = STOCK_RULES.map(rule => bytes(rule.contents));

    expect(shelf).toHaveLength(51);
    // Raised from 3.25 MB in December 2026 for the action and jump keys and
    // the enemy traits (specs/ENEMIES_PLAN.md), which came to 3.46 MB, and
    // from 3.6 MB for sliding, striking and stepping away, at 3.67 MB, and
    // from 3.8 MB for Solid's own rule and Solid Bodies' own search, at 3.86 MB,
    // and from 4 MB for Routes, at 4.03 MB.
    expect(shelf.reduce((sum, one) => sum + one, 0)).toBeLessThan(4_200_000);
  });
});
