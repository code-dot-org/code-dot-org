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
    jest.spyOn(localization, 'locale', 'get').mockReturnValue('es-MX');
    mockSpeak.mockClear();
  });

  afterEach(() => {
    DCDO.reset();
    jest.restoreAllMocks();
  });

  it('reads untranslated text with an English voice', () => {
    DCDO.set('browser-tts-button-enabled-locales', ['en-US']);
    render(<TextToSpeech text="Drag a block." untranslated />);
    fireEvent.click(screen.getByRole('button'));
    expect(mockSpeak).toHaveBeenCalledWith('Drag a block.', 'en-US');
  });

  it('reads translated text in the page language', () => {
    DCDO.set('browser-tts-button-enabled-locales', ['es-MX']);
    render(<TextToSpeech text="Arrastra un bloque." />);
    fireEvent.click(screen.getByRole('button'));
    expect(mockSpeak).toHaveBeenCalledWith('Arrastra un bloque.', 'es-MX');
  });
});
