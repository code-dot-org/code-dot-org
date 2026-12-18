import {Challenge, ChallengeResponse} from '@code-dot-org/lesson-deep-dive';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import ChallengeBox from '@cdo/apps/aiTutor/views/lessonDeepDive/ChallengeActivities/ChallengeBox';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {ReactFlowSketchLabSources} from '@cdo/apps/sketchlab/reactFlow/types';
import {createSketchSnapshotBlob} from '@cdo/apps/sketchlab/reactFlow/utils/createSketchSnapshotBlob';
import HttpClient from '@cdo/apps/util/HttpClient';
import {ChallengeTypes} from '@cdo/generated-scripts/sharedConstants';

jest.mock('@cdo/apps/util/HttpClient', () => ({
  __esModule: true,
  default: {fetchJson: jest.fn(), post: jest.fn(), put: jest.fn()},
}));

jest.mock('@cdo/apps/metrics/AnalyticsReporter', () => ({
  __esModule: true,
  default: {sendEvent: jest.fn()},
}));

jest.mock('@code-dot-org/lesson-deep-dive', () => ({
  ...jest.requireActual('@code-dot-org/lesson-deep-dive'),
  VideoCanvas: jest.requireActual('../../../../util/stubVideoCanvas').default,
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => jest.fn(),
}));

jest.mock(
  '@cdo/apps/sketchlab/reactFlow/utils/createSketchSnapshotBlob',
  () => ({
    createSketchSnapshotBlob: jest.fn(),
  })
);

jest.mock('@cdo/apps/aichat/api/client', () => ({
  __esModule: true,
  getClientApi: jest.fn(async () => ({
    transcribeAudio: jest.fn(async () => 'a transcript'),
  })),
}));

// Image moderation is WhiteboardChallenge's concern; pass every drawing here.
jest.mock('@cdo/apps/util/moderateImage', () => ({
  moderateImage: jest.fn(async () => 'safe'),
}));

// React Flow does not render in jsdom; the whiteboard canvas is stubbed out.
// The stub's button reports one node through updateSources, simulating the
// student drawing (which enables the submit button).
jest.mock('@cdo/apps/sketchlab/reactFlow/components/ReactFlowCanvas', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: (props: {
      updateSources: (sources: ReactFlowSketchLabSources) => void;
    }) =>
      React.createElement(
        'div',
        null,
        'Whiteboard canvas stub',
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () =>
              props.updateSources({
                source: {nodes: [{id: 'n1'}], edges: []},
              } as unknown as ReactFlowSketchLabSources),
          },
          'Draw something'
        )
      ),
  };
});

const fetchJson = HttpClient.fetchJson as jest.Mock;
const post = HttpClient.post as jest.Mock;
const put = HttpClient.put as jest.Mock;
const snapshot = createSketchSnapshotBlob as jest.Mock;
const sendEventMock = analyticsReporter.sendEvent as jest.Mock;

const fakeChallenge: Challenge = {
  id: 1,
  lesson_id: 42,
  question: 'Draw a flowchart of the algorithm.',
  default_modality: 'whiteboard',
  whiteboard_starter_image_alt_text: null,
  whiteboard_starter_image_url: null,
};

const createdResponse = {
  id: 7,
  assets: [{id: 9, asset_type: 'whiteboard_image'}],
  attempt_number: 1,
};

// Shape of the ChallengeResponse the polling effect fetches from
// `/challenge_responses/<id>`. Only evaluation_status and student_feedback
// vary across polls; the rest is filler the component doesn't read.
const fakeChallengeResponse = (
  overrides: Partial<ChallengeResponse> = {}
): ChallengeResponse => ({
  id: 7,
  challenge_id: 1,
  user_id: 1,
  user_name: 'Student',
  unit_id: null,
  lesson_position: null,
  student_text: null,
  transcript: null,
  student_feedback: null,
  evaluation_status: 'running',
  is_final: true,
  approved: false,
  created_at: '2024-01-01T12:00:00Z',
  assets: [
    {
      id: 9,
      asset_type: 'whiteboard_image',
      download_url: null,
      expired: false,
    },
  ],
  reactions: [],
  ...overrides,
});

// Selects the text explanation modality (WhiteboardChallenge only reports
// canSubmit once an explanation modality is chosen), draws on the
// whiteboard, and submits, past the point where ChallengeBox has created
// the response and kicked off evaluation (setEvaluationStatus only
// resolves to PENDING when the /evaluate POST reports response.ok).
const submitWhiteboardChallenge = async () => {
  await waitFor(() =>
    expect(
      screen.getByText('Draw a flowchart of the algorithm.')
    ).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', {name: 'Text'}));
  fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
  fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
};

const renderVideoChallenge = async () => {
  render(
    <ChallengeBox
      lessonId={42}
      challenge={{...fakeChallenge, default_modality: 'video'}}
      challengeType={ChallengeTypes.VIDEO}
    />
  );
  await waitFor(() =>
    expect(
      screen.getByText('Draw a flowchart of the algorithm.')
    ).toBeInTheDocument()
  );
};

// Clicks record then stop, and waits for the stub's blob
const recordVideo = async () => {
  fireEvent.click(screen.getByRole('button', {name: 'Start Recording'}));
  fireEvent.click(screen.getByRole('button', {name: 'Stop Recording'}));
  await act(async () => {});
};

// Advances fake timers by `ms` and flushes the resulting state updates,
// e.g. the promise chain inside the polling effect's setInterval callback.
const tick = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};

describe('ChallengeBox', () => {
  beforeEach(() => {
    fetchJson.mockReset();
    post.mockReset();
    put.mockReset();
    snapshot.mockReset();
    sendEventMock.mockReset();
  });

  it('shows the waiting-for-feedback text and image once the response is submitted', async () => {
    fetchJson.mockResolvedValue({value: fakeChallengeResponse()});
    snapshot.mockResolvedValue({
      blob: new Blob(['png-bytes'], {type: 'image/png'}),
    });
    post.mockResolvedValue({ok: true, json: async () => createdResponse});
    put.mockResolvedValue({});

    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );
    await submitWhiteboardChallenge();

    await waitFor(() =>
      expect(
        screen.getByText('Tutor is writing feedback...')
      ).toBeInTheDocument()
    );
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('returns to composing when the submit fails', async () => {
    snapshot.mockResolvedValue({error: 'Could not capture your drawing.'});

    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );
    await submitWhiteboardChallenge();

    await waitFor(() =>
      expect(
        screen.getByText('Could not capture your drawing.')
      ).toBeInTheDocument()
    );
    expect(
      screen.queryByText('Tutor is writing feedback...')
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
    expect(
      screen.getByPlaceholderText('Write your explanation here')
    ).toBeEnabled();
  });

  it('shows a canned message and stops polling when the feedback is flagged', async () => {
    jest.useFakeTimers();
    fetchJson.mockResolvedValue({
      value: fakeChallengeResponse({evaluation_status: 'feedback_violation'}),
    });
    snapshot.mockResolvedValue({
      blob: new Blob(['png-bytes'], {type: 'image/png'}),
    });
    post.mockResolvedValue({ok: true, json: async () => createdResponse});
    put.mockResolvedValue({});

    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );
    await submitWhiteboardChallenge();
    await waitFor(() =>
      expect(
        screen.getByText('Tutor is writing feedback...')
      ).toBeInTheDocument()
    );

    await tick(2000);

    await waitFor(() =>
      expect(
        screen.getByText(
          'Sorry, my feedback was flagged by our content moderation policy. Please try submitting again.'
        )
      ).toBeInTheDocument()
    );
    expect(
      screen.queryByText('Tutor is writing feedback...')
    ).not.toBeInTheDocument();

    jest.useRealTimers();
  });

  it('displays the feedback once evaluation succeeds', async () => {
    jest.useFakeTimers();
    fetchJson.mockResolvedValue({
      value: fakeChallengeResponse({
        evaluation_status: 'success',
        student_feedback: 'Great job explaining the flowchart!',
      }),
    });
    snapshot.mockResolvedValue({
      blob: new Blob(['png-bytes'], {type: 'image/png'}),
    });
    post.mockResolvedValue({ok: true, json: async () => createdResponse});
    put.mockResolvedValue({});

    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );
    await submitWhiteboardChallenge();

    await waitFor(() =>
      expect(
        screen.getByText('Tutor is writing feedback...')
      ).toBeInTheDocument()
    );

    // The poll interval fires every 2s.
    await tick(2000);

    await waitFor(() =>
      expect(
        screen.getByText('Great job explaining the flowchart!')
      ).toBeInTheDocument()
    );
    // The waiting screen gives way to the feedback panel.
    expect(
      screen.queryByText('Tutor is writing feedback...')
    ).not.toBeInTheDocument();

    // The top bar switches to its review state: gallery/done in, compose
    // actions out.
    expect(
      screen.getByRole('button', {name: 'View project gallery'})
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: "I'm done"})).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Start over'})
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Choose a different challenge'})
    ).not.toBeInTheDocument();

    // The sidebar switches into its feedback-review state.
    expect(screen.getByText('Feedback')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Respond Again'})
    ).toBeInTheDocument();

    jest.useRealTimers();
  });

  it('returns to a compose state, feedback still visible, when Respond Again is clicked', async () => {
    jest.useFakeTimers();
    fetchJson.mockResolvedValue({
      value: fakeChallengeResponse({
        evaluation_status: 'success',
        student_feedback: 'Great job explaining the flowchart!',
      }),
    });
    snapshot.mockResolvedValue({
      blob: new Blob(['png-bytes'], {type: 'image/png'}),
    });
    post.mockResolvedValue({ok: true, json: async () => createdResponse});
    put.mockResolvedValue({});

    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );
    await submitWhiteboardChallenge();
    await waitFor(() =>
      expect(
        screen.getByText('Tutor is writing feedback...')
      ).toBeInTheDocument()
    );
    await tick(2000);
    await waitFor(() =>
      expect(
        screen.getByText('Great job explaining the flowchart!')
      ).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', {name: 'Respond Again'}));

    // Back in a compose state: the feedback that prompted this round stays
    // visible alongside instructions to revise, and the compose actions
    // (including Submit) are back.
    expect(
      screen.queryByRole('button', {name: 'Respond Again'})
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Iterate on your project based on the feedback from Tutor.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText('Great job explaining the flowchart!')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Choose a different challenge'})
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'Start over'})
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Submit'})).toBeInTheDocument();

    jest.useRealTimers();
  });

  it('keeps polling while evaluation is queued or running, then stops once resolved', async () => {
    jest.useFakeTimers();
    const pollResponses = [
      fakeChallengeResponse({evaluation_status: 'queued'}),
      fakeChallengeResponse({evaluation_status: 'running'}),
      fakeChallengeResponse({
        evaluation_status: 'success',
        student_feedback: 'Great job explaining the flowchart!',
      }),
    ];
    fetchJson.mockImplementation((url: string) => {
      expect(url).toBe('/challenge_responses/7');
      const next =
        pollResponses.length > 1 ? pollResponses.shift()! : pollResponses[0];
      return Promise.resolve({value: next});
    });
    snapshot.mockResolvedValue({
      blob: new Blob(['png-bytes'], {type: 'image/png'}),
    });
    post.mockResolvedValue({ok: true, json: async () => createdResponse});
    put.mockResolvedValue({});

    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );
    await submitWhiteboardChallenge();

    await waitFor(() =>
      expect(
        screen.getByText('Tutor is writing feedback...')
      ).toBeInTheDocument()
    );
    const pollCallsSoFar = () =>
      fetchJson.mock.calls.filter(([url]) => url === '/challenge_responses/7')
        .length;
    // No polling has happened yet.
    expect(pollCallsSoFar()).toBe(0);

    // First tick: status is 'queued', so the widget keeps waiting.
    await tick(2000);
    expect(pollCallsSoFar()).toBe(1);
    expect(
      screen.getByText('Tutor is writing feedback...')
    ).toBeInTheDocument();

    // Second tick: status is 'running', still waiting.
    await tick(2000);
    expect(pollCallsSoFar()).toBe(2);
    expect(
      screen.getByText('Tutor is writing feedback...')
    ).toBeInTheDocument();

    // Third tick: status is 'success', feedback replaces the waiting screen.
    await tick(2000);
    await waitFor(() =>
      expect(
        screen.getByText('Great job explaining the flowchart!')
      ).toBeInTheDocument()
    );
    const callsAtSuccess = pollCallsSoFar();

    // Polling stops once the evaluation resolves, so further time passing
    // doesn't add more requests.
    await tick(4000);
    expect(pollCallsSoFar()).toBe(callsAtSuccess);

    jest.useRealTimers();
  });

  it('shows the audio and text buttons in whiteboard mode', async () => {
    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );

    await waitFor(() =>
      expect(
        screen.getByText('Draw a flowchart of the algorithm.')
      ).toBeInTheDocument()
    );

    expect(screen.getByRole('button', {name: 'Audio'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Text'})).toBeInTheDocument();

    // Compose state: "Start over" is always present, and "Submit" stays
    // visible but is disabled until an explanation modality is chosen and
    // there is something drawn to submit.
    expect(
      screen.getByRole('button', {name: 'Start over'})
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();

    // Drawing alone isn't enough without an explanation modality selected.
    fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();

    fireEvent.click(screen.getByRole('button', {name: 'Text'}));
    expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
  });

  it('shows a textarea that can be typed in when the Text button is clicked', async () => {
    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );

    await waitFor(() =>
      expect(
        screen.getByText('Draw a flowchart of the algorithm.')
      ).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', {name: 'Text'}));

    const textarea = document.getElementById(
      'challenge-explanation'
    ) as HTMLTextAreaElement;
    expect(textarea).toBeInTheDocument();

    fireEvent.change(textarea, {target: {value: 'My explanation'}});
    expect(textarea).toHaveValue('My explanation');
  });

  it('shows a Start Recording button when the Audio button is selected', async () => {
    render(
      <ChallengeBox
        lessonId={42}
        challenge={fakeChallenge}
        challengeType={ChallengeTypes.WHITEBOARD}
      />
    );

    await waitFor(() =>
      expect(
        screen.getByText('Draw a flowchart of the algorithm.')
      ).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', {name: 'Audio'}));

    expect(
      screen.getByRole('button', {name: 'Start Recording'})
    ).toBeInTheDocument();
  });

  // Edit, record, preview, and back to edit
  describe('video challenges', () => {
    it('offers recording straight away, with nothing yet to submit', async () => {
      await renderVideoChallenge();

      expect(
        screen.getByRole('button', {name: 'Start Recording'})
      ).toBeInTheDocument();
      // No explanation modality to pick: those belong to whiteboard.
      expect(
        screen.queryByRole('button', {name: 'Audio'})
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', {name: 'Text'})
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', {name: 'Submit'})
      ).not.toBeInTheDocument();
    });

    it('walks the button from start, to stop, to editing the take', async () => {
      await renderVideoChallenge();

      fireEvent.click(screen.getByRole('button', {name: 'Start Recording'}));
      expect(
        screen.getByRole('button', {name: 'Stop Recording'})
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', {name: 'Stop Recording'}));
      await act(async () => {});
      expect(
        screen.getByRole('button', {name: 'Edit and Record Again'})
      ).toBeInTheDocument();
      expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
    });

    it('returns to the live canvas, take discarded, on Edit and Record Again', async () => {
      await renderVideoChallenge();
      await recordVideo();

      fireEvent.click(
        screen.getByRole('button', {name: 'Edit and Record Again'})
      );

      expect(
        screen.getByRole('button', {name: 'Start Recording'})
      ).toBeInTheDocument();
      expect(screen.getByText('canvas mode: edit')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', {name: 'Submit'})
      ).not.toBeInTheDocument();
    });

    it('records a second take after editing', async () => {
      await renderVideoChallenge();
      await recordVideo();
      fireEvent.click(
        screen.getByRole('button', {name: 'Edit and Record Again'})
      );
      await recordVideo();

      expect(screen.getByText('canvas mode: preview')).toBeInTheDocument();
      expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
    });
  });

  describe('Tutor+ analytics', () => {
    const renderWhiteboardChallenge = () =>
      render(
        <ChallengeBox
          lessonId={42}
          challenge={fakeChallenge}
          challengeType={ChallengeTypes.WHITEBOARD}
        />
      );

    it("reports a successful submit with the server's attempt number", async () => {
      fetchJson.mockResolvedValue({value: fakeChallengeResponse()});
      snapshot.mockResolvedValue({
        blob: new Blob(['png-bytes'], {type: 'image/png'}),
      });
      post.mockResolvedValue({
        ok: true,
        json: async () => ({...createdResponse, attempt_number: 3}),
      });
      put.mockResolvedValue({});

      renderWhiteboardChallenge();
      await submitWhiteboardChallenge();

      await waitFor(() =>
        expect(sendEventMock).toHaveBeenCalledWith(
          EVENTS.TUTOR_PLUS_CHALLENGE_SUBMITTED,
          {
            lesson_id: 42,
            challenge_id: fakeChallenge.id,
            type: ChallengeTypes.WHITEBOARD,
            attempt_number: 3,
            duration_seconds: expect.any(Number),
          }
        )
      );
    });

    it('does not report a submit that fails', async () => {
      snapshot.mockResolvedValue({error: 'Could not capture your drawing.'});

      renderWhiteboardChallenge();
      await submitWhiteboardChallenge();

      await waitFor(() =>
        expect(
          screen.getByText('Could not capture your drawing.')
        ).toBeInTheDocument()
      );
      expect(sendEventMock).not.toHaveBeenCalledWith(
        EVENTS.TUTOR_PLUS_CHALLENGE_SUBMITTED,
        expect.anything()
      );
    });

    it('reports Start over, noting whether there was work to lose', async () => {
      renderWhiteboardChallenge();
      await waitFor(() =>
        expect(
          screen.getByText('Draw a flowchart of the algorithm.')
        ).toBeInTheDocument()
      );

      fireEvent.click(screen.getByRole('button', {name: 'Start over'}));
      expect(sendEventMock).toHaveBeenLastCalledWith(
        EVENTS.TUTOR_PLUS_CHALLENGE_RESTARTED,
        {
          lesson_id: 42,
          challenge_id: fakeChallenge.id,
          action: 'start_over',
          had_work: false,
        }
      );

      fireEvent.click(screen.getByRole('button', {name: 'Text'}));
      fireEvent.click(screen.getByRole('button', {name: 'Draw something'}));
      fireEvent.click(screen.getByRole('button', {name: 'Start over'}));
      expect(sendEventMock).toHaveBeenLastCalledWith(
        EVENTS.TUTOR_PLUS_CHALLENGE_RESTARTED,
        {
          lesson_id: 42,
          challenge_id: fakeChallenge.id,
          action: 'start_over',
          had_work: true,
        }
      );
    });

    it('reports Choose a different challenge', async () => {
      renderWhiteboardChallenge();
      await waitFor(() =>
        expect(
          screen.getByText('Draw a flowchart of the algorithm.')
        ).toBeInTheDocument()
      );

      fireEvent.click(
        screen.getByRole('button', {name: 'Choose a different challenge'})
      );
      expect(sendEventMock).toHaveBeenCalledWith(
        EVENTS.TUTOR_PLUS_CHALLENGE_RESTARTED,
        {
          lesson_id: 42,
          challenge_id: fakeChallenge.id,
          action: 'choose_different',
          had_work: false,
        }
      );
    });
  });
});
