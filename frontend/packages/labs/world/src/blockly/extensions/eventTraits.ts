// The warning on an event hat that names a kind lacking the trait the event
// needs (specs/EVENT_TRAITS.md): `when ⟨Player⟩ collects ⟨Rock⟩` where the
// Rock cannot be collected, or `collects` in the Rock's own file. The hat
// can never fire, and the dropdowns no longer offer the kind, so the block
// says why on its own face.
//
// Refreshed on the hat's own changes and when the project changes, for the
// reason `missingRule` is: a trait taken off in another file is no event on
// this workspace.

import type {Block} from 'blockly';
import * as Blockly from 'blockly/core';

import {defineExtension, type Extension} from '@code-dot-org/blockly';

import {editingActorModule} from '../editingRule';
import {subjectKindOf, subjectTraitOf} from '../eventSubject';
import {kindName, kindWears} from '../moduleOptions';
import {traitOfValue} from '../traitOptions';

import {addOnChange} from './onChange';

export const EVENT_TRAITS_EXTENSION = 'world_event_traits_warning';

/** The trait each actor filter of a hat needs, by hat type and field. */
const filterTraits = new Map<string, Map<string, string>>();

/**
 * Say what a hat's actor filter needs, or that it needs nothing: a hat is
 * defined again whenever its rule changes, and a learner may take a trait
 * off a value as well as put one on.
 */
export function registerFilterTrait(
  blockType: string,
  field: string,
  trait: string | undefined,
): void {
  const fields = filterTraits.get(blockType) ?? new Map<string, string>();
  if (trait) {
    fields.set(field, trait);
  } else {
    fields.delete(field);
  }
  filterTraits.set(blockType, fields);
}

/** The trait one actor filter of a hat needs, if it needs one. */
export const filterTraitOf = (
  blockType: string,
  field: string,
): string | undefined => filterTraits.get(blockType)?.get(field);

/**
 * A trait as a person says it: its author's name for it, where the rules in
 * play declare it, else its export spelled out (`CanBeCollectedTrait`).
 */
export const traitWords = (trait: string): string =>
  traitOfValue(trait)?.name ??
  (trait.split('#').pop() ?? trait)
    .replace(/Trait$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2');

/** What is wrong with this hat's kinds, if anything. */
export function eventTraitProblem(block: Block): string | undefined {
  const lacking = (kind: string | undefined, trait: string | undefined) =>
    kind && trait && !kindWears(kind, trait)
      ? `${kindName(kind)} does not have “${traitWords(trait)}”, so this never happens. Give it that trait, or pick another.`
      : undefined;
  const subject = subjectKindOf(block) ?? editingActorModule(block);
  return (
    lacking(subject, subjectTraitOf(block.type)) ??
    [...(filterTraits.get(block.type) ?? new Map<string, string>())]
      .map(([field, trait]) =>
        lacking(
          (block.getFieldValue(field) as string | null) || undefined,
          trait,
        ),
      )
      .find(Boolean)
  );
}

function syncWarning(block: Block): void {
  block.setWarningText?.(
    eventTraitProblem(block) ?? null,
    EVENT_TRAITS_EXTENSION,
  );
}

/** Re-check every hat on a workspace, for when the project changed. */
export function refreshEventTraitWarnings(
  workspace: Blockly.WorkspaceSvg | null | undefined,
): void {
  for (const block of workspace?.getAllBlocks(false) ?? []) {
    if (subjectTraitOf(block.type) || filterTraits.get(block.type)?.size) {
      syncWarning(block);
    }
  }
}

export const eventTraitsExtension: Extension = defineExtension(
  EVENT_TRAITS_EXTENSION,
  {
    extension() {
      const block = this as unknown as Block;
      syncWarning(block);
      addOnChange(block, event => {
        const change = event as Blockly.Events.BlockChange;
        if (
          (event.type === Blockly.Events.BLOCK_CHANGE &&
            change.blockId === block.id &&
            change.element === 'field') ||
          event.type === Blockly.Events.FINISHED_LOADING
        ) {
          syncWarning(block);
        }
      });
    },
  },
);
