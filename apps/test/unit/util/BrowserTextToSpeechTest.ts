// The module probes speechSynthesis as it loads.
const load = () => {
  let loaded: typeof import('@cdo/apps/util/BrowserTextToSpeech');
  jest.isolateModules(() => {
    loaded = jest.requireActual('@cdo/apps/util/BrowserTextToSpeech');
  });
  return loaded!;
};

describe('BrowserTextToSpeech', () => {
  describe('in a browser without the Web Speech API', () => {
    let synth: SpeechSynthesis;

    beforeEach(() => {
      synth = window.speechSynthesis;
      Reflect.deleteProperty(window, 'speechSynthesis');
    });

    afterEach(() => {
      window.speechSynthesis = synth;
    });

    it('loads, unavailable', () => {
      expect(load().isTtsAvailable()).toBe(false);
      expect(() =>
        window.dispatchEvent(new Event('beforeunload'))
      ).not.toThrow();
    });

    it('ignores cancel, pause and resume, as lab2 calls them on level load', () => {
      const tts = load();
      expect(() => {
        tts.cancel();
        tts.pause();
        tts.resume();
      }).not.toThrow();
    });
  });
});
