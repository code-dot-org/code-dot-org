// The module probes speechSynthesis as it loads.
const load = () => {
  let loaded: typeof import('@cdo/apps/util/BrowserTextToSpeech');
  jest.isolateModules(() => {
    loaded = jest.requireActual('@cdo/apps/util/BrowserTextToSpeech');
  });
  return loaded!;
};

describe('BrowserTextToSpeech', () => {
  it('loads, unavailable, in a browser without the Web Speech API', () => {
    const synth = window.speechSynthesis;
    Reflect.deleteProperty(window, 'speechSynthesis');
    try {
      expect(load().isTtsAvailable()).toBe(false);
      expect(() =>
        window.dispatchEvent(new Event('beforeunload'))
      ).not.toThrow();
    } finally {
      window.speechSynthesis = synth;
    }
  });
});
