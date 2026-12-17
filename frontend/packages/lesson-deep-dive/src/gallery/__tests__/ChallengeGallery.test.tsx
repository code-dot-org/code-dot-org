import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {type Mock, vi} from 'vitest';

import {type ChallengeResponse} from '../../types';
import {
  addReaction,
  getChallengeResponse,
  getUnitCounts,
  listChallengeResponses,
  setApproved,
} from '../api';
import ChallengeGallery from '../ChallengeGallery';
import {type ChallengeResponseDetail, type TutorGalleryData} from '../types';
vi.mock('@code-dot-org/core/api', () => {
  const client = {transport: {}};
  return {useApiClient: () => client};
});

vi.mock('../api', () => ({
  addReaction: vi.fn(),
  getChallengeResponse: vi.fn(),
  getUnitCounts: vi.fn(),
  listChallengeResponses: vi.fn(),
  setApproved: vi.fn(),
}));

const mockList = listChallengeResponses as Mock;
const mockUnitCounts = getUnitCounts as Mock;
const mockDetail = getChallengeResponse as Mock;
const mockAddReaction = addReaction as Mock;
const mockSetApproved = setApproved as Mock;
const listParams = () =>
  mockList.mock.calls.map(([, params]) => params.toString());

const galleryData: TutorGalleryData = {
  currentUnitId: 100,
  is_teacher: false,
  units: [
    {id: 100, name: 'Problem Solving with AI', position: 1, link: '/s/ai-1'},
    {
      id: 200,
      name: 'Foundations of AI Programming',
      position: 2,
      link: '/s/ai-2',
    },
  ],
  sections: [
    {id: 5, name: 'Section 1 - CS Period 3'},
    {id: 6, name: 'Section 2 - CS Period 4'},
  ],
};

const teacherGalleryData: TutorGalleryData = {
  ...galleryData,
  is_teacher: true,
};

const baseResponse: Omit<ChallengeResponse, 'id' | 'user_name' | 'assets'> = {
  challenge_id: 1,
  user_id: 99,
  unit_id: 100,
  lesson_position: 3,
  student_text: null,
  transcript: null,
  student_feedback: null,
  evaluation_status: 'success',
  is_final: true,
  approved: false,
  created_at: '2026-08-10T12:00:00Z',
  reactions: [],
};

const videoResponse: ChallengeResponse = {
  ...baseResponse,
  id: 7,
  user_name: 'Ada Lovelace',
  assets: [
    {
      id: 1,
      asset_type: 'video',
      download_url: 'https://s3.example/video',
      expired: false,
    },
    {
      id: 2,
      asset_type: 'audio',
      download_url: 'https://s3.example/audio',
      expired: false,
    },
  ],
};

const whiteboardResponse: ChallengeResponse = {
  ...baseResponse,
  id: 8,
  user_name: 'Grace Hopper',
  student_text: 'My drawing shows a network.',
  assets: [
    {
      id: 3,
      asset_type: 'whiteboard_image',
      download_url: 'https://s3.example/board.png',
      expired: false,
    },
  ],
};

const stubFetches = (
  responses: ChallengeResponse[],
  counts: Record<string, number> = {},
) => {
  mockList.mockResolvedValue(responses);
  mockUnitCounts.mockResolvedValue(counts);
};

const whiteboardDetail: ChallengeResponseDetail = {
  ...whiteboardResponse,
  viewer_role: 'peer',
  question: 'Draw a network.',
  evaluated_at: null,
  evaluation_result: null,
  rubric: [],
};

describe('ChallengeGallery', () => {
  beforeEach(() => {
    mockList.mockReset();
    mockUnitCounts.mockReset();
    mockDetail.mockReset();
    mockAddReaction.mockReset();
    mockSetApproved.mockReset();
    // Project navigation pushes ?project=<id>; start each test off a
    // clean URL.
    window.history.replaceState(null, '', '/');
  });

  it('fetches the first section and current unit, and groups projects', async () => {
    stubFetches([videoResponse, whiteboardResponse], {'100': 2});

    render(<ChallengeGallery tutorGalleryData={galleryData} />);

    await waitFor(() =>
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
    );
    expect(listParams()).toContain('unit_id=100&section_id=5');

    // Grouped into the two design sections.
    expect(screen.getByText('Video Projects')).toBeInTheDocument();
    expect(screen.getByText('Whiteboard Projects')).toBeInTheDocument();
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();

    // Card labels and modality tags.
    expect(screen.getAllByText('Unit 1, Lesson 3')).toHaveLength(2);
    expect(screen.getByText('Video Story')).toBeInTheDocument();
    expect(screen.getByText('Whiteboard')).toBeInTheDocument();
    expect(screen.getByText('Text')).toBeInTheDocument();

    // The selected section appears in the sidebar dropdown and again as the
    // page header's overline.
    expect(screen.getAllByText('Section 1 - CS Period 3')).toHaveLength(2);
    expect(screen.getByText('Extension Activities')).toBeInTheDocument();
  });

  it('shows unit counts in the sidebar and refetches when a unit is picked', async () => {
    stubFetches([videoResponse], {'100': 4, '200': 2});

    render(<ChallengeGallery tutorGalleryData={galleryData} />);

    await waitFor(() => expect(screen.getByText('4')).toBeInTheDocument());
    expect(screen.getByText('2')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Unit 2: Foundations of AI Programming/,
      }),
    );

    await waitFor(() =>
      expect(listParams()).toContain('unit_id=200&section_id=5'),
    );
  });

  it('refetches with sort=oldest when the sort dropdown changes', async () => {
    stubFetches([videoResponse]);

    render(<ChallengeGallery tutorGalleryData={galleryData} />);
    await waitFor(() =>
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByDisplayValue('Most recent'), {
      target: {value: 'oldest'},
    });

    await waitFor(() =>
      expect(listParams()).toContain('unit_id=100&section_id=5&sort=oldest'),
    );
  });

  it('switches to the own-work view via the My projects option', async () => {
    stubFetches([videoResponse]);

    render(<ChallengeGallery tutorGalleryData={galleryData} />);
    await waitFor(() =>
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByDisplayValue('Section 1 - CS Period 3'), {
      target: {value: 'mine'},
    });

    await waitFor(() => expect(listParams()).toContain('unit_id=100'));
    expect(screen.getByText('My Projects')).toBeInTheDocument();
  });

  it('fetches without a section when the user has none', async () => {
    stubFetches([]);

    render(
      <ChallengeGallery tutorGalleryData={{...galleryData, sections: []}} />,
    );

    await waitFor(() => expect(listParams()).toContain('unit_id=100'));
    expect(screen.getByText('My Projects')).toBeInTheDocument();
  });

  it('shows an empty state when there are no submissions', async () => {
    stubFetches([]);

    render(<ChallengeGallery tutorGalleryData={galleryData} />);

    await waitFor(() =>
      expect(
        screen.getByText('No projects have been submitted for this unit yet.'),
      ).toBeInTheDocument(),
    );
  });

  it('shows an expired notice on cards whose media has expired', async () => {
    const expire = (response: ChallengeResponse): ChallengeResponse => ({
      ...response,
      assets: response.assets.map(asset => ({
        ...asset,
        download_url: null,
        expired: true,
      })),
    });
    stubFetches([expire(videoResponse), expire(whiteboardResponse)]);

    render(<ChallengeGallery tutorGalleryData={galleryData} />);

    await waitFor(() =>
      expect(screen.getAllByText('This project has expired')).toHaveLength(2),
    );
    expect(document.querySelector('video, img')).toBeNull();
    // Modality tags still reflect what was submitted.
    expect(screen.getByText('Video Story')).toBeInTheDocument();
    expect(screen.getByText('Whiteboard')).toBeInTheDocument();
  });

  it('shows an error message when the fetch fails', async () => {
    mockList.mockRejectedValue(new Error('network'));
    mockUnitCounts.mockRejectedValue(new Error('network'));

    render(<ChallengeGallery tutorGalleryData={galleryData} />);

    await waitFor(() =>
      expect(
        screen.getByText(/We couldn't load the gallery/),
      ).toBeInTheDocument(),
    );
  });

  it('opens a project page from a card and returns via the back button', async () => {
    const detail = {
      ...whiteboardResponse,
      viewer_role: 'peer',
      question: 'Draw a network.',
    };
    mockDetail.mockResolvedValue(detail);
    mockUnitCounts.mockResolvedValue({});
    mockList.mockResolvedValue([videoResponse, whiteboardResponse]);

    render(<ChallengeGallery tutorGalleryData={galleryData} />);
    await waitFor(() =>
      expect(screen.getByText('Grace Hopper')).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('link', {name: 'Grace Hopper'}));

    expect(window.location.search).toBe('?project=8');
    await waitFor(() =>
      expect(
        screen.getByText('Project Prompt: Draw a network.'),
      ).toBeInTheDocument(),
    );
    expect(mockDetail).toHaveBeenCalledWith(expect.anything(), 8);

    fireEvent.click(screen.getByRole('button', {name: /project gallery/}));

    expect(window.location.search).toBe('');
    await waitFor(() =>
      expect(screen.getByText('Extension Activities')).toBeInTheDocument(),
    );
  });

  it('shows the teacher callout for teachers and hides it from students', async () => {
    stubFetches([]);

    const {rerender} = render(
      <ChallengeGallery tutorGalleryData={teacherGalleryData} />,
    );

    await waitFor(() =>
      expect(
        screen.getByText(
          /By default, students can't see each other's projects/,
        ),
      ).toBeInTheDocument(),
    );

    rerender(<ChallengeGallery tutorGalleryData={galleryData} />);

    expect(
      screen.queryByText(
        /By default, students can't see each other's projects/,
      ),
    ).not.toBeInTheDocument();
  });

  it('shows the approval toggle for teachers and hides it from students', async () => {
    stubFetches([videoResponse]);

    const {rerender} = render(
      <ChallengeGallery tutorGalleryData={teacherGalleryData} />,
    );

    await waitFor(() =>
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
    );
    expect(
      screen.getByRole('checkbox', {name: /Visible for students/}),
    ).toBeInTheDocument();

    rerender(<ChallengeGallery tutorGalleryData={galleryData} />);

    expect(
      screen.queryByRole('checkbox', {name: /Visible for students/}),
    ).not.toBeInTheDocument();
  });

  it('disables the approval toggle for a response that was not successfully evaluated', async () => {
    stubFetches([{...videoResponse, evaluation_status: 'pii_violation'}]);

    render(<ChallengeGallery tutorGalleryData={teacherGalleryData} />);

    await waitFor(() =>
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
    );
    expect(
      screen.getByRole('checkbox', {name: /Visible for students/}),
    ).toBeDisabled();
  });

  it('calls the approve endpoint when a teacher toggles a card', async () => {
    mockSetApproved.mockResolvedValue(undefined);
    stubFetches([videoResponse]);

    render(<ChallengeGallery tutorGalleryData={teacherGalleryData} />);

    await waitFor(() =>
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
    );

    await userEvent.click(
      screen.getByRole('checkbox', {name: /Visible for students/}),
    );

    await waitFor(() =>
      expect(mockSetApproved).toHaveBeenCalledWith(expect.anything(), 7, true),
    );
  });

  it('keeps a reaction made on the project page when returning to the gallery', async () => {
    mockDetail.mockResolvedValue(whiteboardDetail);
    mockUnitCounts.mockResolvedValue({});
    mockList.mockResolvedValue([whiteboardResponse]);
    mockAddReaction.mockResolvedValue([
      {emoji: 'heart', count: 1, reacted: true},
    ]);

    render(<ChallengeGallery tutorGalleryData={galleryData} />);
    await waitFor(() =>
      expect(screen.getByText('Grace Hopper')).toBeInTheDocument(),
    );

    // Open the project page and add a reaction there.
    fireEvent.click(screen.getByRole('link', {name: 'Grace Hopper'}));
    await waitFor(() =>
      expect(
        screen.getByText('Project Prompt: Draw a network.'),
      ).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', {name: 'Add reaction'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Heart'}));
    expect(mockAddReaction).toHaveBeenCalledWith(expect.anything(), 8, 'heart');

    // Back on the gallery, the card carries the reaction made on the project
    // page rather than the stale empty list from the initial fetch. The card
    // shows reactions read-only, so the chip is a static label, not a button.
    fireEvent.click(screen.getByRole('button', {name: /project gallery/}));
    await waitFor(() =>
      expect(
        screen.getByRole('img', {name: /Heart, 1 reaction/}),
      ).toBeInTheDocument(),
    );
  });

  describe('analytics callbacks', () => {
    it('reports the page view once with the initial section and unit', async () => {
      stubFetches([videoResponse]);
      const onViewed = vi.fn();

      render(
        <ChallengeGallery
          tutorGalleryData={teacherGalleryData}
          onViewed={onViewed}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
      );

      expect(onViewed).toHaveBeenCalledTimes(1);
      expect(onViewed).toHaveBeenCalledWith(5, 100);
    });

    it('reports a visibility toggle after the approve request', async () => {
      mockSetApproved.mockResolvedValue(undefined);
      stubFetches([videoResponse]);
      const onVisibilityToggled = vi.fn();

      render(
        <ChallengeGallery
          tutorGalleryData={teacherGalleryData}
          onVisibilityToggled={onVisibilityToggled}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText('Ada Lovelace')).toBeInTheDocument(),
      );
      await userEvent.click(
        screen.getByRole('checkbox', {name: /Visible for students/}),
      );

      await waitFor(() =>
        expect(onVisibilityToggled).toHaveBeenCalledWith(5, 7, true),
      );
    });

    it('reports a reaction added on the project page', async () => {
      mockDetail.mockResolvedValue(whiteboardDetail);
      stubFetches([whiteboardResponse]);
      mockAddReaction.mockResolvedValue([
        {emoji: 'heart', count: 1, reacted: true},
      ]);
      const onReactionAdded = vi.fn();

      render(
        <ChallengeGallery
          tutorGalleryData={teacherGalleryData}
          onReactionAdded={onReactionAdded}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText('Grace Hopper')).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByRole('link', {name: 'Grace Hopper'}));
      await waitFor(() =>
        expect(
          screen.getByText('Project Prompt: Draw a network.'),
        ).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByRole('button', {name: 'Add reaction'}));
      fireEvent.click(screen.getByRole('menuitem', {name: 'Heart'}));

      await waitFor(() => expect(onReactionAdded).toHaveBeenCalledWith(5, 8));
    });
  });
});
