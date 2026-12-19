import {render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {vi} from 'vitest';

import {type Challenge} from '../../types';
import ChallengeRoute from '../ChallengeRoute';

const request = vi.hoisted(() => vi.fn());

vi.mock('@code-dot-org/core/api', () => {
  const client = {transport: {request}};
  return {useApiClient: () => client};
});

vi.mock('../ChallengeBox', () => ({
  default: ({
    challenge,
    challengeType,
  }: {
    challenge: Challenge;
    challengeType: string;
  }) => (
    <div>
      challenge-{challenge.id} type-{challengeType}
    </div>
  ),
}));

let challengesEnabled = true;

const fakeChallenge: Challenge = {
  id: 7,
  lesson_id: 42,
  question: 'Explain recursion.',
  default_modality: 'video',
  whiteboard_starter_image_url: null,
  whiteboard_starter_image_alt_text: null,
};

function renderRoute({
  challengeId = '7',
  modality = 'video',
  lessonId = 42,
} = {}) {
  render(
    <MemoryRouter initialEntries={[`/challenge/${challengeId}/${modality}`]}>
      <Routes>
        <Route
          path="/challenge/:challengeId/:modality"
          element={
            <ChallengeRoute
              lessonId={lessonId}
              challengesEnabled={challengesEnabled}
              WhiteboardChallenge={() => null}
              transcribeAudio={vi.fn()}
              stickerSections={[]}
              sendEvent={vi.fn()}
            />
          }
        />
        <Route path="/intervention" element={<div>intervention</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ChallengeRoute', () => {
  beforeEach(() => {
    request.mockReset();
    challengesEnabled = true;
  });

  it('renders nothing when challenges are disabled', () => {
    challengesEnabled = false;
    request.mockResolvedValue([fakeChallenge]);
    renderRoute();
    expect(
      screen.queryByRole('button', {name: 'Back to practice'}),
    ).not.toBeInTheDocument();
  });

  it('fetches challenges for the lesson on mount', () => {
    request.mockResolvedValue([fakeChallenge]);
    renderRoute();
    expect(request).toHaveBeenCalledWith({
      method: 'GET',
      url: '/challenges?lesson_id=42',
    });
  });

  it('renders ChallengeBox with the matching challenge', async () => {
    request.mockResolvedValue([fakeChallenge]);
    renderRoute({challengeId: '7', modality: 'video'});
    await waitFor(() =>
      expect(screen.getByText('challenge-7 type-video')).toBeInTheDocument(),
    );
  });

  it('navigates to /intervention when the challenge ID is not found', async () => {
    request.mockResolvedValue([fakeChallenge]);
    renderRoute({challengeId: '999'});
    await waitFor(() =>
      expect(screen.getByText('intervention')).toBeInTheDocument(),
    );
  });

  it('shows an error message when the fetch fails', async () => {
    request.mockRejectedValue(new Error('network error'));
    renderRoute();
    await waitFor(() =>
      expect(
        screen.getByText(/Couldn't load this challenge/),
      ).toBeInTheDocument(),
    );
  });

  it('passes "whiteboard" as the challengeType when the URL modality is not "video"', async () => {
    const wbChallenge: Challenge = {
      ...fakeChallenge,
      id: 8,
      default_modality: 'whiteboard',
    };
    request.mockResolvedValue([wbChallenge]);
    renderRoute({challengeId: '8', modality: 'whiteboard'});
    await waitFor(() =>
      expect(
        screen.getByText('challenge-8 type-whiteboard'),
      ).toBeInTheDocument(),
    );
  });
});
