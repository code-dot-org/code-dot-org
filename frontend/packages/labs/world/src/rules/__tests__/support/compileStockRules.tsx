// Running the rules that actually ship, in a test.
//
// Nothing else in the suite does. The engine's tests use reimplementations
// (`engine/__tests__/fixtures/gravityRule` and friends) which are honest
// vehicles for engine machinery and are NOT the rules a learner imports; the
// rule tests parse a `.rule` and assert on its metadata, which says what a rule
// declares rather than what it does. So a rule could declare everything
// correctly, generate correct-looking code, and crash on its first frame —
// which is exactly what Steering did, through 2000 passing tests, until a spike
// ran it.
//
// This closes that gap. A stock rule is Blockly JSON; the headless generator
// turns it into a module, so this needs a DOM and runs under jsdom like any
// other component test.
//
// HOW THE MODULE IS LOADED, and what it costs. The generated module is ESM that
// imports `world-lab` and its sibling rules by path. Rather than stand up a
// loader, each is rewritten into a function body: the engine is injected,
// siblings are read from what was compiled before, and the exports are
// collected on the way out. That is a text transform over generated code, so it
// is tied to the shape the generator emits — a new import form would need a
// line here. The alternative was esbuild in the test path, which is the
// sandbox's job and a great deal more machinery for the same answer.
//
// The ORDER of `sources` is the dependency order: a rule is evaluated against
// the ones before it.

import {render} from '@testing-library/react';
import {createRef} from 'react';

import BlocklyGenerator, {
  type BlocklyGeneratorHandle,
} from '../../../blockly/BlocklyGenerator';
import {parseRuleMeta} from '../../../blockly/ruleMeta';
import {registerProjectRules} from '../../../blockly/ruleRegistry';
import * as WorldLab from '../../../engine';
import {
  arrowsRule,
  boundsRule,
  cameraConfinedRule,
  cameraDeadzoneRule,
  cameraEaseRule,
  cameraFollowRule,
  cameraRule,
  carryRule,
  climbRule,
  collectRule,
  collisionsRule,
  conversationRule,
  speechRule,
  dragRule,
  driveRule,
  expiresRule,
  goalsRule,
  gesturesRule,
  gravityRule,
  gridRule,
  healthRule,
  historyRule,
  inputRule,
  inventoryRule,
  jetpackRule,
  jumpRule,
  kartRule,
  motionRule,
  mouseRule,
  pathRule,
  patrolRule,
  routesRule,
  scoreRule,
  zapsRule,
  isSolidRule,
  solidRule,
  spawnerRule,
  steeringRule,
  stompingRule,
  surfacesRule,
  turningRule,
  flappingRule,
  prowlingRule,
  diggingRule,
  switchesRule,
  tabNavigationRule,
  teleportRule,
  timeRule,
  turnMovesRule,
  turnsRule,
  wrapRule,
} from '../../stock/all';

export type RuleModule = Record<string, unknown>;

/**
 * Turn one generated module into a value, given the ones it imports.
 *
 * Exported because compiling a whole PROJECT needs the same trick on `.actor`
 * and `.screen` modules (`__tests__/support/compileProject`), and the rewrite
 * is tied to the shape the generator emits — one copy of that coupling is
 * enough.
 */
export function evaluate(
  js: string,
  modules: Record<string, RuleModule>,
  /**
   * The object to export into, when the caller registered it beforehand so
   * that a module evaluated earlier in a cycle can reach it (`compileProject`).
   */
  exports: RuleModule = {},
): RuleModule {
  const exported = [...js.matchAll(/^export const (\w+)/gm)].map(m => m[1]);
  const body = js
    // The engine, injected rather than imported. Both forms appear.
    .replace(/^import \* as WorldLab from ['"]world-lab['"];$/gm, '')
    .replace(
      /^import \{([^}]*)\} from ['"]world-lab['"];$/gm,
      'const {$1} = WorldLab;',
    )
    // Siblings, read out of what was compiled before this.
    //
    // `A as B` BECOMES `A: B`, which is the same rename one line down in
    // destructuring. Every named import carries one now: an export name says
    // what a member is called and not who declared it, so two files exporting
    // `GoAction` collide, and the generator imports each under the name its
    // block type carries instead (`domainBlocks.refCode`). Without this the
    // harness turns that into `const {GoAction as ActorsFoo_GoAction} = …` and
    // fails with `Unexpected identifier 'as'` — which is a fault in the
    // harness reading like a fault in the generated code.
    .replace(
      /^import \{([^}]*)\} from ['"]([^'"]*)['"];$/gm,
      (_, names: string, from: string) =>
        names
          .split(',')
          .map(name => name.trim())
          .filter(Boolean)
          .map(name => {
            const [theirs, ours = theirs] = name.split(/\s+as\s+/);
            return `__bind(${JSON.stringify(ours)}, ${JSON.stringify(from)}, ${JSON.stringify(theirs)});`;
          })
          .join('\n'),
    )
    .replace(
      /^import (\w+) from ['"]([^'"]*)['"];$/gm,
      'const $1 = __modules["$2"].default;',
    )
    .replace(/^export default (.*);$/m, '__exports.default = $1;')
    // `export {…};`, which a rule with nothing to read emits as `export {};`.
    // The comment above says a new form needs a line here; this is that line.
    .replace(/^export \{([^}]*)\};$/gm, (_, names: string) =>
      names
        .split(',')
        .map(name => name.trim())
        .filter(Boolean)
        .map(name => `__exports.${name} = ${name};`)
        .join('\n'),
    )
    .replace(/^export const (\w+)/gm, 'const $1');
  const collect = exported
    .map(name => `__exports.${name} = ${name};`)
    .join('\n');
  // LIVE BINDINGS for what a module imports from another, which is what the
  // real bundle gives them. An actor file that reads the game's own state
  // imports `screens/main`, and the Main Screen imports every actor it places:
  // a cycle, and the actor is evaluated first. Destructured at that moment the
  // import is `undefined` for good; read through a getter when a handler runs
  // it is whatever the Main Screen exported. So each named import becomes a
  // getter on a scope object, and the body runs inside `with` over it — the one
  // construct that resolves an identifier late. `new Function` is sloppy mode,
  // which `with` needs.
  const imports: Record<string, unknown> = {};
  const bind = (ours: string, from: string, theirs: string) =>
    Object.defineProperty(imports, ours, {
      get: () => modules[from]?.[theirs],
      configurable: true,
    });
  return new Function(
    'WorldLab',
    '__modules',
    '__exports',
    '__imports',
    '__bind',
    `with (__imports) {\n${body}\n${collect}\n}\nreturn __exports;`,
  )(WorldLab, modules, exports, imports, bind) as RuleModule;
}

/**
 * Compile stock rules to modules, in the order given.
 *
 * The order IS the dependency order: a rule is evaluated against the ones
 * before it, so `rules/gravity` has to come after `rules/motion`.
 */
export async function compileStockRules(
  sources: Record<string, string>,
): Promise<Record<string, RuleModule>> {
  const metas = Object.entries(sources).map(
    ([path, contents]) => parseRuleMeta(path, contents)!,
  );
  registerProjectRules(metas);
  const ref = createRef<BlocklyGeneratorHandle>();
  render(<BlocklyGenerator ref={ref} projectRules={metas} />);
  await new Promise(resolve => setTimeout(resolve, 50));

  const modules: Record<string, RuleModule> = {};
  for (const [path, contents] of Object.entries(sources)) {
    modules[path] = evaluate(
      ref.current!.generate(contents, `${path}.rule`),
      modules,
    );
  }
  return modules;
}

/**
 * Every stock rule, by the path a demo names it with, in DEPENDENCY ORDER.
 *
 * One list, shared by everything that compiles rules — the behavior tests and
 * the demo recorder. Each kept its own until each in turn compiled a subset and
 * met "Cannot read properties of undefined" the moment a demo asked for a rule
 * that list had not heard of. Compiling one nobody wants costs milliseconds;
 * two lists cost that bug twice.
 */
export const ALL_STOCK_SOURCES: Record<string, string> = {
  // Before Jumping, which jumps on its jump key.
  'rules/input': inputRule,
  'rules/motion': motionRule,
  'rules/collisions': collisionsRule,
  'rules/isSolid': isSolidRule,
  'rules/solid': solidRule,
  'rules/gravity': gravityRule,
  'rules/jump': jumpRule,
  'rules/jetpack': jetpackRule,
  'rules/steering': steeringRule,
  'rules/path': pathRule,
  'rules/patrol': patrolRule,
  'rules/routes': routesRule,
  // Before Grid, which asks about its two traits.
  'rules/bounds': boundsRule,
  'rules/grid': gridRule,
  'rules/carry': carryRule,
  'rules/collect': collectRule,
  'rules/inventory': inventoryRule,
  'rules/health': healthRule,
  // After Health, whose sparing it asks for.
  'rules/stomping': stompingRule,
  'rules/time': timeRule,
  'rules/spawner': spawnerRule,
  'rules/drag': dragRule,
  'rules/expires': expiresRule,
  'rules/wrap': wrapRule,
  'rules/zaps': zapsRule,
  'rules/arrows': arrowsRule,
  // After Input: its arrow-key trait needs one.
  'rules/climb': climbRule,
  'rules/surfaces': surfacesRule,
  'rules/turning': turningRule,
  // After Climbing: it takes ladders with the same trait a player does.
  'rules/prowling': prowlingRule,
  'rules/flapping': flappingRule,
  'rules/teleport': teleportRule,
  'rules/switches': switchesRule,
  'rules/digging': diggingRule,
  'rules/drive': driveRule,
  'rules/kart': kartRule,
  'rules/mouse': mouseRule,
  // Needs nothing either: it reads the button edges off the World rather than
  // through Mouse's events, because an event is a tick late and a drag that
  // lags the finger by a frame is a broken drag.
  'rules/gestures': gesturesRule,
  // Needs nothing: a screen is a scene, and loading one is the world's own.
  // Needs nothing: it reads the keyboard's edges straight off the World, the
  // way Input does, rather than through another rule's events.
  'rules/tabNavigation': tabNavigationRule,
  'rules/conversation': conversationRule,
  'rules/speech': speechRule,
  'rules/score': scoreRule,
  'rules/goals': goalsRule,
  'rules/history': historyRule,
  'rules/turns': turnsRule,
  // After Grid and Turns, between which it stands.
  'rules/turnMoves': turnMovesRule,
  'rules/camera': cameraRule,
  'rules/cameraFollow': cameraFollowRule,
  'rules/cameraEase': cameraEaseRule,
  'rules/cameraDeadzone': cameraDeadzoneRule,
  'rules/cameraConfined': cameraConfinedRule,
};
