import * as Observability from '@code-dot-org/core/plugins/observability';
import Recorder from 'recorder-js';
import vmsg from 'vmsg';

class Mp3Recorder {
  constructor({onError} = {}) {
    this.recorder = new vmsg.Recorder({wasmURL: '/shared/wasm/vmsg.wasm'});
    this.onError = onError;
    this.recording = false;
    this.failure = null;
    this.rejectStop = null;
  }

  init = async stream => {
    // vmsg opens its own microphone stream, so the caller's is unused.
    stream?.getTracks().forEach(track => track.stop());
    await this.recorder.initAudio();
    await this.recorder.initWorker();
    this.recorder.worker.addEventListener('error', this.onWorkerError);
    this.recorder.worker.addEventListener('message', this.onWorkerMessage);
  };

  // A wasm trap is uncaught inside the worker; unless the error event is
  // cancelled here, the browser re-raises it at window.onerror.
  onWorkerError = event => {
    event.preventDefault();
    const error = new Error(event.message || 'vmsg worker error');
    this.fail(error, {filename: event.filename, lineno: event.lineno});
  };

  onWorkerMessage = event => {
    const {type, data} = event.data || {};
    if (type === 'error' || type === 'internal-error') {
      this.fail(new Error(`vmsg ${type}: ${data}`));
    }
  };

  fail = (error, context) => {
    if (this.failure) {
      return;
    }
    this.failure = error;
    this.recording = false;
    this.recorder.close();
    Observability.recordError(error, context, {component: 'vmsg'});
    if (this.rejectStop) {
      this.rejectStop(error);
    }
    if (this.onError) {
      this.onError(error);
    }
  };

  startRecording = async () => {
    if (this.failure) {
      throw this.failure;
    }
    this.recorder.startRecording();
    this.recording = true;
  };

  stopRecording = () => {
    this.recording = false;
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    return new Promise((resolve, reject) => {
      this.rejectStop = reject;
      this.recorder.stopRecording().then(resolve, reject);
    }).finally(() => {
      this.rejectStop = null;
    });
  };

  isRecording = () => {
    return this.recording;
  };

  close = () => {
    this.recording = false;
    this.recorder.close();
  };

  getExtension = () => {
    return RecordingFileType.MP3;
  };
}

class WavRecorder {
  constructor() {
    const audioContext = new (window.AudioContext ||
      window.webkitAudioContext)();
    this.recorder = new Recorder(audioContext);
    this.recording = false;
    this.stream = null;
  }

  init = async stream => {
    this.stream = stream;
    await this.recorder.init(stream);
  };

  startRecording = async () => {
    await this.recorder.start();
    this.recording = true;
  };

  stopRecording = async () => {
    const {blob} = await this.recorder.stop();
    this.recording = false;
    this.stream.getTracks().forEach(track => track.stop());
    return blob;
  };

  isRecording = () => {
    return this.recording;
  };

  close = () => {
    this.recording = false;
    this.stream?.getTracks().forEach(track => track.stop());
  };

  getExtension = () => {
    return RecordingFileType.WAV;
  };
}

export const RecordingFileType = {
  MP3: '.mp3',
  WAV: '.wav',
};

/**
 * Recorder for MP3/WAV file recording.
 * For native browser recording, use {@link AudioRecorder.ts}
 */
const getRecorder = (extension, {onError} = {}) => {
  if (extension === RecordingFileType.WAV) {
    return new WavRecorder();
  }

  return new Mp3Recorder({onError});
};

export default getRecorder;
