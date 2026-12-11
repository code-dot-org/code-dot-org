import {useCallback} from 'react';

import {unflagProjectChannel} from '@cdo/apps/lab2/redux/lab2ProjectReduxThunks';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';

import type {ImageProps} from './images/projectImages';
import useDeleteAssetWhenUnreferenced from './useDeleteAssetWhenUnreferenced';

// The latest unflag request, which the next one waits for. Two requests
// at once can lower the project's abuse score once instead of twice.
let latestUnflag: Promise<void> = Promise.resolve();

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
      removed.forEach((props, i) => {
        if (!props?.flagged) {
          return;
        }
        void deletions[i].then(deleted => {
          if (deleted) {
            latestUnflag = latestUnflag.then(() =>
              unflagProjectChannel(channelId, dispatch)
            );
          }
        });
      });
    },
    [channelId, dispatch, isBlockedAbuse, deleteAssetWhenUnreferenced]
  );
}
