import {fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';

import {markDevChrome} from '../../devChrome';
import {DevChromeButton} from '../DevChromeButton';

const root = document.documentElement;

afterEach(() => {
  root.removeAttribute('data-world-dev-harness');
  root.removeAttribute('data-world-dev-chrome-hidden');
  window.localStorage.clear();
});

describe('the dev tools button', () => {
  it('is absent where there are no dev overlays', () => {
    render(<DevChromeButton />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('hides the overlays, shows them again, and remembers', () => {
    markDevChrome();
    const {unmount} = render(<DevChromeButton />);
    fireEvent.click(screen.getByRole('button', {name: 'Hide dev tools'}));
    expect(root.hasAttribute('data-world-dev-chrome-hidden')).toBe(true);
    unmount();

    // A reload: the harness marks the page again, and the choice holds.
    root.removeAttribute('data-world-dev-chrome-hidden');
    markDevChrome();
    expect(root.hasAttribute('data-world-dev-chrome-hidden')).toBe(true);
    render(<DevChromeButton />);
    fireEvent.click(screen.getByRole('button', {name: 'Show dev tools'}));
    expect(root.hasAttribute('data-world-dev-chrome-hidden')).toBe(false);
  });
});
