import {render} from '@testing-library/react';
import React from 'react';

import type {ImageProps} from '@cdo/apps/p5lab/spritelab/lab2/views/images/projectImages';
import useCleanUpRemovedImages from '@cdo/apps/p5lab/spritelab/lab2/views/useCleanUpRemovedImages';

const deleteAsset = jest.fn((...args: unknown[]) => Promise.resolve(true));
jest.mock(
  '@cdo/apps/p5lab/spritelab/lab2/views/useDeleteAssetWhenUnreferenced',
  () => ({
    __esModule: true,
    default: () => (url?: string) => deleteAsset(url),
  })
);
const unflag = jest.fn((...args: unknown[]) => Promise.resolve());
jest.mock('@cdo/apps/lab2/redux/lab2ProjectReduxThunks', () => ({
  unflagProjectChannel: (...args: unknown[]) => unflag(...args),
}));
let labState: Record<string, unknown> = {
  channel: {id: 'chan'},
  isBlockedAbuse: true,
};
jest.mock('@cdo/apps/util/reduxHooks', () => ({
  useAppDispatch: () => jest.fn(),
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({lab: labState}),
}));

function cleaner() {
  let cleanUp: (removed: (ImageProps | undefined)[]) => void = () => undefined;
  const Probe = () => {
    cleanUp = useCleanUpRemovedImages();
    return null;
  };
  render(<Probe />);
  return cleanUp;
}

const image = (props: Partial<ImageProps>) => props as ImageProps;

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('useCleanUpRemovedImages', () => {
  beforeEach(() => {
    deleteAsset.mockClear();
    deleteAsset.mockImplementation(() => Promise.resolve(true));
    unflag.mockClear();
    labState = {channel: {id: 'chan'}, isBlockedAbuse: true};
  });

  it('asks to delete the file of every removed image, flagged or not', () => {
    cleaner()([
      image({sourceUrl: 'a.png'}),
      image({sourceUrl: 'b.png', flagged: true}),
      undefined,
    ]);
    expect(deleteAsset.mock.calls.map(call => call[0])).toEqual([
      'a.png',
      'b.png',
      undefined,
    ]);
  });

  it('asks to unblock once for each flagged image removed', async () => {
    cleaner()([
      image({sourceUrl: 'a.png'}),
      image({sourceUrl: 'b.png', flagged: true}),
      image({sourceUrl: 'c.png', flagged: true}),
    ]);
    await settle();
    expect(unflag).toHaveBeenCalledTimes(2);
    expect(unflag).toHaveBeenCalledWith('chan', expect.anything());
  });

  it('asks to unblock only once the flagged file has been deleted', async () => {
    let finishDelete: (deleted: boolean) => void = () => undefined;
    deleteAsset.mockImplementation(
      () => new Promise<boolean>(resolve => (finishDelete = resolve))
    );
    cleaner()([image({sourceUrl: 'b.png', flagged: true})]);
    await settle();
    expect(unflag).not.toHaveBeenCalled();
    finishDelete(true);
    await settle();
    expect(unflag).toHaveBeenCalledTimes(1);
  });

  it('asks to unblock for an image whose file is deleted while an earlier one waits', async () => {
    deleteAsset.mockImplementation(url =>
      url === 'a.png'
        ? new Promise<boolean>(() => undefined)
        : Promise.resolve(true)
    );
    cleaner()([
      image({sourceUrl: 'a.png', flagged: true}),
      image({sourceUrl: 'b.png', flagged: true}),
    ]);
    await settle();
    expect(unflag).toHaveBeenCalledTimes(1);
  });

  it('asks to unblock for one image at a time', async () => {
    let finishUnflag: () => void = () => undefined;
    unflag.mockImplementationOnce(
      () => new Promise<void>(resolve => (finishUnflag = resolve))
    );
    cleaner()([
      image({sourceUrl: 'a.png', flagged: true}),
      image({sourceUrl: 'b.png', flagged: true}),
    ]);
    await settle();
    expect(unflag).toHaveBeenCalledTimes(1);
    finishUnflag();
    await settle();
    expect(unflag).toHaveBeenCalledTimes(2);
  });

  it('asks to unblock one at a time across separate removals', async () => {
    let finishUnflag: () => void = () => undefined;
    unflag.mockImplementationOnce(
      () => new Promise<void>(resolve => (finishUnflag = resolve))
    );
    const cleanUp = cleaner();
    cleanUp([image({sourceUrl: 'a.png', flagged: true})]);
    cleanUp([image({sourceUrl: 'b.png', flagged: true})]);
    await settle();
    expect(unflag).toHaveBeenCalledTimes(1);
    finishUnflag();
    await settle();
    expect(unflag).toHaveBeenCalledTimes(2);
  });

  it('asks for nothing when the file could not be deleted', async () => {
    deleteAsset.mockImplementation(() => Promise.resolve(false));
    cleaner()([image({sourceUrl: 'b.png', flagged: true})]);
    await settle();
    expect(unflag).not.toHaveBeenCalled();
  });

  it('asks for nothing when no flagged image went', () => {
    cleaner()([image({sourceUrl: 'a.png'})]);
    expect(unflag).not.toHaveBeenCalled();
  });

  it('asks for nothing when the project is not blocked', () => {
    labState = {channel: {id: 'chan'}};
    cleaner()([image({sourceUrl: 'a.png', flagged: true})]);
    expect(unflag).not.toHaveBeenCalled();
  });

  it('asks for nothing without a project to unblock', () => {
    labState = {isBlockedAbuse: true};
    cleaner()([image({sourceUrl: 'a.png', flagged: true})]);
    expect(unflag).not.toHaveBeenCalled();
  });
});
