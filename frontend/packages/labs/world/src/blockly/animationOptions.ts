// The `world_play_animation` dropdown lists the animations of the actor whose
// file it is in — its Main and the rest, kept on it (specs/ANIMATION_PLAN.md)
// — and then the other kinds'. There are no
// built-in animations to play: an animation is frames of an image, both of them
// files, and a project draws only what it holds. The last row is how you get
// more (`(import…)`, appearance/stock).
//
// Blockly JSON dropdowns take static options, so — like Music Lab's effect
// dropdowns — an extension swaps the field's `menuGenerator_` for one that reads
// this module's registry, which the lab refreshes from the project sources
// (WorldRuntimeContext) before the editor loads or the generator runs.

import {Blockly, defineExtension, type Extension} from '@code-dot-org/blockly';

import {actorAbout} from './actorAbout';
import {editingActorModule} from './editingRule';
import {actorParentOf, bindLiveOptions, orNone} from './moduleOptions';

/** Each kind's own animations, by its module path. */
let kindAnimations: Readonly<Record<string, readonly string[]>> = {};

/** Replace what each kind's own animations are called. */
export function setKindAnimations(
  byKind: Readonly<Record<string, readonly string[]>>,
): void {
  kindAnimations = byKind;
}

/**
 * Current `[label, id]` options: the animations of the kind whose file the
 * block is in, then every other kind's by name.
 *
 * The others are offered because the block plays on any actor: a screen
 * plays a Portrait's Enters, and a file that is no actor's has none of its
 * own. The value is the name alone, since the engine finds it on the kind
 * of whichever actor it is played on; two kinds with a Hit are one row.
 *
 * With nothing defined the list is "(no animations yet)", whose value is
 * empty, so a fresh block stays unfinished and generates nothing until
 * somebody chooses. There is no import row: an animation is added to an actor
 * in the Actor Editor (specs/ANIMATION_PLAN.md).
 */
export function animationOptions(kind?: string): Array<[string, string]> {
  const own = kind ? (kindAnimations[kind] ?? []) : [];
  const others = Object.entries(kindAnimations)
    .filter(([path]) => path !== kind)
    .flatMap(([, names]) => names)
    .sort((a, b) => a.localeCompare(b));
  const names = [...new Set([...own, ...others])];
  return orNone(
    names.map((name): [string, string] => [name, name]),
    '(no animations yet)',
  );
}

/** The blocks that stand for an actor whose kind is read from where they sit. */
const STANDS_FOR: Record<string, 'this' | 'subject' | 'object'> = {
  world_this_actor: 'this',
  world_subject_actor: 'subject',
  world_object_actor: 'object',
};

/**
 * The kind of the actor a block's ACTOR socket holds, where the blocks say:
 * `this actor` and its two cousins by where they sit (`actorAbout`), and a
 * block that names a kind in a field of its own, such as `the ⟨Portrait⟩`.
 */
export function targetKind(block: Blockly.Block): string | undefined {
  const target = block.getInputTargetBlock('ACTOR');
  if (!target) {
    return undefined;
  }
  const which = STANDS_FOR[target.type];
  if (which) {
    return actorAbout(target as never, which)?.type;
  }
  const named = target.getFieldValue('ACTOR');
  return typeof named === 'string' && named.includes('/') ? named : undefined;
}

/** A kind's animations and those of what it acts like, its own first. */
function inheritedAnimations(kind: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (
    let at: string | undefined = kind;
    at && !seen.has(at);
    at = actorParentOf(at)
  ) {
    seen.add(at);
    names.push(...(kindAnimations[at] ?? []));
  }
  return [...new Set(names)];
}

/**
 * What a `play animation` block offers (specs/ANIMATION_EDITOR_PLAN.md,
 * step 8): the animations of the kind it plays on, where the blocks say
 * which kind that is and it has any; every kind's otherwise.
 *
 * `chosen` is kept in the list: a block that names an animation its target
 * no longer has still shows the name, and playing it does nothing.
 */
export function playAnimationOptions(
  block: Blockly.Block | null | undefined,
  chosen?: string | null,
): Array<[string, string]> {
  const kind = block ? targetKind(block) : undefined;
  const own = kind ? inheritedAnimations(kind) : [];
  if (!own.length) {
    return animationOptions(block ? editingActorModule(block) : undefined);
  }
  const names = chosen && !own.includes(chosen) ? [...own, chosen] : own;
  return names.map((name): [string, string] => [name, name]);
}

export const ANIMATION_OPTIONS_EXTENSION = 'world_animation_options';

/** Make a block's `ANIMATION` dropdown reflect the live animation registry. */
export const animationOptionsExtension: Extension = defineExtension(
  ANIMATION_OPTIONS_EXTENSION,
  {
    extension() {
      const field = this.getField('ANIMATION') as Blockly.FieldDropdown | null;
      if (!field) {
        return;
      }
      // Point the menu at the live registry so the dropdown reflects the
      // project's animations, not the static fallback — and the label too:
      // Blockly resolves that against a cached list and leaves it alone on a
      // miss, so a block loaded before its animation was registered kept
      // whatever name it had (blockly/moduleOptions).
      // …and this actor's own first, when the block is in an actor's file.
      bindLiveOptions(field, () =>
        playAnimationOptions(this, field.getValue()),
      );
    },
  },
);
