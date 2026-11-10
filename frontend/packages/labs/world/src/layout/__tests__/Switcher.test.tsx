// A mode's pages, as tiles or as a list (specs/SHELL_PLAN.md, "Modes").

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {Switcher, type SwitcherSection} from '../Switcher';

const rules: SwitcherSection = {
  title: 'Rules',
  icon: 'scroll',
  list: true,
  items: [
    {fileId: 'g', name: 'Gravity', picture: 'g.png'},
    {fileId: 'j', name: 'Jumping'},
  ],
};

const show = (sections: SwitcherSection[], onOpen = vi.fn()) =>
  render(
    <Switcher
      title="Rules"
      sections={sections}
      currentId="g"
      onOpen={onOpen}
      onClose={vi.fn()}
      isReadOnly={false}
    />,
  );

describe('the switcher', () => {
  it('lists names without pictures, and opens one chosen', () => {
    const onOpen = vi.fn();
    show([rules], onOpen);
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByRole('button', {name: 'Gravity'})).toHaveAttribute(
      'aria-current',
      'page',
    );
    fireEvent.click(screen.getByRole('button', {name: 'Jumping'}));
    expect(onOpen).toHaveBeenCalledWith('j');
  });

  it('heads its sections only when there is more than one', () => {
    show([rules]);
    expect(screen.queryByRole('heading', {level: 3})).toBeNull();
    expect(screen.getByRole('region', {name: 'Rules'})).toBeInTheDocument();
  });

  it('heads each of several sections', () => {
    show([
      {...rules, list: false},
      {...rules, title: 'More'},
    ]);
    expect(document.querySelectorAll('img')).toHaveLength(1);
    expect(
      screen.getAllByRole('heading', {level: 3}).map(h => h.textContent),
    ).toEqual(['Rules', 'More']);
  });
});
