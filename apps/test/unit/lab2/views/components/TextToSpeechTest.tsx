import {fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import DCDO from '@cdo/apps/dcdo';
import TextToSpeech from '@cdo/apps/lab2/views/components/TextToSpeech';
import localization from '@cdo/apps/localization/Localization';

const mockSpeak = jest.fn();
jest.mock('@cdo/apps/sharedComponents/BrowserTextToSpeechWrapper', () => ({
  useBrowserTextToSpeech: () => ({isTtsAvailable: true, speak: mockSpeak}),
}));

describe('TextToSpeech', () => {
  beforeEach(() => {
    mockSpeak.mockClear();
  });

  afterEach(() => {
    DCDO.reset();
    jest.restoreAllMocks();
  });

  function playOnPageIn(locale: string, element: React.ReactElement) {
    jest.spyOn(localization, 'locale', 'get').mockReturnValue(locale);
    render(element);
    fireEvent.click(screen.getByRole('button'));
  }

  it('reads untranslated text with an English voice', () => {
    DCDO.set('browser-tts-button-enabled-locales', ['en-US']);
    playOnPageIn('es-MX', <TextToSpeech text="Drag a block." untranslated />);
    expect(mockSpeak).toHaveBeenCalledWith('Drag a block.', 'en-US');
  });

  it('reads translated text in the page language', () => {
    DCDO.set('browser-tts-button-enabled-locales', ['es-MX']);
    playOnPageIn('es-MX', <TextToSpeech text="Arrastra un bloque." />);
    expect(mockSpeak).toHaveBeenCalledWith('Arrastra un bloque.', 'es-MX');
  });

  describe('with an override', () => {
    beforeEach(() => {
      DCDO.set('browser-tts-button-enabled-locales', true);
    });

    it('reads the override in place of the text on an English page', () => {
      playOnPageIn(
        'en-US',
        <TextToSpeech text="Drag a block." ttsOverride="Drag one block." />
      );
      expect(mockSpeak).toHaveBeenCalledWith('Drag one block.', 'en-US');
    });

    it('reads the override for untranslated text on a page in another language', () => {
      playOnPageIn(
        'es-MX',
        <TextToSpeech
          text="Drag a block."
          ttsOverride="Drag one block."
          untranslated
        />
      );
      expect(mockSpeak).toHaveBeenCalledWith('Drag one block.', 'en-US');
    });

    it('reads translated text on a page in another language', () => {
      playOnPageIn(
        'es-MX',
        <TextToSpeech
          text="Arrastra un bloque."
          ttsOverride="Drag one block."
        />
      );
      expect(mockSpeak).toHaveBeenCalledWith('Arrastra un bloque.', 'es-MX');
    });
  });
});
