import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import classNames from 'classnames';
import React, {useEffect, useState, MutableRefObject} from 'react';

import {queryParams} from '@cdo/apps/code-studio/utils';
import {useLocalization} from '@cdo/apps/localization';
import {useBrowserTextToSpeech} from '@cdo/apps/sharedComponents/BrowserTextToSpeechWrapper';
import {
  isBrowserTtsEnabledForLocale,
  speechLocaleFor,
} from '@cdo/apps/util/BrowserTextToSpeech';
import {languageOf} from '@cdo/apps/util/locale';
import {DefaultLocale} from '@cdo/generated-scripts/sharedConstants';
import i18n from '@cdo/locale';

import moduleStyles from './TextToSpeech.module.scss';

interface TextToSpeechProps {
  /** The exact text to read aloud. */
  text?: string;
  /** A Ref capturing the live content to read aloud. */
  contentRef?: MutableRefObject<HTMLElement | null>;
  /** The text is in English on a page in another language. */
  untranslated?: boolean;
  /** The level's TTS override, read in place of the text. */
  ttsOverride?: string;
}

const usePause = queryParams('tts-play-pause') === 'true';
const playIcon = (queryParams('tts-play-icon') as string) || 'volume';
const stopIcon = (queryParams('tts-stop-icon') as string) || 'circle-stop';

/**
 * TextToSpeech play button.
 *
 * This takes either some specific `text` content or a reference to a given
 * element to derive that text from using the `textContent` property.
 *
 * The button is not rendered if the text-to-speech engine is not available
 * or the locale it speaks in is not enabled via the array provided by the
 * `browser-tts-button-enabled-locales` DCDO flag.
 */
const TextToSpeech: React.FunctionComponent<TextToSpeechProps> = ({
  text,
  contentRef,
  untranslated,
  ttsOverride,
}) => {
  const {isTtsAvailable, speak, cancel, pause, resume} =
    useBrowserTextToSpeech();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const [ttsButtonEnabled, setTtsButtonEnabled] = useState(false);

  const speechLocale = speechLocaleFor(useLocalization(), untranslated);
  // Levelbuilders write overrides in English.
  const override =
    languageOf(speechLocale) === languageOf(DefaultLocale)
      ? ttsOverride
      : undefined;

  // Determine, whenever the locale is set on the first time or updated, if the
  // text-to-speech engine is available for that locale.
  useEffect(() => {
    setTtsButtonEnabled(isBrowserTtsEnabledForLocale(speechLocale));
  }, [speechLocale]);

  const playText = () => {
    if (!isTtsAvailable) {
      console.log('Browser TextToSpeech unavailable');
      return;
    }

    if (isPaused) {
      resume();
      setIsPaused(false);
      return;
    }

    if (isPlaying) {
      if (usePause) {
        pause();
        setIsPaused(true);
      } else {
        cancel();
      }
      return;
    }

    const spokenText: string =
      override || text || contentRef?.current?.textContent || '';

    const utterance = speak(spokenText, speechLocale);
    if (utterance) {
      utterance.addEventListener('start', () => setIsPlaying(true));
      utterance.addEventListener('end', () => {
        setIsPaused(false);
        setIsPlaying(false);
      });
      utterance.addEventListener('error', () => {
        setIsPaused(false);
        setIsPlaying(false);
      });
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault(); // Prevent onClick from firing twice
      event.stopPropagation();
      playText();
    }
  };

  if (!ttsButtonEnabled || !isTtsAvailable) {
    return null;
  }

  return (
    <button
      className={classNames(
        moduleStyles.playButton,
        isPlaying && moduleStyles.playButtonPlaying
      )}
      onClick={playText}
      onKeyDown={handleKeyDown}
      aria-label={i18n.playTextToSpeech()}
      aria-pressed={isPlaying}
      type="button"
    >
      <FontAwesomeV6Icon
        iconName={isPlaying ? stopIcon : playIcon}
        iconStyle={'regular'}
        className={moduleStyles.icon}
      />
    </button>
  );
};

export default TextToSpeech;
