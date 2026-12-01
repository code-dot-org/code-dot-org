import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

const {downloadCourse, getDownloadedCourseUrls, removeCourseDownload} =
  vi.hoisted(() => ({
    downloadCourse: vi.fn(),
    getDownloadedCourseUrls: vi.fn(),
    removeCourseDownload: vi.fn(),
  }));

vi.mock('../courseDownload', () => ({
  downloadCourse,
  getDownloadedCourseUrls,
  removeCourseDownload,
}));

import DownloadCourseButton from '../DownloadCourseButton';

describe('DownloadCourseButton', () => {
  it('retries failed URLs and removes a completed download', async () => {
    getDownloadedCourseUrls.mockResolvedValue([]);
    downloadCourse
      .mockResolvedValueOnce({
        cachedUrls: [],
        failedUrls: ['/course/lesson'],
        persistenceGranted: false,
      })
      .mockResolvedValueOnce({
        cachedUrls: ['/course/lesson'],
        failedUrls: [],
        persistenceGranted: true,
      });

    render(
      <DownloadCourseButton
        courseName="AI for Oceans"
        urls={['/course/lesson']}
      />,
    );

    await userEvent.click(screen.getByRole('button', {name: /download/i}));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not download 1 item.',
    );

    await userEvent.click(screen.getByRole('button', {name: 'Retry'}));
    expect(
      await screen.findByText('AI for Oceans lesson files are saved offline.'),
    ).toBeInTheDocument();
    expect(downloadCourse).toHaveBeenLastCalledWith(
      ['/course/lesson'],
      expect.any(Function),
    );

    await userEvent.click(
      screen.getByRole('button', {name: 'Remove download'}),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', {name: /download for offline/i}),
      ).toBeInTheDocument(),
    );
    expect(removeCourseDownload).toHaveBeenCalledWith(['/course/lesson']);
  });
});
