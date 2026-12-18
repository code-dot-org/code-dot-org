// Temporary: delete with levelConfig/fromFlat.ts.

import {levelConfigFromFlat} from '@cdo/apps/p5lab/spritelab/lab2/levelConfig/fromFlat';
import {levelTabs} from '@cdo/apps/p5lab/spritelab/lab2/levelConfig/levelTabs';
import {
  levelConfigSchema,
  parseLevelConfig,
} from '@cdo/apps/p5lab/spritelab/lab2/levelConfig/schema';
import {LevelMode, tabsForMode} from '@cdo/apps/p5lab/spritelab/lab2/levelMode';

const converted = (levelMode?: LevelMode, more = {}) =>
  levelConfigFromFlat({levelMode, ...more});

const tabsAfter = (levelMode?: LevelMode) =>
  levelTabs(converted(levelMode).config);

describe('levelConfigFromFlat', () => {
  it('writes free play as every tab, scenes the student changes and collapsed instructions', () => {
    expect(converted({kind: 'freeplay'}).config).toEqual({
      version: 2,
      images: {},
      world: {},
      scenes: {canChange: true},
      freePlay: {},
      instructions: {startCollapsed: true},
    });
  });

  it('writes the free play intro as the intro dialog, on any level', () => {
    const freePlay = converted({kind: 'freeplay'}, {freeplayIntro: true});
    expect(freePlay.config.freePlay).toEqual({});
    expect(freePlay.config.instructions).toEqual({startCollapsed: true});
    expect(freePlay.config.introDialog).toBe('questBuilder');
    const code = converted({kind: 'code'}, {freeplayIntro: true});
    expect(code.config.freePlay).toBeUndefined();
    expect(code.config.instructions).toBeUndefined();
    expect(code.config.introDialog).toBe('questBuilder');
    expect(code.dropped).toEqual([]);
  });

  it('sends Start Over to the first level only when the level shares a project', () => {
    const shared = converted(
      {kind: 'code'},
      {projectTemplateLevelName: 'a-template'}
    );
    expect(shared.config.startOver).toEqual({toFirstLevel: true});
    expect(parseLevelConfig(shared.config).problems).toEqual([]);
    expect(converted({kind: 'code'}).config.startOver).toBeUndefined();
  });

  it("writes every group, in the schema's order", () => {
    const {config} = converted(
      {kind: 'freeplay', startTab: 'Play'},
      {
        pinnedScene: {id: 'scene-1', name: 'Scene 1'},
        objectives: {title: 'Steps', items: [{text: 'Run it.'}]},
        callouts: [{target: 'continue', direction: 'up'}],
        blockCatalog: true,
        noProject: true,
        freeplayIntro: true,
        projectTemplateLevelName: 'a-template',
      }
    );
    const groups = Object.keys(levelConfigSchema.shape);
    expect(Object.keys(config)).toEqual(
      groups.filter(group => group !== 'edits')
    );
  });

  it('writes an image level as a level that edits images alone', () => {
    const {config} = converted({
      kind: 'image',
      imageType: 'sprite',
      imageRole: 'hero',
      oneImage: true,
    });
    expect(config).toEqual({
      version: 2,
      focus: 'images',
      edits: ['images'],
      images: {makes: {type: 'sprite', role: 'hero'}, onlyThisImage: true},
    });
    expect(tabsAfter({kind: 'image'})).toEqual(['Images']);
  });

  it('keeps the Images settings of a code level without its tab', () => {
    const {config} = converted({kind: 'code', noNewImages: true});
    expect(config).toEqual({
      version: 2,
      edits: ['code'],
      images: {canAdd: false},
    });
    expect(tabsAfter({kind: 'code', noNewImages: true})).toEqual([
      'Code',
      'Play',
    ]);
  });

  it('keeps a world level that makes its image first opening on Images', () => {
    const mode: LevelMode = {
      kind: 'world',
      imageFirst: true,
      imageType: 'sprite',
    };
    expect(tabsAfter(mode)).toEqual(tabsForMode(mode));
  });

  it('carries a generation limit only when it is a count', () => {
    const limitAfter = (generationLimit: number) =>
      converted({kind: 'code', generationLimit}).config.images?.generationLimit;
    expect(limitAfter(5)).toBe(5);
    expect(limitAfter(0)).toBeUndefined();
    expect(limitAfter(2.5)).toBeUndefined();
  });

  it('opens where the start tab says', () => {
    const mode: LevelMode = {kind: 'freeplay', startTab: 'Images'};
    expect(converted(mode).config.focus).toBe('images');
    expect(tabsAfter(mode)?.[0]).toBe('Images');
  });

  it('writes a play level as one the student changes nothing on', () => {
    expect(converted({kind: 'play'}).config).toEqual({
      version: 2,
      focus: 'play',
      edits: [],
    });
    expect(tabsAfter({kind: 'play'})).toEqual(['Play']);
  });

  it('carries a level with no project', () => {
    const {config} = levelConfigFromFlat({
      levelMode: {kind: 'play'},
      noProject: true,
    });
    expect(config.noProject).toBe(true);
  });

  it("keeps a pinned scene's program as the starting scene's workspace", () => {
    const source = {blocks: {languageVersion: 0, blocks: []}};
    const {config} = levelConfigFromFlat({
      levelMode: {kind: 'code'},
      pinnedScene: {id: 'scene-1', name: 'Scene 1', source},
    });
    expect(config.scenes?.starting).toEqual([
      {id: 'scene-1', name: 'Scene 1', workspace: source},
    ]);
    expect(parseLevelConfig(config).problems).toEqual([]);
  });

  it('lets the student change scenes on a level with no mode that pins one', () => {
    const {config} = levelConfigFromFlat({
      pinnedScene: {id: 'scene-1', name: 'Scene 1'},
    });
    expect(config.scenes).toEqual({
      starting: [{id: 'scene-1', name: 'Scene 1'}],
      canChange: true,
    });
  });

  it('lists what it cannot carry', () => {
    const {dropped} = converted(
      {kind: 'code', sentence: 'x'} as unknown as LevelMode,
      {worldStartPattern: ['B']}
    );
    expect(dropped).toEqual([
      'level_mode.sentence: "x"',
      'world_start_pattern: the level pins no scene to put it in',
    ]);
  });
});
