// The module the sandbox introspects actors through.
//
// It exists so the scene editor can say what an actor's editable properties are,
// which it learns by building one and looking. That works by importing every
// actor MODULE — and a world's own actors are not modules, so they arrive the
// only way they can: from the world, which is imported here anyway (SCENES.md §5).
//
// The manifest is source text, so these read it as text. What it has to be is
// valid, complete, and honest about where each entry came from.

import {describe, expect, it} from 'vitest';

import {manifestFiles, thumbnailManifest} from '../thumbnailManifest';

describe('thumbnailManifest', () => {
  it('imports the Main Screen and every actor module', () => {
    const code = thumbnailManifest(
      ['actors/coin', 'actors/player'],
      'screens/main',
    );

    expect(code).toContain('import W from "screens/main";');
    expect(code).toContain('import M0 from "actors/coin";');
    expect(code).toContain('import M1 from "actors/player";');
    expect(code).toContain('{type: "actors/coin", builder: M0}');
    expect(code).toContain('{type: "actors/player", builder: M1}');
  });

  it('hands over the engine’s way to pose an actor', () => {
    // The sandbox holds the engine's types, not the engine.
    const code = thumbnailManifest([], 'screens/main');

    expect(code).toContain("import {poseAnimation} from 'world-lab';");
    expect(code).toContain('pose: poseAnimation');
  });

  it('is valid with no actor modules at all', () => {
    const code = thumbnailManifest([], 'screens/main');

    expect(code).toContain('actors: []');
  });

  it('parses as a module', () => {
    // Cheap syntax check: the manifest is assembled by string concatenation, so
    // a missing bracket is a real risk and a silent one until the sandbox
    // imports it.
    const code = thumbnailManifest(['actors/coin'], 'screens/main');

    const body = code
      .replace(/^import .*$/gm, '')
      .replace(/^export default /gm, 'const theDefault = ')
      .replace(/^export \{[^}]*\};$/gm, '');
    expect(() => new Function(body)).not.toThrow();
  });
});

describe('manifestFiles', () => {
  it('replaces every scene with an empty one and leaves the rest alone', () => {
    // The compile is content-addressed: with the scenes stubbed, a scene edit
    // leaves the manifest's bundle where it was and costs no esbuild.
    const files = {
      'actors/label.actor': '{"blocks":{}}',
      'scenes/interface.scene':
        '{"type":"scene","actors":[{"type":"actors/label"}]}',
    };
    const stubbed = manifestFiles(files);
    expect(Object.keys(stubbed).sort()).toEqual(Object.keys(files).sort());
    expect(stubbed['actors/label.actor']).toBe(files['actors/label.actor']);
    expect(JSON.parse(stubbed['scenes/interface.scene'])).toEqual({
      type: 'scene',
      actors: [],
    });
  });

  it('gives two projects that differ only in a scene the same files', () => {
    const before = manifestFiles({
      'scenes/a.scene': '{"type":"scene","actors":[]}',
    });
    const after = manifestFiles({
      'scenes/a.scene': '{"type":"scene","actors":[{"type":"actors/coin"}]}',
    });
    expect(after).toEqual(before);
  });

  it('keeps a scene’s own workspace, whose events a world imports by name', () => {
    // A stub without them would fail the bundle on a missing export
    // (specs/SCENE_FIRST.md); a placement's workspace is not kept, since
    // nothing in the manifest reads one.
    const blocks = {blocks: {blocks: [{type: 'world_rule_event'}]}};
    const stubbed = manifestFiles({
      'scenes/menu.scene': JSON.stringify({
        type: 'scene',
        actors: [{type: 'actors/button', id: 'Quit', blocks}],
        blocks,
      }),
    });
    expect(JSON.parse(stubbed['scenes/menu.scene'])).toEqual({
      type: 'scene',
      actors: [],
      blocks,
    });
  });
});
