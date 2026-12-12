// The esbuild resolve/load plugin that turns a learner's path-keyed project
// into a bundle. Proven in spikes/milestone-0/esbuild-spike.mjs; promoted here.
//
// `world-lab` and `phaser` are marked external — the preview supplies them.
// Everything else resolves against the in-memory file map, honoring relative
// (`./x`, `../x`) and project-root-relative (`screens/x`) specifiers, with
// extension inference, and loads `.ts` / `.js` / `.json` (and `.png` as a data
// URL so the engine can hand it to Phaser's loader without a network fetch).

import type {Loader, Plugin} from 'esbuild-wasm';

import {FILE_IDS, pathFor} from '../fileIds';

// `.rule` / `.actor` / `.screen` are Blockly-authored; by the time the
// compiler sees them the lab has generated their JavaScript, so they load as JS.
const EXT_ORDER = [
  '',
  '.ts',
  '.js',
  '.json',
  '.scene',
  '.effect',
  '.style',
  '.rule',
  '.actor',
  '.screen',
  '/index.ts',
  '/index.js',
];
const NS = 'world-project';

function normalize(path: string): string {
  const parts: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

function resolveInProject(
  spec: string,
  importer: string,
  files: ReadonlyMap<string, string>,
): string | null {
  let base: string;
  if (spec.startsWith('./') || spec.startsWith('../')) {
    const dir = importer.includes('/') ? importer.replace(/\/[^/]+$/, '') : '';
    base = normalize(`${dir}/${spec}`);
  } else {
    // Project-root-relative, `screens/main`, or a file's id (`fileIds`).
    base = normalize(idTarget(spec, files));
  }
  for (const ext of EXT_ORDER) {
    const candidate = `${base}${ext}`;
    if (files.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/** The module path a file id names, or the specifier as it was. */
function idTarget(spec: string, files: ReadonlyMap<string, string>): string {
  const ids = files.get(FILE_IDS);
  return ids === undefined ? spec : pathFor({[FILE_IDS]: ids}, spec);
}

function loaderFor(path: string): Loader {
  if (path.endsWith('.ts')) {
    return 'ts';
  }
  if (
    path.endsWith('.json') ||
    path.endsWith('.effect') ||
    // …and `.style`, a theme, imported by the game's module and
    // read by the engine as data — the same deal an `.effect` gets, for the
    // same reason: nothing about it is code (specs/STYLES_PLAN.md).
    path.endsWith('.style')
  ) {
    // An `.effect` (a shader graph) is raw JSON on disk, imported like
    // `.json`, by an `add effect` block. A `.scene` is
    // JSON on disk too, and used to be one of these; it carries workspaces
    // now and is generated into a module before the bundler sees it
    // (specs/SCENE_FIRST.md), so it falls through to `js` with the rest.
    //
    // An `.effect` travels through the bundle as DATA, not as generated code:
    // it is compiled to GLSL in the preview surface, where Phaser is, so the
    // graph compiler stays out of the lab's bundle and out of the generator.
    return 'json';
  }
  if (path.endsWith('.png')) {
    return 'dataurl';
  }
  return 'js';
}

/**
 * @param getFiles - returns the current project scene (path -> source). Read lazily
 *   so a warm esbuild context sees each rebuild's latest sources.
 * @param externals - specifier -> replacement URL. `world-lab` / `phaser` are
 *   rewritten to their self-hosted absolute URLs (e.g. `/vendor/world-lab.mjs`)
 *   rather than left as bare specifiers, so the compiled module imports them
 *   directly under the preview's `script-src 'self'` — no import scene needed
 *   (an inline import scene would itself be blocked by that CSP).
 */
export function virtualFsPlugin(
  getFiles: () => ReadonlyMap<string, string>,
  externals: Readonly<Record<string, string>>,
): Plugin {
  return {
    name: 'world-virtual-fs',
    setup(build) {
      build.onResolve({filter: /.*/}, args => {
        const externalUrl = externals[args.path];
        if (externalUrl !== undefined) {
          return {path: externalUrl, external: true};
        }
        if (args.kind === 'entry-point') {
          return {path: normalize(args.path), namespace: NS};
        }
        const resolved = resolveInProject(args.path, args.importer, getFiles());
        if (!resolved) {
          return {
            errors: [
              {
                text: `cannot resolve '${args.path}' from '${args.importer}'`,
              },
            ],
          };
        }
        return {path: resolved, namespace: NS};
      });

      build.onLoad({filter: /.*/, namespace: NS}, args => {
        const contents = getFiles().get(args.path);
        if (contents === undefined) {
          return {errors: [{text: `no such project file: ${args.path}`}]};
        }
        return {contents, loader: loaderFor(args.path), resolveDir: '/'};
      });
    },
  };
}
