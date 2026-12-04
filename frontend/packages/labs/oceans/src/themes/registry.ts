import messages from '../../i18n/oceans.json';
import type {AppModeValue} from '../oceans/constants';

import {forestImages, riverImages} from './images';
import type {OceansTheme, ResolvedOceansTheme} from './types';

const appModes = new Set<AppModeValue>([
  'fishvtrash',
  'creaturesvtrashdemo',
  'creaturesvtrash',
  'short',
  'long',
]);

const defaultTheme: OceansTheme = {
  id: 'oceans',
  name: 'AI for Oceans',
  modes: [
    'fishvtrash',
    'creaturesvtrashdemo',
    'creaturesvtrash',
    'short',
    'long',
  ],
  colors: {},
  images: {},
  terms: {},
};

const themes: OceansTheme[] = [
  defaultTheme,
  {
    id: 'rivers',
    name: 'AI for Rivers',
    modes: ['fishvtrash', 'creaturesvtrashdemo', 'creaturesvtrash'],
    colors: {
      primary: '#247a6b',
      accent: '#58a88a',
      success: '#26734d',
      danger: '#b8473d',
      warning: '#d58c24',
      text: '#20352d',
      surface: '#ffffff',
    },
    ...riverImages,
    terms: {yesLabel: 'fish', noLabel: 'not fish', place: 'the river'},
    text: {en: {doesThisBelongInWater: 'Does this belong in the river?'}},
  },
  {
    id: 'forests',
    name: 'AI for Forests',
    modes: ['fishvtrash', 'creaturesvtrashdemo', 'creaturesvtrash'],
    // Contrast-checked palette from the MVP3 theme audit. Warning drives the
    // Continue / Run / Finish buttons, so it uses the dark green (light text on
    // it reads at 7.7:1). Success and danger keep the Oceans defaults.
    colors: {
      primary: '#75c28f',
      accent: '#4a976a',
      warning: '#164432',
      text: '#164432',
      surface: '#b6e4ae',
    },
    ...forestImages,
    terms: {yesLabel: 'bird', noLabel: 'not a bird', place: 'the forest'},
    text: {
      en: {
        fish: 'Bird',
        isThisAFish: 'Is this a bird?',
        waterCreature: 'Forest life',
        doesThisBelongInWater: 'Does this belong in the forest?',
      },
    },
  },
];

const fallbackColors = {
  primary: '#3fa2f7',
  accent: '#3fbed5',
  success: '#56c568',
  danger: '#eb5757',
  warning: '#febe40',
  text: '#2f353e',
  surface: '#ffffff',
};

const fallbackImages = {
  background: '',
  yesItems: [],
  noItems: [],
  belongsItems: [],
};

export const themeRegistry: ReadonlyArray<OceansTheme> = themes;

export const resolveTheme = (id?: string): ResolvedOceansTheme => {
  const theme = themes.find(candidate => candidate.id === id) ?? defaultTheme;
  return {
    ...theme,
    colors: {...fallbackColors, ...theme.colors},
    images: {...fallbackImages, ...theme.images},
    altText: theme.altText ?? {},
    terms: {
      yesLabel: 'fish',
      noLabel: 'not fish',
      place: 'the water',
      ...theme.terms,
    },
  };
};

export const isThemeModeSupported = (
  themeId: string,
  mode: string,
): boolean => {
  const theme = themes.find(candidate => candidate.id === themeId);
  return !!theme && theme.modes.includes(mode as AppModeValue);
};

export const contrastRatio = (
  foreground: string,
  background: string,
): number => {
  const luminance = (color: string): number => {
    if (!/^#[\da-f]{6}$/i.test(color)) return NaN;
    const channels = color
      .slice(1)
      .match(/.{2}/g)!
      .map(channel => parseInt(channel, 16) / 255);
    const [r, g, b] = channels.map(value =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = luminance(foreground);
  const b = luminance(background);
  return Number.isFinite(a) && Number.isFinite(b)
    ? (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    : NaN;
};

export const validateTheme = (theme: OceansTheme): string[] => {
  const errors: string[] = [];
  if (!/^[a-z0-9-]+$/.test(theme.id))
    errors.push('id must contain lowercase letters, numbers, or hyphens');
  if (!theme.name.trim()) errors.push('name is required');
  if (!theme.modes.length) errors.push('at least one mode is required');
  theme.modes.forEach(mode => {
    if (!appModes.has(mode)) errors.push(`unsupported mode: ${mode}`);
  });
  Object.entries(theme.colors).forEach(([token, value]) => {
    if (!/^#[\da-f]{6}$/i.test(value ?? ''))
      errors.push(`colors.${token} must be a six-digit hex color`);
  });
  const textColor = theme.colors.text ?? fallbackColors.text;
  const surface = theme.colors.surface ?? fallbackColors.surface;
  const ratio = contrastRatio(textColor, surface);
  if (!Number.isFinite(ratio) || ratio < 4.5)
    errors.push('text and surface colors must meet WCAG AA contrast (4.5:1)');
  Object.entries(theme.images ?? {}).forEach(([set, paths]) => {
    if (set === 'background' || !Array.isArray(paths)) return;
    paths.forEach(path => {
      if (!theme.altText?.[path]?.trim())
        errors.push(`images.${set} entry ${path} needs altText`);
    });
  });
  Object.values(theme.text ?? {}).forEach(localeStrings => {
    Object.keys(localeStrings).forEach(key => {
      if (!(key in messages))
        errors.push(`text key ${key} is not defined in i18n/oceans.json`);
    });
  });
  return errors;
};
