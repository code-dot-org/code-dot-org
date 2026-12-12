// Wraps esbuild-wasm for the compile surface: initialize once, keep a warm
// build context per entry, and bundle the learner's project on each request.
// Milestone-0 Spike B measured cold ~89 ms / warm-incremental ~10 ms; Spike C
// established the two required init details baked in below.

import * as esbuild from 'esbuild-wasm';

import {virtualFsPlugin} from './virtualFsPlugin';

/** A compile failure, with an esbuild file:line:col location when available. */
export class CompileError extends Error {
  readonly location?: string;
  constructor(message: string, location?: string) {
    super(message);
    this.name = 'CompileError';
    this.location = location;
  }
}

// esbuild-wasm's `initialize` may be called only once per thread, so the init
// promise is a module singleton rather than per-instance.
let initPromise: Promise<void> | null = null;

function initEsbuild(wasmURL?: string, worker = true): Promise<void> {
  if (!initPromise) {
    // In the browser (wasmURL set) worker:true runs esbuild in a Web Worker.
    // This is the default and it matters a LOT: esbuild is Go→wasm, whose runtime
    // hands control between wasm and JS thousands of times per build. On the main
    // thread each hand-off is throttled (Atomics.wait is forbidden there, and the
    // Go runtime's setTimeout-based resume hits the ~4ms nested-timer clamp), so a
    // trivial build measured ~10s in a real browser vs ~200ms in a worker. The
    // worker pays a `worker-src blob:` CSP allowance (see SANDBOX.md); a host that
    // cannot grant it forces worker:false via ESBUILD_WORKER_PARAM=0, accepting
    // the main-thread slowdown. In Node (no wasmURL, e.g. unit tests) esbuild-wasm
    // finds its own binary and the worker option does not apply.
    initPromise = esbuild.initialize(wasmURL ? {wasmURL, worker} : {});
  }
  return initPromise;
}

export class WorldCompiler {
  private readonly wasmURL?: string;
  private readonly esbuildWorker: boolean;
  private readonly externals: Record<string, string>;
  private readonly files = new Map<string, string>();
  // A warm, incremental build context per entry. Keying by entry (rather than a
  // single shared context) is what keeps the game entry and the thumbnail-
  // manifest entry BOTH warm: alternating between them no longer disposes and
  // rebuilds the other's context.
  private readonly contexts = new Map<string, esbuild.BuildContext>();
  // Every rebuild reads the one `files` map, so compiles run one at a time:
  // the compile surface starts one per request without waiting, and two that
  // overlapped were both built from whichever set the files last.
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    opts: {wasmURL?: string; assetBase?: string; esbuildWorker?: boolean} = {},
  ) {
    this.wasmURL = opts.wasmURL;
    this.esbuildWorker = opts.esbuildWorker ?? true;
    // `world-lab` / `phaser` are rewritten to their self-hosted URLs under the
    // asset base so the compiled module imports them same-origin (no import scene).
    const base = opts.assetBase ?? '/vendor/';
    this.externals = {
      'world-lab': `${base}world-lab.mjs`,
      phaser: `${base}phaser.esm.js`,
    };
  }

  /** Initialize esbuild-wasm (idempotent). */
  async init(): Promise<void> {
    await initEsbuild(this.wasmURL, this.esbuildWorker);
  }

  /**
   * Bundle `files` into a single ESM module, starting at `entry`. Each entry
   * keeps its own warm context, so rebuilds of the same entry are incremental.
   * @throws CompileError on a resolve/parse/bundle failure.
   */
  compile(files: Record<string, string>, entry: string): Promise<string> {
    const next = this.queue.then(() => this.compileNow(files, entry));
    this.queue = next.catch(() => {});
    return next;
  }

  private async compileNow(
    files: Record<string, string>,
    entry: string,
  ): Promise<string> {
    await this.init();

    this.files.clear();
    for (const [path, contents] of Object.entries(files)) {
      this.files.set(path, contents);
    }

    let context = this.contexts.get(entry);
    if (!context) {
      context = await esbuild.context({
        entryPoints: [entry],
        bundle: true,
        format: 'esm',
        write: false,
        sourcemap: 'inline',
        logLevel: 'silent',
        plugins: [virtualFsPlugin(() => this.files, this.externals)],
      });
      this.contexts.set(entry, context);
    }

    try {
      const result = await context.rebuild();
      const output = result.outputFiles?.[0];
      if (!output) {
        throw new CompileError('esbuild produced no output');
      }
      return output.text;
    } catch (error) {
      throw toCompileError(error);
    }
  }

  /** Drop the warm contexts (teardown). */
  async dispose(): Promise<void> {
    await Promise.all([...this.contexts.values()].map(ctx => ctx.dispose()));
    this.contexts.clear();
  }
}

function toCompileError(error: unknown): CompileError {
  if (error instanceof CompileError) {
    return error;
  }
  // esbuild throws with an `errors: Message[]` array.
  const errors = (error as {errors?: esbuild.Message[]}).errors;
  const first = errors?.[0];
  if (first) {
    const loc = first.location
      ? `${first.location.file}:${first.location.line}:${first.location.column}`
      : undefined;
    return new CompileError(first.text, loc);
  }
  return new CompileError(
    error instanceof Error ? error.message : String(error),
  );
}
