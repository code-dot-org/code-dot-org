import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {mount} from 'enzyme'; // eslint-disable-line no-restricted-imports
import React from 'react';
import {act} from 'react-dom/test-utils';
import {Provider} from 'react-redux';
import {createStore} from 'redux';
import sinon from 'sinon'; // eslint-disable-line no-restricted-imports

import DCDO from '@cdo/apps/dcdo';
import localization from '@cdo/apps/localization/Localization';
import {
  AudioQueue,
  AudioQueueContext,
} from '@cdo/apps/templates/instructions/AudioQueue';
import ConnectedInlineAudio, {
  UnconnectedInlineAudio as InlineAudio,
} from '@cdo/apps/templates/instructions/InlineAudio';

import {assert, expect} from '../../../util/reconfiguredChai'; // eslint-disable-line no-restricted-imports
import {setExternalGlobals} from '../../../util/testUtils';

const mockBrowserTts = {isTtsAvailable: true, speak() {}, cancel() {}};
jest.mock('@cdo/apps/sharedComponents/BrowserTextToSpeechWrapper', () => ({
  useBrowserTextToSpeech: () => mockBrowserTts,
}));

const mockWatchTranslation = sinon.stub();
jest.mock('@cdo/apps/localization/watchTranslation', () => ({
  watchTranslation: (...args) => mockWatchTranslation(...args),
}));

let fakeAudios = [];

const DEFAULT_PROPS = {
  assetUrl: () => {},
  isK1: true,
  locale: 'it_it',
  speechLocale: 'it-IT',
  src: 'test_source',
  textToSpeechEnabled: true,
  style: {
    button: {},
    buttonImg: {},
  },
  ttsAutoplayEnabled: false,
};

function getComponent(element) {
  const wrapper = mount(<AudioQueue>{element}</AudioQueue>);
  return wrapper.at(0).find(InlineAudio);
}

function renderedContent(text) {
  const element = document.createElement('div');
  element.textContent = text;
  return {current: element};
}

function failMp3() {
  act(() => {
    fakeAudios[fakeAudios.length - 1].dispatchEvent(new Event('error'));
  });
}

describe('InlineAudio', function () {
  setExternalGlobals();

  let windowAudio;

  beforeEach(() => {
    fakeAudios = [];
    windowAudio = window.Audio;
    window.Audio = FakeAudio;
  });

  afterEach(() => {
    window.Audio = windowAudio;
  });

  it('uses a given src if there is one', function () {
    const src = 'test';
    const component = getComponent(
      <InlineAudio
        assetUrl={function () {}}
        isK1={true}
        locale="en_us"
        src={src}
      />
    );
    const result = component.instance().getAudioSrc();
    assert.equal(src, result);
  });

  it('generates a src from message text if none is given', function () {
    const component = getComponent(
      <InlineAudio
        assetUrl={function () {}}
        isK1={true}
        locale="en_us"
        message={'test'}
      />
    );

    const result = component.instance().getAudioSrc();
    assert.equal(
      result,
      'https://tts.code.org/sharon22k/180/100/098f6bcd4621d373cade4e832627b4f6/test.mp3'
    );
  });

  it('does not generate src from message text if no voice is available for locale', function () {
    const component = getComponent(
      <InlineAudio
        assetUrl={function () {}}
        isK1={true}
        locale="aa_aa"
        message={'test'}
      />
    );

    const result = component.instance().getAudioSrc();
    assert.equal(result, undefined);
  });

  it('can handle (select) non-english locales', function () {
    const component = getComponent(
      <InlineAudio
        assetUrl={function () {}}
        isK1={true}
        locale="it_it"
        message={'test'}
      />
    );

    const result = component.instance().getAudioSrc();
    assert.equal(
      result,
      'https://tts.code.org/vittorio22k/180/100/098f6bcd4621d373cade4e832627b4f6/test.mp3'
    );
  });

  it('renders controls if text-to-speech is enabled and sound is loaded', function () {
    const wrapper = mount(
      <InlineAudio {...DEFAULT_PROPS} textToSpeechEnabled />
    );
    expect(wrapper.find('.inline-audio').exists()).to.be.false;
    const component = wrapper.at(0);
    component.instance().setState({loaded: true});
    wrapper.setProps({});
    expect(wrapper.find('.inline-audio').exists()).to.be.true;
  });

  it('can toggle audio', async function () {
    const component = getComponent(<InlineAudio {...DEFAULT_PROPS} />);

    expect(component.state().playing).to.be.false;
    await act(() => {
      component.instance().toggleAudio();
    });
    await waitFor(() => {
      component.update();
      expect(component.state().playing).to.be.true;
    });
    component.instance().toggleAudio();
    await waitFor(() => {
      expect(component.state().playing).to.be.false;
    });
  });

  it('autoplays if autoplay of text-to-speech is enabled', async function () {
    const component = getComponent(
      <InlineAudio assetUrl={function () {}} ttsAutoplayEnabled={true} />
    );

    // FakeAudio.play resolves a promise; let its then-callback set state.
    await act(() => Promise.resolve());
    expect(component.state().playing).to.be.true;
  });

  it('when playAudio resolves, state.playing set to true', async () => {
    const component = getComponent(
      <InlineAudio assetUrl={function () {}} ttsAutoplayEnabled={false} />
    );

    expect(component.state().playing).to.be.false;
    await act(() => component.instance().playAudio());
    expect(component.state().playing).to.be.true;
  });

  it('only initializes Audio once', async function () {
    sinon.spy(window, 'Audio');
    const component = getComponent(<InlineAudio {...DEFAULT_PROPS} />);

    await waitFor(() => {
      expect(window.Audio).to.have.been.calledOnce;
      component.instance().playAudio();
      expect(window.Audio).to.have.been.calledOnce;
      component.instance().pauseAudio();
      expect(window.Audio).to.have.been.calledOnce;
      component.instance().playAudio();
      expect(window.Audio).to.have.been.calledOnce;
    });
    sinon.restore();
  });

  it('handles source update gracefully, stopping audio', async function () {
    const wrapper = mount(<InlineAudio {...DEFAULT_PROPS} />);
    const component = wrapper.at(0);
    await act(() => component.instance().playAudio());
    expect(component.state().playing).to.be.true;

    const audio = component.state().audio;
    act(() => {
      wrapper.setProps({src: 'state2'});
    });
    expect(component.state().audio).not.to.equal(audio);
    expect(component.state().playing).to.be.false;
    expect(component.state().error).to.be.false;
  });

  it('calls addToQueue for each InlineAudio rendered', () => {
    const addToQueueSpy = sinon.spy();
    render(
      <AudioQueueContext.Provider
        value={{
          addToQueue: addToQueueSpy,
          playNextAudio: () => {},
          clearQueue: () => {},
          isPlaying: {current: false},
          claimPlayback: () => {},
          releasePlayback: () => {},
        }}
      >
        <InlineAudio {...DEFAULT_PROPS} ttsAutoplayEnabled={true} />
        <InlineAudio {...DEFAULT_PROPS} ttsAutoplayEnabled={true} />
      </AudioQueueContext.Provider>
    );
    expect(addToQueueSpy).to.have.been.calledTwice;
  });

  it('does not add to queue if autoplay is off', () => {
    const addToQueueSpy = sinon.spy();
    render(
      <AudioQueueContext.Provider
        value={{
          addToQueue: addToQueueSpy,
          playNextAudio: () => {},
          clearQueue: () => {},
          isPlaying: {current: false},
          claimPlayback: () => {},
          releasePlayback: () => {},
        }}
      >
        <InlineAudio {...DEFAULT_PROPS} />
      </AudioQueueContext.Provider>
    );
    expect(addToQueueSpy).to.not.have.been.called;
  });

  describe('when the MP3 fails to load', () => {
    const CONTENT = renderedContent('Arrastra un bloque.');
    let utterance, speak, cancelSpeech;

    beforeEach(() => {
      utterance = new EventTarget();
      speak = sinon.stub().returns(utterance);
      cancelSpeech = sinon.spy();
    });

    function renderWithSpeech(props = {}) {
      return render(
        <AudioQueue>
          <InlineAudio
            {...DEFAULT_PROPS}
            contentRef={CONTENT}
            speechFallbackEnabled
            speak={speak}
            cancelSpeech={cancelSpeech}
            {...props}
          />
        </AudioQueue>
      );
    }

    function clickPlay() {
      fireEvent.click(screen.getByRole('button', {name: 'Play audio'}));
    }

    function fireUtterance(type, error) {
      const event = new Event(type);
      event.error = error;
      act(() => {
        utterance.dispatchEvent(event);
      });
    }

    function renderSource(src, rerender = render) {
      return rerender(
        <AudioQueue>
          <InlineAudio
            {...DEFAULT_PROPS}
            src={src}
            contentRef={CONTENT}
            speechFallbackEnabled
            speak={speak}
            cancelSpeech={cancelSpeech}
          />
        </AudioQueue>
      );
    }

    it('offers speech again when a new source fails to load too', () => {
      const {rerender} = renderSource('long_instructions');
      failMp3();
      renderSource('short_instructions', rerender);
      expect(fakeAudios).to.have.length(2);
      failMp3();
      clickPlay();
      expect(speak).to.have.been.calledOnce;
    });

    it('plays a new source that loads after an earlier one failed', () => {
      const {rerender} = renderSource('long_instructions');
      failMp3();
      renderSource('short_instructions', rerender);
      act(() => {
        fakeAudios[1].dispatchEvent(new Event('canplay'));
      });
      clickPlay();
      expect(speak).not.to.have.been.called;
    });

    it('hides controls when browser speech is off', () => {
      renderWithSpeech({speechFallbackEnabled: false});
      failMp3();
      expect(screen.queryByRole('button')).to.be.null;
    });

    it('hides controls when there is no content to speak', () => {
      renderWithSpeech({contentRef: undefined});
      failMp3();
      expect(screen.queryByRole('button')).to.be.null;
    });

    it('hides controls when the content is not on the page', () => {
      renderWithSpeech({contentRef: {current: null}});
      failMp3();
      expect(screen.queryByRole('button')).to.be.null;
    });

    it('speaks the rendered content, as LocalizeJS translated it', () => {
      renderWithSpeech();
      failMp3();
      clickPlay();
      expect(speak).to.have.been.calledOnceWith('Arrastra un bloque.');
    });

    it('shows the pause control while speaking and cancels speech when toggled', () => {
      renderWithSpeech();
      failMp3();
      clickPlay();
      fireUtterance('start');
      fireEvent.click(screen.getByRole('button', {name: 'Pause audio'}));
      expect(cancelSpeech).to.have.been.calledOnce;
      expect(screen.getByRole('button', {name: 'Play audio'})).to.exist;
    });

    it('keeps speaking when the MP3 fails after speech started', () => {
      renderWithSpeech({speechLocale: 'es-MX'});
      clickPlay();
      fireUtterance('start');
      failMp3();
      fireEvent.click(screen.getByRole('button', {name: 'Pause audio'}));
      expect(cancelSpeech).to.have.been.calledOnce;
      expect(speak).to.have.been.calledOnce;
    });

    it('shows the play control again when speech ends', () => {
      renderWithSpeech();
      failMp3();
      clickPlay();
      fireUtterance('start');
      fireUtterance('end');
      expect(screen.getByRole('button', {name: 'Play audio'})).to.exist;
    });

    function renderAutoplayed({playNextAudio, clearQueue = () => {}}) {
      render(
        <AudioQueueContext.Provider
          value={{
            addToQueue: () => {},
            playNextAudio,
            clearQueue,
            isPlaying: {current: false},
            claimPlayback: () => {},
            releasePlayback: () => {},
          }}
        >
          <InlineAudio
            {...DEFAULT_PROPS}
            contentRef={CONTENT}
            ttsAutoplayEnabled
            speechFallbackEnabled
            speak={speak}
            cancelSpeech={cancelSpeech}
          />
        </AudioQueueContext.Provider>
      );
    }

    function renderAutoplayedSpeech(queue) {
      renderAutoplayed(queue);
      failMp3();
      clickPlay();
      fireUtterance('start');
    }

    it('plays the next queued audio when autoplayed speech ends', () => {
      const playNextAudio = sinon.spy();
      renderAutoplayedSpeech({playNextAudio});
      fireUtterance('end');
      expect(playNextAudio).to.have.been.calledOnce;
    });

    it('plays the next queued audio when autoplayed speech fails', () => {
      const playNextAudio = sinon.spy();
      renderAutoplayedSpeech({playNextAudio});
      fireUtterance('error', 'synthesis-failed');
      expect(playNextAudio).to.have.been.calledOnce;
      expect(screen.getByRole('button', {name: 'Play audio'})).to.exist;
    });

    it('clears the autoplay queue when another control interrupts its speech', () => {
      const playNextAudio = sinon.spy();
      const clearQueue = sinon.spy();
      renderAutoplayedSpeech({playNextAudio, clearQueue});
      fireUtterance('error', 'interrupted');
      expect(playNextAudio).not.to.have.been.called;
      expect(clearQueue).to.have.been.calledOnce;
      expect(screen.getByRole('button', {name: 'Play audio'})).to.exist;
    });

    it('retries autoplayed speech after a gesture when the browser blocks it', () => {
      const playNextAudio = sinon.spy();
      renderAutoplayedSpeech({playNextAudio});
      fireUtterance('error', 'not-allowed');
      fireEvent.keyDown(document);
      expect(speak).to.have.been.calledTwice;
      expect(playNextAudio).not.to.have.been.called;
    });

    it('speaks an autoplayed item whose MP3 turns out missing', async () => {
      renderAutoplayed({playNextAudio: () => {}});
      const audio = fakeAudios[0];
      act(() => {
        audio.dispatchEvent(new Event('canplay'));
      });
      audio.error = {code: 4};
      audio.play = () =>
        Promise.reject(new DOMException('No source', 'NotSupportedError'));
      clickPlay();
      await waitFor(() => expect(speak).to.have.been.calledOnce);
    });

    it('spells out every "???" it speaks', () => {
      renderWithSpeech({
        contentRef: renderedContent('Replace "???" and "???".'),
      });
      failMp3();
      clickPlay();
      expect(speak).to.have.been.calledOnceWith(
        'Replace the question marks and the question marks.'
      );
    });

    it('speaks when playing finds the MP3 missing', async () => {
      renderWithSpeech();
      const audio = fakeAudios[0];
      act(() => {
        audio.dispatchEvent(new Event('canplay'));
      });
      audio.error = {code: 4};
      audio.play = () =>
        Promise.reject(new DOMException('No source', 'NotSupportedError'));
      clickPlay();
      await waitFor(() => expect(speak).to.have.been.calledOnce);
    });

    it('cancels its speech when unmounted', () => {
      const {unmount} = renderWithSpeech();
      failMp3();
      clickPlay();
      fireUtterance('start');
      unmount();
      expect(cancelSpeech).to.have.been.calledOnce;
    });

    it('cancels speech that has not started yet when unmounted', () => {
      const {unmount} = renderWithSpeech();
      failMp3();
      clickPlay();
      unmount();
      expect(cancelSpeech).to.have.been.calledOnce;
    });

    it('ignores events from speech it cancelled', () => {
      renderWithSpeech();
      failMp3();
      clickPlay();
      fireUtterance('start');
      fireEvent.click(screen.getByRole('button', {name: 'Pause audio'}));
      fireUtterance('start');
      expect(screen.getByRole('button', {name: 'Play audio'})).to.exist;
    });
  });

  describe('when the recording loads', () => {
    let speak;

    beforeEach(() => {
      speak = sinon.stub().returns(new EventTarget());
    });

    function playLoadedRecording(props) {
      render(
        <AudioQueue>
          <InlineAudio
            {...DEFAULT_PROPS}
            contentRef={renderedContent('Arrastra un bloque.')}
            speechFallbackEnabled
            speak={speak}
            cancelSpeech={() => {}}
            {...props}
          />
        </AudioQueue>
      );
      act(() => {
        fakeAudios[0].dispatchEvent(new Event('canplay'));
      });
      fireEvent.click(screen.getByRole('button', {name: 'Play audio'}));
    }

    async function expectRecordingPlayed() {
      await waitFor(
        () => expect(screen.getByRole('button', {name: 'Pause audio'})).to.exist
      );
      expect(speak).not.to.have.been.called;
    }

    it('speaks text in another language than the recording instead of playing it', () => {
      playLoadedRecording({speechLocale: 'es-MX'});
      expect(speak).to.have.been.calledOnceWith('Arrastra un bloque.', 'es-MX');
    });

    it("plays the recording when the text is in the recording's language", async () => {
      playLoadedRecording({speechLocale: 'it-IT'});
      await expectRecordingPlayed();
    });

    it('speaks on a page whose locale has no recorded voice', () => {
      playLoadedRecording({locale: 'uk_ua', speechLocale: 'en-US'});
      expect(speak).to.have.been.calledOnceWith('Arrastra un bloque.', 'en-US');
    });

    it('hides controls on a page whose locale has no recorded voice when speech is off', () => {
      render(
        <AudioQueue>
          <InlineAudio
            {...DEFAULT_PROPS}
            locale="uk_ua"
            contentRef={renderedContent('Arrastra un bloque.')}
            speechFallbackEnabled={false}
          />
        </AudioQueue>
      );
      act(() => {
        fakeAudios[0].dispatchEvent(new Event('canplay'));
      });
      expect(screen.queryByRole('button')).to.be.null;
    });

    it('plays the recording when the other language has no browser speech', async () => {
      playLoadedRecording({
        speechLocale: 'es-MX',
        speechFallbackEnabled: false,
      });
      await expectRecordingPlayed();
    });
  });

  describe('browser speech locale gate', () => {
    const KEY = 'browser-tts-button-enabled-locales';

    afterEach(() => {
      DCDO.reset();
      mockBrowserTts.isTtsAvailable = true;
      jest.restoreAllMocks();
    });

    function renderConnected(props = {}) {
      const store = createStore(() => ({
        pageConstants: {
          assetUrl: () => {},
          textToSpeechEnabled: true,
          locale: 'it_it',
        },
        instructions: {
          noInstructionsWhenCollapsed: true,
          ttsAutoplayEnabledForLevel: false,
        },
      }));
      render(
        <Provider store={store}>
          <AudioQueue>
            <ConnectedInlineAudio
              src="test_source"
              contentRef={renderedContent('Drag a block.')}
              {...props}
            />
          </AudioQueue>
        </Provider>
      );
      failMp3();
    }

    it('offers speech in a locale the DCDO flag lists', () => {
      DCDO.set(KEY, ['en-US']);
      renderConnected();
      expect(screen.getByRole('button', {name: 'Play audio'})).to.exist;
    });

    it('offers speech in every locale when the DCDO flag is true', () => {
      DCDO.set(KEY, true);
      renderConnected();
      expect(screen.getByRole('button', {name: 'Play audio'})).to.exist;
    });

    it('withholds speech in a locale the DCDO flag omits', () => {
      DCDO.set(KEY, ['es-MX']);
      renderConnected();
      expect(screen.queryByRole('button')).to.be.null;
    });

    function showLocale(locale) {
      jest.spyOn(localization, 'locale', 'get').mockReturnValue(locale);
    }

    function expectSpoken(text, locale, props) {
      const speak = sinon
        .stub(mockBrowserTts, 'speak')
        .returns(new EventTarget());
      try {
        renderConnected(props);
        fireEvent.click(screen.getByRole('button', {name: 'Play audio'}));
        expect(speak).to.have.been.calledOnceWith(text, locale);
      } finally {
        speak.restore();
      }
    }

    it('speaks untranslated text in English on a page in another language', () => {
      DCDO.set(KEY, ['en-US']);
      showLocale('es-MX');
      expectSpoken('Drag a block.', 'en-US', {untranslated: true});
    });

    it('speaks the untranslated LocalizeJS source in English', () => {
      DCDO.set(KEY, ['en-US']);
      showLocale('source');
      expectSpoken('Drag a block.', 'en-US');
    });

    const OVERRIDE = {ttsOverride: 'Drag one block.'};

    it('speaks the override in place of English instructions', () => {
      DCDO.set(KEY, ['en-US']);
      showLocale('en-US');
      expectSpoken('Drag one block.', 'en-US', OVERRIDE);
    });

    it('speaks the override for untranslated instructions on a page in another language', () => {
      DCDO.set(KEY, ['en-US']);
      showLocale('es-MX');
      expectSpoken('Drag one block.', 'en-US', {
        ...OVERRIDE,
        untranslated: true,
      });
    });

    it('speaks the LocalizeJS translation instead of the English override', () => {
      DCDO.set(KEY, true);
      showLocale('es-MX');
      expectSpoken('Drag a block.', 'es-MX', OVERRIDE);
    });

    it('speaks the override when the instructions are not on the page', () => {
      DCDO.set(KEY, ['en-US']);
      showLocale('en-US');
      expectSpoken('Drag one block.', 'en-US', {
        ...OVERRIDE,
        contentRef: {current: null},
      });
    });

    it('withholds speech when the browser has no voices', () => {
      DCDO.set(KEY, true);
      mockBrowserTts.isTtsAvailable = false;
      renderConnected();
      expect(screen.queryByRole('button')).to.be.null;
    });
  });

  describe('on a LocalizeJS page shown in another language', () => {
    const SOURCE = 'Drag a block.';
    let content, speak, stopWatching;

    beforeEach(() => {
      jest.spyOn(localization, 'isLocalizeJS').mockReturnValue(true);
      content = renderedContent(SOURCE);
      speak = sinon.stub().returns(new EventTarget());
      stopWatching = sinon.spy();
      mockWatchTranslation.reset();
      mockWatchTranslation.returns(stopWatching);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    const PROPS = {
      locale: 'en_us',
      speechLocale: 'es-MX',
      speechFallbackEnabled: true,
      sourceSpeechEnabled: true,
    };

    function renderControl(props = {}, addToQueue = () => {}) {
      return render(
        <AudioQueueContext.Provider
          value={{
            addToQueue,
            playNextAudio: () => {},
            clearQueue: () => {},
            isPlaying: {current: false},
            claimPlayback: () => {},
            releasePlayback: () => {},
          }}
        >
          <InlineAudio
            {...DEFAULT_PROPS}
            {...PROPS}
            contentRef={content}
            speak={speak}
            cancelSpeech={() => {}}
            {...props}
          />
        </AudioQueueContext.Provider>
      );
    }

    function settleTranslation() {
      const [, , onSettled] = mockWatchTranslation.firstCall.args;
      act(() => onSettled());
    }

    it('queues autoplay only once the translation settles', () => {
      const addToQueue = sinon.spy();
      renderControl({ttsAutoplayEnabled: true}, addToQueue);
      expect(mockWatchTranslation).to.have.been.calledOnceWith(
        content.current,
        SOURCE
      );
      expect(addToQueue).not.to.have.been.called;
      settleTranslation();
      expect(addToQueue).to.have.been.calledOnce;
    });

    it('does not wait when autoplay is off', () => {
      renderControl();
      expect(mockWatchTranslation).not.to.have.been.called;
    });

    it('stops waiting when unmounted', () => {
      const {unmount} = renderControl({ttsAutoplayEnabled: true});
      unmount();
      expect(stopWatching).to.have.been.calledOnce;
    });

    it('plays the English recording for text LocalizeJS left untranslated', async () => {
      renderControl();
      act(() => {
        fakeAudios[0].dispatchEvent(new Event('canplay'));
      });
      fireEvent.click(screen.getByRole('button', {name: 'Play audio'}));
      await waitFor(
        () => expect(screen.getByRole('button', {name: 'Pause audio'})).to.exist
      );
      expect(speak).not.to.have.been.called;
    });

    it('speaks untranslated text in English when the recording fails', () => {
      renderControl({sourceSpeechText: 'Drag one block.'});
      failMp3();
      fireEvent.click(screen.getByRole('button', {name: 'Play audio'}));
      expect(speak).to.have.been.calledOnceWith('Drag one block.', 'en-US');
    });

    it('speaks translated text in the language of the page', () => {
      renderControl({sourceSpeechText: 'Drag one block.'});
      act(() => {
        fakeAudios[0].dispatchEvent(new Event('canplay'));
      });
      content.current.textContent = 'Arrastra un bloque.';
      fireEvent.click(screen.getByRole('button', {name: 'Play audio'}));
      expect(speak).to.have.been.calledOnceWith('Arrastra un bloque.', 'es-MX');
    });
  });

  describe('with several controls on the page', () => {
    const SPEECH = {speechLocale: 'en-US'};
    const RECORDING = {};
    let utterance, speak, cancelSpeech;

    beforeEach(() => {
      utterance = new EventTarget();
      speak = sinon.stub().returns(utterance);
      cancelSpeech = sinon.spy();
    });

    function renderControls(...controls) {
      render(
        <AudioQueue>
          {controls.map((props, index) => (
            <InlineAudio
              key={index}
              {...DEFAULT_PROPS}
              contentRef={renderedContent('Drag a block.')}
              speechFallbackEnabled
              speak={speak}
              cancelSpeech={cancelSpeech}
              {...props}
            />
          ))}
        </AudioQueue>
      );
      fakeAudios.forEach(audio =>
        act(() => {
          audio.dispatchEvent(new Event('canplay'));
        })
      );
    }

    function press(index) {
      fireEvent.click(screen.getAllByRole('button')[index]);
    }

    function labelOf(index) {
      return screen.getAllByRole('button')[index].getAttribute('aria-label');
    }

    async function expectPlaying(index) {
      await waitFor(() => expect(labelOf(index)).to.equal('Pause audio'));
    }

    it('stops speech when another control plays its recording', async () => {
      renderControls(SPEECH, RECORDING);
      press(0);
      act(() => {
        utterance.dispatchEvent(new Event('start'));
      });
      press(1);
      await expectPlaying(1);
      expect(cancelSpeech).to.have.been.calledOnce;
      expect(labelOf(0)).to.equal('Play audio');
    });

    it('pauses a recording when another control speaks', async () => {
      renderControls(RECORDING, SPEECH);
      const pause = sinon.spy(fakeAudios[0], 'pause');
      press(0);
      await expectPlaying(0);
      press(1);
      expect(pause).to.have.been.calledOnce;
      expect(speak).to.have.been.calledOnce;
    });

    it('pauses a recording when another control plays its own', async () => {
      renderControls(RECORDING, RECORDING);
      const pause = sinon.spy(fakeAudios[0], 'pause');
      press(0);
      await expectPlaying(0);
      press(1);
      await expectPlaying(1);
      expect(pause).to.have.been.calledOnce;
    });
  });
});

class FakeAudio {
  constructor() {
    this.events = new EventTarget();
    fakeAudios.push(this);
  }
  play() {
    return Promise.resolve();
  }
  pause() {}
  load() {}
  addEventListener(...args) {
    this.events.addEventListener(...args);
  }
  removeEventListener(...args) {
    this.events.removeEventListener(...args);
  }
  dispatchEvent(event) {
    return this.events.dispatchEvent(event);
  }
  removeAttribute() {}
}
