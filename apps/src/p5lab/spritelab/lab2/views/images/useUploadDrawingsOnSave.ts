import {useEffect, useRef} from 'react';

import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {UploadImageFunction} from '@cdo/apps/p5lab/spritelab/lab2/ai/images/imageGeneration';
import {repointAnimation} from '@cdo/apps/p5lab/spritelab/lab2/views/imageSave';
import useDeleteAssetWhenUnreferenced, {
  urlWithoutQuery,
} from '@cdo/apps/p5lab/spritelab/lab2/views/useDeleteAssetWhenUnreferenced';
import {getStore} from '@cdo/apps/redux';
import {useAppDispatch} from '@cdo/apps/util/reduxHooks';

import {hasNewerPixels, makeSourcesPreparer} from './pendingUploads';

/**
 * Makes the project's saves upload the drawn pixels held for its images, so
 * several drawings on an image between two saves cost one upload.
 */
export default function useUploadDrawingsOnSave(
  channelId: string | undefined,
  uploadImage: UploadImageFunction | undefined
) {
  const dispatch = useAppDispatch();
  const deleteAssetWhenUnreferenced = useDeleteAssetWhenUnreferenced();
  // Images whose failed upload has been reported on this visit.
  const reportedFailuresRef = useRef(new Set<string>());
  useEffect(() => {
    const manager = Lab2Registry.getInstance().getProjectManager();
    if (!channelId || !uploadImage || manager?.getChannelId() !== channelId) {
      return;
    }
    manager.setSourcesPreparer(
      makeSourcesPreparer({
        channelId,
        upload: uploadImage,
        onUploaded: (key, sourceUrl, revision, previousUrl) => {
          reportedFailuresRef.current.delete(key);
          // The upload can finish after the level has changed, when the store
          // holds another project's images.
          const state = getStore().getState();
          if (state.lab.channel?.id !== channelId) {
            return;
          }
          const props = state.animationList.propsByKey[key];
          if (!props || props.sourceUrl !== previousUrl) {
            // The image was deleted, or another picture replaced it, while
            // the upload ran, so no image in the store points at the uploaded
            // file.
            void deleteAssetWhenUnreferenced(sourceUrl);
            return;
          }
          repointAnimation(dispatch, key, {
            sourceUrl,
            // Pixels drawn while this upload ran stay marked for the next
            // save.
            ...(!hasNewerPixels(channelId, key, revision) && {
              pendingUpload: undefined,
            }),
          });
          if (
            previousUrl &&
            urlWithoutQuery(previousUrl) !== urlWithoutQuery(sourceUrl)
          ) {
            void deleteAssetWhenUnreferenced(previousUrl);
          }
        },
        onUploadFailed: (key, error, hadFile) => {
          // A failed upload is tried again on every save; it is reported once.
          const reported = reportedFailuresRef.current;
          if (reported.has(key)) {
            return;
          }
          reported.add(key);
          analyticsReporter.sendEvent(
            EVENTS.HOAI2026_IMAGE_UPLOAD_FAILED,
            {
              picture: 'drawn',
              reason: 'uploadFailed',
              detail: error instanceof Error ? error.message : String(error),
              hadFile,
            },
            true
          );
        },
      })
    );
  }, [channelId, uploadImage, dispatch, deleteAssetWhenUnreferenced]);
}
