// The lab-side runtime: it wires the Codebridge project to the sandbox. On every
// edit it flattens the sources, compiles them (compile surface), and loads the
// result (preview surface); it collects the preview's relayed console so the
// Console/Debugger box can show it. Mirrors python-lab's PythonRuntimeProvider,
// but drives the two-surface compile→preview flow (PLAN §5).
//
// Recompile-and-reload is milestone 3's Level-0 hot reload; the Level-1 in-place
// property patch is milestone 4.

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {sizesOfImages, useProjectImages} from '../appearance/useProjectImages';
import {
  BlocklyGenerator,
  type BlocklyGeneratorHandle,
} from '../blockly/BlocklyGenerator';
import {fileKindOf} from '../blockly/fileKind';
import {
  generationEnvironment,
  refreshProjectDropdowns,
} from '../blockly/projectDropdowns';
import {projectOwnMetas, projectRuleMetas} from '../blockly/projectModules';
import type {RunCount} from '../engine/core/World';
import {useWorldSources} from '../files/useWorldSources';
import {entryFileOf} from '../mainWorld';

import type {CheckResult, CheckRun} from './checks';
import {collapseConsole, type ConsoleLine} from './consoleCollapse';
import {createGeneratedFileCache} from './generatedFiles';
import {projectImageSizes} from './imageSize';
import type {PlacementRequest, ReloadReport} from './messages';
import {projectAssets} from './projectAssets';
import {
  projectFiles,
  projectImagePaths,
  projectSoundPaths,
} from './projectFiles';
import {compiledFiles, scenesSignature, projectScenes} from './projectScenes';
import {projectSignature} from './projectSignature';
import {WorldCompileManager} from './sandbox/worldCompileManager';
import {
  WorldPreviewManager,
  type ActorInfo,
} from './sandbox/worldPreviewManager';
import {manifestFiles, thumbnailManifest} from './thumbnailManifest';
import {getAssetBaseUrl, getSandboxUrl} from './worldConfig';

/**
 * A Blockly-authored file (.rule/.actor/.scene/.screen) needs generation.
 *
 * Asked through `fileKindOf` so this list cannot drift from the one the
 * generator routes on: a file sent for generation whose kind that cannot name
 * would be compiled by the fallback, as whatever its blocks looked like.
 */
const isBlocklyPath = (path: string): boolean => fileKindOf(path) !== undefined;

/** A project's pictures by file name, or none where they could not be had. */
type Assets = Record<string, string> | undefined;

export type {ConsoleLine} from './consoleCollapse';

export type RuntimeStatus = 'idle' | 'compiling' | 'running' | 'error';

interface WorldRuntimeValue {
  /** Whether a sandbox origin is configured; false shows the "no sandbox" note. */
  isConfigured: boolean;
  /** The preview iframe to mount in the pane (null until created / if unconfigured). */
  previewIframe: HTMLIFrameElement | null;
  consoleLog: ConsoleLine[];
  clearConsole: () => void;
  status: RuntimeStatus;
  /** True once a first compile has succeeded (compiler warm, surfaces ready). */
  hasCompiled: boolean;
  /** Re-run the current program from the start. */
  restart: () => void;
  /** Hand the preview sandbox the lab's resolved letterbox / border colors. */
  setPreviewColors: (background: string, border: string) => void;
  /**
   * Put the keyboard on the game.
   *
   * The sandbox has to do it: what must end up focused is the `#game` div
   * inside the frame, and focusing the frame from outside leaves `body` active
   * where no keyboard listener is (`sandbox/worldPreviewManager`).
   */
  focusPreview: () => void;
  /** Hold or let go of a key from the gamepad under the preview. */
  padKey: (key: string, down: boolean) => void;
  /** Whether pressing the action key would do something in the game now. */
  offering: boolean;
  /** The game picture's width over its height. */
  viewAspect: number;
  /** The name of the scene the game is showing, for a screen reader. */
  sceneName: string;
  /** What has run in the game since it last began (specs/QUESTS_PLAN.md). */
  runs: readonly RunCount[];
  /**
   * Introspect the actor templates (scene editor): picker thumbnails and inspector
   * property schemas, both keyed by actor type (module path).
   */
  getActorInfo: (
    actorPaths: string[],
    worldPath: string,
    placements?: readonly PlacementRequest[],
    /**
     * A name for the project as this caller needs it compiled. While it is
     * the name the last such call gave, that call's module is used again
     * and nothing is compiled: for a caller whose own edits its request
     * carries (the Actor Editor's preview, and its timelines).
     */
    compiledAs?: string,
  ) => Promise<ActorInfo>;
  /**
   * Run a check against the project as it stands (./checks).
   *
   * Compiles the project fresh and plays the script in a world of its own, so
   * the game the learner is looking at is untouched. Returns what the probes
   * saw; whether that passes is the caller's to decide, which is the split the
   * check protocol exists to keep.
   */
  runCheck: (run: CheckRun) => Promise<CheckResult>;
  /**
   * The project as JAVASCRIPT — every Blockly file replaced by what it
   * generates, every other file as it is.
   *
   * The same transform the compiler runs, exposed because a `.actor` on disk is
   * a serialized Blockly workspace: block ids, coordinates and field values,
   * which describe where the blocks SIT rather than what they say. Anything
   * that needs to read a world project as a program — the AI Tutor, for one —
   * wants this instead.
   *
   * Cheap to call: the cache underneath it is the same one the compiler uses,
   * so a file that has not changed is not regenerated.
   */
  generatedProject: (files: Record<string, string>) => Record<string, string>;
  /**
   * Generate ONE workspace, throwing if it could not be loaded.
   *
   * The validator behind the AI Tutor's proposals (`aiTutor/proposals`): the
   * generator parses the JSON, loads the workspace and emits the module, so it
   * throws for malformed JSON, an unknown block type, or a root the file's
   * kind forbids. A workspace that passes here is one the editor can open.
   *
   * Separate from `generatedProject` rather than a one-file call to it: that
   * one REBUILDS the cache from the files it is given, so asking it about a
   * single file would evict every other entry and make the next compile
   * regenerate the whole project.
   */
  generateFile: (contents: string, path: string) => string;
}

const WorldRuntimeContext = createContext<WorldRuntimeValue | null>(null);

const DEBOUNCE_MS = 300;

export function WorldRuntimeProvider({children}: {children: ReactNode}) {
  const sandboxUrl = useMemo(() => getSandboxUrl(), []);
  const {currentSources} = useWorldSources();

  // The project's own `.rule` rules, so the headless generator can register their
  // blocks (an actor using a project rule's set/get block then compiles).
  const projectRules = useMemo(
    () => projectRuleMetas(projectFiles(currentSources.source)),
    [currentSources],
  );
  // Every actor's own properties, not just one file's: the generator compiles
  // the whole project with a single palette, and a block it fails to define is
  // a project that will not compile at all.
  const ownProperties = useMemo(
    () => projectOwnMetas(projectFiles(currentSources.source)),
    [currentSources],
  );

  const [consoleLog, setConsoleLog] = useState<ConsoleLine[]>([]);
  const [status, setStatus] = useState<RuntimeStatus>('idle');
  const [offering, setOffering] = useState(false);
  const [viewAspect, setViewAspect] = useState(1);
  const [sceneName, setSceneName] = useState('');
  const [runs, setRuns] = useState<readonly RunCount[]>([]);
  // True once the project has compiled at least once — esbuild is warm and the
  // sandbox surfaces are up, so thumbnails can be rendered without racing the
  // game's first compile. Flips before the game's Phaser boot, so the scene editor
  // can render its picker in parallel with the game coming up.
  const [hasCompiled, setHasCompiled] = useState(false);
  const [previewIframe, setPreviewIframe] = useState<HTMLIFrameElement | null>(
    null,
  );

  const managers = useRef<{
    compile: WorldCompileManager;
    preview: WorldPreviewManager;
  } | null>(null);
  // Generation counter so a slow compile can't clobber a newer one.
  const generation = useRef(0);
  /** How many times Restart has been pressed; distinguishes module instances. */
  const restarts = useRef(0);
  /** The bundle the game runs, and the scenes it was lent (`projectScenes`). */
  const loaded = useRef<{moduleUrl: string; scenes: string} | null>(null);
  /** Whether a compile is under way; it lends the scenes current when it loads. */
  const compiling = useRef(false);

  // The Blockly → world-lab generator (a hidden workspace); ready once injected.
  const blocklyGenerator = useRef<BlocklyGeneratorHandle>(null);
  const [generatorReady, setGeneratorReady] = useState(false);

  // Lines said since the last flush. A game can say sixty a second, and a state
  // update per line is a render of everything under this provider per line —
  // which is what shuts a Blockly flyout the moment the console gets busy: the
  // toolbox closes because the tree beneath it re-rendered, over and over, and
  // a learner cannot hold a drawer open long enough to drag a block out of it.
  //
  // So lines are buffered and flushed once an animation frame. Sixty renders a
  // second becomes one, and the flood stops fighting the editor for the main
  // thread.
  const consoleBuffer = useRef<ConsoleLine[]>([]);
  const consoleFlush = useRef<number | null>(null);

  const pushConsole = (line: ConsoleLine) => {
    consoleBuffer.current.push(line);
    if (consoleFlush.current !== null) {
      return;
    }
    consoleFlush.current = window.requestAnimationFrame(() => {
      consoleFlush.current = null;
      const said = consoleBuffer.current;
      consoleBuffer.current = [];
      if (!said.length) {
        return;
      }
      setConsoleLog(prev => collapseConsole([...prev, ...said]));
    });
  };

  // Stop the pending flush when this provider goes, so a frame callback cannot
  // set state on a component that is gone.
  useEffect(
    () => () => {
      if (consoleFlush.current !== null) {
        window.cancelAnimationFrame(consoleFlush.current);
      }
    },
    [],
  );

  // Generated modules, kept between compiles: an edit to one file leaves the
  // others byte-identical, and regenerating them is the expensive half of a
  // compile (generatedFiles).
  const generated = useRef(createGeneratedFileCache());

  /** Replace each Blockly file's JSON with its generated JavaScript. */
  const generateBlocklyFiles = (
    files: Record<string, string>,
  ): Record<string, string> => {
    const generator = blocklyGenerator.current;
    if (!generator) {
      return {...files};
    }
    // Every Blockly file — including a `.rule`, whose declarative scaffolding is
    // emitted from its metadata and whose action/query bodies are real generated
    // code — is turned into a world-lab module by the headless generator (which
    // needs the file's path for a `.rule`'s own imports).
    return generated.current.generateAll(
      files,
      isBlocklyPath,
      (contents, path) => generator.generate(contents, path),
      // What the generator will read besides each file. The game's module emits
      // its rules and its image sizes from the installed registries, so a
      // module cached before one of them arrived is out of date in a way its
      // own bytes cannot show (blockly/projectDropdowns, runtime/generatedFiles).
      generationEnvironment(),
    );
  };

  // Create the sandbox managers once, when configured.
  useEffect(() => {
    if (!sandboxUrl) {
      return;
    }
    const assetBase = getAssetBaseUrl();
    const compile = new WorldCompileManager({sandboxUrl, assetBase});
    const preview = new WorldPreviewManager({
      sandboxUrl,
      assetBase,
      onConsole: (level, args) =>
        pushConsole({level, text: args.map(String).join(' ')}),
      onEngineError: message => pushConsole({level: 'error', text: message}),
      onOffering: setOffering,
      onViewShape: setViewAspect,
      onScene: setSceneName,
      onRuns: setRuns,
    });
    managers.current = {compile, preview};
    setPreviewIframe(preview.iframe);
    return () => {
      compile.destroy();
      preview.destroy();
      managers.current = null;
      setPreviewIframe(null);
    };
  }, [sandboxUrl]);

  // Recompile + reload whenever the sources change (debounced).
  // What the compiler can see, as one comparable string: everything except
  // which file the learner has open (projectSignature). Selecting a file used
  // to land here as an edit — a full regenerate, compile and preview reload for
  // byte-identical output.
  const signature = useMemo(
    () => projectSignature(currentSources.source),
    [currentSources],
  );
  // The generator resolves a `set sprite` cell to a rectangle, which needs the
  // image's size (blockly/spriteCells). An uploaded image only reveals its size
  // once it has decoded, so that arrival is a change the compiler can see —
  // hence part of what the recompile watches.
  const decoded = useProjectImages(currentSources.source);
  const imageSizes = useMemo(
    () => ({
      ...projectImageSizes(currentSources.source),
      ...sizesOfImages(decoded),
    }),
    [currentSources, decoded],
  );
  const sizeSignature = useMemo(
    () =>
      Object.entries(imageSizes)
        .map(([name, size]) => `${name} ${size.width}x${size.height}`)
        .sort()
        .join('\n'),
    [imageSizes],
  );
  // Read inside the effect, which no longer re-runs on every source change.
  const sourcesRef = useRef(currentSources);
  sourcesRef.current = currentSources;
  const sizesRef = useRef(imageSizes);
  sizesRef.current = imageSizes;

  useEffect(() => {
    if (!managers.current) {
      return;
    }
    const source = sourcesRef.current.source;
    const files = projectFiles(source);
    // The project has not loaded yet (initial render / level still loading);
    // compiling an empty project would spuriously fail to find the entry.
    if (Object.keys(files).length === 0) {
      return;
    }
    // Refresh the project-derived dropdowns (animations, actor/world modules)
    // before the generator runs.
    refreshProjectDropdowns(
      files,
      projectImagePaths(source),
      sizesRef.current,
      projectSoundPaths(source),
    );
    // Wait for the Blockly generator before compiling a project that has any
    // Blockly-authored files; this effect re-runs when it becomes ready.
    if (Object.keys(files).some(isBlocklyPath) && !generatorReady) {
      return;
    }
    // The first compile is the boot path — run it immediately; the debounce only
    // needs to coalesce a burst of subsequent edits. `generation` is still 0
    // until the first `compileAndLoad` starts, so this is exactly "have we booted
    // yet?" without a second flag.
    const delay = generation.current === 0 ? 0 : DEBOUNCE_MS;
    const handle = window.setTimeout(() => {
      void compileAndLoad(files);
    }, delay);
    return () => window.clearTimeout(handle);
    // compileAndLoad closes over refs and stable state setters only.
  }, [signature, sizeSignature, generatorReady]);

  // A scene's edit reaches the game as data, not through a compile.
  const sceneSignature = useMemo(
    () => scenesSignature(projectFiles(currentSources.source)),
    [currentSources],
  );
  useEffect(() => {
    const handle = window.setTimeout(() => void reloadScenes(), DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
    // reloadScenes closes over refs and stable state setters only.
  }, [sceneSignature]);

  /**
   * A module URL nothing has imported yet.
   *
   * The compiler keys its URL on the content of the project, so an unchanged
   * project compiles to the URL that is already in the sandbox's module
   * registry — and a second `import()` of that URL hands back the module that
   * is already evaluated. Its `WorldBuilder` memoizes (`getWorld`), so what
   * comes back is the world that has been ticking, actors wherever the last
   * frame left them.
   *
   * That is right for a rebuild and wrong for a restart, which has to run the
   * program from the beginning. A query the module registry has not seen makes
   * a fresh instance; the build service worker matches on `pathname`, so it
   * serves the same bundle either way.
   */
  const freshModuleUrl = (moduleUrl: string): string =>
    `${moduleUrl}${moduleUrl.includes('?') ? '&' : '?'}restart=${++restarts.current}`;

  async function compileAndLoad(
    files: Record<string, string>,
    {fresh = false}: {fresh?: boolean} = {},
  ) {
    const pair = managers.current;
    if (!pair) {
      return;
    }
    // Generate JavaScript for any Blockly (.rule/.actor) files before compiling.
    let compileFiles: Record<string, string>;
    performance.mark('world:generate-start');
    try {
      compileFiles = generateBlocklyFiles(compiledFiles(files));
    } catch (error) {
      pushConsole({
        level: 'error',
        text: `Blockly generation failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
      setStatus('error');
      return;
    }
    // A clearer message than the compiler's raw "no such project file" when the
    // project simply has no entry (e.g. a stale saved project after the entry
    // moved). Reset the demo's saved state with `?cdoMockReset=1`.
    const entry = entryFileOf();
    if (!compileFiles[entry]) {
      pushConsole({
        level: 'error',
        text: `No entry file "${entry}" in the project.`,
      });
      setStatus('error');
      return;
    }
    const mine = ++generation.current;
    setStatus('compiling');
    // Perf marks bracket the expensive boot stages so boot time is
    // measurable without DevTools (whose wasm de-optimization inflates the
    // esbuild compile ~20x, swamping every other cost). `generate` is the
    // Blockly step before it, `compile` spans the esbuild-wasm bundle, and
    // `running` fires once the game is live. The demo reads these; they are
    // cheap and safe to keep in production for RUM.
    performance.mark('world:compile-start');
    compiling.current = true;
    try {
      // Compile the code and gather the uploaded image assets in parallel; the
      // preview needs both to draw the game.
      const [moduleUrl, assets] = await Promise.all([
        pair.compile.compile(compileFiles, entry),
        // From the ref, not the render's closure: this runs after a debounce,
        // and the effect that scheduled it no longer re-runs on every change.
        projectAssets(sourcesRef.current.source),
      ]);
      if (mine !== generation.current) {
        return; // a newer edit superseded this compile
      }
      performance.mark('world:compile-done');
      // The compiler is now warm and the surfaces are up; let the scene editor
      // start rendering thumbnails in parallel with the Phaser boot below.
      setHasCompiled(true);
      const sceneFiles = projectFiles(sourcesRef.current.source);
      const detail = (await pair.preview.load(
        fresh ? freshModuleUrl(moduleUrl) : moduleUrl,
        assets,
        projectScenes(sceneFiles),
      )) as ReloadReport | undefined;
      if (mine !== generation.current) {
        return;
      }
      loaded.current = {moduleUrl, scenes: scenesSignature(sceneFiles)};
      reportReload(detail);
      performance.mark('world:running');
    } catch (error) {
      if (mine !== generation.current) {
        return;
      }
      pushConsole({
        level: 'error',
        text: error instanceof Error ? error.message : String(error),
      });
      setStatus('error');
    } finally {
      if (mine === generation.current) {
        compiling.current = false;
      }
    }
  }

  /** Tell the learner how a change was applied (hot reload feedback). */
  function reportReload(detail: ReloadReport | undefined) {
    if (detail?.mode === 'reconciled') {
      pushConsole({level: 'info', text: '↻ Applied changes live'});
    } else if (detail?.mode === 'restarted') {
      pushConsole({level: 'info', text: '↻ Restarted the game'});
    }
    setStatus('running');
  }

  /**
   * Lend the running bundle the scenes as they are now, without a compile: a
   * fresh instance of the same module, reconciled against the game.
   */
  async function reloadScenes() {
    const pair = managers.current;
    const last = loaded.current;
    if (!pair || !last || compiling.current) {
      return;
    }
    const source = sourcesRef.current.source;
    const files = projectFiles(source);
    const scenes = scenesSignature(files);
    if (scenes === last.scenes) {
      return;
    }
    const mine = ++generation.current;
    try {
      const assets = await projectAssets(source);
      const detail = (await pair.preview.load(
        freshModuleUrl(last.moduleUrl),
        assets,
        projectScenes(files),
      )) as ReloadReport | undefined;
      if (mine !== generation.current) {
        return;
      }
      loaded.current = {moduleUrl: last.moduleUrl, scenes};
      reportReload(detail);
    } catch (error) {
      if (mine === generation.current) {
        pushConsole({
          level: 'error',
          text: error instanceof Error ? error.message : String(error),
        });
        setStatus('error');
      }
    }
  }

  /** Re-run the current program from the start (the preview's restart button). */
  const restart = () => {
    const pair = managers.current;
    if (!pair) {
      return;
    }
    const files = projectFiles(currentSources.source);
    if (Object.keys(files).length === 0) {
      return;
    }
    // STOP tears the game down and resets the preview's reconcile baseline, so
    // the re-run is a first load rather than a live patch — and `fresh` makes it
    // a first load of a NEW module, which is what puts the actors back where the
    // program puts them. Without it the same evaluated module hands back the
    // same world, and Restart is a flash with everything where it was.
    pair.preview.stop();
    void compileAndLoad(files, {fresh: true});
  };

  /**
   * Introspect each actor template for the scene editor: compiles a throwaway
   * "thumbnail manifest" entry importing the given world (for its animations) and
   * actors, then has the preview surface draw a thumbnail and read each actor's
   * editable property schema — independent of the running game.
   */
  const keptManifest = useRef<{as: string; url: string}>();
  // The project's pictures, fetched again only when the set of them changes.
  const keptAssets = useRef<{of: string; assets: Promise<Assets>}>();
  const assetsNow = (): Promise<Assets> => {
    const source = currentSources.source;
    const of = Object.values(source.files)
      .filter(file => file.url)
      .map(file => `${file.name}:${file.url}`)
      .sort()
      .join('|');
    if (keptAssets.current?.of !== of) {
      // A picture that cannot be fetched leaves the last load's in use.
      keptAssets.current = {
        of,
        assets: projectAssets(source).catch(() => undefined),
      };
    }
    return keptAssets.current.assets;
  };
  const getActorInfo = async (
    actorPaths: string[],
    worldPath: string,
    placements: readonly PlacementRequest[] = [],
    compiledAs?: string,
  ): Promise<ActorInfo> => {
    const pair = managers.current;
    if (pair && compiledAs && keptManifest.current?.as === compiledAs) {
      return pair.preview.thumbnails(
        keptManifest.current.url,
        placements,
        await assetsNow(),
      );
    }
    // No guard on `actorPaths` being empty, which this used to have: a project
    // with no actor files has nothing to introspect and the manifest says so.
    // What is left to skip on is a world to introspect, which is the one thing
    // the manifest cannot do without.
    if (!pair || !worldPath) {
      return {
        thumbnails: {},
        schemas: {},
        sizes: {},
        scales: {},
        placements: {},
        placementSizes: {},
        looks: {},
      };
    }
    // Thumbnails are decoration, and generation can now refuse a file outright
    // (a `define scene` in an `.actor`). The compile path reports that properly;
    // throwing here would only add an unhandled rejection, since both callers
    // are a bare `void getActorInfo(…).then(…)`.
    let files: Record<string, string>;
    try {
      // Refresh first, for the reason the compile effect does: this path
      // generates the WHOLE project into the same cache, and it runs from a
      // child's effect — which React flushes before this provider's — so
      // without it every file the learner just changed was generated against
      // the registries as they stood one edit ago, and cached that way.
      const source = currentSources.source;
      refreshProjectDropdowns(
        projectFiles(source),
        projectImagePaths(source),
        sizesRef.current,
        projectSoundPaths(source),
      );
      // The scenes stubbed BEFORE generation, since a `.scene` is generated now
      // (specs/SCENE_FIRST.md): the stub is source the generator turns into a
      // module with the scene's events and no placements, and a placement edit
      // is a cache hit in the generator and in the compile alike.
      files = generateBlocklyFiles(manifestFiles(projectFiles(source)));
    } catch {
      return {
        thumbnails: {},
        schemas: {},
        sizes: {},
        scales: {},
        placements: {},
        placementSizes: {},
        looks: {},
      };
    }
    const entry = '__thumbnails__.js';
    // With the scenes stubbed above, so a scene edit is a cache hit rather than
    // a compile (`manifestFiles`).
    const moduleUrl = await pair.compile.compile(
      {
        ...files,
        [entry]: thumbnailManifest(actorPaths, worldPath),
      },
      entry,
    );
    if (compiledAs) {
      keptManifest.current = {as: compiledAs, url: moduleUrl};
    }
    return pair.preview.thumbnails(moduleUrl, placements, await assetsNow());
  };

  /**
   * Compile the project and play a check's script against it.
   *
   * Its own compile rather than the running game's module, and deliberately:
   * the check has to measure the project as it is NOW, and the running module
   * may be several edits behind if the learner has not run it since.
   */
  const runCheck = async (run: CheckRun): Promise<CheckResult> => {
    const pair = managers.current;
    if (!pair) {
      return {samples: {}, console: [], error: 'no sandbox'};
    }
    let files: Record<string, string>;
    try {
      const source = sourcesRef.current.source;
      refreshProjectDropdowns(
        projectFiles(source),
        projectImagePaths(source),
        sizesRef.current,
        projectSoundPaths(source),
      );
      files = generateBlocklyFiles(compiledFiles(projectFiles(source)));
    } catch (thrown) {
      // A project that does not generate has failed its check, and saying so
      // is more use than a thrown promise nobody is catching.
      return {
        samples: {},
        console: [],
        error: thrown instanceof Error ? thrown.message : String(thrown),
      };
    }
    const [moduleUrl, assets] = await Promise.all([
      pair.compile.compile(files, entryFileOf()),
      projectAssets(sourcesRef.current.source),
    ]);
    return pair.preview.check(
      moduleUrl,
      run,
      assets,
      projectScenes(projectFiles(sourcesRef.current.source)),
    );
  };

  const value: WorldRuntimeValue = {
    isConfigured: Boolean(sandboxUrl),
    previewIframe,
    consoleLog,
    clearConsole: () => setConsoleLog([]),
    status,
    hasCompiled,
    restart,
    setPreviewColors: (background, border) =>
      void managers.current?.preview.setColors(background, border),
    focusPreview: () => managers.current?.preview.focusGame(),
    padKey: (key: string, down: boolean) =>
      managers.current?.preview.padKey(key, down),
    offering,
    viewAspect,
    sceneName,
    runs,
    runCheck,
    getActorInfo,
    generatedProject: generateBlocklyFiles,
    generateFile: (contents: string, path: string) => {
      const generator = blocklyGenerator.current;
      if (!generator) {
        throw new Error('Blockly generator is not ready');
      }
      return generator.generate(contents, path);
    },
  };

  return (
    <WorldRuntimeContext.Provider value={value}>
      {/* The offscreen Blockly generator; only when a sandbox (and thus the
          compile pipeline) is active, so tests/unconfigured hosts don't inject
          Blockly. */}
      {sandboxUrl && (
        <BlocklyGenerator
          ref={blocklyGenerator}
          onReady={() => setGeneratorReady(true)}
          projectRules={projectRules}
          ownProperties={ownProperties}
          blocklyFiles={projectFiles(currentSources.source)}
        />
      )}
      {children}
    </WorldRuntimeContext.Provider>
  );
}

/**
 * The runtime if there is one, and nothing if there is not.
 *
 * For components that render both inside the lab and outside it — the
 * progression modal, which has tests of its own that mount it alone, and which
 * offers to run a check only when there is something to run it in.
 */
export function useMaybeWorldRuntime(): WorldRuntimeValue | undefined {
  return useContext(WorldRuntimeContext) ?? undefined;
}

export function useWorldRuntime(): WorldRuntimeValue {
  const value = useContext(WorldRuntimeContext);
  if (!value) {
    throw new Error(
      'useWorldRuntime must be used within a WorldRuntimeProvider',
    );
  }
  return value;
}
