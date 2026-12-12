// Running a whole PROJECT in a test — not reading it.
//
// `compileStockRules` closed this gap for rules: a rule could declare
// everything correctly and crash on its first frame, and only running one
// found it. A project has the same gap one level up. `shippedBlocks` checks
// that every block the starter names exists, and `constants.test` checks that
// the files which have to agree do — both are structural, and neither would
// notice a starter whose player cannot reach its own platform.
//
// That is not hypothetical: the Jumping rule shipped with a default that rose
// 89 pixels at a platform 96 above the floor, and the arithmetic was caught by
// hand rather than by anything here.
//
// WHAT IT DOES. Populates the registries the generator reads, turns every
// Blockly file into a module, wraps every data file (`.scene`, `.effect`) as one,
// and evaluates them in dependency order — then hands back the world the Main
// Screen's module built.
//
// THE ORDER IS COMPUTED, not written down. Two lists of modules have already
// drifted apart twice in this package, each time presenting as "Cannot read
// properties of undefined"; the generated code says what it imports, so this
// reads that and sorts. A new file in the starter needs no edit here.

import {render} from '@testing-library/react';
import {createRef} from 'react';

import BlocklyGenerator, {
  type BlocklyGeneratorHandle,
} from '../../blockly/BlocklyGenerator';
import {fileKindOf} from '../../blockly/fileKind';
import {refreshProjectDropdowns} from '../../blockly/projectDropdowns';
import {projectOwnMetas, projectRuleMetas} from '../../blockly/projectModules';
import {registerProjectRules} from '../../blockly/ruleRegistry';
import {WorldBuilder, type World} from '../../engine';
import {entryFileOf} from '../../mainWorld';
import {
  evaluate,
  type RuleModule,
} from '../../rules/__tests__/support/compileStockRules';
import {pathFor, refFor} from '../../runtime/fileIds';
import {compiledFiles, projectScenes} from '../../runtime/projectScenes';

/** `actors/player.actor` → `actors/player`, which is how imports name it. */
const modulePath = (path: string) => path.replace(/\.[^./]+$/, '');

/** What a generated module imports, as module paths. */
const importsOf = (js: string): string[] =>
  [...js.matchAll(/^import (?:[^'"]*?) from ['"]([^'"]*)['"];$/gm)]
    .map(match => match[1])
    .filter(path => path !== 'world-lab');

/**
 * Order modules so every one comes after what it imports.
 *
 * A plain depth-first walk. A cycle would loop forever, and cannot happen: the
 * generator emits imports from a file's own references, and a project with a
 * circular reference does not compile in the sandbox either.
 */
function inDependencyOrder(
  code: Record<string, string>,
  files: Record<string, string>,
): string[] {
  const done = new Set<string>();
  const order: string[] = [];
  const visit = (path: string) => {
    if (done.has(path) || !(path in code)) {
      return;
    }
    done.add(path);
    importsOf(code[path]).forEach(spec => visit(pathFor(files, spec)));
    order.push(path);
  };
  Object.keys(code).forEach(visit);
  return order;
}

export interface CompiledProject {
  /** The world the Main Screen's module built, ticked but not yet run. */
  world: World;
  /** Every module by path, for reaching a rule's traits and properties. */
  modules: Record<string, RuleModule>;
  /** The generated code of every Blockly file, by module path. */
  code: Record<string, string>;
}

/**
 * Compile a project's files and build its world.
 *
 * `files` is `projectFiles(project.source)` — the flattened, folder-prefixed
 * scene the runtime generates from.
 */
export async function compileProject(
  files: Record<string, string>,
): Promise<CompiledProject> {
  // The registries the generator reads besides each file. Without them a
  // `start scene` block emits no `world.define` lines at all, and the world
  // builds with nothing in it — silently, since an empty scene is legal.
  refreshProjectDropdowns(files, [], {}, []);

  // `projectRuleMetas`, not a filter of my own: one scan answers "what rules
  // does this project hold" for the lab and for this, so a file kind one of
  // them has heard of and the other has not cannot happen. It did once — a
  // hand-written filter here missed a whole kind, and the failure was "Invalid
  // block definition for type world_set_Spin_SpinSpeedProperty", a project
  // refusing to compile over a file the scan had never been told about.
  const metas = projectRuleMetas(files);
  registerProjectRules(metas);

  const ref = createRef<BlocklyGeneratorHandle>();
  render(
    <BlocklyGenerator
      ref={ref}
      projectRules={metas}
      // Every actor's and screen's OWN properties — `define property`, which
      // is a kind's rather than a rule's. The generator compiles the whole
      // project with one palette, so a block it fails to mint is a project
      // that will not compile at all: the tapper scenario's Main Screen keeps
      // a score of its own, and without this the whole of it dies on
      // `world_get_ScreensMain_ScoreProperty`.
      ownProperties={projectOwnMetas(files)}
      // …and a stand-in for any type nothing defines any more, which is what a
      // deleted rule leaves behind in a file that still mentions it.
      blocklyFiles={files}
    />,
  );
  await new Promise(resolve => setTimeout(resolve, 50));

  // Blockly files become code; everything else is data, and becomes a module
  // whose default export is the parsed file. That is what the sandbox's
  // bundler does with them, minus the bundler.
  //
  // `fileKindOf` is the same test the runtime splits on (WorldRuntimeContext's
  // `isBlocklyPath`), so a new Blockly file kind is handled here by being
  // handled there.
  const code: Record<string, string> = {};
  const modules: Record<string, RuleModule> = {};
  // A scene's placements are lent to the world, not compiled (`projectScenes`).
  for (const [path, contents] of Object.entries(compiledFiles(files))) {
    if (fileKindOf(path) !== undefined) {
      code[modulePath(path)] = ref.current!.generate(contents, path);
      // …and `.style`, for the same reason the four beside it are here: a
      // theme is JSON a world imports as data (specs/STYLES_PLAN.md). Left
      // out, `use theme` compiled to an import of nothing and every fixture
      // that named a theme died reading `default` of undefined.
    } else if (/\.(scene|sheet|effect|style)$/.test(path)) {
      modules[modulePath(path)] = {default: JSON.parse(contents)};
    }
  }

  // Every module's exports object exists before any module runs, so a
  // cycle — an actor file reading the world's own state, in a world that
  // places that actor — resolves through the live bindings `evaluate` gives
  // named imports rather than through an object that is not there yet.
  for (const path of Object.keys(code)) {
    modules[path] = {};
  }
  // A module imported by its file's id is the one at its path (`fileIds`).
  for (const path of Object.keys(modules)) {
    const ref = refFor(files, path);
    if (ref !== path) {
      modules[ref] = modules[path];
    }
  }
  WorldBuilder.lendScenes(projectScenes(files));
  try {
    for (const path of inDependencyOrder(code, files)) {
      evaluate(code[path], modules, modules[path]);
    }
  } finally {
    WorldBuilder.lendScenes(undefined);
  }

  const built = modules[modulePath(entryFileOf())];
  if (!built) {
    throw new Error('project has no Main Screen');
  }
  // `getWorld()`, not `instantiate()`. The generated module calls `loadScene` at
  // the top level, which builds the world and memoises it; `instantiate()`
  // would hand back a FRESH one with nothing placed in it — which is exactly
  // what the first cut of this did, and what the "builds a world with its scene
  // in it" test caught. It is also what the real driver calls
  // (sandbox/worldPreviewWorkerManager).
  return {
    world: (built.default as WorldBuilder).getWorld(),
    modules,
    code,
  };
}
