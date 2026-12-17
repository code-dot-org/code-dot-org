// A falling block that is also a wall: dropped in a column, they stack.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../__tests__/support/compileProject';
import {PositionProperty} from '../../engine';
import {COLLECTOR_SOURCE} from '../../fixtures/collector';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {withStarterVerb} from '../../sceneEditor/starterVerbs';

const GEM = {kind: 'actor' as const, path: 'actors/gem', name: 'Gem'};
const WALL = {kind: 'actor' as const, path: 'actors/wall', name: 'Wall'};

describe('blocks that fall and hold things up', () => {
  it('stack in a column on the floor, not spread sideways', async () => {
    let source = withStarterVerb(COLLECTOR_SOURCE, WALL, 'is-solid');
    source = withStarterVerb(source, WALL, 'holds-things-up');
    source = withStarterVerb(source, GEM, 'falls');
    source = withStarterVerb(source, GEM, 'is-solid');
    source = withStarterVerb(source, GEM, 'holds-things-up');
    const files = projectFiles(source);
    const scene = JSON.parse(files['scenes/main.scene']);
    const tile = scene.tile.width;
    const c = (n: number) => n * tile + tile / 2;
    const ref = refFor(files, 'actors/gem');
    const keep = new Set([refFor(files, 'actors/wall')]);
    scene.actors = scene.actors.filter((a: {type: string}) => keep.has(a.type));
    for (let row = 2; row <= 6; row++) {
      scene.actors.push({
        type: ref,
        id: `g${row}`,
        properties: {positional: {position: {x: c(4), y: c(row)}}},
      });
    }
    const {world} = await compileProject({
      ...files,
      'scenes/main.scene': JSON.stringify(scene),
    });
    const gems = () => [...world.actors].filter(a => a.type === ref);
    for (let t = 0; t < 180; t++) world.tick(1 / 60);
    const at = gems()
      .map(gem => gem.get(PositionProperty) as {x: number; y: number})
      .sort((a, b) => b.y - a.y);
    expect(at.map(p => p.x)).toEqual(at.map(() => c(4)));
    // The floor's top row is row 9; each rests a tile above the last.
    at.forEach((p, index) => expect(p.y).toBeCloseTo(c(8 - index), -0.5));
  });
});
