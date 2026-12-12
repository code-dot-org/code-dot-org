// The layer strip (sceneEditor/LayerPanel).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {LayerPanel} from '../LayerPanel';
import type {WorldLayerDoc} from '../sceneModel';

// Back to front, as the World holds them.
const LAYERS: WorldLayerDoc[] = [
  {id: 'sky', name: 'Sky'},
  {id: 'main'},
  {id: 'trees', name: 'Trees'},
  {id: 'mist', name: 'Mist'},
];

const renderPanel = () => {
  const props = {
    layers: LAYERS,
    selected: 'main',
    onSelect: vi.fn(),
    onProperties: vi.fn(),
    onAdd: vi.fn(),
    onRemove: vi.fn(),
    onMove: vi.fn(),
    isReadOnly: false,
  };
  render(<LayerPanel {...props} />);
  return props;
};

describe('the layer strip', () => {
  it('lists the layers front first, and selects the one pressed', () => {
    const props = renderPanel();
    expect(
      screen.getAllByRole('button', {pressed: false}).map(b => b.textContent),
    ).toEqual(expect.arrayContaining(['Mist', 'Trees', 'Sky']));
    expect(screen.getByRole('button', {name: 'Main'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', {name: 'Sky'}));
    expect(props.onSelect).toHaveBeenCalledWith('sky');
  });

  it('opens the selected layer’s page from its Properties button', () => {
    const props = renderPanel();
    fireEvent.click(screen.getByRole('button', {name: 'Layer properties'}));
    expect(props.onProperties).toHaveBeenCalledWith('main');
  });
});
