// Whether a game does what a quest asks. A pure function of the quest, the
// game as read from its files, and what has run (specs/QUESTS_PLAN.md).

import type {RunCount} from '../engine/core/World';

import type {Game, GameKind} from './game';
import type {Evidence, GameCondition, KindCondition, Quest} from './types';

export function kindIs(kind: GameKind, condition: KindCondition): boolean {
  if ('wears' in condition) {
    return kind.traits.has(condition.wears);
  }
  if ('placed' in condition) {
    return kind.placed >= condition.placed;
  }
  if ('all' in condition) {
    return condition.all.every(one => kindIs(kind, one));
  }
  if ('any' in condition) {
    return condition.any.some(one => kindIs(kind, one));
  }
  return !kindIs(kind, condition.not);
}

export function gameIs(game: Game, condition: GameCondition): boolean {
  if ('kind' in condition) {
    return game.kinds.some(kind => kindIs(kind, condition.kind));
  }
  if ('block' in condition) {
    return game.blocks.some(block => block.type === condition.block);
  }
  if ('all' in condition) {
    return condition.all.every(one => gameIs(game, one));
  }
  return condition.any.some(one => gameIs(game, one));
}

/** Each role's kind, in one way of filling them. */
type Cast = Readonly<Record<string, GameKind>>;

function holds(
  evidence: Evidence,
  cast: Cast,
  game: Game,
  runs: readonly RunCount[],
): boolean {
  if ('has' in evidence) {
    const kind = cast[evidence.has];
    return Boolean(kind) && kind.placed >= (evidence.placed ?? 0);
  }
  if ('block' in evidence) {
    const {type, under, names = []} = evidence.block;
    const types = typeof type === 'string' ? [type] : type;
    return game.blocks.some(
      block =>
        types.includes(block.type) &&
        (!under || block.under.includes(under)) &&
        names.every(role => cast[role] && block.names.has(cast[role].id)),
    );
  }
  if ('sceneEffect' in evidence) {
    return (game.sceneEffects ?? 0) > 0;
  }
  const {what, owner, id, on = [], times = 1} = evidence.ran;
  let count = 0;
  for (const run of runs) {
    if (
      run.what === what &&
      run.owner === owner &&
      run.id === id &&
      on.every((role, at) => role === null || run.kinds[at] === cast[role]?.id)
    ) {
      count += run.count;
    }
  }
  return count >= times;
}

/** Every way of giving the game's kinds to the roles, no kind twice. */
function* casts(
  roles: readonly [string, KindCondition][],
  game: Game,
  taken: Cast = {},
): Generator<Cast> {
  if (roles.length === 0) {
    yield taken;
    return;
  }
  const [[role, condition], ...rest] = roles;
  const used = new Set(Object.values(taken).map(kind => kind.id));
  for (const kind of game.kinds) {
    if (!used.has(kind.id) && kindIs(kind, condition)) {
      yield* casts(rest, game, {...taken, [role]: kind});
    }
  }
}

export interface Judgement {
  /** How many steps are ticked, from the first: step N needs 1 to N-1. */
  ticked: number;
  complete: boolean;
}

/**
 * The most steps, from the first, that one way of filling the roles
 * satisfies together.
 */
export function judge(
  quest: Quest,
  game: Game,
  runs: readonly RunCount[],
): Judgement {
  let ticked = 0;
  for (const cast of casts(Object.entries(quest.roles), game)) {
    let met = 0;
    while (
      met < quest.steps.length &&
      holds(quest.steps[met], cast, game, runs)
    ) {
      met++;
    }
    ticked = Math.max(ticked, met);
    if (ticked === quest.steps.length) {
      break;
    }
  }
  return {ticked, complete: ticked === quest.steps.length};
}
