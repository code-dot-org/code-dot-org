import {
  useTheme,
  ThemeProvider,
} from '@code-dot-org/component-library/common/contexts';
import {AudioRecorder, ExplanationTypes} from '@code-dot-org/lesson-deep-dive';
import {createTheme, ThemeProvider as MuiThemeProvider} from '@mui/material';
import React, {FC, useCallback, useEffect, useRef, useState} from 'react';

import AichatContextManager from '@cdo/apps/aichat/aichatContextManager';
import {getClientApi} from '@cdo/apps/aichat/api/client';
import PixelEditor, {
  PixelEditorHistory,
  PixelEditorParts,
  ToolbarItem,
} from '@cdo/apps/pixelEditor/PixelEditor';
import {PixelTool} from '@cdo/apps/pixelEditor/toolDefinitions';
import {RGBA} from '@cdo/apps/pixelEditor/tools';
import HttpClient from '@cdo/apps/util/HttpClient';
import {moderateImage} from '@cdo/apps/util/moderateImage';
import {AiChatClientTypes} from '@cdo/generated-scripts/sharedConstants';

import {requestEvaluation} from './requestEvaluation';
import {
  blankWhiteboard,
  dataUriToBlob,
  WHITEBOARD_GROUND,
  whiteboardWithStarter,
} from './whiteboardCanvas';

import styles from './whiteboard-challenge.module.scss';

const WHITEBOARD_TOOLS: readonly PixelTool[] = [
  'pen',
  'eraser',
  'bucket',
  'eyedropper',
  'rect',
  'circle',
];
const WHITEBOARD_TOOLBAR: readonly (readonly ToolbarItem[])[] = [
  ['color'],
  ['pen', 'eraser', 'bucket', 'eyedropper'],
  ['rect', 'circle'],
  ['sizes'],
];
const WHITEBOARD_BRUSH_SIZES: readonly number[] = [2, 4, 8];
const WHITEBOARD_START_COLOR: RGBA = [255, 255, 255, 255];

// The subset of ChallengeResponse#summarize(assets_for_upload: true) we
// consume: the asset id to PUT the whiteboard image bytes to, and the
// attempt number create adds.
interface CreatedChallengeResponse {
  id: number;
  assets: {id: number; asset_type: string}[];
  attempt_number: number;
}

const darkTheme = createTheme({
  palette: {
    mode: 'dark',
  },
});

// The pixel editor reads the component-library ThemeContext, which lab2
// provides at its app root but the Tutor+ page does not. The provider
// defaults to Light and takes no initial value, so force Dark to match the
// deep dive UI.
const ForceDarkTheme: FC = () => {
  const {theme, setTheme} = useTheme();
  useEffect(() => {
    if (theme !== 'Dark') {
      setTheme('Dark');
    }
  }, [theme, setTheme]);
  return null;
};

interface WhiteboardChallengeProps {
  // Null while ChallengeBox is still fetching the challenge.
  challengeId: number | null;
  // Same-origin path to the challenge's starter image, or null when it has
  // none. When set, the board opens with the image drawn on it.
  starterImageUrl: string | null;
  starterImageAltText: string | null;
  submitted: boolean;
  submitCallback: React.Dispatch<React.SetStateAction<boolean>>;
  isRecording: boolean;
  setIsRecording: React.Dispatch<React.SetStateAction<boolean>>;
  hasRecording: boolean;
  setHasRecording: React.Dispatch<React.SetStateAction<boolean>>;
  explanationType: string | null;
  lessonId: number;
  textExplanation: string;
  setEvaluationStatus: React.Dispatch<React.SetStateAction<string>>;
  setChallengeResponseId: React.Dispatch<React.SetStateAction<number>>;
  // Reports whether the current drawing can be submitted, and hands the
  // top-bar "Submit for feedback" / "Start over" buttons this modality's
  // submit and reset handlers.
  onSubmittableChange: (canSubmit: boolean) => void;
  submitRef: React.MutableRefObject<(() => Promise<number | null>) | null>;
  resetRef: React.MutableRefObject<(() => void) | null>;
}

const WhiteboardChallengeContent: FC<WhiteboardChallengeProps> = ({
  challengeId,
  starterImageUrl,
  starterImageAltText,
  submitted,
  submitCallback,
  isRecording,
  setIsRecording,
  hasRecording,
  setHasRecording,
  explanationType,
  lessonId,
  textExplanation,
  setEvaluationStatus,
  setChallengeResponseId,
  onSubmittableChange,
  submitRef,
  resetRef,
}) => {
  // The picture the editor opens on; null while the starter image is
  // being drawn onto the board.
  const [boardUrl, setBoardUrl] = useState<string | null>(() =>
    starterImageUrl ? null : blankWhiteboard()
  );
  const [edited, setEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  // Bumped to remount the editor on the original board on "Start over".
  const [resetKey, setResetKey] = useState(0);
  const timeoutRef = useRef<NodeJS.Timeout>();
  const partsRef = useRef<PixelEditorParts | null>(null);
  // Receives the PNG from the editor's save, which calls back synchronously.
  const saveReceiverRef = useRef<((dataUri: string) => void) | null>(null);

  const canSubmit =
    !submitted &&
    !submitting &&
    challengeId !== null &&
    ((explanationType === ExplanationTypes.AUDIO && hasRecording) ||
      (explanationType === ExplanationTypes.TEXT &&
        textExplanation !== null)) &&
    edited;

  const clientType = AiChatClientTypes.LESSON_DEEP_DIVE;

  useEffect(() => {
    AichatContextManager.setContext({
      clientType,
      currentLevelId: null,
      scriptId: null,
      channelId: undefined,
      lessonId,
    });
  }, [clientType, lessonId]);

  useEffect(() => {
    if (!starterImageUrl) {
      setBoardUrl(blankWhiteboard());
      return;
    }
    let cancelled = false;
    setBoardUrl(null);
    whiteboardWithStarter(starterImageUrl)
      .catch(() => null)
      .then(url => {
        // A missing or unreadable starter image just leaves a blank board.
        if (!cancelled) {
          setBoardUrl(url ?? blankWhiteboard());
        }
      });
    return () => {
      cancelled = true;
    };
  }, [starterImageUrl]);

  const handleHistoryChange = useCallback(
    (history: PixelEditorHistory) => setEdited(history.canUndo),
    []
  );

  const handleEditorSave = useCallback((dataUri: string) => {
    saveReceiverRef.current?.(dataUri);
  }, []);

  const captureBoard = (): Blob => {
    const parts = partsRef.current;
    let dataUri: string | null = null;
    if (parts?.canSave) {
      saveReceiverRef.current = uri => {
        dataUri = uri;
      };
      try {
        parts.save();
      } finally {
        saveReceiverRef.current = null;
      }
    }
    if (!dataUri) {
      throw new Error('Could not capture your drawing.');
    }
    return dataUriToBlob(dataUri);
  };

  const transcribeAudio = async (timedOut = false) => {
    if (!recordedBlob) return null;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    try {
      const aichatClientApi = await getClientApi();
      const text = await aichatClientApi.transcribeAudio(recordedBlob);
      return text;
    } catch (error) {
      console.log(error);
      return null;
    }
  };

  // Capture the board as a PNG, create the challenge response, and PUT
  // the image bytes to the asset upload endpoint (which stores them in S3
  // server-side; the bucket has no CORS rules for direct browser PUTs).
  const handleSubmit = async (): Promise<number | null> => {
    if (challengeId === null) {
      return null;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const blob = captureBoard();

      // Overlaps transcription. 'error' (moderation unavailable) fails open.
      const moderation = moderateImage(
        new File([blob], 'whiteboard.png', {type: 'image/png'}),
        clientType,
        {}
      );

      const transcript =
        explanationType === ExplanationTypes.AUDIO && hasRecording
          ? await transcribeAudio()
          : null;

      if ((await moderation) === 'flagged') {
        throw new Error(
          "Your drawing can't be submitted. Please change it and try again."
        );
      }

      const text =
        explanationType === ExplanationTypes.TEXT ? textExplanation : null;

      const response = await HttpClient.post(
        '/challenge_responses',
        JSON.stringify({
          challenge_id: challengeId,
          is_final: true,
          assets: [{asset_type: 'whiteboard_image'}],
          transcript: transcript,
          student_text: text,
        }),
        true, // useAuthenticityToken
        {'Content-Type': 'application/json'}
      );
      const created: CreatedChallengeResponse = await response.json();

      const assetId = created.assets.find(
        asset => asset.asset_type === 'whiteboard_image'
      )?.id;
      if (assetId === undefined) {
        throw new Error('The server did not return a whiteboard asset.');
      }
      await HttpClient.put(
        `/challenge_response_assets/${assetId}/upload`,
        blob,
        true, // useAuthenticityToken
        {'Content-Type': 'image/png'}
      );

      // Fire-and-forget: the evaluation result goes to the teacher, not the
      // student, so the submission flow does not wait on it.
      const status = await requestEvaluation(created.id);
      setChallengeResponseId(created.id);
      setEvaluationStatus(status);
      submitCallback(true);
      return created.attempt_number;
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      );
      return null;
    } finally {
      setSubmitting(false);
    }
  };

  // Clear the drawing (by remounting the editor) and any pending audio.
  const handleReset = () => {
    setResetKey(key => key + 1);
    setEdited(false);
    setSubmitError(null);
    setRecordedBlob(null);
  };

  // Keep the top bar's "Submit for feedback" enabled state in sync.
  useEffect(() => {
    onSubmittableChange(canSubmit);
  }, [canSubmit, onSubmittableChange]);

  // Register this modality's handlers for the top-bar buttons. Runs every
  // render so the refs hold the latest closures, and clears them on unmount
  // (e.g. switching to the video modality).
  useEffect(() => {
    submitRef.current = handleSubmit;
    resetRef.current = handleReset;
    return () => {
      submitRef.current = null;
      resetRef.current = null;
    };
  });

  return (
    <div className={styles.whiteboardChallenge}>
      <div className={styles.whiteboardPane}>
        {boardUrl === null ? (
          <div className={styles.starterLoading}>Loading starter image…</div>
        ) : (
          <PixelEditor
            key={resetKey}
            imageUrl={boardUrl}
            opaqueGround={WHITEBOARD_GROUND}
            tools={WHITEBOARD_TOOLS}
            toolbarGroups={WHITEBOARD_TOOLBAR}
            brushSizes={WHITEBOARD_BRUSH_SIZES}
            startColor={WHITEBOARD_START_COLOR}
            fit="container"
            toolbarLayout="row"
            readOnly={submitted}
            onHistoryChange={handleHistoryChange}
            onSave={handleEditorSave}
            canvasClassName={styles.board}
          >
            {parts => {
              partsRef.current = parts;
              return (
                <>
                  <fieldset className={styles.toolbar} disabled={submitted}>
                    {parts.toolbar}
                  </fieldset>
                  {parts.canvas}
                </>
              );
            }}
          </PixelEditor>
        )}
        {starterImageUrl && starterImageAltText && (
          <p className={styles.srOnly}>Starter image: {starterImageAltText}</p>
        )}
      </div>
      {explanationType === ExplanationTypes.AUDIO && (
        <div className={styles.audioContainer}>
          <AudioRecorder
            isRecording={isRecording}
            onRecordingChange={setHasRecording}
            onIsRecordingChange={setIsRecording}
            recordedBlob={recordedBlob}
            setRecordedBlob={setRecordedBlob}
            disabled={submitted}
            timeLimitSeconds={60}
          />
        </div>
      )}
      {submitError && <p className={styles.submitError}>{submitError}</p>}
    </div>
  );
};

const WhiteboardChallenge: FC<WhiteboardChallengeProps> = props => (
  <MuiThemeProvider theme={darkTheme}>
    <ThemeProvider>
      <ForceDarkTheme />
      <WhiteboardChallengeContent {...props} />
    </ThemeProvider>
  </MuiThemeProvider>
);

export default WhiteboardChallenge;
