import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {KEEP_FAILED} from '../../appearance/pictureKeep';
import {BuildPictureDialog} from '../BuildPictureDialog';

// The builder fetches from the published cache; here a press stands for a
// picture built.
vi.mock('../../appearance/fromWords/BuildPicture', () => ({
  BuildPicture: ({
    onBuilt,
    keepProblem,
  }: {
    onBuilt?: (picture: unknown) => void;
    keepProblem?: string;
  }) => (
    <>
      <button
        type="button"
        onClick={() =>
          onBuilt?.({
            name: 'crab',
            dataUrl: 'data:image/png;base64,AAAA',
            mediaType: 'image/png',
            variant: 0,
          })
        }
      >
        Stub build
      </button>
      {keepProblem && <p role="alert">{keepProblem}</p>}
    </>
  ),
}));

const confirm = () =>
  screen
    .getAllByRole('button')
    .find(button => /use|keep/i.test(button.textContent ?? ''))!;

describe('BuildPictureDialog', () => {
  it('says so when the picture could not be kept, and stays open', async () => {
    const onDone = vi.fn();
    render(
      <BuildPictureDialog
        background={false}
        onKeep={() => Promise.resolve(undefined)}
        onDone={onDone}
      />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'Stub build'}));
    fireEvent.click(confirm());
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(KEEP_FAILED),
    );
    expect(onDone).not.toHaveBeenCalled();
  });

  it('says nothing when it was kept', async () => {
    const onDone = vi.fn();
    render(
      <BuildPictureDialog
        background={false}
        onKeep={() => Promise.resolve('crab.png')}
        onDone={onDone}
      />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'Stub build'}));
    fireEvent.click(confirm());
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('crab.png'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
