import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {MuiTextField as TextField} from '@code-dot-org/component-library/textField';
import {Button as MuiButton, Typography as MuiTypography} from '@mui/material';
import PropTypes from 'prop-types';
import React from 'react';

import {assets as assetsApi} from '@cdo/apps/clientApi';
import i18n from '@cdo/locale';

import getRecorder, {RecordingFileType} from './recorders';

export const AudioErrorType = {
  NONE: 'none',
  INITIALIZE: 'initialize',
  SAVE: 'save',
};

const RECORD_MAX_TIME = 30000;

export default class AudioRecorder extends React.Component {
  static propTypes = {
    onUploadDone: PropTypes.func,
    afterAudioSaved: PropTypes.func,
    recordingFileType: PropTypes.oneOf(Object.values(RecordingFileType)),

    //Temporary prop for logging - indicates user chose 'Manage Assets'
    imagePicker: PropTypes.bool,
  };

  constructor(props) {
    super(props);
    this.timeout = null;
    this.recorder = null;
    this.recorderFailed = false;
    this.state = {
      audioName: '',
      recording: false,
      loading: true,
    };
  }

  componentDidMount = () => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      this.recorder = getRecorder(this.props.recordingFileType, {
        onError: this.onRecorderError,
      });

      navigator.mediaDevices
        .getUserMedia({audio: true})
        .then(this.recorder.init)
        .then(() => this.setState({loading: false}))
        .catch(() => this.props.afterAudioSaved(AudioErrorType.INITIALIZE));
    } else {
      this.props.afterAudioSaved(AudioErrorType.INITIALIZE);
    }
  };

  componentWillUnmount = () => {
    clearTimeout(this.recordTimeout);
    if (this.recorder && this.recorder.close) {
      this.recorder.close();
    }
  };

  onRecorderError = () => {
    if (this.recorderFailed) {
      return;
    }
    this.recorderFailed = true;
    clearTimeout(this.recordTimeout);
    this.setState({recording: false, loading: false});
    this.props.afterAudioSaved(AudioErrorType.SAVE);
  };

  saveAudio = blob => {
    this.setState({loading: true});
    assetsApi.putAsset(
      this.state.audioName + this.recorder.getExtension(),
      blob,
      xhr => {
        this.setState({audioName: '', loading: false});
        let result = JSON.parse(xhr.response);
        result.filename = decodeURI(result.filename);
        this.props.onUploadDone(result);
        this.props.afterAudioSaved(AudioErrorType.NONE);
      },
      error => {
        this.setState({loading: false});
        console.error(`Audio Failed to Save: ${error}`);
        this.props.afterAudioSaved(AudioErrorType.SAVE);
      }
    );
  };

  onNameChange = event => {
    this.setState({audioName: event.target.value});
  };

  onCancel = () => {
    this.setState({audioName: '', recording: false}, () => {
      this.props.afterAudioSaved(AudioErrorType.NONE);
      // Only stop recording if it's been started
      if (this.recorder.isRecording()) {
        clearTimeout(this.recordTimeout);
        this.recorder.stopRecording().catch(() => {});
      }
    });
  };

  toggleRecord = () => {
    if (this.state.recording) {
      this.stopRecordingAndSave();
    } else {
      this.startRecording();
    }
  };

  startRecording = () => {
    this.recorder
      .startRecording()
      .then(() => {
        this.setState({recording: !this.state.recording});
      })
      .catch(this.onRecorderError);

    //Stop recording after set amount of time
    this.recordTimeout = setTimeout(this.stopRecordingAndSave, RECORD_MAX_TIME);
  };

  //Stop recording and save the final audio
  stopRecordingAndSave = () => {
    if (this.state.recording) {
      clearTimeout(this.recordTimeout);
      this.recorder
        .stopRecording()
        .then(blob => {
          this.saveAudio(blob);
        })
        .catch(this.onRecorderError);
      this.setState({recording: !this.state.recording});
    }
  };

  render() {
    return (
      <div style={styles.root}>
        <div style={styles.buttonRow}>
          <TextField
            name="audioName"
            size="s"
            placeholder={i18n.soundName()}
            onChange={this.onNameChange}
            value={this.state.audioName}
          />
          {this.state.recording && (
            <span style={styles.recordingIndicator}>
              <FontAwesomeV6Icon
                iconName="circle"
                iconStyle="solid"
                style={styles.recordingIcon}
              />
              <MuiTypography variant="body2" component="span">
                {i18n.recording()}
              </MuiTypography>
            </span>
          )}
          <span style={styles.actionGroup}>
            {this.state.loading && this.state.audioName.length > 0 && (
              <FontAwesomeV6Icon
                iconName="spinner"
                animationType="spin"
                style={{fontSize: '20px'}}
              />
            )}
            <MuiButton
              variant="contained"
              color="primary"
              size="small"
              onClick={this.toggleRecord}
              id="start-stop-record"
              disabled={this.state.audioName.length === 0 || this.state.loading}
              startIcon={
                <FontAwesomeV6Icon
                  iconName={this.state.recording ? 'stop' : 'circle'}
                  iconStyle="solid"
                />
              }
            >
              {this.state.recording ? i18n.stop() : i18n.record()}
            </MuiButton>
            <MuiButton
              variant="outlined"
              color="secondary"
              size="small"
              onClick={this.onCancel}
              id="cancel-record"
              type="button"
            >
              {i18n.cancel()}
            </MuiButton>
          </span>
        </div>
      </div>
    );
  }
}

const styles = {
  root: {
    marginBottom: 16,
  },
  buttonRow: {
    display: 'flex',
    flexFlow: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  recordingIndicator: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  recordingIcon: {
    color: 'var(--text-error-primary)',
  },
  actionGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
};
