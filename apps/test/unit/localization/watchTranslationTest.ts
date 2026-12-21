import localization from '@cdo/apps/localization/Localization';
import {
  GRACE_MS,
  MAX_WAIT_MS,
  SETTLE_MS,
  watchTranslation,
} from '@cdo/apps/localization/watchTranslation';

const SOURCE = 'Drag a block.';

describe('watchTranslation', () => {
  let element: HTMLElement;
  let onSettled: jest.Mock;
  let resolveDictionary: (translating: boolean) => void;

  beforeEach(() => {
    jest.useFakeTimers();
    element = document.createElement('div');
    element.textContent = SOURCE;
    onSettled = jest.fn();
    jest.spyOn(localization, 'waitForDictionary').mockReturnValue(
      new Promise(resolve => {
        resolveDictionary = resolve;
      })
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  async function dictionaryArrives(translating = true) {
    resolveDictionary(translating);
    await Promise.resolve();
  }

  // MutationObserver callbacks run as microtasks.
  async function translate(text: string) {
    element.textContent = text;
    await Promise.resolve();
  }

  it('settles untranslated at once when nothing will be translated', async () => {
    watchTranslation(element, SOURCE, onSettled);
    await dictionaryArrives(false);
    expect(onSettled).toHaveBeenCalledWith(false);
  });

  it('settles translated once the text stops changing', async () => {
    watchTranslation(element, SOURCE, onSettled);
    await dictionaryArrives();
    await translate('Arrastra');
    jest.advanceTimersByTime(SETTLE_MS - 1);
    await translate('Arrastra un bloque.');
    jest.advanceTimersByTime(SETTLE_MS - 1);
    expect(onSettled).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onSettled).toHaveBeenCalledWith(true);
  });

  it('settles untranslated when the text is unchanged after the grace period', async () => {
    watchTranslation(element, SOURCE, onSettled);
    await dictionaryArrives();
    jest.advanceTimersByTime(GRACE_MS - 1);
    expect(onSettled).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onSettled).toHaveBeenCalledWith(false);
  });

  it('ignores a re-render that leaves the source text', async () => {
    watchTranslation(element, SOURCE, onSettled);
    await dictionaryArrives();
    await translate(SOURCE);
    jest.advanceTimersByTime(SETTLE_MS);
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('settles soon when the text was translated before the dictionary event', async () => {
    watchTranslation(element, SOURCE, onSettled);
    await translate('Arrastra un bloque.');
    await dictionaryArrives();
    jest.advanceTimersByTime(SETTLE_MS);
    expect(onSettled).toHaveBeenCalledWith(true);
  });

  it('gives up when the dictionary never arrives', () => {
    watchTranslation(element, SOURCE, onSettled);
    jest.advanceTimersByTime(MAX_WAIT_MS);
    expect(onSettled).toHaveBeenCalledWith(false);
  });

  it('never settles once stopped', async () => {
    const stop = watchTranslation(element, SOURCE, onSettled);
    stop();
    await dictionaryArrives(false);
    jest.advanceTimersByTime(MAX_WAIT_MS);
    expect(onSettled).not.toHaveBeenCalled();
  });
});
