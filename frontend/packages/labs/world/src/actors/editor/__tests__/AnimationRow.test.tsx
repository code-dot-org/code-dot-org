// What an animation does at its end, asked of each but Main
// (specs/ANIMATION_EDITOR_PLAN.md, step 4).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {AnimationRow, type AnimationRowProps} from '../AnimationRow';
import {
  ANIMATION_TEMPLATES,
  templateName,
  templateTimeline,
} from '../animationTemplates';

const row = (props: Partial<AnimationRowProps> = {}) => {
  const onStays = vi.fn();
  const onAdd = vi.fn();
  render(
    <AnimationRow
      names={['Main', 'Hit']}
      selected="Hit"
      loop={false}
      stays={false}
      onSelect={vi.fn()}
      templates={ANIMATION_TEMPLATES}
      onAdd={onAdd}
      onRename={vi.fn()}
      onRemove={vi.fn()}
      onLoop={vi.fn()}
      onStays={onStays}
      isReadOnly={false}
      {...props}
    />,
  );
  return {onStays, onAdd};
};

const box = () =>
  screen.getByRole('checkbox', {
    name: 'Stays when it ends',
  }) as HTMLInputElement;

describe('what an animation does at its end', () => {
  it('goes back unless it is told to stay', () => {
    const {onStays} = row();
    expect(box().checked).toBe(false);
    expect(screen.getByText(/then puts back what it moved/)).toBeDefined();
    fireEvent.click(box());
    expect(onStays).toHaveBeenCalledWith('Hit', true);
  });

  it('says it is held when it stays', () => {
    row({stays: true});
    expect(box().checked).toBe(true);
    expect(screen.getByText(/held where it ends/)).toBeDefined();
  });

  it('is not asked of a loop, which has no end', () => {
    row({loop: true, stays: true});
    expect(box().disabled).toBe(true);
    expect(box().checked).toBe(false);
    expect(screen.getByText(/until another is played/)).toBeDefined();
  });

  it('is not asked of Main', () => {
    row({selected: 'Main'});
    expect(
      screen.queryByRole('checkbox', {name: 'Stays when it ends'}),
    ).toBeNull();
  });
});

describe('what a new animation starts as', () => {
  // specs/ANIMATION_EDITOR_PLAN.md, step 7.
  it('is chosen from a menu, each said in a line', () => {
    const {onAdd} = row();
    fireEvent.click(screen.getByRole('button', {name: 'Add New Animation'}));
    expect(
      screen.getAllByRole('menuitem').map(item => item.textContent),
    ).toEqual(
      ANIMATION_TEMPLATES.map(template => template.name + template.about),
    );
    fireEvent.click(screen.getByRole('menuitem', {name: /^Fade out/}));
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({id: 'fade-out'}),
    );
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('is named for what it is, numbered where that is taken', () => {
    const flash = ANIMATION_TEMPLATES.find(one => one.id === 'flash')!;
    expect(templateName(flash, ['Main'])).toBe('Flash');
    expect(templateName(flash, ['Main', 'Flash', 'Flash 2'])).toBe('Flash 3');
    // Blank has no name to offer.
    expect(templateName(ANIMATION_TEMPLATES[0], [])).toBe('');
  });

  it('is made for the actor: from what it starts with', () => {
    // specs/ANIMATION_EDITOR_PLAN.md, step 12.
    const one = (id: string) => ANIMATION_TEMPLATES.find(it => it.id === id)!;
    const pop = templateTimeline(one('pop'), {drawnScale: 1.5});
    expect(pop.tracks.drawnScale.map(key => key.value)).toEqual([
      1.5, 1.95, 1.5,
    ]);
    // What a key says besides its value is kept.
    expect(pop.tracks.drawnScale[0].ease).toBe('ease-out');
    const shake = templateTimeline(one('shake'), {drawnOffset: {x: 2, y: -4}});
    expect(shake.tracks.drawnOffset.slice(0, 2).map(key => key.value)).toEqual([
      {x: 2, y: -4},
      {x: -1, y: -4},
    ]);
    const fade = templateTimeline(one('fade-in'), {opacity: 0.5});
    expect(fade.tracks.opacity.map(key => key.value)).toEqual([0, 0.5]);
    expect(fade.ends).toBe('stay');
    // A plain actor has the template as written.
    expect(templateTimeline(one('flash'), {opacity: 1, drawnScale: 1})).toEqual(
      one('flash').timeline,
    );
  });

  it('leaves the actor changed only where it stays', () => {
    // A fade or a teleport is kept; a flash, a pop and a shake go back.
    expect(
      ANIMATION_TEMPLATES.filter(one => one.timeline.ends === 'stay').map(
        one => one.id,
      ),
    ).toEqual(['fade-out', 'fade-in', 'teleport-out', 'teleport-in']);
    expect(ANIMATION_TEMPLATES.some(one => one.timeline.loop)).toBe(false);
  });
});
