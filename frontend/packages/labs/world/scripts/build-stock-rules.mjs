// Generate the stock `.rule` files we maintain in code, as data.
//
// Source is `scripts/rules/<name>.mjs`; output is `src/rules/stock/<name>.ts`,
// committed, so nothing changes at run time and a reader still sees what ships.
// Nothing works backward: editing a generated one means editing its source.
// Run with `yarn build:rules`.
//
//   yarn build:rules          write them
//   yarn build:rules --check  fail if any is out of date (CI, pre-commit)

import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'src', 'rules', 'stock');

const RULES = [
  'input',
  'mouse',
  'gestures',
  'tabNavigation',
  'arrows',
  'drive',
  'drag',
  'kart',
  // Kart's own (`fixtures/kart`), and not on the shelf: it is the other half
  // of that project's Perspective effect.
  'floor',
  // …and Kart's own too: what keeps its sky level under a camera that turns.
  'sky',
  'zaps',
  'expires',
  'motion',
  'collisions',
  'gravity',
  'jump',
  'jetpack',
  'climb',
  'surfaces',
  'turning',
  'prowling',
  'flapping',
  'teleport',
  'switches',
  'digging',
  'solid',
  'wrap',
  'bounds',
  'collect',
  'health',
  'steering',
  'path',
  'time',
  'spawner',
  'score',
  'patrol',
  'conversation',
  'speech',
  'camera',
  'cameraFollow',
  'cameraEase',
  'cameraConfined',
  'cameraDeadzone',
  'grid',
  'carry',
  'goals',
  'history',
  'turns',
  // After both it stands between.
  'turnMoves',
  'inventory',
];

const check = process.argv.includes('--check');
const stale = [];

for (const name of RULES) {
  const {default: build} = await import(join(here, 'rules', `${name}.mjs`));
  const generated = build();
  const path = join(out, `${name}.ts`);
  // A rule added to the list above has no file yet, and that is not an error —
  // it is the first build of a new rule. `--check` then reports it stale, which
  // is the right answer: the tree does not have what the sources describe.
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (current === generated) {
    continue;
  }
  if (check) {
    stale.push(name);
    continue;
  }
  writeFileSync(path, generated);
  console.log(`wrote ${name}.ts`);
}

if (stale.length) {
  console.error(
    `Out of date: ${stale.join(', ')}\n` +
      `Their source changed without the rule being regenerated. ` +
      `Run \`yarn build:rules\`.`,
  );
  process.exit(1);
}
console.log(check ? 'stock rules up to date' : 'stock rules written');
