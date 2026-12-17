import classNames from 'classnames';
import md5 from 'md5';
import PropTypes from 'prop-types';
import React from 'react';
import {connect} from 'react-redux';

import localization, {useLocalization} from '@cdo/apps/localization';
import {watchTranslation} from '@cdo/apps/localization/watchTranslation';
import {useBrowserTextToSpeech} from '@cdo/apps/sharedComponents/BrowserTextToSpeechWrapper';
import {
  isBrowserTtsEnabledForLocale,
  speechLocaleFor,
} from '@cdo/apps/util/BrowserTextToSpeech';
import {languageOf} from '@cdo/apps/util/locale';
import {DefaultLocale} from '@cdo/generated-scripts/sharedConstants';
import {Voices} from '@cdo/generated-scripts/sharedVoices';

import {AudioQueueContext} from './AudioQueue';

import moduleStyles from './inline-audio.module.scss';

const TTS_URL = 'https://tts.code.org';
// Error codes a speech gets when another button's speech cancels it.
const SPEECH_INTERRUPTIONS = ['interrupted', 'canceled'];

// pulled from the example here https://developers.google.com/web/updates/2018/11/web-audio-autoplay
const AUDIO_ENABLING_DOM_EVENTS = [
  'click',
  'contextmenu',
  'auxclick',
  'dblclick',
  'mousedown',
  'mouseup',
  'pointerup',
  'touchend',
  'keydown',
  'keyup',
];

class InlineAudio extends React.Component {
  static propTypes = {
    assetUrl: PropTypes.func.isRequired,
    locale: PropTypes.string,
    textToSpeechEnabled: PropTypes.bool,
    src: PropTypes.string,
    message: PropTypes.string,
    // Spoken when the MP3 fails to load; rendered text carries LocalizeJS translations.
    contentRef: PropTypes.shape({current: PropTypes.instanceOf(Element)}),
    // The server found no translation, so the text is English.
    untranslated: PropTypes.bool,
    style: PropTypes.object,
    ttsAutoplayEnabled: PropTypes.bool,
    isRoundedVolumeIcon: PropTypes.bool,
    // TODO: [Phase 2] This is a switch for legacy styles needed to revert Javalab rebranding changes.
    //  once we update Javalab to new styles we'll need to remove this prop and all of it's usage
    //  more info here: https://github.com/code-dot-org/code-dot-org/pull/50924
    isLegacyStyles: PropTypes.bool,

    // when we need to wait for DOM event to trigger audio autoplay
    // this is the element ID that we'll be listening to
    autoplayTriggerElementId: PropTypes.string,

    // Provided by redux
    // To Log TTS usage
    puzzleNumber: PropTypes.number,
    userId: PropTypes.number,
    isOnCSFPuzzle: PropTypes.bool,

    // Provided by useBrowserTextToSpeech and useLocalization
    speechFallbackEnabled: PropTypes.bool,
    speechLocale: PropTypes.string,
    speechText: PropTypes.string,
    // For text LocalizeJS left in English on a page in another language.
    sourceSpeechEnabled: PropTypes.bool,
    sourceSpeechText: PropTypes.string,
    speak: PropTypes.func,
    cancelSpeech: PropTypes.func,
  };

  state = {
    audio: undefined,
    playing: false,
    error: false,
    loaded: false,
    autoplayed: false,
  };

  constructor(props) {
    super(props);
    this.autoplayAudio = this.autoplayAudio.bind(this);
    this.autoplayTriggerElement = null;
  }

  componentDidMount() {
    this.getAudioElement();
    // LocalizeJS has not reached the DOM React just committed: this is the English.
    this.recordSourceText();
    if (this.props.ttsAutoplayEnabled && !this.state.autoplayed) {
      const {autoplayTriggerElementId} = this.props;
      this.autoplayTriggerElement = autoplayTriggerElementId
        ? document.getElementById(autoplayTriggerElementId)
        : document;

      const {addToQueue} = this.context;
      const content = this.props.contentRef?.current;
      if (this.sourceText !== undefined && content) {
        // Autoplay speaks the text as the student will read it.
        this.stopWatchingTranslation = watchTranslation(
          content,
          this.sourceText,
          () => {
            this.stopWatchingTranslation = null;
            addToQueue(this);
          }
        );
      } else {
        addToQueue(this);
      }
    }
  }

  recordSourceText() {
    const content = this.props.contentRef?.current;
    this.sourceText =
      localization.isLocalizeJS() && content
        ? content.textContent.trim()
        : undefined;
  }

  stopTranslationWatch() {
    this.stopWatchingTranslation?.();
    this.stopWatchingTranslation = null;
  }

  componentWillUnmount() {
    // remove reference to existing Audio object when a hint is unmounted before the audio finishes.
    const audio = this.state.audio;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    this.cancelOwnSpeech();
    this.stopTranslationWatch();
    this.setState({
      audio: undefined,
      playing: false,
      error: false,
    });
    audio.removeEventListener('ended', this.audioEndedListener);

    const {clearQueue, isPlaying, releasePlayback} = this.context;
    releasePlayback(this.yieldPlayback);
    clearQueue();
    if (this.state.playing) isPlaying.current = false;
  }

  componentDidUpdate(prevProps) {
    const audioTargetChanged =
      prevProps.src !== this.props.src ||
      prevProps.message !== this.props.message;

    if (audioTargetChanged) {
      const audio = this.state.audio;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      this.cancelOwnSpeech();
      this.stopTranslationWatch();
      this.recordSourceText();
      this.context.releasePlayback(this.yieldPlayback);

      this.setState(
        {audio: undefined, playing: false, error: false, loaded: false},
        () => this.getAudioElement()
      );
    }
  }

  getAudioElement() {
    if (this.state.audio) {
      return this.state.audio;
    }

    const src = this.getAudioSrc();
    const audio = new Audio(src);
    // iOS Safari does not automatically attempt to load the audio source,
    // so we need to manually load.
    audio.load();

    audio.addEventListener('canplay', () => {
      this.setState({loaded: true});
    });

    audio.addEventListener('ended', this.playbackFinishedListener);
    audio.addEventListener('error', this.audioEndedListener);

    this.setState({audio});
    return audio;
  }

  isLocaleSupported() {
    return Object.prototype.hasOwnProperty.call(Voices, this.props.locale);
  }

  getAudioSrc() {
    if (this.props.src) {
      return this.props.src;
    } else if (this.props.message && Voices[this.props.locale]) {
      const voice = Voices[this.props.locale];
      const voicePath = `${voice.VOICE}/${voice.SPEED}/${voice.SHAPE}`;

      // Recorded MP3 paths hash this string, so only the first "???" is replaced.
      const message = this.props.message.replace('"???"', 'the question marks');
      const hash = md5(message).toString();
      const contentPath = `${hash}/${encodeURIComponent(message)}.mp3`;

      return `${TTS_URL}/${voicePath}/${contentPath}`;
    }
  }

  // The server rendered English; on a LocalizeJS page it stays English until translated.
  showsSourceText() {
    const text = this.props.contentRef?.current?.textContent;
    return this.sourceText !== undefined && text?.trim() === this.sourceText;
  }

  getSpeechLocale() {
    return this.showsSourceText() ? DefaultLocale : this.props.speechLocale;
  }

  getSpeechText() {
    const override = this.showsSourceText()
      ? this.props.sourceSpeechText
      : this.props.speechText;
    const text = override ?? this.props.contentRef?.current?.textContent;
    return text?.trim().replaceAll('"???"', 'the question marks');
  }

  canSpeak() {
    const enabled = this.showsSourceText()
      ? this.props.sourceSpeechEnabled
      : this.props.speechFallbackEnabled;
    return enabled && !!this.getSpeechText();
  }

  // Recordings use the page language's voice, whatever language the text is in.
  isSpeechInAnotherLanguage() {
    return languageOf(this.getSpeechLocale()) !== languageOf(this.props.locale);
  }

  speechReplacesMp3() {
    return (
      this.canSpeak() && (this.state.error || this.isSpeechInAnotherLanguage())
    );
  }

  isPlayable() {
    return this.speechReplacesMp3() || (!this.state.error && this.state.loaded);
  }

  speakText() {
    const utterance = this.props.speak(
      this.getSpeechText(),
      this.getSpeechLocale()
    );
    this.utterance = utterance;
    const whileOwned = handler => event => {
      if (this.utterance === utterance) handler(event);
    };
    const release = handler =>
      whileOwned(event => {
        this.utterance = null;
        handler(event);
      });
    utterance.addEventListener(
      'start',
      whileOwned(() => this.setState({playing: true}))
    );
    utterance.addEventListener('end', release(this.playbackFinishedListener));
    utterance.addEventListener('error', release(this.speechErrorListener));
  }

  speechErrorListener = event => {
    if (SPEECH_INTERRUPTIONS.includes(event.error)) {
      this.stopPlayback();
    } else if (event.error === 'not-allowed' && this.shouldAutoPlay()) {
      this.setState({playing: false});
      this.addAudioAutoplayTrigger();
    } else {
      this.playbackFinishedListener();
    }
  };

  cancelOwnSpeech() {
    if (this.utterance) {
      this.utterance = null;
      this.props.cancelSpeech();
    }
  }

  toggleAudio = () => {
    this.state.playing ? this.pauseAudio() : this.playAudio();
  };

  // adds event listeners to the DOM which trigger audio
  // when a significant enough user interaction has happened
  addAudioAutoplayTrigger() {
    AUDIO_ENABLING_DOM_EVENTS.forEach(event => {
      this.autoplayTriggerElement.addEventListener(event, this.autoplayAudio);
    });
  }

  removeAudioAutoplayTrigger() {
    AUDIO_ENABLING_DOM_EVENTS.forEach(event => {
      this.autoplayTriggerElement.removeEventListener(
        event,
        this.autoplayAudio
      );
    });
  }

  playAudio() {
    this.context.claimPlayback(this.yieldPlayback);
    if (this.speechReplacesMp3()) {
      this.speakText();
      return Promise.resolve();
    }

    const audio = this.getAudioElement();
    return audio
      .play()
      .then(() => {
        this.setState({playing: true});
      })
      .catch(err => {
        if (audio.error && this.canSpeak()) {
          this.speakText();
        } else if (err instanceof DOMException && this.shouldAutoPlay()) {
          // there wasn't significant enough user interaction to play audio automatically
          // for more information about this issue on Chrome, see
          // https://developers.google.com/web/updates/2017/09/autoplay-policy-changes
          this.addAudioAutoplayTrigger();
        } else {
          throw err;
        }
      });
  }

  shouldAutoPlay() {
    return this.props.ttsAutoplayEnabled && !this.state.autoplayed;
  }

  autoplayAudio() {
    this.playAudio().then(() => this.removeAudioAutoplayTrigger());
  }

  pauseAudio() {
    if (this.utterance) {
      this.cancelOwnSpeech();
    } else {
      this.getAudioElement().pause();
    }
    this.stopPlayback();
  }

  yieldPlayback = () => this.pauseAudio();

  stopPlayback() {
    this.context.releasePlayback(this.yieldPlayback);
    this.setState({playing: false});
    if (this.props.ttsAutoplayEnabled) {
      const {clearQueue} = this.context;
      clearQueue();
    }
  }

  playbackFinishedListener = () => {
    this.context.releasePlayback(this.yieldPlayback);
    this.setState({
      playing: false,
      autoplayed: this.props.ttsAutoplayEnabled,
    });
    if (this.props.ttsAutoplayEnabled) {
      const {playNextAudio, isPlaying} = this.context;
      isPlaying.current = this.state.playing;
      playNextAudio();
    }
  };

  audioEndedListener = () => {
    if (this.utterance) {
      this.setState({error: true});
      return;
    }
    this.context.releasePlayback(this.yieldPlayback);
    this.setState({
      playing: false,
      error: true,
    });
    const {isPlaying} = this.context;
    isPlaying.current = this.state.playing;
  };

  render() {
    const {isRoundedVolumeIcon, isLegacyStyles} = this.props;

    if (
      this.props.textToSpeechEnabled &&
      (this.isLocaleSupported() || this.canSpeak()) &&
      this.getAudioSrc() &&
      this.isPlayable()
    ) {
      return (
        <button
          className={classNames(
            'inline-audio',
            moduleStyles.inlineAudioButton,
            isLegacyStyles && moduleStyles.inlineAudioButtonLegacy
          )}
          style={this.props.style && this.props.style.wrapper}
          onClick={this.toggleAudio}
          type="button"
          aria-label={this.state.playing ? 'Pause audio' : 'Play audio'}
          aria-pressed={this.state.playing}
        >
          <div
            style={
              this.props.style && this.props.style.button
                ? this.props.style.button
                : {}
            }
            className={classNames(
              moduleStyles.iconWrapper,
              isRoundedVolumeIcon
                ? moduleStyles.iconWrapperVolumeRounded
                : moduleStyles.iconWrapperVolume
            )}
            id="volume"
          >
            <i
              className={classNames(
                'fa-solid fa-volume-high',
                moduleStyles.buttonImg,
                moduleStyles.buttonImgVolume
              )}
              style={
                this.props.style && this.props.style.buttonImg
                  ? this.props.style.buttonImg
                  : {}
              }
            />
          </div>
          <div
            className={classNames(
              'playPause',
              moduleStyles.iconWrapper,
              moduleStyles.iconWrapperPlayPause
            )}
            style={
              this.props.style && this.props.style.button
                ? this.props.style.button
                : {}
            }
          >
            <i
              className={classNames(
                this.state.playing ? 'fa-solid fa-pause' : 'fa-solid fa-play',
                moduleStyles.buttonImg
              )}
              style={
                this.props.style && this.props.style.buttonImg
                  ? this.props.style.buttonImg
                  : {}
              }
            />
          </div>
        </button>
      );
    }
    return null;
  }
}

InlineAudio.defaultProps = {
  ttsAutoplayEnabled: false,
};
InlineAudio.contextType = AudioQueueContext;

function InlineAudioWithBrowserSpeech({ttsOverride, ...props}) {
  const {isTtsAvailable, speak, cancel} = useBrowserTextToSpeech();
  const speechLocale = speechLocaleFor(useLocalization(), props.untranslated);
  // Levelbuilders write overrides in English.
  const speechText =
    languageOf(speechLocale) === languageOf(DefaultLocale)
      ? ttsOverride
      : undefined;

  return (
    <InlineAudio
      {...props}
      speechFallbackEnabled={
        isTtsAvailable && isBrowserTtsEnabledForLocale(speechLocale)
      }
      speechLocale={speechLocale}
      speechText={speechText}
      sourceSpeechEnabled={
        isTtsAvailable && isBrowserTtsEnabledForLocale(DefaultLocale)
      }
      sourceSpeechText={ttsOverride}
      speak={speak}
      cancelSpeech={cancel}
    />
  );
}

InlineAudioWithBrowserSpeech.propTypes = {
  untranslated: PropTypes.bool,
  ttsOverride: PropTypes.string,
};

export const UnconnectedInlineAudio = InlineAudio;

export default connect(function propsFromStore(state) {
  return {
    assetUrl: state.pageConstants.assetUrl,
    textToSpeechEnabled:
      state.pageConstants.textToSpeechEnabled || state.pageConstants.isK1,
    locale: state.pageConstants.locale,
    userId: state.pageConstants.userId,
    puzzleNumber: state.pageConstants.puzzleNumber,
    isOnCSFPuzzle: !state.instructions.noInstructionsWhenCollapsed,
    ttsAutoplayEnabled: state.instructions.ttsAutoplayEnabledForLevel,
  };
})(InlineAudioWithBrowserSpeech);
