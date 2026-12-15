const FONT_AWESOME_STYLESHEETS = [
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/fontawesome.min.css',
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/brands.min.css',
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/solid.min.css',
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/regular.min.css',
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/v4-font-face.min.css',
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/v4-shims.min.css',
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/duotone.min.css',
  'https://dsco.code.org/assets/font-awesome-pro/1795789597/css/custom-icons.min.css',
];

// The v7 kit draws these four Quest Builder icons 15-30% smaller than the v6
// kit does; take them from the v6 kit's font until design re-uploads them.
const V6_KIT_ICONS: Record<string, string> = {
  axolotl: 'e040',
  blob: 'e041',
  dumpling: 'e03e',
  penguin: 'e03f',
};
const V6_KIT_FONT_OVERRIDES = [
  '@font-face { font-family: "Font Awesome Kit v6"; font-style: normal; font-display: block; src: url("https://dsco.code.org/assets/font-awesome-pro/1796169597/webfonts/custom-icons.woff2") format("woff2"); }',
  ...Object.entries(V6_KIT_ICONS).map(
    ([name, codepoint]) =>
      `.fak.fa-${name}, .fa-kit.fa-${name} { --fa-family: "Font Awesome Kit v6"; --fa: "\\${codepoint}"; }`,
  ),
].join('\n');

// FA 7 fixes every icon at 1.25em wide; size icons to their glyph instead,
// unless they opt in with fa-fw.
const FONT_AWESOME_OVERRIDES = `:root { --fa-width: auto; }\n${V6_KIT_FONT_OVERRIDES}`;

/**
 * Injects FontAwesome's stylesheets. Returns a promise that resolves once they
 * are in the DOM (so callers can gate rendering on it).
 *
 * Pass `{layer}` to place FontAwesome in a named cascade layer. Consumers that
 * put MUI's emotion styles in a layer (StyledEngine `enableCssLayer`) need this:
 * otherwise FA's *unlayered* base rules (e.g. icon `line-height: 1`) beat every
 * layered MUI styleOverride, shrinking icon line-boxes.
 *
 * We fetch each sheet and inline its rules inside a single `@layer <name> { … }`
 * block rather than using `@import url(…) layer(…)`. Applitools' Ultrafast Grid
 * DOM snapshot inlines an external `@import`'s content but drops the `layer()`,
 * so the cross-origin `@import` form silently renders unlayered there. An inline
 * `@layer` block is captured verbatim. FA's font URLs are absolute, so the
 * inlined rules need no rewriting.
 */
export function injectFontAwesome(
  options: {layer?: string} = {},
): Promise<void> {
  const {layer} = options;

  if (layer) {
    return Promise.all(
      FONT_AWESOME_STYLESHEETS.map(href =>
        fetch(href).then(response => response.text()),
      ),
    ).then(cssTexts => {
      const style = document.createElement('style');
      style.textContent = `@layer ${layer} {\n${[...cssTexts, FONT_AWESOME_OVERRIDES].join('\n')}\n}`;
      document.head.appendChild(style);
    });
  }

  FONT_AWESOME_STYLESHEETS.forEach(href => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  });
  const style = document.createElement('style');
  style.textContent = FONT_AWESOME_OVERRIDES;
  document.head.appendChild(style);
  return Promise.resolve();
}
