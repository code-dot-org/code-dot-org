// Which buttons the gamepad under the preview shows: a D-pad for the arrows
// the game reads, and Jump and Action for the game's named keys
// (`rules/input`'s `jump key` and `action key`), each pressing the key the
// game binds.

import {projectRuleMetas} from '../blockly/projectModules';
import {memberValue} from '../blockly/ruleRegistry';
import {KEY_CHOICES} from '../engine/core/keys';
import {MAIN_SCREEN_PATH} from '../mainWorld';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface GamepadLayout {
  /** The arrows the game reads; absent when it reads none. */
  dpad?: Readonly<Record<Direction, boolean>>;
  /** The jump key, by our name, when anything jumps on it. */
  jump?: string;
  /** The action key, when anything uses it. */
  action?: string;
}

const MOVES_ACROSS = 'Arrow Keys#MovesAcrossTrait';
const MOVES_DOWN = 'Arrow Keys#MovesDownTrait';
const USES_JUMP = 'Input#UsesTheJumpKeyTrait';
const USES_ACTION = 'Input#UsesTheActionKeyTrait';

/** An arrow named in a key field: a handler's filter, or `key … is down`. */
const ARROW_FIELD = /"(?:FILTER0|KEY)"\s*:\s*"(up|down|left|right) arrow"/g;

const parsed = (contents: string | undefined): Record<string, unknown> => {
  try {
    const data = JSON.parse(contents ?? '');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
};

/** Every trait an actor of the project wears, those its traits require too. */
function traitsWorn(files: Readonly<Record<string, string>>): Set<string> {
  const byValue = new Map(
    projectRuleMetas({...files}).flatMap(rule =>
      rule.traits.map(trait => [memberValue(trait.ref), trait] as const),
    ),
  );
  const worn = new Set<string>();
  const visit = (value: string) => {
    if (worn.has(value)) {
      return;
    }
    worn.add(value);
    byValue.get(value)?.requires.forEach(visit);
  };
  for (const [path, contents] of Object.entries(files)) {
    if (path.endsWith('.actor')) {
      const traits = parsed(contents).traits;
      (Array.isArray(traits) ? traits : []).forEach(value => {
        if (typeof value === 'string') {
          visit(value);
        }
      });
    }
  }
  return worn;
}

/** What the game binds a named key to, or the rule's own default. */
function boundKey(
  files: Readonly<Record<string, string>>,
  setter: string,
  fallback: string,
): string {
  const rules = parsed(files[`${MAIN_SCREEN_PATH}.screen`]).rules;
  const setting = (Array.isArray(rules) ? rules : []).find(
    (one: {setter?: unknown}) => one?.setter === setter,
  ) as {value?: unknown} | undefined;
  return typeof setting?.value === 'string' && setting.value
    ? setting.value
    : fallback;
}

/** The buttons a game needs, or nothing for a game that reads none. */
export function gamepadLayout(
  files: Readonly<Record<string, string>>,
): GamepadLayout | undefined {
  const worn = traitsWorn(files);
  const arrows = new Set<string>();
  if (worn.has(MOVES_ACROSS)) {
    arrows.add('left').add('right');
  }
  if (worn.has(MOVES_DOWN)) {
    arrows.add('up').add('down');
  }
  // Not a rule's own source: a rule reads keys for whoever wears its traits,
  // which the traits above already answer.
  const all = Object.entries(files)
    .filter(([path]) => !path.endsWith('.rule'))
    .map(([, contents]) => contents)
    .join('\n');
  for (const match of all.matchAll(ARROW_FIELD)) {
    arrows.add(match[1]);
  }
  const layout: GamepadLayout = {
    ...(arrows.size
      ? {
          dpad: {
            up: arrows.has('up'),
            down: arrows.has('down'),
            left: arrows.has('left'),
            right: arrows.has('right'),
          },
        }
      : {}),
    ...(worn.has(USES_JUMP) || all.includes('world_on_Input_TheJumpKeyIs')
      ? {jump: boundKey(files, 'world_set_Input_JumpKeyProperty', 'space')}
      : {}),
    ...(worn.has(USES_ACTION) ||
    all.includes('world_on_Input_TheActionKeyIsPressedEvent')
      ? {action: boundKey(files, 'world_set_Input_ActionKeyProperty', 'e')}
      : {}),
  };
  return layout.dpad || layout.jump || layout.action ? layout : undefined;
}

/** A key as a keyboard's own label says it: `Space`, `E`, `Down Arrow`. */
export const keyLabel = (key: string): string => {
  const label = KEY_CHOICES.find(([, value]) => value === key)?.[0] ?? key;
  return label.replace(/\b\w/g, letter => letter.toUpperCase());
};

/** Where a direction points on the screen, y downward. */
const POINTS: Readonly<Record<Direction, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

/**
 * The arrow a joystick dragged by (`dx`, `dy`) holds, of those the game
 * reads; nothing inside the middle, or for a drag no lit arrow is near.
 * With all four lit each takes a quarter of the circle, so the nearest
 * arrow wins; with two, a drag straight across them holds neither.
 */
export function stickDirection(
  dx: number,
  dy: number,
  radius: number,
  lit: Readonly<Record<Direction, boolean>>,
): Direction | undefined {
  const length = Math.hypot(dx, dy);
  if (length < radius * 0.3) {
    return undefined;
  }
  let best: Direction | undefined;
  let nearest = 0.2;
  for (const [direction, [x, y]] of Object.entries(POINTS) as Array<
    [Direction, readonly [number, number]]
  >) {
    const along = (dx * x + dy * y) / length;
    if (lit[direction] && along > nearest) {
      nearest = along;
      best = direction;
    }
  }
  return best;
}
