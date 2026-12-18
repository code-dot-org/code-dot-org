import localization from './Localization';

// LocalizeJS swaps an element's text in several passes; this much quiet ends them.
export const SETTLE_MS = 300;
// After the dictionary arrives, text still unchanged this long stays untranslated.
export const GRACE_MS = 1500;
// Gives up on a LocalizeJS that never loads or never delivers a dictionary.
export const MAX_WAIT_MS = 5000;

const textOf = (element: Element) => element.textContent?.trim() ?? '';

/**
 * Waits for LocalizeJS to finish with an element, then calls onSettled with
 * whether its text now differs from sourceText, the text React rendered.
 * Off LocalizeJS pages, or when they show the source language, it settles
 * once LocalizeJS has loaded, untranslated.
 *
 * @returns a function that stops waiting without calling onSettled.
 */
export function watchTranslation(
  element: Element,
  sourceText: string,
  onSettled: (translated: boolean) => void
): () => void {
  let settleTimer: number | undefined;
  let graceTimer: number | undefined;
  let done = false;

  const isTranslated = () => textOf(element) !== sourceText.trim();

  const stop = () => {
    done = true;
    observer.disconnect();
    window.clearTimeout(settleTimer);
    window.clearTimeout(graceTimer);
    window.clearTimeout(capTimer);
  };

  const finish = () => {
    if (done) return;
    stop();
    onSettled(isTranslated());
  };

  const settleSoon = () => {
    window.clearTimeout(graceTimer);
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(finish, SETTLE_MS);
  };

  // A mutation that leaves the source text in place is a re-render, not a translation.
  const observer = new MutationObserver(() => {
    if (isTranslated()) settleSoon();
  });
  observer.observe(element, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  const capTimer = window.setTimeout(finish, MAX_WAIT_MS);

  localization.waitForDictionary().then(translating => {
    if (done) return;
    if (!translating) {
      finish();
    } else if (isTranslated()) {
      settleSoon();
    } else {
      graceTimer = window.setTimeout(finish, GRACE_MS);
    }
  });

  return stop;
}
