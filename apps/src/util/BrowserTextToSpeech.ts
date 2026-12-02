import markdownToTxt from 'markdown-to-txt';

import DCDO from '@cdo/apps/dcdo';

import currentLocale from './currentLocale';

/**
 * Manages native Browser Text to Speech functionality.
 */

// Absent in Android WebView and in Firefox with media.webspeech.synth disabled.
const synth: SpeechSynthesis | undefined = window.speechSynthesis;

let ttsAvailable = !!synth && synth.getVoices().length > 0;

// Add a listener to update the ttsAvailable flag when voices are loaded.
onTtsAvailable(isAvailable => (ttsAvailable = isAvailable));

// Stop any speech when the page is changed or refreshed.
addEventListener('beforeunload', () => synth?.cancel());

function onTtsAvailable(callback: (isAvailable: boolean) => void) {
  if (ttsAvailable) {
    callback(true);
  } else if (synth) {
    // On some old browsers (e.g. Safari <16), the voiceschanged event is not implemented.
    synth.addEventListener?.('voiceschanged', () => {
      callback(synth.getVoices().length > 0);
    });
  }
}

function isTtsAvailable() {
  return ttsAvailable;
}

function isBrowserTtsEnabledForLocale(locale: string) {
  // true enables every locale.
  const enabledLocales = DCDO.get('browser-tts-button-enabled-locales', []) as
    | string[]
    | boolean;
  return (
    enabledLocales === true ||
    (Array.isArray(enabledLocales) && enabledLocales.includes(locale))
  );
}

function speak(text: string, locale = currentLocale()) {
  if (!ttsAvailable) {
    console.log('TextToSpeech: not ready or no voices available to play.');
    return;
  }
  const plainText = markdownToTxt(text);
  const utterance = new SpeechSynthesisUtterance(plainText);
  utterance.lang = locale;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
  return utterance;
}

const cancel = () => synth?.cancel();
const pause = () => synth?.pause();
const resume = () => synth?.resume();

export {
  onTtsAvailable,
  isTtsAvailable,
  isBrowserTtsEnabledForLocale,
  speak,
  cancel,
  pause,
  resume,
};
