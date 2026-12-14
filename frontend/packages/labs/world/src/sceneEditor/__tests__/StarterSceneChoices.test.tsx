import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

const requestStockBackground = vi.fn((id: string) =>
  Promise.resolve<string | undefined>(`${id}.png`),
);
vi.mock('../../appearance/appearanceImport', () => ({
  requestStockBackground: (id: string) => requestStockBackground(id),
}));
vi.mock('../../files/useWorldSources', () => ({
  useWorldSources: () => ({currentSources: {source: {files: {}, folders: {}}}}),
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
  it('says the background on a button, and chooses one the project holds', () => {
    const {onBackground} = setup({backgrounds: ['mine.png', 'cave.png']});
    fireEvent.click(screen.getByRole('button', {name: 'Background: Color'}));
    const tiles = within(screen.getByRole('dialog'))
      .getAllByRole('button', {pressed: false})
      .map(tile => tile.getAttribute('aria-label'));
    // The color, then the learner's own, then the stock ones.
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {pressed: true}),
    ).toHaveAccessibleName('Color');
    expect(tiles[0]).toBe('Mine');
    expect(tiles.filter(name => name === 'Cave')).toHaveLength(1);
    fireEvent.doubleClick(screen.getByRole('button', {name: 'Mine'}));
    expect(onBackground).toHaveBeenCalledWith({sprite: 'mine.png'});
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requestStockBackground).not.toHaveBeenCalled();
  });

  it('goes back to the color', () => {
    const {onBackground} = setup({
      slot: {sprite: 'cave.png'},
      backgrounds: ['cave.png'],
    });
    fireEvent.click(screen.getByRole('button', {name: 'Background: Cave'}));
    fireEvent.click(screen.getByRole('button', {name: 'Color'}));
    fireEvent.click(screen.getByRole('button', {name: 'Choose'}));
    expect(onBackground).toHaveBeenCalledWith({sprite: ''});
  });

  it('asks how far away a picture is, where it is told distance shows', () => {
    const onChoose = vi.fn();
    const {view, props} = setup({slot: {sprite: 'darkForest.png'}});
    expect(
      screen.queryByRole('group', {name: 'Background distance'}),
    ).toBeNull();
    view.rerender(
      <StarterSceneChoices
        {...props}
        distance={{current: 'close', onChoose}}
      />,
    );
    fireEvent.click(screen.getByRole('button', {name: 'Far'}));
    expect(onChoose).toHaveBeenCalledWith('far');
  });

  it('offers no color under a picture, and no way to fit it', () => {
    setup({
      slot: {sprite: 'darkForest.png'},
      color: '#336699',
    });
    expect(
      screen.queryByRole('button', {name: /Pick Background color/}),
    ).toBeNull();
    expect(screen.queryByRole('group', {name: 'Fit'})).toBeNull();
  });

  it('brings a stock one in the first time it is chosen, then shows it', async () => {
    const {onBackground, view, props} = setup();
    fireEvent.click(screen.getByRole('button', {name: 'Background: Color'}));
    fireEvent.doubleClick(screen.getByRole('button', {name: 'Cave'}));
    expect(requestStockBackground).toHaveBeenCalledWith('cave');
    await act(async () => {});
    expect(onBackground).not.toHaveBeenCalled();
    view.rerender(
      <StarterSceneChoices
        {...props}
        backgrounds={['darkForest.png', 'cave.png']}
      />,
    );
    expect(onBackground).toHaveBeenCalledWith({sprite: 'cave.png'});
    expect(screen.queryByRole('dialog')).toBeNull();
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
