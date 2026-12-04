import {fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import WorldTab, {
  cellAtPoint,
  cellSide,
  paletteItemsPerColumn,
} from '@cdo/apps/p5lab/spritelab/lab2/views/WorldTab';
import {
  CLEAR_CELL,
  createEmptyWorld,
} from '@cdo/apps/p5lab/spritelab/lab2/world';

const animationList = {
  orderedKeys: ['k1', 'k2'],
  propsByKey: {
    k1: {name: 'Stone', categories: ['blocks'], sourceUrl: 'stone.png'},
    k2: {name: 'Hero', categories: [], sourceUrl: 'hero.png'},
  },
};
jest.mock('@cdo/apps/util/reduxHooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({animationList}),
  useAppDispatch: () => jest.fn(),
}));

// The grid's box, for turning pointer positions into cells: 10 cells of 50px
// inside a 1px border at (100, 100).
const GRID_RECT = {left: 100, top: 100, width: 502, height: 502, border: 1};

beforeAll(() => {
  // jsdom has no PointerEvent: without it fireEvent's pointer events carry
  // no button or coordinates.
  (window as unknown as {PointerEvent: unknown}).PointerEvent = class extends (
    MouseEvent
  ) {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  };
});

function renderTab({
  onPaintCell = jest.fn(),
  onSelect = jest.fn(),
  ...props
}: Partial<React.ComponentProps<typeof WorldTab>> = {}) {
  const utils = render(
    <WorldTab
      sceneSize={10}
      selected={null}
      emptyMessage="Nothing yet."
      {...props}
      onPaintCell={onPaintCell}
      onSelect={onSelect}
    />
  );
  // jsdom lays nothing out: the grid's box is given, with no border.
  const grid = screen.getByRole('grid');
  jest.spyOn(grid, 'getBoundingClientRect').mockReturnValue({
    ...GRID_RECT,
    right: GRID_RECT.left + GRID_RECT.width,
    bottom: GRID_RECT.top + GRID_RECT.height,
    x: GRID_RECT.left,
    y: GRID_RECT.top,
    toJSON: () => ({}),
  });
  return {...utils, onPaintCell, onSelect};
}

describe('cellAtPoint', () => {
  it('sizes a cell from the box less its border', () => {
    expect(cellSide(GRID_RECT, 10)).toBe(50);
    expect(cellSide({...GRID_RECT, width: 500, border: 0}, 10)).toBe(50);
  });

  it('maps a point inside the border to its cell, and outside to null', () => {
    expect(cellAtPoint(GRID_RECT, 10, 101, 101)).toEqual({row: 0, col: 0});
    expect(
      cellAtPoint(GRID_RECT, 10, 100 + 1 + 50 * 4 + 25, 100 + 1 + 50 * 7)
    ).toEqual({row: 7, col: 4});
    expect(cellAtPoint(GRID_RECT, 10, 601, 601)).toEqual({row: 9, col: 9});
    expect(cellAtPoint(GRID_RECT, 10, 99, 300)).toBeNull();
    expect(cellAtPoint(GRID_RECT, 10, 300, 602)).toBeNull();
  });
});

describe('paletteItemsPerColumn', () => {
  it('fits 64px items with 8px gaps into the height, never fewer than one', () => {
    expect(paletteItemsPerColumn(721)).toBe(10);
    expect(paletteItemsPerColumn(136)).toBe(2);
    expect(paletteItemsPerColumn(135)).toBe(1);
    expect(paletteItemsPerColumn(10)).toBe(1);
  });
});

describe('WorldTab palette', () => {
  it('lists the placeable images with Erase last, in one column', () => {
    renderTab();
    expect(
      screen.getAllByRole('radio').map(radio => radio.textContent)
    ).toEqual(['Stone, block', 'Hero, sprite', 'Erase']);
    expect(screen.getByRole('radiogroup').style.gridTemplateRows).toBe(
      'repeat(3, 64px)'
    );
  });

  it('drops a dragged item onto the cell under the pointer', () => {
    const {onPaintCell, onSelect} = renderTab();
    const stone = screen.getByRole('radio', {name: /Stone, block/});
    fireEvent.pointerDown(stone, {
      pointerId: 1,
      button: 0,
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(stone, {pointerId: 1, clientX: 40, clientY: 40});
    fireEvent.pointerUp(stone, {
      pointerId: 1,
      clientX: 100 + 1 + 50 * 2 + 10,
      clientY: 100 + 1 + 50 * 3 + 10,
    });
    expect(onPaintCell).toHaveBeenCalledWith(3, 2, {
      image: 'Stone',
      kind: 'block',
    });
    // The drop chooses the item once; the release's click adds nothing.
    fireEvent.click(stone);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith({image: 'Stone', kind: 'block'});
  });

  it('treats a press that barely moves as a tap, not a drop', () => {
    const {onPaintCell} = renderTab();
    const stone = screen.getByRole('radio', {name: /Stone, block/});
    fireEvent.pointerDown(stone, {
      pointerId: 1,
      button: 0,
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(stone, {pointerId: 1, clientX: 22, clientY: 23});
    fireEvent.pointerUp(stone, {pointerId: 1, clientX: 300, clientY: 300});
    expect(onPaintCell).not.toHaveBeenCalled();
  });

  it('drops nothing on a cell that already holds the item, and says so', () => {
    const {onPaintCell, onSelect} = renderTab({
      world: {grid: [[{image: 'Stone', kind: 'block'}]]},
    });
    const stone = screen.getByRole('radio', {name: /Stone, block/});
    fireEvent.pointerDown(stone, {
      pointerId: 1,
      button: 0,
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(stone, {pointerId: 1, clientX: 60, clientY: 60});
    fireEvent.pointerUp(stone, {pointerId: 1, clientX: 110, clientY: 110});
    expect(onPaintCell).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledWith({image: 'Stone', kind: 'block'});
    expect(screen.getByText('Stone is already there.')).toBeTruthy();
  });

  it('paints along a stroke from a cell, not under a drag from the palette', () => {
    const stone = {image: 'Stone', kind: 'block' as const};
    const {onPaintCell} = renderTab({selected: stone});
    const cells = screen.getAllByRole('gridcell');
    // A drag from the palette crosses cells with the button down.
    const item = screen.getByRole('radio', {name: /Stone, block/});
    fireEvent.pointerDown(item, {
      pointerId: 1,
      button: 0,
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(item, {pointerId: 1, clientX: 60, clientY: 60});
    fireEvent.pointerEnter(cells[3], {pointerId: 1, buttons: 1});
    expect(onPaintCell).not.toHaveBeenCalled();
    fireEvent.pointerUp(item, {pointerId: 1, clientX: 60, clientY: 60});
    // A stroke that began on a cell paints the cells it enters, until the
    // release.
    fireEvent.pointerDown(cells[0], {pointerId: 1, button: 0, buttons: 1});
    fireEvent.pointerEnter(cells[1], {pointerId: 1, buttons: 1});
    expect(onPaintCell).toHaveBeenCalledTimes(2);
    expect(onPaintCell).toHaveBeenLastCalledWith(0, 1, stone);
    fireEvent.pointerUp(window, {pointerId: 1});
    fireEvent.pointerEnter(cells[2], {pointerId: 1, buttons: 1});
    expect(onPaintCell).toHaveBeenCalledTimes(2);
  });

  it('drops nothing when released off the grid', () => {
    const {onPaintCell} = renderTab();
    const stone = screen.getByRole('radio', {name: /Stone, block/});
    fireEvent.pointerDown(stone, {
      pointerId: 1,
      button: 0,
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(stone, {pointerId: 1, clientX: 60, clientY: 60});
    fireEvent.pointerUp(stone, {pointerId: 1, clientX: 60, clientY: 60});
    expect(onPaintCell).not.toHaveBeenCalled();
  });

  it('walks the column with Down and Up, choosing as it goes', () => {
    const {onSelect} = renderTab();
    const stone = screen.getByRole('radio', {name: /Stone, block/});
    stone.focus();
    fireEvent.keyDown(stone, {key: 'ArrowDown'});
    expect(onSelect).toHaveBeenLastCalledWith({image: 'Hero', kind: 'sprite'});
    fireEvent.keyDown(screen.getByRole('radio', {name: /Hero, sprite/}), {
      key: 'ArrowDown',
    });
    expect(onSelect).toHaveBeenLastCalledWith('erase');
  });

  it('keeps a cell whose image the palette does not offer, whatever its kind', () => {
    // The treasure-and-blocks palette of a world level: the hero stays
    // though the palette places sprites, and the treasure can be moved.
    const hero = {image: 'Hero', kind: 'sprite' as const};
    const gem = {image: 'Gem', kind: 'sprite' as const};
    const list = animationList as {
      orderedKeys: string[];
      propsByKey: Record<
        string,
        {name: string; categories: string[]; sourceUrl: string}
      >;
    };
    list.orderedKeys.push('k3');
    list.propsByKey.k3 = {name: 'Gem', categories: [], sourceUrl: 'gem.png'};
    try {
      const {onPaintCell} = renderTab({
        only: ['Stone', 'Gem'],
        world: {grid: [[hero, gem]]},
        selected: 'erase',
      });
      const [heroCell, gemCell] = screen.getAllByRole('gridcell');
      expect(heroCell.textContent).toContain('stays');
      fireEvent.pointerDown(heroCell, {pointerId: 1});
      expect(onPaintCell).not.toHaveBeenCalled();
      fireEvent.pointerDown(gemCell, {pointerId: 1});
      expect(onPaintCell).toHaveBeenCalledWith(0, 1, null);
    } finally {
      list.orderedKeys.pop();
      delete list.propsByKey.k3;
    }
  });

  it('keeps the last copy of a kept image until another copy is placed', () => {
    const hero = {image: 'Hero', kind: 'sprite' as const};
    const stone = {image: 'Stone', kind: 'block' as const};
    const kept = new Map([['Hero', 'hero']]);
    const {onPaintCell, unmount} = renderTab({
      kept,
      world: {grid: [[hero, stone]]},
      selected: 'erase',
    });
    const [heroCell, stoneCell] = screen.getAllByRole('gridcell');
    expect(heroCell.textContent).toContain('the last one, stays');
    fireEvent.pointerDown(heroCell, {pointerId: 1});
    fireEvent.keyDown(heroCell, {key: 'Delete'});
    expect(onPaintCell).not.toHaveBeenCalled();
    expect(
      screen.getByText('The last one stays. Place another one first.')
    ).toBeTruthy();
    // A block is not kept, so it can be erased as usual.
    fireEvent.pointerDown(stoneCell, {pointerId: 1});
    expect(onPaintCell).toHaveBeenCalledWith(0, 1, null);
    unmount();

    const second = renderTab({
      kept,
      world: {grid: [[hero, hero]]},
      selected: 'erase',
    });
    const firstCopy = screen.getAllByRole('gridcell')[0];
    expect(firstCopy.textContent).not.toContain('stays');
    fireEvent.pointerDown(firstCopy, {pointerId: 1});
    expect(second.onPaintCell).toHaveBeenCalledWith(0, 0, null);
  });

  it('does not let another image be painted over the last copy', () => {
    const hero = {image: 'Hero', kind: 'sprite' as const};
    const stone = {image: 'Stone', kind: 'block' as const};
    const {onPaintCell} = renderTab({
      kept: new Map([['Hero', 'hero']]),
      world: {grid: [[hero]]},
      selected: stone,
    });
    fireEvent.pointerDown(screen.getAllByRole('gridcell')[0], {pointerId: 1});
    expect(onPaintCell).not.toHaveBeenCalled();
  });

  it('starts no stroke from a press the last copy refused', () => {
    // Hero is chosen, and its only copy is pressed and dragged from. A
    // second click on a placed item starts an erasing stroke, so without
    // this the drag would erase the stone beside it.
    const hero = {image: 'Hero', kind: 'sprite' as const};
    const stone = {image: 'Stone', kind: 'block' as const};
    const {onPaintCell} = renderTab({
      kept: new Map([['Hero', 'hero']]),
      world: {grid: [[hero, stone]]},
      selected: hero,
    });
    const [heroCell, stoneCell] = screen.getAllByRole('gridcell');
    fireEvent.pointerDown(heroCell, {pointerId: 1, button: 0, buttons: 1});
    fireEvent.pointerEnter(stoneCell, {pointerId: 1, buttons: 1});
    expect(onPaintCell).not.toHaveBeenCalled();
  });

  it('keeps a cell whose kind the palette cannot place', () => {
    // A blocks-only palette: the hero stays through Erase, Delete and
    // painting over.
    const hero = {image: 'Hero', kind: 'sprite' as const};
    const {onPaintCell} = renderTab({
      only: ['Stone'],
      world: {grid: [[hero]]},
      selected: 'erase',
    });
    const cell = screen.getAllByRole('gridcell')[0];
    expect(cell.textContent).toContain('stays');
    expect(cell.className).toContain('worldCellBlocked');
    fireEvent.pointerDown(cell, {pointerId: 1});
    fireEvent.keyDown(cell, {key: 'Delete'});
    expect(onPaintCell).not.toHaveBeenCalled();
    expect(screen.getByText('That one stays.')).toBeTruthy();
  });
});

describe('WorldTab Clear', () => {
  it('is left out without offerClear', () => {
    renderTab();
    expect(screen.queryByRole('radio', {name: /^Clear/})).toBeNull();
  });

  it('counts as no selection without offerClear', () => {
    const {onPaintCell} = renderTab({selected: CLEAR_CELL});
    fireEvent.pointerDown(screen.getAllByRole('gridcell')[0]);
    expect(onPaintCell).not.toHaveBeenCalled();
  });

  it('sits between the images and Erase', () => {
    renderTab({offerClear: true});
    expect(
      screen.getAllByRole('radio').map(radio => radio.textContent)
    ).toEqual(['Stone, block', 'Hero, sprite', 'Clear', 'Erase']);
  });

  it('is chosen by a press', () => {
    const {onSelect} = renderTab({offerClear: true});
    fireEvent.click(screen.getByRole('radio', {name: /^Clear/}));
    expect(onSelect).toHaveBeenCalledWith(CLEAR_CELL);
  });

  it('is placed on a pressed cell', () => {
    const {onPaintCell} = renderTab({offerClear: true, selected: CLEAR_CELL});
    fireEvent.pointerDown(screen.getAllByRole('gridcell')[0]);
    expect(onPaintCell).toHaveBeenCalledWith(0, 0, CLEAR_CELL);
  });

  it('shows on its cell, and a second press takes it off', () => {
    const world = createEmptyWorld();
    world.grid[0][0] = {...CLEAR_CELL};
    const {onPaintCell} = renderTab({
      offerClear: true,
      world,
      selected: CLEAR_CELL,
    });
    const cell = screen.getAllByRole('gridcell')[0];
    expect(cell.textContent).toBe('Clear');
    expect(cell.querySelector('img')).not.toBeNull();
    fireEvent.pointerDown(cell);
    expect(onPaintCell).toHaveBeenCalledWith(0, 0, null);
  });

  it('still shows the empty message when Clear is all there is to place', () => {
    renderTab({offerClear: true, only: []});
    expect(screen.getByText('Nothing yet.')).toBeTruthy();
  });
});

describe('WorldTab player column', () => {
  const worldWith = (player?: string) => {
    const grid = Array.from({length: 10}, () =>
      Array.from(
        {length: 10},
        () => null as null | {image: string; kind: 'block' | 'sprite'}
      )
    );
    grid[9][0] = {image: 'Stone', kind: 'block'};
    grid[8][0] = {image: 'Hero', kind: 'sprite'};
    return {grid, player};
  };

  it('is left out without onChangePlayer', () => {
    renderTab({world: worldWith()});
    expect(screen.queryByRole('group', {name: 'Player'})).toBeNull();
  });

  it("offers the world's sprite images, and a press makes one the player", () => {
    const onChangePlayer = jest.fn();
    renderTab({world: worldWith(), onChangePlayer});
    const column = screen.getByRole('group', {name: 'Player'});
    const buttons = column.querySelectorAll('button');
    expect([...buttons].map(b => b.textContent)).toEqual(['Hero']);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(buttons[0]);
    expect(onChangePlayer).toHaveBeenCalledWith('Hero');
  });

  it('shows the player pressed, and a press on it clears the player', () => {
    const onChangePlayer = jest.fn();
    renderTab({world: worldWith('Hero'), onChangePlayer});
    const button = screen
      .getByRole('group', {name: 'Player'})
      .querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(onChangePlayer).toHaveBeenCalledWith(undefined);
  });

  it('asks for a character when the world has none', () => {
    renderTab({
      world: {grid: worldWith().grid.map(() => Array(10).fill(null))},
      onChangePlayer: jest.fn(),
    });
    expect(screen.getByText('Place a character first.')).toBeTruthy();
  });
});
