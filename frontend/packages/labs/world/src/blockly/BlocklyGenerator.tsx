import {Order, type JavascriptGenerator} from 'blockly/javascript';
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  type MutableRefObject,
} from 'react';

import {
  Blockly,
  BlocklyProvider,
  BlocklyWorkspace,
  useBlocklyContext,
} from '@code-dot-org/blockly';

import {actorDataOf, type ActorEffect} from '../actors/actorData';
import {ruleBodySheet} from '../rules/ruleBodies';
import {isRuleData} from '../rules/ruleData';
import {projectRef} from '../runtime/fileIds';
import {TILE_SIZE} from '../runtime/viewport';
import type {WorldLayerDoc} from '../sceneEditor/sceneModel';

import {actorSheet, type ActorPiece} from './actorSheet';
import {
  assembleActorModule,
  assembleMainScene,
  assembleSceneModule,
  assembleWorldModule,
  type GeneratedBlock,
} from './assembleActorModule';
import styles from './blocklyGenerator.module.css';
import {
  actsLikeCode,
  animationsCode,
  buildDomainPalette,
  importVar,
  str,
  worldModulePrologue,
  refCode,
  SCREEN_LOADS,
} from './domainBlocks';
import {fileKindOf, moduleShape} from './fileKind';
import {setCurrentPlacements} from './moduleOptions';
import {
  ownPropertyDeclarations,
  parseScreenOwnMeta,
  screenModuleDeclarations,
  worldOwnPropertyDeclarations,
  parseActorOwnMeta,
  type OwnMeta,
} from './ownProperties';
import {DRAWING_HEAD, MEMBER_HEAD, STEP_HEAD} from './pageHeads';
import {
  CAMERA_SETTINGS_ID,
  PLACEMENT_EFFECTS_ID,
  withCameraSettings,
  withPlacementEffectRows,
  type PlacementCamera,
  type EffectOwner,
} from './placementCameras';
import {
  designedName,
  parseRuleMeta,
  pascal,
  ruleMetaToModule,
  slug,
  type RuleBody,
  type RuleMeta,
} from './ruleMeta';
import {refFromValue, refResolves} from './ruleRegistry';
import {screenBackgroundOf} from './screenBackground';
import {
  DEFAULT_SCREEN_NAME,
  MAIN_SCREEN_PATH,
  parseScreenData,
  screenSetupRows,
  type ScreenData,
} from './screenData';
import {standInBlocks} from './standInBlocks';
import {isFreeFloating} from './tidyLayout';
import {traitSubjectOfValue} from './traitOptions';
import {markCode} from './workspaceRoots';

// Headless Blockly → world-lab code generation for `.rule`/`.actor` files
// (INTERFACE.md). Blockly's generator lives on a workspace, so an offscreen
// Blockly is mounted (with the domain blocks and their generators registered
// through the `blocks` prop) and reused for every file: load the file's JSON,
// then generate. The runtime provider owns this and calls `generate` in the
// source transform before compiling.
//
// THE FILE IS LOADED INTO A HEADLESS WORKSPACE, not the mounted one. Building
// the blocks is a fifth of the cost of building them WITH their SVG, and
// nothing here looks at a pixel: measured on the stock rules, loading
// `solid.rule` (409 blocks) took 178ms rendered against 29ms headless, and
// `gravity.rule` 93ms against 20ms. Generation runs on every edit to a file, so
// that is 150ms off each keystroke in the heaviest rule.
//
// The mounted workspace stays, and stays empty: it is what registers the blocks
// and hands back the generator, and an empty injected workspace costs nothing.

/** What a `.scene` file holds that the generator reads (specs/SCENE_FIRST.md). */
interface SceneSource {
  actors?: Array<{
    id?: string;
    type?: string;
    blocks?: object;
    /** A Viewport's camera, set up in the scene editor (`placementCameras`). */
    camera?: PlacementCamera;
    /** Effects on this one instance, set in the scene editor. */
    effects?: ActorEffect[];
  }>;
  blocks?: object;
  /** The page's own effects: the world's for a scene, the screen's for one. */
  effects?: ActorEffect[];
  /** A scene's effects on each of the World's layers (WORLD_LAYERS_PLAN.md). */
  layers?: Array<{id?: string; effects?: ActorEffect[]}>;
}

/** A workspace generated: its top blocks' code, keyed by the entry's id. */
type GeneratedWorkspaces = {
  placements: Array<{id: string; blocks: GeneratedBlock[]}>;
  sceneLevel: GeneratedBlock[];
  /** The imports and variables every workspace here needed, merged. */
  definitions: Record<string, string>;
};

/**
 * What the file is when its workspaces are taken out of it — and, for a
 * placement, its stored camera, which is generated as code beside its
 * workspace and is nothing the running scene reads as data.
 */
/**
 * Whether a top block generates anything. Not when it is disabled, and not
 * when it is an orphan, which a file edited by hand can hold without the
 * reason the orphan plugin would have saved on it. The effects stack the
 * compiler adds is loose rows on purpose (`withPlacementEffectRows`).
 */
const generates = (block: Blockly.Block): boolean =>
  block.isEnabled() &&
  (block.id === PLACEMENT_EFFECTS_ID || !isFreeFloating(block));

const withoutBlocks = <T extends {blocks?: object}>(
  held: T,
): Omit<T, 'blocks'> => {
  const copy: Partial<T> & {camera?: unknown} = {...held};
  delete copy.blocks;
  delete copy.camera;
  delete (copy as {effects?: unknown}).effects;
  return copy as Omit<T, 'blocks'>;
};

/**
 * Generate a scene's workspaces — the scene's own, then one per placement that
 * has one — into the same headless workspace in turn.
 *
 * `init` empties the generator's import definitions, so they are gathered
 * after each workspace and handed back for the caller to merge before the
 * one `finish`; Blockly's own `variables` entry is keyed per workspace so
 * one loop's variable does not erase another's. `__ruleModule` is the
 * owning module's path, so an `emit` of the scene's own event names the local
 * const rather than importing the module into itself; `__sceneModule` tells
 * `define event` to write that const (specs/SCENE_SCRIPTS_PLAN.md). The
 * dropdown of placements is set first, since Blockly rejects a stored value
 * its options do not hold.
 */
function generateWorkspaces(
  generator: JavascriptGenerator,
  workspace: Blockly.Workspace,
  source: SceneSource,
  modulePath: string,
  rootTypes: ReadonlySet<string>,
  /** Whose the file's own effects are: the world's, or the screen's. */
  pageEffects: EffectOwner = 'world',
): GeneratedWorkspaces {
  const ids = (source.actors ?? []).flatMap(entry =>
    entry.id ? [entry.id] : [],
  );
  setCurrentPlacements(ids);
  const definitions: Record<string, string> = {};
  const asString = (code: string | [string, number]): string =>
    Array.isArray(code) ? code[0] : code;
  const generateOne = (
    state: object | undefined,
    key: string,
    camera?: PlacementCamera,
  ) => {
    if (!state && !camera) {
      return [];
    }
    workspace.clear();
    if (state) {
      Blockly.serialization.workspaces.load(state, workspace);
    }
    generator.init(workspace);
    (generator as {__ruleModule?: string}).__ruleModule = modulePath;
    (generator as {__sceneModule?: string}).__sceneModule = modulePath;
    (generator as {__placement?: boolean}).__placement = key !== 'scene';
    const declared = camera
      ? [
          {
            type: 'camera',
            id: CAMERA_SETTINGS_ID,
            code: cameraCode(generator, workspace, camera),
          },
        ]
      : [];
    const generated = workspace
      .getTopBlocks(true)
      .filter(block => generates(block) && block.id !== CAMERA_SETTINGS_ID)
      .map(block => ({
        type: block.type,
        id: block.id,
        code: asString(generator.blockToCode(block, rootTypes.has(block.type))),
      }));
    const made = (
      generator as unknown as {definitions_: Record<string, string>}
    ).definitions_;
    for (const [name, code] of Object.entries(made)) {
      definitions[name === 'variables' ? `variables:${key}` : name] = code;
    }
    return [...declared, ...generated];
  };
  const sceneLevel = generateOne(
    withPlacementEffectRows(
      source.blocks,
      source.effects,
      pageEffects,
      // A screen has no layers.
      pageEffects === 'world' ? source.layers : undefined,
    ),
    'scene',
  );
  // A placement's code, with its stored camera set up ahead of it.
  const placements = (source.actors ?? []).flatMap(entry => {
    const state = withPlacementEffectRows(
      withCameraSettings(entry.blocks, entry.camera),
      entry.effects,
    );
    return entry.id && (state || entry.camera)
      ? [{id: entry.id, blocks: generateOne(state, entry.id, entry.camera)}]
      : [];
  });
  (generator as {__sceneModule?: string}).__sceneModule = undefined;
  (generator as {__placement?: boolean}).__placement = undefined;
  (generator as {__ruleModule?: string}).__ruleModule = undefined;
  return {placements, sceneLevel, definitions};
}

/**
 * A Viewport's stored camera as the engine takes it: set up in one call, then,
 * with it bound as `camera`, its starting values set (`placementCameras`).
 */
function cameraCode(
  generator: JavascriptGenerator,
  workspace: Blockly.Workspace,
  camera: PlacementCamera,
): string {
  const traits = camera.traits
    .map(refFromValue)
    .filter(refResolves)
    .map(ref => refCode(ref, generator));
  const setUp =
    'world.setViewportCamera(WorldLab.one(actor), {' +
    [
      ...(traits.length ? [`traits: [${traits.join(', ')}]`] : []),
      ...(camera.zoom !== undefined && camera.zoom !== 1
        ? [`zoom: ${camera.zoom}`]
        : []),
      ...(typeof camera.rotation === 'number' &&
      Number.isFinite(camera.rotation) &&
      camera.rotation !== 0
        ? [`rotation: ${camera.rotation}`]
        : []),
    ].join(', ') +
    '})';
  const settings = workspace.getBlockById(CAMERA_SETTINGS_ID);
  const code = settings ? generator.blockToCode(settings) : '';
  const setup = generator.prefixLines(
    Array.isArray(code) ? code[0] : code,
    generator.INDENT,
  );
  return setup.trim()
    ? `{\nconst camera = ${setUp};\n${setup}}\n`
    : `${setUp};\n`;
}

/** Put the imports several workspaces needed back before `finish` reads them. */
const mergeDefinitions = (
  generator: JavascriptGenerator,
  definitions: Record<string, string>,
): void => {
  Object.assign(
    (generator as unknown as {definitions_: Record<string, string>})
      .definitions_,
    definitions,
  );
};

/**
 * Generate a `.scene` file's module: one `finish` for the whole file, over the
 * workspaces it holds (specs/SCENE_FIRST.md, "What it compiles to").
 */
function generateScene(
  generator: JavascriptGenerator,
  workspace: Blockly.Workspace,
  contents: string,
  path: string,
  rootTypes: ReadonlySet<string>,
): string {
  const modulePath = path.replace(/\.(scene|screen)$/, '');
  const source = (contents.trim() ? JSON.parse(contents) : {}) as SceneSource;
  const {placements, sceneLevel, definitions} = generateWorkspaces(
    generator,
    workspace,
    source,
    modulePath,
    rootTypes,
    // A scene's own effects are the world's while it is loaded; a screen's,
    // the screen's.
    path.endsWith('.screen') ? 'screen' : 'world',
  );
  const data = withoutBlocks(source);
  const actors = (source.actors ?? []).map(withoutBlocks);
  generator.init(workspace);
  mergeDefinitions(generator, definitions);
  // The engine's own names — `WorldLab.CreatedEvent`, `new WorldLab.Vector` —
  // which an actor file has from its `define actor` and a scene has from no
  // block at all. Left out, the module compiled and threw as it loaded in
  // the browser; the test compiler hands every module `WorldLab` and could
  // not see it.
  const code = [...sceneLevel, ...placements.flatMap(each => each.blocks)];
  if (code.some(block => block.code.includes('WorldLab.'))) {
    mergeDefinitions(generator, {
      world_lab: `import * as WorldLab from 'world-lab';`,
    });
  }
  // A screen other than the Main Screen is one the game shows: its own values
  // and events are declared here, and each copy on the stack holds its own
  // (specs/SCREEN_STACK_PLAN.md).
  const own = path.endsWith('.screen')
    ? parseScreenOwnMeta(modulePath, contents)
    : undefined;
  return generator.finish(
    assembleSceneModule(
      {...data, actors},
      sceneLevel,
      placements,
      own ? screenModuleDeclarations(own) : undefined,
    ),
  );
}

/**
 * The load of the scene a game is — the Main Screen itself — with a `define`
 * for each kind it places, and the imports its placements' code needed.
 * Nothing for a scene that places nothing.
 */
function generateLoad(
  generator: JavascriptGenerator,
  workspace: Blockly.Workspace,
  source: SceneSource,
  modulePath: string,
  rootTypes: ReadonlySet<string>,
): {code: string; definitions: Record<string, string>} | undefined {
  if (!source.actors?.length) {
    return undefined;
  }
  const {placements, definitions} = generateWorkspaces(
    generator,
    workspace,
    source,
    modulePath,
    rootTypes,
  );
  // The kinds the scene places, each imported and defined so `loadScene` can
  // make them — what the `start scene` block does for a `.scene` from the
  // registry, done here from the scene itself.
  const kinds = [
    ...new Set(source.actors.flatMap(a => (a.type ? [a.type] : []))),
  ];
  for (const kind of kinds) {
    definitions[`mod:${kind}`] = `import ${importVar(kind)} from ${str(kind)};`;
  }
  const defines = kinds
    .map(kind => `world.define(${str(kind)}, ${importVar(kind)});\n`)
    .join('');
  const actors = source.actors.map(withoutBlocks);
  return {
    code: assembleMainScene(
      {...withoutBlocks(source), actors},
      placements,
      defines,
      projectRef(modulePath),
    ),
    definitions,
  };
}

/** The keys of a screen that are compiled into code, not loaded as its scene. */
const SCREEN_KEYS: ReadonlySet<string> = new Set([
  'name',
  'properties',
  'events',
  'rules',
  'backgroundColor',
  'background',
  'theme',
  'blocks',
  'worldLayers',
]);

/**
 * The Main Screen's module (specs/SCREEN_SCENE_PLAN.md, step 4): the game,
 * from the screen's data.
 *
 * The screen is the scene the game is, so its placements are loaded as a
 * world's main scene is; its game-wide values and events are declared from
 * its data (`screenOwnMeta`); its theme is a call, and its background color
 * and rule settings are `set` rows (`screenSetupRows`); and its own
 * workspace holds the hats (`assembleWorldModule`).
 */
/** The heads a page writes a body under, which compile through their owner. */
const HEADS: ReadonlySet<string> = new Set([
  MEMBER_HEAD,
  STEP_HEAD,
  DRAWING_HEAD,
]);

/**
 * An actor from its data: each row loaded under its `define actor` generated
 * where it stands, and the rest said here (`actorSheet`).
 */
function actorCode(
  generator: JavascriptGenerator,
  workspace: Blockly.Workspace,
  root: Blockly.Block,
  pieces: readonly ActorPiece[],
  modulePath: string,
): string {
  const asString = (code: string | [string, number]): string =>
    Array.isArray(code) ? code[0] : code;
  const name = String(root.getFieldValue('NAME') ?? '');
  // Registered rather than written, so it is deduped against every other
  // block that needs `WorldLab`.
  (generator as unknown as {definitions_: Record<string, string>}).definitions_[
    'world_lab'
  ] = `import * as WorldLab from 'world-lab';`;
  let code =
    `const actor = new WorldLab.ActorBuilder({id: ${JSON.stringify(
      slug(name),
    )}, name: ${JSON.stringify(name)}})` + ';\n';
  /** What hangs below a page's head, generated and indented as a body. */
  const bodyBelow = (head: string): string => {
    const first = workspace.getBlockById(head)?.getNextBlock();
    return first
      ? generator.prefixLines(
          asString(generator.blockToCode(first)),
          generator.INDENT,
        )
      : '';
  };
  // The rows left in the chain are the `row` pieces, in order.
  let row = root.getNextBlock();
  for (const piece of pieces) {
    if (piece.kind === 'row') {
      code += row ? asString(generator.blockToCode(row, true)) : '';
      row = row?.getNextBlock() ?? null;
    } else if (piece.kind === 'actsLike') {
      code += actsLikeCode(piece.actor, modulePath, generator);
    } else if (piece.kind === 'isData') {
      code += 'actor.isData();\n';
    } else if (piece.kind === 'animations') {
      code += animationsCode(piece.animations, generator);
    } else if (piece.kind === 'trait') {
      code += traitCode(generator, piece.trait);
    } else if (piece.kind === 'event') {
      const named = designedName(piece.parts);
      // NO PARAMETERS IN THE CALL: what an event carries is the emit's and
      // the hat's to say (`ActorBuilder.defineEvent`).
      code += named
        ? `export const ${pascal(named)}Event = actor.defineEvent(` +
          `${JSON.stringify(slug(named))}, {name: ${JSON.stringify(named)}});\n`
        : '';
    } else if (piece.kind === 'drawing') {
      const head = workspace.getBlockById(piece.head);
      if (!head) {
        continue;
      }
      // `world` is bound for a size as for the drawing: a box that fits its
      // words asks the world how wide words are (`World.textWidth`).
      const measure = (name: string): string =>
        `(actor, world) => ${generator.valueToCode(head, name, Order.NONE) || '1'}`;
      code +=
        `actor.defineDrawing(${measure('WIDTH')}, ${measure('HEIGHT')}, ` +
        `(actor, pen, world) => {\n${bodyBelow(piece.head)}});\n`;
    } else {
      const named = designedName(piece.parts);
      const first = piece.head
        ? workspace.getBlockById(piece.head)?.getNextBlock()
        : undefined;
      if (!named || !piece.head) {
        continue;
      }
      const params = piece.parts
        .filter(part => part.kind === 'param')
        .map(part => generator.getVariableName(part.var ?? ''));
      const body = first
        ? generator.prefixLines(
            asString(generator.blockToCode(first)),
            generator.INDENT,
          )
        : '';
      // The closure's `actor` shadows the module's builder, as a step's does:
      // `this actor` compiles to `actor` wherever it is written.
      code +=
        `export const ${pascal(named)}Action = actor.defineAction(` +
        `${JSON.stringify(slug(named))}, (${['actor', ...params].join(', ')}) => {\n` +
        `  const world = actor.world;\n${body}}, {name: ${JSON.stringify(named)}});\n`;
    }
  }
  return code;
}

/** `actor.useTraits`, or nothing for a trait no rule in play declares. */
function traitCode(generator: JavascriptGenerator, trait: string): string {
  if (!trait) {
    return '';
  }
  const ref = refFromValue(trait);
  // A trait whose rule is gone writes nothing, rather than an import of a
  // module that is not there (`missingRule`).
  if (!refResolves(ref)) {
    return '';
  }
  // A camera trait is a camera's, and a Viewport's camera is set up on its
  // placement (specs/ONE_WORLD_PLAN.md): a kind elects none.
  return traitSubjectOfValue(trait) === 'camera'
    ? ''
    : `actor.useTraits([${refCode(ref, generator)}]);\n`;
}

/**
 * A `.rule`: its declarations from its data, and each body generated alone
 * under its page's head (`rules/ruleBodies`). A rule the data cannot say is
 * not compiled, as the Rule Editor cannot open one.
 */
function generateRule(
  generator: JavascriptGenerator,
  workspace: Blockly.Workspace,
  contents: string,
  path: string,
): string {
  const modulePath = path.replace(/\.rule$/, '');
  let data: unknown;
  try {
    data = contents.trim() ? JSON.parse(contents) : undefined;
  } catch {
    data = undefined;
  }
  // A rule is its data; a file in `define rule` rows cannot be read.
  if (data !== undefined && !isRuleData(data)) {
    throw new Error(`${path} is not a rule's data`);
  }
  const meta = isRuleData(data) ? parseRuleMeta(modulePath, contents) : null;
  if (!meta || !isRuleData(data)) {
    return generator.finish('export {};\n');
  }
  const sheet = ruleBodySheet(data);
  workspace.clear();
  Blockly.serialization.workspaces.load(sheet.workspace, workspace);
  generator.init(workspace);
  // A body naming the rule's own member uses the local `export const`, not
  // an import of the module into itself.
  (generator as {__ruleModule?: string}).__ruleModule = modulePath;
  const bodies = new Map<string, RuleBody>();
  for (const at of sheet.bodies) {
    if (at.whole) {
      // A reaction: its hat, registered on the trait rather than an actor.
      const owner = at.key.split(':')[1];
      const target = meta.traits.find(trait => trait.id === owner)?.ref
        .exportName;
      const hat = workspace.getBlockById(at.head);
      if (!target || !hat) {
        continue;
      }
      (generator as {__traitTarget?: string}).__traitTarget = target;
      const code = generator.blockToCode(hat, true);
      (generator as {__traitTarget?: string}).__traitTarget = undefined;
      bodies.set(at.key, {
        params: [],
        body: Array.isArray(code) ? code[0] : code,
      });
      continue;
    }
    const first = workspace.getBlockById(at.head)?.getNextBlock();
    const code = first ? generator.blockToCode(first) : '';
    bodies.set(at.key, {
      params: at.params.map(id => generator.getVariableName(id)),
      body: generator.prefixLines(
        Array.isArray(code) ? code[0] : code,
        generator.INDENT,
      ),
    });
  }
  (generator as {__ruleModule?: string}).__ruleModule = undefined;
  // What the bodies imported, so the declarations do not import it again:
  // `finish` prepends these, and two imports of one name do not build.
  const imported = new Set(
    Object.keys(
      (generator as unknown as {definitions_?: Record<string, string>})
        .definitions_ ?? {},
    ),
  );
  return generator.finish(ruleMetaToModule(meta, bodies, imported));
}

function generateMainScreen(
  generator: JavascriptGenerator,
  workspace: Blockly.Workspace,
  contents: string,
  path: string,
  rootTypes: ReadonlySet<string>,
  worldEventTypes: ReadonlySet<string>,
): string {
  const modulePath = path.replace(/\.screen$/, '');
  const data = (parseScreenData(contents) ?? {}) as ScreenData &
    SceneSource &
    Record<string, unknown>;
  // What the engine loads is the scene alone: the game-wide keys are compiled
  // into code below, and the theme is the game's base rather than the
  // screen's override, as a world's main scene has none of its own.
  const scene = Object.fromEntries(
    Object.entries(data).filter(([key]) => !SCREEN_KEYS.has(key)),
  ) as SceneSource & Parameters<typeof screenSize>[0];
  const {name, blocks} = data as {name?: unknown; blocks?: object};
  const load = generateLoad(generator, workspace, scene, modulePath, rootTypes);

  workspace.clear();
  // No root says this is the game's code; its placements' code, generated
  // above, is each placement's.
  markCode(workspace, 'game');
  Blockly.serialization.workspaces.load(blocks ?? {}, workspace);
  const topBlocks = workspace.getTopBlocks(true).filter(generates);
  // Refuses a defining root: a screen's
  // workspace holds events (`fileKind`).
  moduleShape(
    path,
    topBlocks.map(block => block.type),
  );
  generator.init(workspace);
  (generator as {__ruleModule?: string}).__ruleModule = modulePath;
  const asString = (code: string | [string, number]): string =>
    Array.isArray(code) ? code[0] : code;
  const generated = topBlocks.map(block => ({
    type: block.type,
    id: block.id,
    code: asString(generator.blockToCode(block, rootTypes.has(block.type))),
  }));
  markCode(workspace, undefined);
  // The theme first, as its row was (`screenSetupRows`, which writes the
  // rest): what every drawing's `use style` is looked up in.
  const theme =
    typeof data.theme === 'string' && data.theme ? data.theme : undefined;
  if (theme) {
    mergeDefinitions(generator, {
      [`mod:${theme}`]: `import ${importVar(theme)} from ${str(theme)};`,
    });
  }
  const themed = theme ? `world.useTheme(${importVar(theme)});\n` : '';
  // The color behind the screen, which is the screen's own and not the
  // World's (`setScreenColor`).
  const colored =
    typeof data.backgroundColor === 'string' && data.backgroundColor
      ? `world.setScreenColor(${str(data.backgroundColor)});\n`
      : '';
  const setup = screenSetupRows(data);
  const rows = setup
    ? asString(
        generator.blockToCode(
          Blockly.serialization.blocks.append(setup, workspace),
        ),
      )
    : '';
  const own = parseScreenOwnMeta(modulePath, contents);
  const prologue = worldModulePrologue(generator, {
    name: typeof name === 'string' && name ? name : DEFAULT_SCREEN_NAME,
    hoisted: worldLayerDeclarations(data.worldLayers),
    own: own ? worldOwnPropertyDeclarations(own) : '',
    screenBackground: screenBackgroundOf(contents),
    // The World's scene before the screen's placements, so a camera the
    // screen aims at `any ⟨Player⟩` finds the Player (specs/ONE_WORLD_PLAN.md).
    mainScene:
      screenSize(scene) +
      (typeof data.worldScene === 'string' && data.worldScene
        ? `world.startScene(${str(data.worldScene)});\n`
        : '') +
      (load?.code ?? ''),
  });
  (generator as {__ruleModule?: string}).__ruleModule = undefined;
  if (load) {
    mergeDefinitions(generator, load.definitions);
  }
  return generator.finish(
    assembleWorldModule(
      prologue + themed + colored + rows,
      generated,
      // After the world's code, which places the screen's actors.
      new Set([...worldEventTypes, SCREEN_LOADS]),
    ),
  );
}

/**
 * The World's layers, back to front, declared before anything is placed
 * (specs/WORLD_LAYERS_PLAN.md). Only what the engine reads is written.
 */
const worldLayerDeclarations = (layers: unknown): string[] =>
  (Array.isArray(layers) ? (layers as WorldLayerDoc[]) : [])
    .filter(layer => layer && typeof layer.id === 'string' && layer.id)
    .map(
      ({id, name, depth, order}) =>
        `world.defineLayer(${JSON.stringify({
          id,
          ...(typeof name === 'string' && name.trim()
            ? {name: name.trim()}
            : {}),
          ...(typeof depth === 'number' && Number.isFinite(depth) && depth > 0
            ? {depth}
            : {}),
          ...(order === 'view' ? {order} : {}),
        })});\n`,
    );

/**
 * The view and the root's bounds, set to the screen's extent: a screen's
 * size is the size the game is shown at. In the engine's tiles, which are
 * `TILE_SIZE` pixels whatever the screen's own grid is. Nothing for a
 * screen that states no size, which takes the engine's.
 */
const screenSize = (scene: {
  size?: {width?: unknown; height?: unknown};
  tile?: {width?: unknown; height?: unknown};
}): string => {
  const extent = (tiles: unknown, tile: unknown): number | undefined => {
    const count = Number(tiles);
    const each = tile === undefined ? TILE_SIZE : Number(tile);
    return Number.isFinite(count) && count > 0 && Number.isFinite(each)
      ? (count * each) / TILE_SIZE
      : undefined;
  };
  const columns = extent(scene.size?.width, scene.tile?.width);
  const rows = extent(scene.size?.height, scene.tile?.height);
  return columns !== undefined && rows !== undefined
    ? `world.setViewSize(${columns}, ${rows});\n` +
        `world.setScreenSize(${columns}, ${rows});\n`
    : '';
};

export interface BlocklyGeneratorHandle {
  /**
   * Generate the JavaScript module for a Blockly file's JSON. `path` is the
   * file's project path — needed for a `.rule` (its module path names where its
   * own members are imported from, and marks self-references as local).
   */
  generate: (contents: string, path?: string) => string;
}

/** The half of the driver this needs: "register these definitions, now". */
interface DriverHandle {
  setBlocks: (blocks: unknown[]) => void;
}

/**
 * Hands the provider's driver up to the component that renders it.
 *
 * A provider's driver is only reachable from inside it, and `generate` is a
 * method on the component that renders one — so a child with no markup carries
 * it out. Nothing else in this file wants React context, which is why this is
 * three lines rather than a hook of its own.
 */
const CaptureDriver = ({
  into,
}: {
  into: MutableRefObject<DriverHandle | null>;
}) => {
  // The hook casts the context to whatever it is asked for, and what this
  // wants out of it is one method (`DriverHandle`).
  const {driver} = useBlocklyContext() as unknown as {
    driver?: {current?: DriverHandle};
  };
  into.current = driver?.current ?? null;
  return null;
};

export const BlocklyGenerator = forwardRef<
  BlocklyGeneratorHandle,
  {
    onReady?: () => void;
    projectRules?: readonly RuleMeta[];
    ownProperties?: readonly OwnMeta[];
    /**
     * The project's Blockly files, by path — read only to find block types
     * nothing defines any more, so a file holding one can still be loaded
     * (blockly/standInBlocks).
     */
    blocklyFiles?: Record<string, string>;
  }
>(function BlocklyGenerator(
  {onReady, projectRules, ownProperties, blocklyFiles},
  ref,
) {
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const generatorRef: MutableRefObject<JavascriptGenerator | null> =
    useRef(null);
  /**
   * Where files are actually loaded — no SVG, no renderer, no measuring text.
   *
   * Made once and cleared between files rather than made per file: a workspace
   * carries the variable map and the block registry lookups, and disposing one
   * per generate would pay for that again every time.
   */
  const headlessRef = useRef<Blockly.Workspace | null>(null);
  /**
   * This generator's own Blockly driver, captured from inside its provider.
   *
   * A BLOCK DEFINITION IS GLOBAL: `Blockly.Blocks` has one entry per type, and
   * the last palette registered wins. A palette is built for the file open in
   * the editor, so the generator states its own definitions before it reads a
   * file rather than depend on who registered last: a block that once had one
   * shape in an `.actor` file and another elsewhere made every rule fail to
   * load while an actor was open.
   */
  const driverRef = useRef<DriverHandle | null>(null);

  // The palette + root-block types for this project: the built-ins extended with
  // the project's own `.rule` rules. Setting `blocks` re-registers on the live
  // workspace (Driver.blocks), so the generator knows a project rule's blocks.
  const {blocks, rootTypes, worldEventTypes} = useMemo(() => {
    // Every rule's own read-only setters: this palette generates ALL of the
    // project's Blockly files, so it cannot be scoped to one `.rule` the way the
    // editor's is. It is never shown, so the extra blocks cost nothing.
    const palette = buildDomainPalette(projectRules ?? [], {
      allRuleModules: true,
      ownProperties: ownProperties ?? [],
    });
    // …and a stand-in for every type the project's files hold that this
    // palette does not mint — what a deleted rule leaves behind. The EDITOR
    // needs them so the file opens (BlocklyFileEditor); this needs them for
    // the same reason one file down: `generate` loads the file into a headless
    // workspace, and Blockly refuses a type it does not know, so one dead
    // reference would fail the generation of the file it sits in.
    const known = new Set(palette.blocks.map(block => block.type));
    return {
      ...palette,
      blocks: [
        ...palette.blocks,
        ...standInBlocks(Object.values(blocklyFiles ?? {}), known, {
          complete: true,
          paths: Object.keys(blocklyFiles ?? {}),
        }),
      ],
    };
  }, [projectRules, ownProperties, blocklyFiles]);
  // `generate` is a stable closure; read the current root types through a ref.
  const rootTypesRef = useRef(rootTypes);
  rootTypesRef.current = rootTypes;
  // Which hats register on the world rather than on an actor — the two go on
  // opposite sides of the world block (`assembleWorldModule`).
  const worldEventsRef = useRef(worldEventTypes);
  worldEventsRef.current = worldEventTypes;

  useImperativeHandle(
    ref,
    () => ({
      generate(contents, path) {
        const generator = generatorRef.current;
        if (!workspaceRef.current || !generator) {
          throw new Error('Blockly generator is not ready');
        }
        // Ours, not whoever's the open editor last registered (`driverRef`).
        driverRef.current?.setBlocks(blocks);
        const workspace = (headlessRef.current ??= new Blockly.Workspace());
        // Tag this workspace so a renderer-dependent mutator (the params
        // `+`/`−`) skips its visual rebuild here — it has no renderer to draw
        // with, and only the serialized state / generated body is read. Set on
        // every call, before any block loads.
        (workspace as {isRuleGenerator?: boolean}).isRuleGenerator = true;
        // A rule's bodies are a rule's, with no `define rule` among them
        // (`markCode`); the Main Screen marks its own (`generateMainScreen`).
        markCode(workspace, fileKindOf(path) === 'rule' ? 'rule' : undefined);
        // The game's code is the learner's own: the one workspace the simple
        // lab shows (`domainBlocks.asMine`).
        (generator as {__learner?: boolean}).__learner =
          path === `${MAIN_SCREEN_PATH}.screen`;
        generator.addReservedWords(
          'actor,camera,world,eventValue,delta,scene,placed,sceneData',
        );
        // A `.scene` is several workspaces in one JSON document, each generated
        // in turn there; everything else is one workspace and one shape.
        // The Main Screen is the game, compiled from its data; any other
        // screen is a scene the game loads.
        if (path === `${MAIN_SCREEN_PATH}.screen`) {
          return generateMainScreen(
            generator,
            workspace,
            contents,
            path,
            rootTypesRef.current,
            worldEventsRef.current,
          );
        }
        if (fileKindOf(path) === 'scene' || fileKindOf(path) === 'screen') {
          return generateScene(
            generator,
            workspace,
            contents,
            path!,
            rootTypesRef.current,
          );
        }
        if (fileKindOf(path) === 'rule') {
          return generateRule(generator, workspace, contents, path!);
        }
        workspace.clear();
        const parsed = contents.trim() ? JSON.parse(contents) : {};
        // An actor is its data; a file in `define actor` rows cannot be read.
        const data =
          fileKindOf(path) === 'actor' && contents.trim()
            ? actorDataOf(contents)
            : undefined;
        if (fileKindOf(path) === 'actor' && contents.trim() && !data) {
          throw new Error(`${path} is not an actor's data`);
        }
        const sheet = data ? actorSheet(data) : undefined;
        Blockly.serialization.workspaces.load(
          sheet?.workspace ?? parsed,
          workspace,
        );

        // Events are their own top-level blocks, so we can't rely on
        // `workspaceToCode`'s position ordering (see assembleActorModule).
        // Generate each top block's code, then let assembleActorModule order
        // them deterministically — the actor first, then the floating handlers,
        // then the default export.
        const asString = (code: string | [string, number]): string =>
          Array.isArray(code) ? code[0] : code;
        // The domain blocks emit these bare identifiers (the principal actor, the
        // world, an event's value). Reserve them so a Blockly variable
        // (e.g. a `for each` loop's actor variable) is never named to collide —
        // it gets a numbered suffix instead of shadowing the identifier.
        generator.init(workspace);

        // A `.rule` file: the declarative scaffolding comes from its metadata
        // (parsed statically), but each action/query has an imperative body that
        // IS real code, generated from its `do` blocks here. `__ruleModule` marks
        // this module so a body referencing the rule's own member uses the local
        // `export const`, not an import of the module into itself.
        // Every top block: the rule root, and each `define trait` root beside
        // it (a trait's members chain below it, not inside the rule).
        // Disabled roots are not there: an orphan, or a definition the
        // misplaced-block plugin greyed out because this kind of file cannot
        // hold it (`misplacedBlocks`). Both generate nothing, and a greyed
        // `define actor` in a world must not stop the world compiling either.
        const topBlocks = workspace
          .getTopBlocks(true)
          .filter(block => generates(block) && !HEADS.has(block.type));
        // What this file compiles to, decided by its NAME — a file's kind is a
        // property of the file, and no block may change it. Throws if one that
        // would is present (`fileKind`).
        const shape = moduleShape(
          path,
          topBlocks.map(block => block.type),
        );

        // A root block (an event handler, or an actor/world definition)
        // owns the blocks chained below it as its body and generates that chain
        // itself — so generate it `thisOnly` to stop `scrub_` from also appending
        // the chain after it.
        // An `.actor` file's own properties. `__ruleModule` marks this module
        // for `refCode` the same way a `.rule`'s does: a get/set block here
        // names the local const rather than importing the module into itself,
        // which is the only sensible reading when the property's whole scope is
        // this file.
        const ownActor =
          shape === 'actor' && path
            ? parseActorOwnMeta(
                projectRef(path.replace(/\.actor$/, '')),
                contents,
              )
            : undefined;
        if (ownActor) {
          (generator as {__ruleModule?: string}).__ruleModule =
            ownActor.modulePath;
        }

        const generated = topBlocks.map(block => ({
          type: block.type,
          id: block.id,
          code:
            sheet && block.type === 'world_actor'
              ? actorCode(
                  generator,
                  workspace,
                  block,
                  sheet.pieces,
                  projectRef(path!.replace(/\.actor$/, '')),
                )
              : asString(
                  generator.blockToCode(
                    block,
                    rootTypesRef.current.has(block.type),
                  ),
                ),
        }));
        return generator.finish(
          assembleActorModule(
            generated,
            ownActor ? ownPropertyDeclarations(ownActor) : '',
          ),
        );
      },
    }),
    [],
  );

  // Fires once the workspace is injected and its generator ref is populated.
  const handleInject = useCallback(() => onReady?.(), [onReady]);

  return (
    <div className={styles.offscreen} aria-hidden="true">
      <BlocklyProvider blocks={blocks}>
        <CaptureDriver into={driverRef} />
        <BlocklyWorkspace
          options={{readOnly: true, trashcan: false}}
          workspaceRef={workspaceRef}
          javascriptGeneratorRef={generatorRef}
          onInject={handleInject}
        />
      </BlocklyProvider>
    </div>
  );
});

export default BlocklyGenerator;
