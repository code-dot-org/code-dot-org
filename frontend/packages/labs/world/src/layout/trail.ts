// The way back to a mode's own page: the steps from the screen or actor a
// mode has open to what is open inside it, which the breadcrumb draws
// (specs/SHELL_PLAN.md, step 1 and "Modes").
//
// The trail follows the active file rather than being told where the learner
// went. Every way of opening a file already ends in `activateFile` — the
// file acts' `open`, a block naming a module, the scene editor's Open, Show me — so
// watching that one fact keeps the trail right without any of them knowing it
// exists.

/**
 * A placed actor's code, or the Screen's or Scene's own, open in its file; or
 * an actor's code, open from the Actor Editor (`code`); or one of its own
 * events or blocks, being designed there (`member`, by the member's id); or
 * one of a rule's traits, open in the Rule Editor (`trait`, by its name).
 */
export type ScriptStep =
  | {kind: 'placement'; id: string}
  | {kind: 'scene'}
  | {kind: 'code'}
  /** …from a trait, when a rule's: the trail goes back to it. */
  | {kind: 'member'; id: string; trait?: string}
  | {kind: 'trait'; id: string}
  /** …and a step, a rule's by its owner and place (`ruleSteps`), an actor's by its place (`actorSteps`). */
  | {kind: 'step'; id: string; trait?: string}
  /** …and a trait's reaction, by its trait and place (`ruleReactions`). */
  | {kind: 'reaction'; id: string; trait: string}
  /** An actor's drawing (`actorDrawing`). */
  | {kind: 'drawing'};

/** One step: a file, or a script open within it. */
export interface TrailStep {
  fileId: string;
  script?: ScriptStep;
}

export type Trail = readonly TrailStep[];

const sameScript = (a?: ScriptStep, b?: ScriptStep): boolean =>
  a?.kind === b?.kind &&
  (!('id' in (a ?? {})) || (a as {id: string}).id === (b as {id: string}).id);

/** Whether two trails are the same steps. */
export const sameTrail = (a: Trail, b: Trail): boolean =>
  a.length === b.length &&
  a.every(
    (step, at) =>
      step.fileId === b[at].fileId && sameScript(step.script, b[at].script),
  );

/** What a top step's editor is a mode of. */
export type Mode = 'screens' | 'scenes' | 'actors' | 'rules' | 'effects';

const MODE_OF_EXTENSION: Readonly<Record<string, Mode>> = {
  screen: 'screens',
  scene: 'scenes',
  world: 'screens',
  actor: 'actors',
  rule: 'rules',
  effect: 'effects',
};

const extensionOf = (name: string | undefined): string =>
  /\.([^.]+)$/.exec(name ?? '')?.[1] ?? '';

/**
 * Whether a file is a TOP step: a page a mode opens on, with its own header
 * and no way back to offer, which the trail therefore starts again at. A
 * screen or a world is the Screens mode's; a scene, an actor, a rule and an
 * effect are each their own mode's.
 */
export const isTopFile = (name: string | undefined): boolean =>
  extensionOf(name) in MODE_OF_EXTENSION;

/** The mode a top step's file belongs to. */
export const modeOf = (name: string | undefined): Mode =>
  MODE_OF_EXTENSION[extensionOf(name)] ?? 'screens';

/**
 * Whether the trail is still on its page: its one step, or a rule's trait
 * chosen in the Rule Editor's own panel, which is the page showing more of
 * itself rather than something opened inside it. With `codeIsAView`, as on
 * an actor, the page's own code is also the page, switched to from its header.
 */
export const onItsPage = (trail: Trail, codeIsAView = false): boolean =>
  trail.length > 0 &&
  trail
    .slice(1)
    .every(
      step =>
        step.fileId === trail[0].fileId &&
        (step.script?.kind === 'trait' ||
          (codeIsAView && step.script?.kind === 'code')),
    );

/** Whether a top file's code is a view of its page rather than a step past it. */
export const codeIsAViewOf = (name: string | undefined): boolean =>
  extensionOf(name) === 'actor';

/**
 * The trail once `activeId` is the file in front.
 *
 * A TOP file (`isTop`) starts the trail again: it is a mode's own page, and
 * its header, not the breadcrumb, is the way between them. Any other file is
 * a new step after the last, unless it is already on the trail, which cuts
 * the trail back to it. Steps whose files are gone (`exists`) are dropped
 * first, and a trail left empty starts at the entry. The same trail is
 * returned when nothing changed, so a caller holding it in state does not
 * render again.
 */
export function follow(
  trail: Trail,
  activeId: string | undefined,
  entryId: string | undefined,
  exists: (fileId: string) => boolean = () => true,
  isTop: (fileId: string) => boolean = () => false,
): Trail {
  let next: TrailStep[] = trail.filter(step => exists(step.fileId));
  if (next.length === 0 && entryId) {
    next = [{fileId: entryId}];
  }
  const last = next[next.length - 1];
  if (activeId && last?.fileId !== activeId) {
    const at = next.findIndex(step => step.fileId === activeId && !step.script);
    next =
      at >= 0
        ? next.slice(0, at + 1)
        : isTop(activeId)
          ? [{fileId: activeId}]
          : [...next, {fileId: activeId}];
  }
  return sameTrail(next, trail) ? trail : next;
}

/**
 * The script open in `fileId`, when it is the last step: a script is only
 * open while it is what the learner is looking at.
 */
export function scriptOf(trail: Trail, fileId: string): ScriptStep | null {
  const last = trail[trail.length - 1];
  return last?.fileId === fileId && last.script ? last.script : null;
}

/**
 * The trail with `script` open in `fileId`, or closed when it is null. A
 * script replaces any other open in the same file: they are not nested,
 * except that a member or a step opened from a trait has the trait before
 * it.
 */
export function withScript(
  trail: Trail,
  fileId: string,
  script: ScriptStep | null,
): Trail {
  const at = trail.findIndex(step => step.fileId === fileId && !step.script);
  if (at < 0) {
    return trail;
  }
  const kept = trail.slice(0, at + 1);
  const from: TrailStep[] =
    (script?.kind === 'member' ||
      script?.kind === 'step' ||
      script?.kind === 'reaction') &&
    script.trait
      ? [{fileId, script: {kind: 'trait', id: script.trait}}]
      : [];
  return script ? [...kept, ...from, {fileId, script}] : kept;
}
