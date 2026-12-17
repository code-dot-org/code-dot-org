// Whose event a handler is (specs/EVENTS.md, "Whose event").
//
// An actor's event block says whose event it hears in words, not in a socket.
// In an actor file, and in the code one placed actor carries on a scene, it is
// always the actor the code is about: `when this actor starts falling`, and
// nothing else. A handler about another actor, kept in this one's code, is a
// handler a reader of that actor's code never finds (specs/ACTOR_SUBJECT_PLAN.md).
// In a screen's own code it is every actor of a kind: `when any ⟨Coin▾⟩ is
// clicked`.
//
// ONE STORED FIELD, `SUBJECT`: empty means this actor, a kind's module path
// means any actor of that kind. The field decides what the block says, so what
// it says follows from what is stored rather than from guessing the file while
// a block loads — the file a block is in is not known until the rest of the
// file has loaded around it. Which kind of file it is still decides two
// things: what a NEW block starts as, and whether what is stored belongs there
// (`misplacedBlocks`).

import type {Block, BlockSvg, FieldDropdown} from 'blockly';

import {defineExtension, type Extension} from '@code-dot-org/blockly';
import {localization} from '@code-dot-org/core/plugins/localization';

import {editingActorModule} from './editingRule';
import {
  actorOptionsWearing,
  bindLiveOptions,
  type DropdownOptions,
} from './moduleOptions';
import {holdsGameCode, workspaceOfBlock} from './workspaceRoots';

/** The stored field: empty for this actor, a kind's module path otherwise. */
export const SUBJECT_FIELD = 'SUBJECT';
/** The words shown for this actor, and the input that holds them. */
export const THIS_FIELD = 'SUBJECT_THIS';
export const THIS_INPUT = 'SUBJECT_THIS_INPUT';
/** The input holding the chip with the menu (`fields/kindChip`). */
export const ANY_INPUT = 'SUBJECT_ANY_INPUT';

export const EVENT_SUBJECT_EXTENSION = 'world_event_subject';

const translate = (text: string): string => localization.translate(text);

/** The trait each actor event's subject wears, by the hat's block type. */
const subjectTraits = new Map<string, string>();

export const registerSubjectTrait = (
  blockType: string,
  trait: string | undefined,
): void => {
  if (trait) {
    subjectTraits.set(blockType, trait);
  } else {
    subjectTraits.delete(blockType);
  }
};

/** The trait an event's subject wears, by its hat's block type. */
export const subjectTraitOf = (blockType: string): string | undefined =>
  subjectTraits.get(blockType);

/** The kind a handler is about, or undefined for this actor. */
export const subjectKindOf = (block: Block): string | undefined =>
  (block.getFieldValue(SUBJECT_FIELD) as string | null) || undefined;

/** Whether the block is in the game's code, asking through a flyout. */
const inGameCode = (block: Block): boolean =>
  holdsGameCode(workspaceOfBlock(block));

/** Whether the block is in an actor's code: an actor file or a placement's. */
const inActorCode = (block: Block): boolean =>
  editingActorModule(block) !== undefined;

/**
 * What the dropdown offers: the project's kinds, after an entry for the empty
 * value — `this actor` where that is the answer, and a prompt to pick one in
 * the game's code, where it is not. The empty value is always listed, so the
 * dropdown can name it, and so a handler pasted from one kind of file into the
 * other can be set right from the menu. In an actor's code the menu shows only
 * for a kind that arrived there, and offers `this actor` and that kind.
 */
export const subjectOptions = (field?: FieldDropdown): DropdownOptions => {
  const block = field?.getSourceBlock();
  const empty = block && inGameCode(block) ? '(pick a kind)' : 'this actor';
  // Only the kinds wearing the trait the event belongs to: nobody else can
  // have it happen to them (specs/EVENT_TRAITS.md).
  const kinds = actorOptionsWearing(
    block ? subjectTraits.get(block.type) : undefined,
    field,
  ).filter(([, value]) => value !== '');
  return [
    [translate(empty), ''],
    // `actorFieldOptions` says "(no actors yet)" with the empty value when
    // there are none, which here is the row above.
    ...(block && inActorCode(block)
      ? kinds.filter(([, value]) => value === subjectKindOf(block))
      : kinds),
  ];
};

const setVisible = (block: Block, input: string, visible: boolean) => {
  const held = block.getInput(input);
  if (held && held.isVisible() !== visible) {
    held.setVisible(visible);
  }
};

/**
 * Show the words that say what is stored: `this actor`, or the chip holding
 * the menu, which says `any` and the kind. The chip also shows for an empty
 * value in the game's code, where the empty value is a mistake and the menu is
 * how it is put right.
 *
 * WHOLE INPUTS, not fields: Blockly lays out a hidden field's spacing as
 * though it were there, which left a gap the width of two spaces where the
 * other words had been.
 */
export function syncSubject(block: Block): void {
  if (!block.getField(SUBJECT_FIELD)) {
    return;
  }
  const kind = subjectKindOf(block);
  const picking = !kind && inGameCode(block);
  setVisible(block, THIS_INPUT, !kind && !picking);
  setVisible(block, ANY_INPUT, Boolean(kind) || picking);
  (block as BlockSvg).queueRender?.();
}

/**
 * On every actor event block: the live list of kinds, the words in the reader's
 * language, and the starting subject for where it is made — a kind in the
 * game's code, this actor anywhere else. Loading a block sets its fields AFTER
 * this runs, so a stored subject replaces the starting one.
 */
export const eventSubjectExtension: Extension = defineExtension(
  EVENT_SUBJECT_EXTENSION,
  {
    extension() {
      const subject = this.getField(SUBJECT_FIELD) as FieldDropdown | null;
      if (!subject) {
        return;
      }
      bindLiveOptions(subject, subjectOptions);
      this.getField(THIS_FIELD)?.setValue(translate('this actor'));
      // The first kind the event can happen to, not the game's first kind.
      const kinds = actorOptionsWearing(subjectTraits.get(this.type)).filter(
        ([, value]) => value !== '',
      );
      subject.setValue(inGameCode(this) ? (kinds[0]?.[1] ?? '') : '');
      // Whatever sets the value — the menu, a load, an undo — the words
      // follow it.
      const field = subject as unknown as {
        doValueUpdate_: (value: string) => void;
      };
      const update = field.doValueUpdate_.bind(subject);
      field.doValueUpdate_ = (value: string) => {
        update(value);
        syncSubject(this);
      };
      syncSubject(this);
    },
  },
);
