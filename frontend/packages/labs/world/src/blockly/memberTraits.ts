// What a rule's block needs of the actors it names (specs/EVENT_TRAITS.md,
// "Blocks"): `spends a ⟨Key⟩ on ⟨this actor⟩` spends only what can be carried,
// out of a bag only a carrier has. The kind dropdown offers only kinds that
// wear the trait, the subject starts as whichever of the event's actors does,
// and a block naming a kind that does not says so on its face.

import type {Block} from 'blockly';
import * as Blockly from 'blockly/core';

import {defineExtension, type Extension} from '@code-dot-org/blockly';

import {actorAbout, kindFilterField} from './actorAbout';
import {subjectTraitOf} from './eventSubject';
import {filterTraitOf, traitWords} from './extensions/eventTraits';
import {addOnChange, isStructuralChange} from './extensions/onChange';
import {
  actorFieldOptions,
  actorOptionsWearing,
  kindName,
  kindWearsKnown,
  liveDropdown,
  type DropdownOptions,
} from './moduleOptions';
import {traitOfValue} from './traitOptions';

export const MEMBER_TRAITS_EXTENSION = 'world_member_traits_warning';

/** The input a member block's subject goes in. */
const SUBJECT_INPUT = 'ACTOR';

const subjectTraits = new Map<string, string>();
const argTraits = new Map<string, Map<string, string>>();

/** Say what a member block's subject wears, or that it need wear nothing. */
export function registerMemberSubject(
  blockType: string,
  trait: string | undefined,
): void {
  // A block is defined again when its rule changes: what it said before of
  // its arguments, some of which may be gone, is dropped with it.
  argTraits.delete(blockType);
  if (trait) {
    subjectTraits.set(blockType, trait);
  } else {
    subjectTraits.delete(blockType);
  }
}

/**
 * Say what one argument of a member block wears, or nothing: a kind, in the
 * field of that name, or an actor, in the socket of that name.
 */
export function registerMemberArg(
  blockType: string,
  field: string,
  trait: string | undefined,
): void {
  const fields = argTraits.get(blockType) ?? new Map<string, string>();
  if (trait) {
    fields.set(field, trait);
  } else {
    fields.delete(field);
  }
  argTraits.set(blockType, fields);
}

export const memberSubjectTrait = (blockType: string): string | undefined =>
  subjectTraits.get(blockType);

/** Whether wearing `worn` is wearing `trait`: itself, or one it requires. */
const brings = (worn: string | undefined, trait: string): boolean => {
  const seen = new Set<string>();
  const visit = (one: string): boolean => {
    if (one === trait) {
      return true;
    }
    if (seen.has(one)) {
      return false;
    }
    seen.add(one);
    return (traitOfValue(one)?.requires ?? []).some(visit);
  };
  return worn !== undefined && visit(worn);
};

type Role = 'this' | 'subject' | 'object';

const ROLE_OF: Readonly<Record<string, Role>> = {
  world_this_actor: 'this',
  world_subject_actor: 'subject',
  world_object_actor: 'object',
};

/** The hat a block sits under, if it sits under one. */
const hatOver = (block: Block): Block | undefined => {
  const root = block.getRootBlock?.();
  return root && root !== block && root.type?.startsWith('world_on_')
    ? root
    : undefined;
};

/**
 * Whether the actor in `role`, where `block` sits, wears `trait`: by its
 * kind where the surroundings name one, else by what the event promises of
 * it. Undefined where neither says.
 */
const roleWears = (
  block: Block,
  role: Role,
  trait: string,
): boolean | undefined => {
  const kind = actorAbout(block as never, role)?.type;
  if (kind) {
    return kindWearsKnown(kind, trait);
  }
  const hat = hatOver(block);
  if (!hat) {
    return undefined;
  }
  if (role === 'object') {
    const field = kindFilterField(hat.type);
    return field && brings(filterTraitOf(hat.type, field), trait)
      ? true
      : undefined;
  }
  // `this actor` under a hat is who the event happened to, its subject.
  return brings(subjectTraitOf(hat.type), trait) ? true : undefined;
};

/**
 * The shadow a member block's subject starts as: `usual`, unless that actor
 * is not known to wear what the block needs and the event's other one is.
 */
export function subjectWearing(block: Block, usual: string): string {
  return chosenWearing(block, subjectTraits.get(block.type), usual);
}

function chosenWearing(
  block: Block,
  trait: string | undefined,
  usual: string,
): string {
  if (!trait) {
    return usual;
  }
  const hat = hatOver(block);
  const role = ROLE_OF[usual];
  if (!trait || !hat || !role || !kindFilterField(hat.type)) {
    return usual;
  }
  return roleWears(block, role, trait) !== true &&
    roleWears(block, 'object', trait) === true
    ? 'world_object_actor'
    : usual;
}

/** The kind the block in a socket names, where it names one. */
const kindIn = (block: Block, input: string): string | undefined => {
  const held = block.getInputTargetBlock?.(input);
  if (!held) {
    return undefined;
  }
  if (held.type === 'world_actor_kind') {
    return (held.getFieldValue('ACTOR') as string | null) || undefined;
  }
  const role = ROLE_OF[held.type];
  return role ? actorAbout(held as never, role)?.type : undefined;
};

/** What is wrong with the kinds this block names, if anything. */
export function memberTraitProblem(block: Block): string | undefined {
  const lacking = (kind: string | undefined, trait: string | undefined) =>
    kind && trait && kindWearsKnown(kind, trait) === false
      ? `${kindName(kind)} does not have “${traitWords(trait)}”, which this needs. Give it that trait, or pick another.`
      : undefined;
  return (
    lacking(kindIn(block, SUBJECT_INPUT), subjectTraits.get(block.type)) ??
    [...(argTraits.get(block.type) ?? new Map<string, string>())]
      .map(([name, trait]) =>
        lacking(
          block.getField(name)
            ? (block.getFieldValue(name) as string | null) || undefined
            : kindIn(block, name),
          trait,
        ),
      )
      .find(Boolean)
  );
}

/**
 * Start each actor argument as whichever of the event's actors wears what
 * it needs. Only a shadow is changed: a block put there is an answer given.
 */
function reseedArgs(block: Block): void {
  for (const [name, trait] of argTraits.get(block.type) ?? []) {
    const connection = block.getInput(name)?.connection;
    const current = connection?.targetBlock();
    if (!connection || !current?.isShadow() || !ROLE_OF[current.type]) {
      continue;
    }
    const usual =
      current.type === 'world_object_actor' ? 'world_this_actor' : current.type;
    const wanted = chosenWearing(block, trait, usual);
    if (wanted !== current.type) {
      connection.setShadowState({type: wanted});
    }
  }
}

const checked = (blockType: string): boolean =>
  subjectTraits.has(blockType) || Boolean(argTraits.get(blockType)?.size);

function syncWarning(block: Block): void {
  if (block.isInFlyout) {
    return;
  }
  block.setWarningText?.(
    memberTraitProblem(block) ?? null,
    MEMBER_TRAITS_EXTENSION,
  );
}

/** Re-check every member block on a workspace, for when the project changed. */
export function refreshMemberTraitWarnings(
  workspace: Blockly.WorkspaceSvg | null | undefined,
): void {
  for (const block of workspace?.getAllBlocks(false) ?? []) {
    if (checked(block.type)) {
      syncWarning(block);
    }
  }
}

export const memberTraitsExtension: Extension = defineExtension(
  MEMBER_TRAITS_EXTENSION,
  {
    extension() {
      const block = this as unknown as Block;
      syncWarning(block);
      addOnChange(block, event => {
        if (isStructuralChange(block, event)) {
          reseedArgs(block);
        }
        // Its own fields, what is in its subject socket, and where it sits:
        // moved under another hat, `this actor` is another kind.
        if (
          event.type === Blockly.Events.BLOCK_CHANGE ||
          event.type === Blockly.Events.BLOCK_MOVE ||
          event.type === Blockly.Events.FINISHED_LOADING
        ) {
          syncWarning(block);
        }
      });
    },
  },
);

/**
 * The kinds `every ⟨kind⟩` offers: all of them, or in the subject socket of
 * a block whose subject wears a trait, the ones that wear it.
 */
export function subjectKindOptions(field?: unknown): DropdownOptions {
  const source = (
    field as {getSourceBlock?: () => Block | null} | undefined
  )?.getSourceBlock?.();
  const parent = source?.outputConnection?.targetBlock?.();
  const trait =
    parent && parent.getInputTargetBlock?.(SUBJECT_INPUT) === source
      ? subjectTraits.get(parent.type)
      : undefined;
  return trait ? actorOptionsWearing(trait, field) : actorFieldOptions(field);
}

export const subjectKindOptionsExtension = liveDropdown(
  'world_subject_kind_options',
  'ACTOR',
  subjectKindOptions,
);
