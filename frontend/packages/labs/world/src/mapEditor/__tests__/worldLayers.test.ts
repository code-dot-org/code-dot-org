// The World's layers across a project: read from the Main Screen and the
// maps, written to the Main Screen, and taken out of all of them
// (specs/WORLD_LAYERS_PLAN.md).

import {describe, expect, it} from 'vitest';

import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {projectFiles} from '../../runtime/projectFiles';
import {withoutWorldLayer} from '../layerRemove';
import {parseMap} from '../mapModel';
import {writeScreenWorldLayers} from '../screenProperties';
import {projectWorldLayers} from '../worldLayers';

const file = (
  id: string,
  name: string,
  folderId: string,
  contents: unknown,
): ProjectFile => ({
  id,
  name,
  folderId,
  language: name.split('.').pop()!,
  contents: JSON.stringify(contents),
});

const project = (): MultiFileSource => ({
  folders: {
    maps: {id: 'maps', name: 'maps', parentId: '0', open: true},
    screens: {id: 'screens', name: 'screens', parentId: '0', open: true},
  },
  files: {
    screen: file('screen', 'main.screen', 'screens', {
      name: 'Game',
      worldLayers: [
        {id: 'hills', name: 'Hills', parallax: {x: 0.4, y: 1}},
        {id: 'main'},
      ],
    }),
    one: file('one', 'one.map', 'maps', {
      actors: [{type: 'actors/hill', id: 'h', layer: 'hills'}],
      layers: [{id: 'hills', background: {sprite: 'hills.png'}}],
    }),
    two: file('two', 'two.map', 'maps', {
      actors: [{type: 'actors/coin', id: 'c'}],
    }),
  },
});

describe('the World’s layers in a project', () => {
  it('are the Main Screen’s list', () => {
    expect(projectWorldLayers(projectFiles(project()))).toEqual([
      {id: 'hills', name: 'Hills', parallax: {x: 0.4, y: 1}},
      {id: 'main'},
    ]);
  });

  it('are written to the Main Screen, and the default alone is said by nothing', () => {
    const contents = JSON.stringify({name: 'Game'});
    const written = writeScreenWorldLayers(contents, [
      {id: 'main'},
      {id: 'layer1', name: 'Fog'},
    ]);
    expect(JSON.parse(written)).toEqual({
      name: 'Game',
      worldLayers: [{id: 'main'}, {id: 'layer1', name: 'Fog'}],
    });
    expect(JSON.parse(writeScreenWorldLayers(written, [{id: 'main'}]))).toEqual(
      {name: 'Game'},
    );
  });

  it('lose one from the World and from every map that used it', () => {
    const {source, maps} = withoutWorldLayer(project(), 'hills');
    expect(maps).toEqual(['one']);
    expect(projectWorldLayers(projectFiles(source))).toEqual([{id: 'main'}]);
    const one = parseMap(source.files.one.contents!);
    expect(one.actors[0]).toEqual({type: 'actors/hill', id: 'h'});
    expect(one).not.toHaveProperty('layers');
    // A map that never used it is the file it was.
    expect(source.files.two.contents).toBe(project().files.two.contents);
  });
});
