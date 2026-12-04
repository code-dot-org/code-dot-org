import {describe, expect, it} from 'vitest';

import {
  contrastRatio,
  isThemeModeSupported,
  resolveTheme,
  themeRegistry,
  validateTheme,
} from '../../../src/themes/registry';

describe('theme registry', () => {
  it('resolves each registered theme with complete fallback values', () => {
    themeRegistry.forEach(theme => {
      const resolved = resolveTheme(theme.id);
      expect(resolved.id).toBe(theme.id);
      expect(resolved.colors.primary).toMatch(/^#[\da-f]{6}$/i);
      expect(Array.isArray(resolved.images.yesItems)).toBe(true);
      expect(resolved.terms.place).toBeTruthy();
    });
  });

  it('keeps every registered definition valid', () => {
    themeRegistry.forEach(theme => expect(validateTheme(theme)).toEqual([]));
  });

  it('uses Oceans for unknown theme IDs', () => {
    expect(resolveTheme('missing').id).toBe('oceans');
  });

  it('limits Rivers and Forests to image modes', () => {
    for (const themeId of ['rivers', 'forests']) {
      expect(isThemeModeSupported(themeId, 'fishvtrash')).toBe(true);
      expect(isThemeModeSupported(themeId, 'creaturesvtrash')).toBe(true);
      expect(isThemeModeSupported(themeId, 'short')).toBe(false);
      expect(isThemeModeSupported(themeId, 'long')).toBe(false);
    }
  });
});

describe('theme validation', () => {
  const validTheme = {
    id: 'sample',
    name: 'Sample',
    modes: ['fishvtrash' as const],
    colors: {text: '#000000', surface: '#ffffff'},
    images: {yesItems: ['/yes.png']},
    altText: {'/yes.png': 'A sample item.'},
  };

  it('accepts a valid theme and WCAG AA text contrast', () => {
    expect(validateTheme(validTheme)).toEqual([]);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
  });

  it('rejects malformed IDs, colors, and missing image descriptions', () => {
    const errors = validateTheme({
      ...validTheme,
      id: 'Not valid',
      colors: {text: 'red', surface: '#ffffff'},
      altText: {},
    });
    expect(errors).toContain(
      'id must contain lowercase letters, numbers, or hyphens',
    );
    expect(errors).toContain('colors.text must be a six-digit hex color');
    expect(errors).toContain(
      'text and surface colors must meet WCAG AA contrast (4.5:1)',
    );
    expect(errors).toContain('images.yesItems entry /yes.png needs altText');
  });

  it('rejects low contrast', () => {
    expect(
      validateTheme({
        ...validTheme,
        colors: {text: '#777777', surface: '#ffffff'},
      }),
    ).toContain('text and surface colors must meet WCAG AA contrast (4.5:1)');
  });
});
