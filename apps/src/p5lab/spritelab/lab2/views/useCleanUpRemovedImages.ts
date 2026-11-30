import {useCallback} from 'react';

import {unflagProjectChannel} from '@cdo/apps/lab2/redux/lab2ProjectReduxThunks';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';

import type {ImageProps} from './images/projectImages';
import useDeleteAssetWhenUnreferenced from './useDeleteAssetWhenUnreferenced';

// Unflag requests go out one at a time: the server reads the project's
// score and writes back the lowered value, so two at once can lower it only
// once.
let unflagging: Promise<void> = Promise.resolve();

/**
 * When an image is removed, delete its uploaded file and unflag the project if necessary.
 */
export default function useCleanUpRemovedImages(): (
  removed: (ImageProps | undefined)[]
) => void {
  const dispatch = useAppDispatch();
  const deleteAssetWhenUnreferenced = useDeleteAssetWhenUnreferenced();
  const channelId = useAppSelector(state => state.lab.channel?.id);
  const isBlockedAbuse = useAppSelector(state => state.lab.isBlockedAbuse);

  return useCallback(
    (removed: (ImageProps | undefined)[]) => {
      const deletions = removed.map(props =>
        deleteAssetWhenUnreferenced(props?.sourceUrl)
      );
      if (!isBlockedAbuse || !channelId) {
        return;
      }
      // A file's delete can wait a long time, so each flagged image's
      // unflag request waits only on its own file.
      removed.forEach((props, i) => {
        if (!props?.flagged) {
          return;
        }
        void deletions[i].then(deleted => {
          if (deleted) {
            unflagging = unflagging.then(() =>
              unflagProjectChannel(channelId, dispatch)
            );
          }
        });
      });
    },
    [channelId, dispatch, isBlockedAbuse, deleteAssetWhenUnreferenced]
  );
}
