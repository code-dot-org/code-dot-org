// Where focus goes when a page opens (specs/ACCESSIBILITY.md, "A door that
// opens a file"): the breadcrumb's last step, or a mode's own page's name
// (`trailFocus`).

import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {Breadcrumb} from '../Breadcrumb';
import type {Trail} from '../trail';
import {TrailContext} from '../TrailContext';
import {useTrailFocus} from '../trailFocus';

vi.mock('@code-dot-org/codebridge', () => ({
  useCodebridgeConfig: () => ({}),
}));
vi.mock('@code-dot-org/lab/contexts', () => ({
  useSources: () => ({
    currentSources: {
      source: {
        files: {
          '1': {id: '1', name: 'main.screen'},
          '2': {id: '2', name: 'player.actor'},
        },
      },
    },
  }),
}));

/** The layout's part: a page's header, and the bar only below the top. */
const Page = ({trail}: {trail: Trail}) => {
  useTrailFocus(trail);
  return (
    <>
      <button type="button" data-trail-home>
        Main Screen
      </button>
      <button type="button">Open</button>
      {trail.length > 1 && <Breadcrumb />}
    </>
  );
};

const along = (trail: Trail) => (
  <TrailContext.Provider value={{trail, goTo: vi.fn(), setScript: vi.fn()}}>
    <Page trail={trail} />
  </TrailContext.Provider>
);

describe('the breadcrumb', () => {
  it('leaves focus where it is on the first page', () => {
    render(along([{fileId: '1'}]));
    expect(document.activeElement).toBe(document.body);
  });

  it('takes focus to the page that opens, and back', () => {
    const view = render(along([{fileId: '1'}]));
    screen.getByRole('button', {name: 'Open'}).focus();
    view.rerender(along([{fileId: '1'}, {fileId: '2'}]));
    expect(screen.getByText('player.actor')).toHaveFocus();

    view.rerender(along([{fileId: '1'}]));
    expect(screen.getByRole('button', {name: 'Main Screen'})).toHaveFocus();
  });

  it('marks the page that is open, and goes back from the others', () => {
    render(along([{fileId: '1'}, {fileId: '2'}]));
    expect(screen.getByText('player.actor')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      screen.getByRole('button', {name: 'main.screen'}),
    ).toBeInTheDocument();
  });
});
