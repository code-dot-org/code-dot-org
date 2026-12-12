// A stock rule's contents, loaded when a project wants them
// (`rules/stock/contents`). The package's test setup loads every rule before
// any test, so what is asked here of rules NOT loaded is asked of fresh
// copies of the modules, which have loaded nothing.

import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {sceneWorkspaces} from '../../blockly/rewriteWorkspaces';
import {parseRuleMeta} from '../../blockly/ruleMeta';
import {projectPaths} from '../../runtime/projectFiles';
import {referencedRuleName, referenceToStock} from '../ruleReference';
import {STOCK_RULES, stockRuleByName} from '../stock';
import {STOCK_LISTING, STOCK_LOADERS} from '../stock/listing';

const fresh = async () => {
  vi.resetModules();
  return {
    contents: await import('../stock/contents'),
    shelf: await import('../stock'),
    reference: await import('../ruleReference'),
    sources: await import('../../files/useWorldSources'),
  };
};

const project = (...ids: string[]): MultiFileSource => ({
  folders: {rules: {id: 'rules', name: 'rules', parentId: '0'}},
  files: Object.fromEntries(
    ids.map(id => [
      id,
      {
        id,
        name: `${id}.rule`,
        folderId: 'rules',
        language: 'json',
        contents: referenceToStock(id),
      },
    ]),
  ),
  openFiles: [],
});

describe('the listing', () => {
  it('knows every rule on the shelf, and how to load it', () => {
    for (const rule of STOCK_RULES) {
      expect(STOCK_LISTING[rule.id], rule.id).toBeDefined();
      expect(STOCK_LOADERS[rule.id], rule.id).toBeTypeOf('function');
    }
  });

  it('says of each what its contents say: its name, and what it needs', () => {
    for (const rule of STOCK_RULES) {
      const meta = parseRuleMeta(`rules/${rule.id}`, rule.contents)!;
      expect(STOCK_LISTING[rule.id].name, rule.id).toBe(rule.name);
      expect(meta.name, rule.id).toBe(rule.name);
      expect([...STOCK_LISTING[rule.id].requires].sort(), rule.id).toEqual(
        meta.requires
          .map(name => stockRuleByName(name)?.id)
          .filter(Boolean)
          .sort(),
      );
    }
  });
});

describe('a stock rule’s contents', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('are not there until asked for, and come with what the rule needs', async () => {
    const {contents} = await fresh();
    expect(contents.stockContents('gravity')).toBeUndefined();
    expect(contents.stockMissing(['gravity']).sort()).toEqual(
      [...contents.withRequired(['gravity'])].sort(),
    );
    let told = 0;
    contents.onStockLoaded(() => (told += 1));

    await contents.loadStock(['gravity']);

    expect(contents.stockContents('gravity')).toContain('"name": "Gravity"');
    // Gravity is written against Physics, Collisions and Solid Bodies.
    for (const needed of ['motion', 'collisions', 'solid']) {
      expect(contents.stockContents(needed), needed).toBeDefined();
    }
    expect(contents.stockMissing(['gravity'])).toEqual([]);
    expect(contents.stockContents('teleport')).toBeUndefined();
    expect(told).toBe(contents.stockLoadedCount());
  });

  it('are refused loudly when read off the shelf before they are loaded', async () => {
    const {shelf, contents} = await fresh();
    const gravity = shelf.stockRule('gravity')!;
    expect(() => gravity.contents).toThrow(/before it was loaded/);
    // Its words are there all along, and copying an entry reads no contents.
    expect({...gravity}.name).toBe('Gravity');

    await contents.loadStock(['gravity']);
    expect(gravity.contents).toContain('"name": "Gravity"');
  });

  it('resolve to nothing, and say so, for a reference read too soon', async () => {
    const {reference, contents} = await fresh();
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const file = reference.referenceToStock('gravity');

    expect(reference.resolveRuleContents(file)).toBe('');
    expect(said).toHaveBeenCalledWith(
      expect.stringContaining('"gravity" was resolved before it was loaded'),
    );
    await contents.loadStock(['gravity']);
    expect(reference.resolveRuleContents(file)).toContain('"Gravity"');
  });
});

describe('a project that references stock rules', () => {
  it('is written at once when they are loaded, and after they are when not', async () => {
    const {sources, contents} = await fresh();
    const order: string[] = [];
    const next = {source: project('gravity')} as never;

    sources.onceLoaded(next, () => order.push('written'));
    order.push('returned');
    expect(order).toEqual(['returned']);
    await contents.loadStock(['gravity']);
    await Promise.resolve();
    expect(order).toEqual(['returned', 'written']);

    // Loaded now: the next write does not wait.
    sources.onceLoaded(next, () => order.push('again'));
    expect(order).toEqual(['returned', 'written', 'again']);
  });

  it('names its rules, and its files, with no rule read', () => {
    const source = project('gravity', 'teleport');
    expect(referencedRuleName(source.files.gravity.contents!)).toBe('Gravity');
    expect(referencedRuleName('{"type":"rule"}')).toBeUndefined();
    expect(projectPaths(source).sort()).toEqual([
      'rules/gravity.rule',
      'rules/teleport.rule',
    ]);
  });

  it('leaves a reference alone in a rewrite that cannot change a stock rule', () => {
    const source = project('gravity');
    const seen: string[] = [];
    const out = sceneWorkspaces(
      source,
      contents => {
        seen.push(contents);
        return undefined;
      },
      {leaveStock: true},
    );
    expect(seen).toEqual([]);
    expect(out).toBe(source);
  });
});
