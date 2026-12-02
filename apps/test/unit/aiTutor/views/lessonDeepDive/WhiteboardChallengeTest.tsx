import {ExplanationTypes} from '@code-dot-org/lesson-deep-dive';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import '@testing-library/jest-dom';
import React, {FC, useRef, useState} from 'react';

import {whiteboardWithStarter} from '@cdo/apps/aiTutor/views/lessonDeepDive/ChallengeActivities/whiteboardCanvas';
import WhiteboardChallenge from '@cdo/apps/aiTutor/views/lessonDeepDive/ChallengeActivities/WhiteboardChallenge';
import HttpClient from '@cdo/apps/util/HttpClient';
import {moderateImage} from '@cdo/apps/util/moderateImage';

jest.mock('@cdo/apps/util/HttpClient', () => ({
  __esModule: true,
  default: {post: jest.fn(), put: jest.fn()},
}));

jest.mock('@cdo/apps/util/moderateImage', () => ({
  moderateImage: jest.fn(),
}));

const mockTranscribeAudio = jest.fn();

jest.mock('@cdo/apps/aichat/api/client', () => ({
  __esModule: true,
  getClientApi: jest.fn(async () => ({transcribeAudio: mockTranscribeAudio})),
}));

// jsdom has no 2D canvas, so the board images are stand-ins.
jest.mock(
  '@cdo/apps/aiTutor/views/lessonDeepDive/ChallengeActivities/whiteboardCanvas',
  () => ({
    ...jest.requireActual(
      '@cdo/apps/aiTutor/views/lessonDeepDive/ChallengeActivities/whiteboardCanvas'
    ),
    blankWhiteboard: () => 'data:image/png;base64,Ymxhbms=',
    whiteboardWithStarter: jest.fn(),
  })
);

// What the stub editor's save hands back: "png-bytes", base64 encoded.
const SAVED_PNG = 'data:image/png;base64,cG5nLWJ5dGVz';
let mockCanSave = true;

// The pixel editor draws on a canvas, which jsdom lacks. The stub keeps the
// host contract: it lays out its parts through children, reports undo
// through onHistoryChange and edits through onEditedChange, and its save
// calls onSave synchronously.
jest.mock('@cdo/apps/pixelEditor/PixelEditor', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: (props: {
      imageUrl: string;
      readOnly?: boolean;
      onSave: (dataUri: string, meta: object) => void;
      onHistoryChange?: (history: object) => void;
      onEditedChange?: (edited: boolean) => void;
      children: (parts: object) => React.ReactNode;
    }) => {
      const history = (canUndo: boolean, edited: boolean) => {
        props.onHistoryChange?.({
          canUndo,
          canRedo: false,
          undo: () => {},
          redo: () => {},
        });
        props.onEditedChange?.(edited);
      };
      return React.createElement(
        'div',
        null,
        React.createElement('img', {
          alt: props.readOnly ? 'Board, read-only' : 'Board',
          src: props.imageUrl,
        }),
        props.children({
          ready: true,
          loadError: false,
          themeMode: 'dark',
          toolbar: React.createElement(
            'button',
            {type: 'button', onClick: () => history(true, true)},
            'Draw something'
          ),
          canvas: React.createElement(
            'div',
            null,
            React.createElement(
              'button',
              {type: 'button', onClick: () => history(false, false)},
              'Undo everything'
            ),
            // The undo history is trimmed, so it can run out while the
            // oldest strokes remain on the board.
            React.createElement(
              'button',
              {type: 'button', onClick: () => history(false, true)},
              'Exhaust undo history'
            )
          ),
          save: () => props.onSave(SAVED_PNG, {}),
          canSave: mockCanSave,
          edited: false,
          snapshot: () => null,
        })
      );
    },
  };
});

// Referenced from inside jest.mock() below, so named with the "mock" prefix
// babel-plugin-jest-hoist requires for out-of-scope variables.
const mockRecordedAudioBlob = new Blob(['audio-bytes'], {type: 'audio/webm'});

// AudioRecorder relies on MediaRecorder and getUserMedia, unavailable in
// jsdom. The stub mirrors VideoRecorder's test double: two buttons drive the
// same callbacks the real recorder's state machine would fire.
// - "Start Recording" signals recording-in-progress via onIsRecordingChange(true)
// - "Stop Recording" fires the same sequence as the real onstop handler:
//   setRecordedBlob, onRecordingChange(true), onIsRecordingChange(false)
jest.mock('@code-dot-org/lesson-deep-dive', () => {
  const React = require('react');
  return {
    ...jest.requireActual('@code-dot-org/lesson-deep-dive'),
    AudioRecorder: (props: {
      onRecordingChange: (hasRecording: boolean) => void;
      onIsRecordingChange?: (isRecording: boolean) => void;
      setRecordedBlob: (blob: Blob | null) => void;
      disabled?: boolean;
    }) =>
      React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            type: 'button',
            disabled: props.disabled,
            onClick: () => props.onIsRecordingChange?.(true),
          },
          'Start Recording'
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            disabled: props.disabled,
            onClick: () => {
              props.setRecordedBlob(mockRecordedAudioBlob);
              props.onRecordingChange(true);
              props.onIsRecordingChange?.(false);
            },
          },
          'Stop Recording'
        )
      ),
  };
});

const post = HttpClient.post as jest.Mock;
const put = HttpClient.put as jest.Mock;
const moderate = moderateImage as jest.Mock;
const withStarter = whiteboardWithStarter as jest.Mock;

const blobText = (blob: Blob): Promise<string> =>
  new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(blob);
  });
const createdResponse = {
  id: 7,
  assets: [{id: 9, asset_type: 'whiteboard_image'}],
  attempt_number: 1,
};

// WhiteboardChallenge is a controlled component: the explanation-type
// toggle and the isRecording/hasRecording state it needs both live in
// ChallengeBox. This harness plays ChallengeBox's role so the recording
// state round-trips through the mocked AudioRecorder like it would in app.
const Harness: FC<{
  challengeId: number | null;
  submitted: boolean;
  submitCallback: React.Dispatch<React.SetStateAction<boolean>>;
  explanationType: string | null;
  textExplanation?: string;
  starterImageUrl?: string | null;
  starterImageAltText?: string | null;
}> = ({
  challengeId,
  submitted,
  submitCallback,
  explanationType,
  textExplanation = '',
  starterImageUrl = null,
  starterImageAltText = null,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [hasRecording, setHasRecording] = useState(false);
  const [, setEvaluationStatus] = useState('');
  const [, setChallengeResponseId] = useState(0);
  // Submit now lives in ChallengeBox's top bar; the harness stands in for it,
  // holding the submit ref and reflecting submittability on a "Submit" button.
  const submitRef = useRef<(() => Promise<number | null>) | null>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const [canSubmit, setCanSubmit] = useState(false);
  return (
    <>
      <WhiteboardChallenge
        challengeId={challengeId}
        starterImageUrl={starterImageUrl}
        starterImageAltText={starterImageAltText}
        submitted={submitted}
        submitCallback={submitCallback}
        isRecording={isRecording}
        setIsRecording={setIsRecording}
        hasRecording={hasRecording}
        setHasRecording={setHasRecording}
        explanationType={explanationType}
        lessonId={1}
        textExplanation={textExplanation}
        setEvaluationStatus={setEvaluationStatus}
        setChallengeResponseId={setChallengeResponseId}
        onSubmittableChange={setCanSubmit}
        submitRef={submitRef}
        resetRef={resetRef}
      />
      <button
        type="button"
        disabled={!canSubmit}
        onClick={() => submitRef.current?.()}
      >
        Submit
      </button>
      <button type="button" onClick={() => resetRef.current?.()}>
        Start over
      </button>
    </>
  );
};

// Helper: simulate the full record → stop sequence via the mocked AudioRecorder.
const recordAudio = () => {
  fireEvent.click(screen.getByRole('button', {name: 'Start Recording'}));
  fireEvent.click(screen.getByRole('button', {name: 'Stop Recording'}));
};

describe('WhiteboardChallenge', () => {
  beforeEach(() => {
    post.mockReset();
    put.mockReset();
    moderate.mockReset();
    moderate.mockResolvedValue('safe');
    withStarter.mockReset();
    mockCanSave = true;
    mockTranscribeAudio.mockReset();
    mockTranscribeAudio.mockResolvedValue('Hello this is a recording');
  });

  it('disables submit until something is drawn', () => {
    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    const submitButton = screen.getByRole('button', {name: 'Submit'});
    expect(submitButton).toBeDisabled();

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    expect(submitButton).toBeEnabled();
  });

  it('disables submit until an explanation modality has been chosen', () => {
    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={null}
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    // A drawing alone isn't enough; ChallengeBox hasn't set an explanation
    // modality (audio or text) yet.
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
  });

  it('disables submit in audio mode until there is a recording', () => {
    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={ExplanationTypes.AUDIO}
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();

    recordAudio();
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
  });

  it('disables submit again when every stroke is undone', () => {
    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();

    fireEvent.click(screen.getByRole('button', {name: 'Undo everything'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
  });

  it('stays submittable when the undo history runs out with strokes left', () => {
    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    fireEvent.click(screen.getByRole('button', {name: 'Exhaust undo history'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
  });

  it('opens the editor on a blank board without a starter image', () => {
    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={null}
      />
    );

    expect(screen.getByAltText('Board')).toHaveAttribute(
      'src',
      'data:image/png;base64,Ymxhbms='
    );
    expect(withStarter).not.toHaveBeenCalled();
  });

  it('opens the editor on the board with the starter image drawn on it', async () => {
    withStarter.mockResolvedValue('data:image/png;base64,c3RhcnRlcg==');

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
        starterImageUrl="/challenges/5/starter_image"
        starterImageAltText="a blank grid"
      />
    );

    expect(screen.getByText('Loading starter image…')).toBeInTheDocument();
    expect(withStarter).toHaveBeenCalledWith('/challenges/5/starter_image');
    expect(await screen.findByAltText('Board')).toHaveAttribute(
      'src',
      'data:image/png;base64,c3RhcnRlcg=='
    );
    expect(screen.getByText('Starter image: a blank grid')).toBeInTheDocument();
    // The starter alone is not a drawing.
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
  });

  it('falls back to a blank board when the starter image fails', async () => {
    withStarter.mockRejectedValue(new Error('404'));

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={null}
        starterImageUrl="/challenges/5/starter_image"
        starterImageAltText="a blank grid"
      />
    );

    expect(await screen.findByAltText('Board')).toHaveAttribute(
      'src',
      'data:image/png;base64,Ymxhbms='
    );
  });

  it('makes the board read-only once submitted', () => {
    render(
      <Harness
        challengeId={5}
        submitted={true}
        submitCallback={jest.fn()}
        explanationType={null}
      />
    );

    expect(screen.getByAltText('Board, read-only')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Draw something'})).toBeDisabled();
  });

  it('clears the drawing on start over', () => {
    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();

    fireEvent.click(screen.getByRole('button', {name: 'Start over'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
  });

  it('disables submit while the challenge is still loading', () => {
    render(
      <Harness
        challengeId={null}
        submitted={false}
        submitCallback={jest.fn()}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
  });

  it('saves the board, creates a response, and uploads the image', async () => {
    post.mockResolvedValue({json: async () => createdResponse});
    put.mockResolvedValue({});
    const submitCallback = jest.fn();

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={submitCallback}
        explanationType={ExplanationTypes.TEXT}
        textExplanation=""
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    fireEvent.click(screen.getByRole('button', {name: 'Submit'}));

    await waitFor(() => expect(submitCallback).toHaveBeenCalledWith(true));

    expect(moderate).toHaveBeenCalledWith(
      expect.objectContaining({type: 'image/png'}),
      'lesson-deep-dive',
      {}
    );
    expect(post).toHaveBeenCalledWith(
      '/challenge_responses',
      JSON.stringify({
        challenge_id: 5,
        is_final: true,
        assets: [{asset_type: 'whiteboard_image'}],
        transcript: null,
        student_text: '',
      }),
      true,
      {'Content-Type': 'application/json'}
    );
    expect(put).toHaveBeenCalledWith(
      '/challenge_response_assets/9/upload',
      expect.any(Blob),
      true,
      {'Content-Type': 'image/png'}
    );
    const uploaded: Blob = put.mock.calls[0][1];
    expect(uploaded.type).toBe('image/png');
    expect(await blobText(uploaded)).toBe('png-bytes');
    // Kicks off AI evaluation after the upload, fire-and-forget.
    expect(post).toHaveBeenCalledWith(
      '/challenge_responses/7/evaluate',
      '',
      true
    );
  });

  it('shows an error and stays submittable when the capture fails', async () => {
    mockCanSave = false;
    const submitCallback = jest.fn();

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={submitCallback}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    fireEvent.click(screen.getByRole('button', {name: 'Submit'}));

    await waitFor(() =>
      expect(
        screen.getByText('Could not capture your drawing.')
      ).toBeInTheDocument()
    );
    expect(post).not.toHaveBeenCalled();
    expect(submitCallback).not.toHaveBeenCalled();
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
  });

  it('blocks the submission when moderation flags the drawing', async () => {
    moderate.mockResolvedValue('flagged');
    const submitCallback = jest.fn();

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={submitCallback}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    fireEvent.click(screen.getByRole('button', {name: 'Submit'}));

    await waitFor(() =>
      expect(
        screen.getByText(
          "Your drawing can't be submitted. Please change it and try again."
        )
      ).toBeInTheDocument()
    );
    expect(post).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(submitCallback).not.toHaveBeenCalled();
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
  });

  it('submits anyway when moderation is unavailable', async () => {
    moderate.mockResolvedValue('error');
    post.mockResolvedValue({json: async () => createdResponse});
    put.mockResolvedValue({});
    const submitCallback = jest.fn();

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={submitCallback}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    fireEvent.click(screen.getByRole('button', {name: 'Submit'}));

    await waitFor(() => expect(submitCallback).toHaveBeenCalledWith(true));
  });

  it('submits the typed explanation as student_text in text mode', async () => {
    post.mockResolvedValue({json: async () => createdResponse});
    put.mockResolvedValue({});
    const submitCallback = jest.fn();

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={submitCallback}
        explanationType={ExplanationTypes.TEXT}
        textExplanation="My explanation"
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    fireEvent.click(screen.getByRole('button', {name: 'Submit'}));

    await waitFor(() => expect(submitCallback).toHaveBeenCalledWith(true));

    expect(post).toHaveBeenCalledWith(
      '/challenge_responses',
      JSON.stringify({
        challenge_id: 5,
        is_final: true,
        assets: [{asset_type: 'whiteboard_image'}],
        transcript: null,
        student_text: 'My explanation',
      }),
      true,
      {'Content-Type': 'application/json'}
    );
    expect(mockTranscribeAudio).not.toHaveBeenCalled();
  });

  it('transcribes the recording and submits it as transcript in audio mode', async () => {
    post.mockResolvedValue({json: async () => createdResponse});
    put.mockResolvedValue({});
    const submitCallback = jest.fn();

    render(
      <Harness
        challengeId={5}
        submitted={false}
        submitCallback={submitCallback}
        explanationType={ExplanationTypes.AUDIO}
      />
    );

    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    recordAudio();
    fireEvent.click(screen.getByRole('button', {name: 'Submit'}));

    await waitFor(() => expect(submitCallback).toHaveBeenCalledWith(true));

    expect(mockTranscribeAudio).toHaveBeenCalledWith(mockRecordedAudioBlob);
    expect(post).toHaveBeenCalledWith(
      '/challenge_responses',
      JSON.stringify({
        challenge_id: 5,
        is_final: true,
        assets: [{asset_type: 'whiteboard_image'}],
        transcript: 'Hello this is a recording',
        student_text: null,
      }),
      true,
      {'Content-Type': 'application/json'}
    );
  });
});
