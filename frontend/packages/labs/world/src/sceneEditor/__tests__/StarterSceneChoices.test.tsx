import {act, fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

const requestAppearanceImport = vi.fn((kind: string) =>
  Promise.resolve(kind ? 'cave.png' : undefined),
);
vi.mock('../../appearance/appearanceImport', () => ({
  requestAppearanceImport: (kind: string) => requestAppearanceImport(kind),
}));

const {StarterSceneChoices} = await import('../StarterSceneChoices');

const setup = (
  rest: Partial<Parameters<typeof StarterSceneChoices>[0]> = {},
) => {
  const onBackground = vi.fn();
  const onColor = vi.fn();
  const props = {
    slot: undefined,
    backgrounds: ['darkForest.png'],
    onBackground,
    color: undefined,
    onColor,
    sceneSize: 'small' as const,
    ...rest,
  };
  const view = render(<StarterSceneChoices {...props} />);
  return {onBackground, onColor, view, props};
};

describe('StarterSceneChoices', () => {
  it('offers the project’s backgrounds by name, and a color', () => {
    const {onBackground} = setup();
    const choose = screen.getByLabelText('Background');
    expect(screen.getByRole('option', {name: 'Dark Forest'})).toBeTruthy();
    expect(screen.getByRole('option', {name: 'Color'})).toBeTruthy();
    fireEvent.change(choose, {target: {value: 'darkForest.png'}});
    expect(onBackground).toHaveBeenCalledWith({sprite: 'darkForest.png'});
    fireEvent.change(choose, {target: {value: ''}});
    expect(onBackground).toHaveBeenLastCalledWith({sprite: ''});
  });

  it('asks stretched or tiled only of a picture', () => {
    setup();
    expect(screen.queryByRole('group', {name: 'Fit'})).toBeNull();
  });

  it('tiles a picture, and offers no color under it', () => {
    const {onBackground} = setup({
      slot: {sprite: 'darkForest.png'},
      color: '#336699',
    });
    expect(
      screen.queryByRole('button', {name: /Pick Background color/}),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Tile'}));
    expect(onBackground).toHaveBeenCalledWith({repeat: true});
  });

  it('takes one brought in once the project has it', async () => {
    const {onBackground, view, props} = setup();
    fireEvent.click(screen.getByRole('button', {name: /Get more/}));
    expect(requestAppearanceImport).toHaveBeenCalledWith('background');
    await act(async () => {});
    expect(onBackground).not.toHaveBeenCalled();
    view.rerender(
      <StarterSceneChoices
        {...props}
        backgrounds={['darkForest.png', 'cave.png']}
      />,
    );
    expect(onBackground).toHaveBeenCalledWith({sprite: 'cave.png'});
  });

  it('picks the color behind everything from a swatch, with no text', () => {
    setup({color: '#336699'});
    expect(
      screen.getByRole('button', {name: 'Pick Background color: #336699'}),
    ).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('sizes the scene on a line of its own', () => {
    const onSceneSize = vi.fn();
    setup({sceneSize: 'small', onSceneSize});
    const group = screen.getByRole('group', {name: 'Scene size'});
    expect(group).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Large'}));
    expect(onSceneSize).toHaveBeenCalledWith('large');
  });

  it('offers no scene size where there is none to choose', () => {
    setup();
    expect(screen.queryByRole('group', {name: 'Scene size'})).toBeNull();
  });
});
