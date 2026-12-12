// Generates a tiny "thumbnail manifest" module the compile surface bundles and
// the preview surface renders: it imports a world (for its rules + registered
// animations, so an actor's frame resolves correctly) and every actor template
// to preview, and default-exports them for the sandbox's thumbnail renderer.
// Kept separate from the game's entry world so rendering the picker never
// disturbs the running game.

const quote = (value: string): string => JSON.stringify(value);

export function thumbnailManifest(
  actorPaths: string[],
  worldPath: string,
): string {
  // The world's own actors come with the world. They are not modules and have
  // no path — that is what makes them the world's — so an importer cannot name
  // one; the module hands them over instead, keyed by the type a placed one
  // carries (`assembleWorldModule`, SCENES.md §5). Without this the scene editor
  // would draw an actor it can say nothing about.
  const imports = [
    `import {poseAnimation} from 'world-lab';`,
    `import W from ${quote(worldPath)};`,
  ];
  const entries: string[] = [];
  actorPaths.forEach((path, index) => {
    imports.push(`import M${index} from ${quote(path)};`);
    entries.push(`{type: ${quote(path)}, builder: M${index}}`);
  });
  return (
    `${imports.join('\n')}\n` +
    // The engine's own, handed over: the sandbox holds the engine's types
    // and not the engine.
    `export default {world: W, actors: [${entries.join(', ')}], ` +
    `pose: poseAnimation};\n`
  );
}

/** A scene with nothing in it, as a module the manifest's world can import. */
const EMPTY_SCENE = JSON.stringify({type: 'scene', actors: []});

/**
 * A scene with its placements taken out and its own workspace kept.
 *
 * The placements are what an edit changes and what nothing in the manifest
 * reads; the scene's own workspace declares the events a world's hat imports
 * by name (`parseSceneOwnMeta`), and a stub without them would fail the bundle
 * on a missing export. So the stub keeps that one part, and a scene edit still
 * leaves the bundle where it was unless it touched the scene's events.
 */
const stubScene = (contents: string): string => {
  try {
    const parsed = JSON.parse(contents) as {blocks?: unknown};
    return parsed.blocks
      ? JSON.stringify({type: 'scene', actors: [], blocks: parsed.blocks})
      : EMPTY_SCENE;
  } catch {
    return EMPTY_SCENE;
  }
};

/**
 * A screen with its placements taken out, for the same reason: the rest of
 * it is the game's name, values and events, which the manifest's world
 * declares (specs/SCREEN_SCENE_PLAN.md, step 4).
 */
const stubScreen = (contents: string): string => {
  try {
    const parsed = JSON.parse(contents) as {actors?: unknown};
    return parsed.actors ? JSON.stringify({...parsed, actors: []}) : contents;
  } catch {
    return contents;
  }
};

/**
 * The project's files as the manifest compile should see them: every `.scene`
 * replaced by an empty one.
 *
 * The compile is content-addressed, so a bundle built from the same files is
 * a cache hit and costs no esbuild at all. The manifest imports the world and
 * the actors, and the world imports its scenes — so an edit to a scene changed
 * the bundle, and every keystroke in the scene editor's inspector paid for a
 * whole compile to draw one placement. Nothing the sandbox draws from the
 * manifest reads a scene: the kinds come from the actor modules and the
 * placements from the request. So the scenes are stubbed, the import still
 * resolves, and a scene edit leaves the bundle where it was.
 */
export function manifestFiles(
  files: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, contents] of Object.entries(files)) {
    out[path] = path.endsWith('.scene')
      ? stubScene(contents)
      : path.endsWith('.screen')
        ? stubScreen(contents)
        : contents;
  }
  return out;
}
