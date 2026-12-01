import {Button, LinearProgress, Typography} from '@mui/material';
import {useCallback, useEffect, useState} from 'react';

import {
  downloadCourse,
  getDownloadedCourseUrls,
  removeCourseDownload,
} from './courseDownload';

type DownloadState = 'idle' | 'downloading' | 'done' | 'failed';

interface DownloadCourseButtonProps {
  urls: readonly string[];
  courseName: string;
}

export default function DownloadCourseButton({
  urls,
  courseName,
}: DownloadCourseButtonProps) {
  const [state, setState] = useState<DownloadState>('idle');
  const [completed, setCompleted] = useState(0);
  const [total, setTotal] = useState(urls.length);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    getDownloadedCourseUrls(urls)
      .then(downloaded => {
        if (
          !cancelled &&
          downloaded.length === urls.length &&
          urls.length > 0
        ) {
          setState('done');
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [urls]);

  const startDownload = useCallback(
    async (urlsToDownload: readonly string[]) => {
      setState('downloading');
      setCompleted(0);
      setTotal(urlsToDownload.length);
      try {
        const result = await downloadCourse(urlsToDownload, progress => {
          setCompleted(progress.completed);
        });
        setFailedUrls(result.failedUrls);
        setState(result.failedUrls.length ? 'failed' : 'done');
      } catch {
        setFailedUrls([...urlsToDownload]);
        setState('failed');
      }
    },
    [],
  );

  const removeDownload = useCallback(async () => {
    try {
      await removeCourseDownload(urls);
      setFailedUrls([]);
      setCompleted(0);
      setState('idle');
    } catch {
      setFailedUrls([...urls]);
      setState('failed');
    }
  }, [urls]);

  if (state === 'downloading') {
    return (
      <div aria-live="polite">
        <Typography>{`Downloading ${courseName}: ${completed} of ${total}`}</Typography>
        <LinearProgress
          aria-label={`Downloading ${courseName}`}
          value={total ? (completed / total) * 100 : 0}
          variant="determinate"
        />
      </div>
    );
  }

  if (state === 'done') {
    return (
      <div aria-live="polite">
        <Typography>{`${courseName} lesson files are saved offline.`}</Typography>
        <Typography variant="body2">
          Embedded videos from other sites still need an internet connection.
        </Typography>
        <Button onClick={removeDownload}>Remove download</Button>
      </div>
    );
  }

  if (state === 'failed') {
    return (
      <div aria-live="polite">
        <Typography role="alert">
          {`Could not download ${failedUrls.length} item${failedUrls.length === 1 ? '' : 's'}.`}
        </Typography>
        <Button onClick={() => void startDownload(failedUrls)}>Retry</Button>
        <Button onClick={removeDownload}>Remove download</Button>
      </div>
    );
  }

  return (
    <div>
      <Button disabled={!urls.length} onClick={() => void startDownload(urls)}>
        Download for offline
      </Button>
      <Typography variant="body2">
        Embedded videos from other sites are not downloaded.
      </Typography>
    </div>
  );
}
