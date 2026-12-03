import * as Observability from '@code-dot-org/core/plugins/observability';

import getRecorder, {
  RecordingFileType,
} from '@cdo/apps/code-studio/components/recorders';

jest.mock('@code-dot-org/core/plugins/observability', () => ({
  recordError: jest.fn(),
}));

jest.mock('recorder-js', () => jest.fn());

jest.mock('vmsg', () => {
  class FakeVmsgRecorder {
    constructor() {
      this.worker = null;
      this.pendingStop = null;
      this.close = jest.fn();
      this.startRecording = jest.fn();
    }
    initAudio() {
      return Promise.resolve();
    }
    initWorker() {
      this.worker = new EventTarget();
      return Promise.resolve();
    }
    stopRecording() {
      return new Promise((resolve, reject) => {
        this.pendingStop = {resolve, reject};
      });
    }
  }
  return {__esModule: true, default: {Recorder: FakeVmsgRecorder}};
});

function trap(worker) {
  const event = new ErrorEvent('error', {
    message: 'RuntimeError: memory access out of bounds',
    filename: 'https://studio.code.org/shared/wasm/vmsg.wasm',
    cancelable: true,
  });
  worker.dispatchEvent(event);
  return event;
}

describe('Mp3Recorder encoder failure', () => {
  let onError, recorder, vmsgRecorder;

  beforeEach(async () => {
    Observability.recordError.mockClear();
    onError = jest.fn();
    recorder = getRecorder(RecordingFileType.MP3, {onError});
    vmsgRecorder = recorder.recorder;
    await recorder.init();
    await recorder.startRecording();
  });

  it('stops the recorder and reports once when the wasm traps repeatedly', () => {
    const events = [trap(vmsgRecorder.worker), trap(vmsgRecorder.worker)];

    expect(events.every(e => e.defaultPrevented)).toBe(true);
    expect(recorder.isRecording()).toBe(false);
    expect(vmsgRecorder.close).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(Observability.recordError).toHaveBeenCalledTimes(1);
    expect(Observability.recordError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'RuntimeError: memory access out of bounds',
      }),
      expect.objectContaining({
        filename: 'https://studio.code.org/shared/wasm/vmsg.wasm',
      }),
      {component: 'vmsg'}
    );
  });

  it('fails on an encoder error message from the worker', () => {
    const message = {type: 'error', data: 'vmsg_encode'};
    vmsgRecorder.worker.dispatchEvent(
      new MessageEvent('message', {data: message})
    );
    vmsgRecorder.worker.dispatchEvent(
      new MessageEvent('message', {data: message})
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(Observability.recordError).toHaveBeenCalledTimes(1);
  });

  it('rejects a pending stop when the worker traps during flush', async () => {
    const stopped = recorder.stopRecording();
    trap(vmsgRecorder.worker);

    await expect(stopped).rejects.toThrow('memory access out of bounds');
  });

  it('refuses to record again after a failure', async () => {
    trap(vmsgRecorder.worker);

    await expect(recorder.startRecording()).rejects.toThrow();
    await expect(recorder.stopRecording()).rejects.toThrow();
    expect(vmsgRecorder.startRecording).toHaveBeenCalledTimes(1);
  });

  it('releases the microphone stream it does not use', async () => {
    const track = {stop: jest.fn()};
    const fresh = getRecorder(RecordingFileType.MP3);
    await fresh.init({getTracks: () => [track]});

    expect(track.stop).toHaveBeenCalled();
  });
});

describe('getRecorder', () => {
  const originalAudioContext = window.AudioContext;

  beforeAll(() => {
    window.AudioContext = jest.fn();
  });

  afterAll(() => {
    window.AudioContext = originalAudioContext;
  });

  for (const fileType of [
    ...Object.values(RecordingFileType),
    undefined,
    null,
  ]) {
    it(`creates a recorder for file type ${fileType}`, () => {
      const recorder = getRecorder(fileType);

      for (const method of [
        'init',
        'startRecording',
        'stopRecording',
        'isRecording',
        'close',
        'getExtension',
      ]) {
        expect(typeof recorder[method]).toBe('function');
      }
      expect(recorder.getExtension()).toBe(fileType || RecordingFileType.MP3);
    });
  }
});
