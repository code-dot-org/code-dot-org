import {render, waitFor} from '@testing-library/react';
import React from 'react';

import AudioRecorder, {
  AudioErrorType,
} from '@cdo/apps/code-studio/components/AudioRecorder';
import getRecorder from '@cdo/apps/code-studio/components/recorders';

jest.mock('@cdo/apps/code-studio/components/recorders', () => ({
  __esModule: true,
  default: jest.fn(),
  RecordingFileType: {MP3: '.mp3', WAV: '.wav'},
}));

describe('AudioRecorder', () => {
  let fakeRecorder, onError, originalMediaDevices;

  beforeEach(() => {
    fakeRecorder = {
      init: jest.fn(() => Promise.resolve()),
      close: jest.fn(),
      getExtension: () => '.mp3',
    };
    getRecorder.mockImplementation((_type, opts) => {
      onError = opts.onError;
      return fakeRecorder;
    });
    originalMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {getUserMedia: jest.fn(() => Promise.resolve({}))},
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
  });

  it('shows the save error once when the encoder fails', async () => {
    const afterAudioSaved = jest.fn();
    render(<AudioRecorder afterAudioSaved={afterAudioSaved} />);
    await waitFor(() => expect(fakeRecorder.init).toHaveBeenCalled());

    onError(new Error('memory access out of bounds'));
    onError(new Error('memory access out of bounds'));

    expect(afterAudioSaved).toHaveBeenCalledTimes(1);
    expect(afterAudioSaved).toHaveBeenCalledWith(AudioErrorType.SAVE);
  });

  it('closes the recorder on unmount', async () => {
    const {unmount} = render(<AudioRecorder afterAudioSaved={jest.fn()} />);
    await waitFor(() => expect(fakeRecorder.init).toHaveBeenCalled());

    unmount();

    expect(fakeRecorder.close).toHaveBeenCalled();
  });
});
