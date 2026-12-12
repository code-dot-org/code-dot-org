// The layers a block can name: the World's (`layers`,
// specs/WORLD_LAYERS_PLAN.md).

import {afterEach, describe, expect, it} from 'vitest';

import {DEFAULT_LAYER_ID} from '../../engine/core/Layer';
import {ROOT_HOMES} from '../fileKind';
import {layerIdFromValue, layerOptions} from '../layers';
import {setWorldLayers} from '../moduleOptions';
import {worldLayerOptions} from '../projectModules';

afterEach(() => setWorldLayers([]));

describe('the layers a project’s World has', () => {
  it('are the Main Screen’s, then any a scene uses that it does not state', () => {
    const files = {
      'screens/main.screen': JSON.stringify({
        worldLayers: [{id: 'layer1', name: 'Sky'}, {id: 'main'}],
      }),
      // A scene brought in from elsewhere brings its layer, named by its id.
      'scenes/other.scene': JSON.stringify({
        actors: [{type: 'actors/coin', id: 'a', layer: 'fog'}],
      }),
      'scenes/broken.scene': '{',
      'actors/coin.actor': JSON.stringify({layers: [{id: 'nope'}]}),
    };

    expect(worldLayerOptions(files)).toEqual([
      ['Sky', 'layer1'],
      ['Main', 'main'],
      ['fog', 'fog'],
    ]);
    // The default is the World's whatever it states.
    expect(worldLayerOptions({})).toEqual([['Main', 'main']]);
  });
});

describe('a LAYER dropdown', () => {
  it('offers the World’s layers, the default among them', () => {
    setWorldLayers([
      ['Sky', 'layer1'],
      ['Main', DEFAULT_LAYER_ID],
    ]);
    expect(layerOptions()).toEqual([
      ['Sky', 'layer1'],
      ['Main', DEFAULT_LAYER_ID],
    ]);
    setWorldLayers([]);
    expect(layerOptions()).toEqual([['Main', DEFAULT_LAYER_ID]]);
  });

  it('is on blocks any code is offered, a layer being the World’s', () => {
    for (const type of ['world_all_actors_in_layer', 'world_is_in_layer']) {
      expect(ROOT_HOMES.has(type)).toBe(false);
    }
  });
});

describe('resolving a LAYER dropdown value', () => {
  it('is the layer the value names, or the default for none', () => {
    expect(layerIdFromValue({} as never, 'hud')).toBe('hud');
    expect(layerIdFromValue({} as never, '')).toBe(DEFAULT_LAYER_ID);
  });
});
