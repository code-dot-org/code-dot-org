// The preview surface (visible iframe = the game canvas) on the sandbox origin.
// It imports the compiled learner module — whose default export is a WorldBuilder
// — and hands its World to the Phaser binding, which runs the game. The
// learner module's `import 'world-lab'` was rewritten by the compiler to the
// self-hosted engine bundle URL (`/vendor/world-lab.mjs`), so there is one
// engine instance shared with the binding's type view (SANDBOX.md / PLAN §7).

import type {
  Actor,
  ActorBuilder,
  Property,
  RenderState,
  World,
  WorldBuilder,
  WorldSnapshot,
} from 'world-lab';

import type {WorldStorage} from '../../engine/core/types';
import type {RunCount, WorldScene} from '../../engine/core/World';
import {checkModuleUrl} from '../checkModuleUrl';
import type {CheckResult} from '../checks';
import {browserStorage} from '../driver/browserStorage';
import {drawingThumbnail, frameThumbnail} from '../driver/frameThumbnail';
import {PhaserBinding} from '../driver/PhaserBinding';
import {reconcile} from '../driver/reconcile';
import {browserTextMetrics} from '../driver/textMetrics';
import {
  ASSET_BASE_PARAM,
  FromPreviewMessage,
  PARENT_ORIGIN_PARAM,
  ToPreviewMessage,
  type ActorSchema,
  type CheckMessage,
  type LoadMessage,
  type PlacementLook,
  type PlacementRequest,
  type PropertySchema,
  type ReloadMode,
  type ToPreview,
} from '../messages';
import {applyPlacementOverrides} from '../placementOverrides';
import {playCheck} from '../playCheck';

// Properties the engine models but the editor defers: applied by the engine yet
// not by the Phaser driver, so a field would be inert. Empty now that the driver
// renders every spatial property (skew shears via a per-image matrix); kept as
// the hook for the next property whose editor support lands after its rendering.
const DEFERRED_PROPS = new Set<string>([]);

/**
 * Enumerable string properties → their allowed values, so the editor renders a
 * dropdown. Keyed by `${ownerId}.${propId}`; `animation` resolves against the
 * actor's kind's own animations, `sprite` against the images the project
 * holds. There is no built-in set on either side: a game
 * draws what its project has.
 */
function optionsFor(
  key: string,
  animationIds: string[],
  uploadedSprites: string[],
): string[] | undefined {
  if (key === 'appearance.sprite') {
    return [...new Set(uploadedSprites)];
  }
  if (key === 'appearance.animation') {
    return animationIds;
  }
  return undefined;
}

/**
 * Introspect an instantiated actor's editable per-instance properties, grouped
 * by the trait that declares them. A property is editable when it is actor-
 * scoped and not read-only (so falling / intrinsic-size / animation state and
 * other engine-owned state is excluded) and not deferred. Vectors are serialized
 * to plain `{x, y}` for postMessage; enum-like strings carry their `options`.
 */
function describeActor(
  actor: Actor,
  animationIds: string[],
  uploadedSprites: string[],
): ActorSchema {
  const groups: ActorSchema = [];
  /** What a placement may be given, out of one owner's properties. */
  const configurable = (properties: readonly Property[]) =>
    properties
      .filter(
        property =>
          !property.readonly &&
          property.scope === 'actor' &&
          // BOTH ACTOR SHAPES ARE OFFERED, and the filter that decides it is
          // `readonly` rather than the type.
          //
          // One actor was refused once on the grounds that "there is no field
          // that would edit one". That was true of a contact set and false of
          // the stock Health Bar's `subject`, which is exactly a value a
          // placement should be given. A SET was refused for longer, on the
          // grounds that a set is what a rule works out at runtime — which is
          // true of every read-only one and of none of the others: `Path`'s
          // `going to` is the goals a follower walks between, and a level that
          // could name one goal and not three had to say the rest in blocks.
          //
          // What either stores is an ID, or a list of them, that `loadScene`
          // resolves in a second pass once every entry exists.
          !DEFERRED_PROPS.has(`${property.ownerId}.${property.id}`),
      )
      .map(property => {
        // The actor template's configured value (what an unset placement
        // inherits) — e.g. the player's `playerBob` animation — not the
        // property's static default.
        // An actor-typed property holds a REFERENCE in a scene, and the
        // template's value is an actor value rather than an id — there is no
        // sensible inherited default, so it starts unset. A set of them starts
        // empty for the same reason.
        const base =
          property.type === 'actor'
            ? ''
            : property.type === 'actors'
              ? []
              : actor.get(property);
        const options = optionsFor(
          `${property.ownerId}.${property.id}`,
          animationIds,
          uploadedSprites,
        );
        return {
          ownerId: property.ownerId,
          propId: property.id,
          name: property.name ?? property.id,
          type: property.type as PropertySchema['type'],
          default:
            property.type === 'vector' || property.type === 'point'
              ? {x: (base as {x: number}).x, y: (base as {y: number}).y}
              : property.type === 'points'
                ? (Array.isArray(base) ? base : []).map(
                    (at: {x: number; y: number}) => ({x: at.x, y: at.y}),
                  )
                : base,
          ...(options ? {options} : {}),
          ...(property.unit ? {unit: property.unit} : {}),
          ...(property.path ? {path: {...property.path}} : {}),
        };
      });
  // Every elected trait, even one with nothing to set: the scene editor knows a
  // Viewport by its trait, which has no properties (specs/ONE_WORLD_PLAN.md).
  for (const trait of actor.traits()) {
    groups.push({
      trait: trait.id,
      traitName: trait.name,
      ...(trait.description ? {traitDescription: trait.description} : {}),
      props: configurable(Object.values(trait.properties) as Property[]),
    });
  }
  // …and the ones this KIND declared for itself, which belong to no trait and
  // so appeared in no group. A `define property` invents none on purpose
  // (`ActorBuilder.defineProperty`), so a walk over traits alone left them out
  // of the inspector entirely — the stock Health Bar's `subject` was a
  // property nothing in the scene editor could see.
  //
  // Under the ACTOR's own name rather than a trait's, which is what they are:
  // an actor's own state, grouped as one thing the way a trait's is.
  const own = configurable(actor.ownProperties());
  if (own.length) {
    groups.push({trait: actor.type, traitName: actor.name, props: own});
  }
  return groups;
}

import {registerBuildSw} from './registerBuildSw';

const THUMBNAIL_SIZE = 48;

/** The default export of a compiled thumbnail-manifest module. */
interface ThumbnailManifest {
  default?: {
    world: WorldBuilder;
    actors: Array<{type: string; builder: ActorBuilder}>;
    pose?: (
      world: World,
      actor: Actor,
      animation: string,
      at: number,
      timelines?: Record<string, unknown>,
    ) => void;
  };
}

/** The shape the compiled entry module (`screens/main`) default-exports. */
interface EntryModule {
  default?: {getWorld: () => World};
}

export async function start(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const parentOrigin = params.get(PARENT_ORIGIN_PARAM);
  // Where the preview loads its self-hosted sprite textures from.
  const assetBase = params.get(ASSET_BASE_PARAM) ?? '/vendor/';

  const post = (message: unknown) => {
    if (parentOrigin) {
      window.parent.postMessage(message, parentOrigin);
    }
  };

  relayConsole(post);
  relayUncaught(post);

  // Must be CONTROLLED before importing: only then is the build-URL fetch
  // intercepted and served from the SW's memory.
  await registerBuildSw({awaitControl: true});
  post({type: FromPreviewMessage.READY});

  // The running game and the baseline snapshot for hot-reload decisions.
  let binding: PhaserBinding | null = null;
  let runningWorld: World | null = null;
  // The running world, for a browser driving the dev server to read rather
  // than judge from pixels. Not in a production build.
  if (import.meta.env.DEV) {
    (globalThis as {__worldLab?: unknown}).__worldLab = {
      world: () => runningWorld,
    };
  }
  let baseline: WorldSnapshot | null = null;
  // The last load's uploaded textures — reused when rendering thumbnails.
  let lastAssets: Record<string, string> = {};
  // The textures the RUNNING game loaded, as a signature. A Phaser scene loads
  // them once, in `preload`, so a game cannot start drawing an image that
  // arrived after it started — and the images do not travel in the bundle (they
  // have no text contents, so they are not in the build hash), which means a
  // rebuild is not enough to notice one. See `texturesChanged`.
  let runningTextures = '';

  /**
   * Import a module and build its world with `storage` and `scenes` lent, one
   * import at a time (`WorldBuilder.lendStorage`, `lendScenes`).
   *
   * A Main Screen's `when this screen loads` runs as its module is evaluated,
   * so its `load what the world remembered` needs storage then. Only the game
   * is lent any: a check must not read or write what the learner saved, and
   * the lending is engine-wide, so imports may not overlap.
   */
  let importing: Promise<unknown> = Promise.resolve();
  // The engine the learner's modules import (`esbuildCompiler` externals): the
  // same URL is the same instance, so lending to it reaches their builders.
  const engine: Promise<{WorldBuilder?: typeof WorldBuilder} | undefined> =
    import(/* @vite-ignore */ `${assetBase}world-lab.mjs`).catch(
      () => undefined,
    );
  const importLent = <T>(
    url: string,
    storage: WorldStorage | undefined,
    build: (mod: T) => void = () => {},
    scenes?: Record<string, WorldScene>,
  ): Promise<T> => {
    const next = importing.then(async () => {
      const Lender = (await engine)?.WorldBuilder;
      Lender?.lendStorage(storage);
      Lender?.lendScenes(scenes);
      try {
        const mod: T = await import(/* @vite-ignore */ url);
        build(mod);
        return mod;
      } finally {
        Lender?.lendStorage(undefined);
        Lender?.lendScenes(undefined);
      }
    });
    importing = next.catch(() => {});
    return next;
  };

  window.addEventListener('message', event => {
    if (!parentOrigin || event.origin !== parentOrigin) {
      return;
    }
    const data = event.data as ToPreview;
    if (data?.type === ToPreviewMessage.LOAD) {
      void load(data);
    } else if (data?.type === ToPreviewMessage.THUMBNAILS) {
      void sendThumbnails(
        data.id,
        data.moduleUrl,
        data.placements,
        data.assets,
      );
    } else if (data?.type === ToPreviewMessage.CHECK) {
      void runCheck(data);
    } else if (data?.type === ToPreviewMessage.STOP) {
      binding?.stop();
      binding = null;
      runningWorld = null;
      baseline = null;
    } else if (data?.type === ToPreviewMessage.PAD_KEY) {
      binding?.padKey(data.key, data.down);
    } else if (data?.type === ToPreviewMessage.FOCUS) {
      // The `#game` div, which is focusable because `PhaserBinding` gives it a
      // tabindex, and which is where the keyboard listeners are. `preventScroll`
      // because focusing an element the page can scroll to would scroll to it,
      // and the one thing this must not do is move the game.
      document.getElementById('game')?.focus({preventScroll: true});
    } else if (data?.type === ToPreviewMessage.COLORS) {
      // Paint the letterbox (page background) and outline the game box with a 1px
      // border. The border is a box-shadow on the game container, which the
      // body's `overflow: hidden` clips on any side flush with the pane edge — so
      // it shows only on the open (letterboxed) sides, no measuring needed.
      document.body.style.background = data.background;
      const game = document.getElementById('game');
      if (game) {
        game.style.boxShadow = data.border
          ? `0 0 0 1px ${data.border}`
          : 'none';
      }
    }
  });

  /**
   * Play a check's script against a FRESH world and report what the probes saw.
   *
   * NO JUDGEMENT HERE. The probes report numbers and the lab decides what they
   * mean (../checks) — which keeps this side, the side that runs somebody
   * else's code, as small as it can be.
   */
  async function runCheck({id, moduleUrl, assets, scenes, run}: CheckMessage) {
    let result: CheckResult = {samples: {}, console: []};
    try {
      lastAssets = assets ?? lastAssets;
      // A URL of its own is a module of its own, whose setup places the scene
      // again; the build worker serves by path, so it is the same bundle.
      // Not `instantiate()`, which places nothing, nor the game's `getWorld()`,
      // which is the world the learner has been playing.
      const mod = await importLent<{default?: WorldBuilder}>(
        checkModuleUrl(moduleUrl, id),
        undefined,
        built => built.default?.getWorld?.(),
        scenes,
      );
      const builder = mod.default;
      if (!builder || typeof builder.getWorld !== 'function') {
        throw new Error('entry module does not build a world');
      }
      result = playCheck(builder.getWorld(), run);
    } catch (thrown) {
      result = {
        samples: {},
        console: [],
        error: thrown instanceof Error ? thrown.message : String(thrown),
      };
    }

    post({type: FromPreviewMessage.CHECK_RESULT, id, ...result});
  }

  /**
   * Render each actor a thumbnail-manifest module lists to a data URL. Builds a
   * throwaway world from the manifest, adds one of each actor (no tick — their
   * initial frame is what the picker shows), and draws each frame. Independent
   * of the running game.
   */
  /**
   * Draw one snapshot entry.
   *
   * A described picture wins over a frame for the same reason it wins in the
   * driver: it is the more specific of two things said about one actor, and it
   * is what the scene will draw (specs/DRAWING.md).
   */
  const pictureOf = (state: RenderState): Promise<string> =>
    state.drawing
      ? drawingThumbnail(state.drawing, assetBase, lastAssets, THUMBNAIL_SIZE)
      : frameThumbnail(state.frame, assetBase, lastAssets, THUMBNAIL_SIZE);

  async function sendThumbnails(
    id: string,
    moduleUrl: string,
    requested: readonly PlacementRequest[] = [],
    assets?: Record<string, string>,
  ) {
    lastAssets = assets ?? lastAssets;
    const thumbnails: Record<string, string> = {};
    const schemas: Record<string, ActorSchema> = {};
    // What a kind's picture is, for the kinds that declare one. See
    // `ThumbnailsReadyMessage.sizes` for why a sprite-backed one is absent.
    const sizes: Record<string, {width: number; height: number}> = {};
    // …and what it was told to scale itself by, which is the other half of how
    // big it is drawn and which only the reader can combine (`messages`).
    const scales: Record<string, {x: number; y: number}> = {};
    const placements: Record<string, string> = {};
    // …and how big each requested placement is, since the overrides that
    // earned it a picture of its own may be its `width` and `height`
    // (specs/UI_ACTORS.md, "A size is a property"). The kind's size is wrong
    // for exactly the placements that have a key.
    const placementSizes: Record<string, {width: number; height: number}> = {};
    const looks: Record<string, PlacementLook> = {};
    try {
      const mod = await importLent<ThumbnailManifest>(moduleUrl, undefined);
      const manifest = mod.default;
      if (manifest) {
        const world = manifest.world.instantiate();
        world.beUnplayed();
        // The same measuring tape the game gets, because these thumbnails are
        // painted by the same painter with the same font: a kind whose size or
        // whose picture asks how wide its words are (`World.textWidth`) must
        // answer the picker what it will answer the game, or the palette shows
        // a box the scene will not draw.
        const metrics = browserTextMetrics();
        if (metrics) {
          world.useTextMetrics(metrics);
        }
        // Uploaded sprites: the same asset scene the thumbnails render from — its
        // keys are the sprite names a placement may reference.
        const uploadedSprites = Object.keys(lastAssets);
        const typeOf = new Map<unknown, string>();
        const builders = new Map<string, ActorBuilder>();
        for (const {type, builder} of manifest.actors) {
          const actor = builder.instantiate(`thumb:${type}`);
          // Register the KIND before placing the instance: a drawing is a
          // kind's, and `place` reads it to publish the declared size. Adding an
          // already-instantiated actor does not do this itself — the template
          // form of `addActor` is what normally would (specs/DRAWING.md).
          world.useActorKind(actor.type, builder);
          world.addActor(actor);
          typeOf.set(actor, type);
          builders.set(type, builder);
          // The kind's own animations, which are the only ones it can play
          // (specs/ANIMATION_PLAN.md).
          schemas[type] = describeActor(
            actor,
            Object.keys(builder.ownAnimations),
            uploadedSprites,
          );
        }
        // …and one actor per REQUESTED PLACEMENT, wearing that placement's
        // overrides. A kind's picture is not a placement's — three Labels say
        // three different things — and the scene editors draw placements
        // (specs/UI_ACTORS.md). Placed in the same throwaway world and read out
        // of the same snapshot, so nothing here knows it is doing two jobs.
        const placedFor = new Map<unknown, string>();
        const posed = new Set<string>();
        for (const request of requested) {
          const builder = builders.get(request.type);
          if (!builder) {
            continue; // a kind the manifest does not list; nothing to draw
          }
          const actor = builder.instantiate(`place:${request.key}`);
          world.useActorKind(actor.type, builder);
          world.addActor(actor);
          applyPlacementOverrides(actor, request.properties);
          if (request.pose) {
            manifest.pose?.(
              world,
              actor,
              request.pose.animation,
              request.pose.at,
              request.pose.timelines,
            );
            posed.add(request.key);
          }
          placedFor.set(actor, request.key);
        }
        // NOT TICKED, and it is worth saying why since the obvious fix is to.
        // An actor's size is published by the Animation rule's step, and a
        // step only runs on a tick — so the first cut of this ticked by zero
        // seconds to make the measuring happen. It also ran every OTHER rule's
        // step, and the scene editor's coins came out as green rectangles: a
        // world built for introspection is not a world that has been played,
        // and playing it for a moment is not free. `renderSnapshot` publishes
        // the size itself now, which is what it already did for drawings.
        for (const state of world.renderSnapshot()) {
          const placementKey = placedFor.get(state.actor);
          if (placementKey) {
            placements[placementKey] = await pictureOf(state);
            if (posed.has(placementKey)) {
              looks[placementKey] = {
                opacity: state.opacity,
                scaleX: state.scaleX,
                scaleY: state.scaleY,
                rotation: state.rotation,
                ...(state.drawn ? {drawn: state.drawn} : {}),
                effects: state.effects.map(effect => ({
                  path: effect.path,
                  document: effect.document,
                  ...(effect.values ? {values: effect.values} : {}),
                })),
              };
            }
            const size = world.sizeOf(state.actor);
            if (size) {
              placementSizes[placementKey] = size;
            }
            continue;
          }
          const type = typeOf.get(state.actor);
          if (type) {
            thumbnails[type] = await pictureOf(state);
            // EVERY KIND THAT HAS A SIZE, not only the ones that draw their
            // own picture. A drawing declares its canvas and `renderSnapshot`
            // publishes it; a sprite-backed actor's is its picture fitted to a
            // tile, published by the Animation rule (specs/ACTOR_SIZE.md).
            // Both land in the same property, so this asks the property rather
            // than asking which kind of actor it is.
            const size = world.sizeOf(state.actor);
            if (size) {
              sizes[type] = size;
            }
            const scale = world.scaleOf(state.actor);
            if (scale && (scale.x !== 1 || scale.y !== 1)) {
              scales[type] = scale;
            }
          }
        }
      }
    } catch (error) {
      post({
        type: FromPreviewMessage.ENGINE_ERROR,
        id,
        message: error instanceof Error ? error.message : String(error),
        phase: 'construct',
      });
      return;
    }
    post({
      type: FromPreviewMessage.THUMBNAILS,
      id,
      thumbnails,
      schemas,
      sizes,
      scales,
      placements,
      placementSizes,
      looks,
    });
  }

  /**
   * An effect that will not compile, reported from inside the render loop.
   *
   * `phase: 'tick'` rather than `'construct'`: the game is up and drawing, and
   * the actor wearing the broken effect is on screen without it. The message
   * names the `.effect` file, which is what makes the compiler's sentence about
   * a graph actionable.
   */
  function reportEffectError(message: string) {
    post({
      type: FromPreviewMessage.ENGINE_ERROR,
      message,
      phase: 'tick',
    });
  }

  /**
   * A throw out of the learner's code, reported from inside the render loop.
   *
   * The binding has already stopped simulating by the time this is called (see
   * PhaserBinding's `guard`), so this is the one report for that error rather
   * than the first of one per frame.
   */
  function reportRuntimeError(message: string, stack?: string) {
    post({
      type: FromPreviewMessage.ENGINE_ERROR,
      message,
      stack,
      phase: 'tick',
    });
  }

  function reportOffering(offering: boolean) {
    post({type: FromPreviewMessage.OFFERING, offering});
  }
  function reportScene(name: string) {
    post({type: FromPreviewMessage.SCENE, name});
  }

  function reportViewShape(aspect: number) {
    post({type: FromPreviewMessage.VIEW_SHAPE, aspect});
  }

  function reportRuns(runs: RunCount[]) {
    post({type: FromPreviewMessage.RUNS, runs});
  }

  /**
   * A stable signature of the project's images: names AND bytes.
   *
   * Bytes as well as names, because a repainted sprite keeps its name — the
   * image editor writes the same file with new pixels, and a game still holding
   * the old texture would show the drawing the learner has just changed.
   */
  const textureSignature = (assets: Record<string, string>): string =>
    Object.keys(assets)
      .sort()
      .map(name => `${name}:${assets[name].length}:${assets[name].slice(-32)}`)
      .join('|');

  async function load({id, moduleUrl, assets, scenes}: LoadMessage) {
    lastAssets = assets ?? {};
    try {
      const mod = await importLent<EntryModule>(
        moduleUrl,
        browserStorage(),
        built => built.default?.getWorld?.(),
        scenes,
      );
      const entry = mod.default;
      if (!entry || typeof entry.getWorld !== 'function') {
        throw new Error(
          `entry module must default-export a World (got ${typeof entry})`,
        );
      }
      const incoming = entry.getWorld();
      const parent = document.getElementById('game') ?? document.body;

      const textures = textureSignature(lastAssets);
      // New or repainted images mean new textures, and textures are loaded when
      // a game starts. So this restarts where a patch would otherwise have been
      // enough — importing a background, or repainting a sprite, is the one kind
      // of edit the running game cannot be told about.
      const texturesChanged = Boolean(binding) && textures !== runningTextures;

      let mode: ReloadMode;
      if (
        binding &&
        runningWorld &&
        incoming === runningWorld &&
        !texturesChanged
      ) {
        // The very module the game is already running.
        //
        // Build URLs are a content hash of every project file (`buildCacheKey`),
        // so an unchanged bundle re-imports to the same module instance — and
        // `WorldBuilder.getWorld()` memoizes, so it hands back the World that
        // has been ticking. A rebuild lands here
        // whenever something outside the bundle changes; opening a file is
        // enough, since `openFiles` is part of the project but not of the hash.
        //
        // Returning early is not just an optimisation. Reconciling would
        // compare the pre-tick baseline against a world mid-flight and see
        // every moving actor as changed — and then store THAT as the next
        // baseline, so the following real edit would be measured against
        // mid-game positions and restart too. One stray rebuild would poison
        // hot reload for the rest of the session.
        post({
          type: FromPreviewMessage.BUILT,
          id,
          detail: {mode: 'unchanged', world: runningWorld.snapshot().world},
        });
        return;
      }
      if (!binding || !runningWorld) {
        // First load: start fresh.
        runningWorld = incoming;
        binding = new PhaserBinding(
          incoming,
          parent,
          assets,
          reportEffectError,
          reportRuntimeError,
          reportOffering,
          reportRuns,
          reportViewShape,
          reportScene,
        );
        baseline = incoming.snapshot();
        mode = 'built';
      } else {
        // Reconcile against the last build; patch live or restart.
        const result = reconcile(runningWorld, incoming, baseline);
        baseline = result.snapshot;
        mode = texturesChanged ? 'restarted' : result.mode;
        if (mode === 'restarted') {
          binding.stop();
          binding = null;
          runningWorld = incoming;
          binding = new PhaserBinding(
            incoming,
            parent,
            assets,
            reportEffectError,
            reportRuntimeError,
            reportOffering,
            reportRuns,
            reportViewShape,
            reportScene,
          );
        }
        // 'reconciled': reconcile() already patched runningWorld; keep the game.
      }

      runningTextures = textures;

      post({
        type: FromPreviewMessage.BUILT,
        id,
        detail: {mode, world: runningWorld.snapshot().world},
      });
    } catch (error) {
      // Whatever was half-built is not a game. Leaving `binding` set would have
      // the next load reconcile against a world that never ran — and leaving its
      // canvas in the pane is how two of them end up stacked.
      try {
        binding?.stop();
      } catch {
        // stop() already swallows what it can; this is the last resort.
      }
      binding = null;
      runningWorld = null;
      baseline = null;
      post({
        type: FromPreviewMessage.ENGINE_ERROR,
        id,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        phase: 'construct',
      });
    }
  }
}

/**
 * Report anything that reaches the sandbox window uncaught.
 *
 * The guards elsewhere catch what they know how to catch — a module that will
 * not import, a step body that throws. This is for the rest: a callback the
 * engine invoked from a timer, a rejected promise nobody awaited, an error
 * inside a Phaser internal. Uncaught in an IFRAME means invisible, since the
 * learner is not looking at a devtools console on the sandbox origin, and the
 * error they need is a `console.log` away from the one they can see.
 *
 * Reported as `phase: 'tick'` — construction has, by definition, already
 * finished if this fires.
 */
function relayUncaught(post: (message: unknown) => void): void {
  window.addEventListener('error', event => {
    post({
      type: FromPreviewMessage.ENGINE_ERROR,
      message: event.message || String(event.error ?? 'Unknown error'),
      stack: event.error instanceof Error ? event.error.stack : undefined,
      phase: 'tick',
    });
  });
  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason;
    post({
      type: FromPreviewMessage.ENGINE_ERROR,
      message: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack : undefined,
      phase: 'tick',
    });
  });
}

/**
 * Mirror the learner's console up to the lab's Console/Debugger box. Arguments
 * are stringified — a postMessage clone cannot carry arbitrary objects, and the
 * box shows text.
 */
function relayConsole(post: (message: unknown) => void): void {
  const levels = ['log', 'info', 'warn', 'error'] as const;
  for (const level of levels) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      post({
        type: FromPreviewMessage.CONSOLE,
        level,
        args: args.map(stringify),
      });
    };
  }
}

function stringify(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
