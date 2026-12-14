// The standalone harness's own overlays (the boot readout, the project
// switcher) and whether they show. The harness marks the page as having
// them; a lab embedded in studio has none, and offers no button for them.

const KEY = 'world-lab.devChrome';
const HARNESS = 'data-world-dev-harness';
const HIDDEN = 'data-world-dev-chrome-hidden';

/** The attribute an overlay carries so that it can be hidden. */
export const DEV_CHROME = 'data-world-dev-chrome';

/** CSS that hides every overlay while they are switched off. */
export const DEV_CHROME_CSS = `html[${HIDDEN}] [${DEV_CHROME}]`;

/** Said once by the harness: this page has overlays to show or hide. */
export function markDevChrome(): void {
  document.documentElement.setAttribute(HARNESS, '');
  showDevChrome(devChromeShown());
}

export const hasDevChrome = (): boolean =>
  typeof document !== 'undefined' &&
  document.documentElement.hasAttribute(HARNESS);

export function devChromeShown(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== 'hidden';
  } catch {
    return true;
  }
}

export function showDevChrome(shown: boolean): void {
  document.documentElement.toggleAttribute(HIDDEN, !shown);
  try {
    window.localStorage.setItem(KEY, shown ? 'shown' : 'hidden');
  } catch {
    // Not remembered, then.
  }
}
