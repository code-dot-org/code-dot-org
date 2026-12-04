import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@tensorflow-models/mobilenet', () => ({load: vi.fn()}));
vi.mock('@tensorflow/tfjs', () => ({tensor: vi.fn()}));
vi.mock('../../../src/utils/loadImage', () => ({
  loadImage: vi.fn((src: string) =>
    Promise.resolve({src: `http://localhost${src}`, width: 10, height: 10}),
  ),
}));

import {AppMode, Modes} from '../../../src/oceans/constants';
import {backgroundPathForMode} from '../../../src/oceans/helpers';
import I18n from '../../../src/oceans/i18n';
import guidesHoc from '../../../src/oceans/models/guidesHoc';
import {
  FishOceanObject,
  loadAllSeaCreatureImages,
  loadAllYesItemImages,
  SeaCreatureOceanObject,
  ThemedYesOceanObject,
  themeHasYesImages,
} from '../../../src/oceans/OceanObject';
import {resetState, setState} from '../../../src/oceans/state';
import {resolveTheme} from '../../../src/themes/registry';
import {initFishData} from '../../../src/utils/fishData';
import {generateOcean} from '../../../src/utils/generateOcean';

const useTheme = (id: string) => {
  resetState();
  setState({
    appMode: AppMode.FishVTrash,
    loadTrashImages: true,
    theme: resolveTheme(id),
  });
};

beforeEach(() => {
  initFishData();
});

describe('theme images', () => {
  it('gives Forests birds as yes items and keeps Oceans and Rivers on fish', () => {
    expect(resolveTheme('forests').images.yesItems).toHaveLength(5);
    expect(resolveTheme('rivers').images.yesItems).toEqual([]);
    expect(resolveTheme('oceans').images.yesItems).toEqual([]);
  });

  it('generates birds instead of fish for Forests', () => {
    useTheme('forests');
    expect(themeHasYesImages()).toBe(true);
    const ocean = generateOcean(10, 0, true, false, false);
    expect(ocean.every(item => item instanceof ThemedYesOceanObject)).toBe(
      true,
    );
  });

  it('still generates fish for Oceans and Rivers', () => {
    for (const id of ['oceans', 'rivers']) {
      useTheme(id);
      expect(themeHasYesImages()).toBe(false);
      const ocean = generateOcean(10, 0, true, false, false);
      expect(ocean.every(item => item instanceof FishOceanObject)).toBe(true);
    }
  });

  it('gives each themed item its alt text', async () => {
    useTheme('forests');
    await loadAllYesItemImages();
    const bird = new ThemedYesOceanObject(1);
    bird.randomize();
    expect(bird.image).toBeDefined();
    expect(bird.altText).toMatch(/^An? .+\.$/);
  });

  it('loads the theme belongs-here set in place of sea creatures', async () => {
    useTheme('rivers');
    await loadAllSeaCreatureImages();
    const creature = new SeaCreatureOceanObject(1);
    creature.randomize();
    expect(['A frog.', 'A duck.', 'A turtle.', 'An otter.']).toContain(
      creature.altText,
    );
  });

  it('uses the theme background where Oceans shows water', () => {
    useTheme('forests');
    const forestBackground = resolveTheme('forests').images.background;
    expect(backgroundPathForMode(Modes.Predicting)).toBe(forestBackground);
    expect(backgroundPathForMode(Modes.Pond)).toBe(forestBackground);
    expect(backgroundPathForMode(Modes.Training)).not.toBe(forestBackground);

    useTheme('oceans');
    expect(backgroundPathForMode(Modes.Predicting)).not.toBe(forestBackground);
  });

  it('asks the Forests question through theme text', () => {
    const forests = resolveTheme('forests');
    I18n.initI18n({}, forests.text?.en);
    expect(I18n.t('isThisAFish')).toBe('Is this a bird?');
    expect(I18n.t('fish')).toBe('Bird');

    I18n.initI18n({}, {});
    expect(I18n.t('isThisAFish')).toBe('Is this a fish?');
  });

  it('uses the theme classroom for training', () => {
    useTheme('forests');
    expect(backgroundPathForMode(Modes.Training)).toBe(
      resolveTheme('forests').images.classroom,
    );
    useTheme('oceans');
    expect(backgroundPathForMode(Modes.Training)).toBeTruthy();
    expect(backgroundPathForMode(Modes.Training)).not.toBe(
      resolveTheme('forests').images.classroom,
    );
  });

  it('gives every guide picture role a theme can swap', () => {
    const roles = guidesHoc
      .map(entry => entry.imageRole)
      .filter((role): role is NonNullable<typeof role> => !!role);
    expect(new Set(roles)).toEqual(
      new Set(['bottle', 'can', 'seahorse', 'turtle']),
    );
    expect(resolveTheme('forests').images.guide?.seahorse).toBeTruthy();
    expect(resolveTheme('oceans').images.guide).toBeUndefined();
  });

  it('replaces the ocean facts for Forests and Rivers', () => {
    for (const id of ['forests', 'rivers']) {
      const text = resolveTheme(id).text?.en ?? {};
      for (const key of [
        'fishvtrash-training-pause1',
        'fishvtrash-training-pause3',
        'creaturesvtrash-training-init2',
        'creaturesvtrash-training-init4',
      ]) {
        expect(text[key]).toBeTruthy();
        expect(text[key]).not.toMatch(/\bocean\b(?! *\.)/i);
      }
    }
  });
});
