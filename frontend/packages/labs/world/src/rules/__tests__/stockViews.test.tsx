// The views that read stock rules outside a project load the ones they need
// (`rules/stock/useStock`). Against fresh copies of the modules, since the
// package's test setup loads every rule before any test.

import {render, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

const fresh = async () => {
  vi.resetModules();
  return {
    contents: await import('../stock/contents'),
    theme: await import('../../styles/editor/ThemePreview'),
    previewFiles: await import('../../styles/editor/previewFiles'),
    actor: await import('../../actors/preview/ActorPreview'),
    drawing: await import('../../actors/preview/previewDrawing'),
    actors: await import('../../actors/stock'),
  };
};

describe('a view of the shelf', () => {
  it('loads the rules the theme preview’s controls name', async () => {
    const {contents, theme, previewFiles} = await fresh();
    expect(previewFiles.PREVIEW_RULES.length).toBeGreaterThan(0);
    expect(contents.stockMissing(previewFiles.PREVIEW_RULES)).not.toEqual([]);

    render(<theme.ThemePreview theme="{}" />);

    await waitFor(() =>
      expect(contents.stockMissing(previewFiles.PREVIEW_RULES)).toEqual([]),
    );
  });

  it('loads the rules a stock actor’s preview names, and no others', async () => {
    const {contents, actor, drawing, actors} = await fresh();
    const button = actors.stockActorById('button')!;
    const wanted = drawing.stockRuleIdsFor(button);

    render(<actor.ActorPreview actor={button} />);

    await waitFor(() => expect(contents.stockMissing(wanted)).toEqual([]));
    expect(contents.stockContents('teleport')).toBeUndefined();
  });
});
