// The word in front of a kind used as a value: `every ⟨Coin⟩` or
// `first ⟨Coin⟩`, by the socket it is in.
//
// The block is always every actor of the kind (`world.actors.ofType`). What
// differs is what the socket does with them, and the word says that:
//
//   every   a statement over them, or a socket that takes the whole list:
//           `hide ⟨every Coin⟩`, `let each be each actor in ⟨every Coin⟩`,
//           `how many in ⟨every Coin⟩`, `is ⟨this actor⟩ in ⟨every Coin⟩`,
//           an `actors` property's setter;
//   first   a socket that reads one actor, which is the first of them
//           (`oneActor`): `get health of ⟨first Player⟩`, and a question's
//           subject and actor arguments, `is ⟨first Coin⟩ on the ground`.
//
// A handler's own `any ⟨kind⟩` is the event block's subject field, not this
// block, and keeps its word (`eventSubject`).

import type {Block, BlockSvg, Field} from 'blockly';
import * as Blockly from 'blockly/core';

import {defineExtension, type Extension} from '@code-dot-org/blockly';
import {localization} from '@code-dot-org/core/plugins/localization';

import {addOnChange} from './onChange';

export type KindWord = 'every' | 'first';

/** The field holding the word. */
export const KIND_WORD_FIELD = 'WORD';

/** Sockets named for a list of actors, on whatever block has one. */
const LIST_INPUTS = new Set(['SOURCE', 'LIST']);

/** Value blocks whose `ACTOR` socket takes the whole list. */
const COUNTS = new Set(['world_count_actors']);

/** Other sockets that keep every actor they are given, by block type. */
const EVERY_SOCKETS = new Map<string, Set<string>>();

/**
 * Say that `input` on `blockType` keeps every actor it is given: the value
 * socket of an `actors` property's setter.
 */
export function registerEveryActorSocket(
  blockType: string,
  input: string,
): void {
  const held = EVERY_SOCKETS.get(blockType) ?? new Set<string>();
  held.add(input);
  EVERY_SOCKETS.set(blockType, held);
}

/** What the socket `block` is in does with every actor of a kind. */
export function kindWordFor(block: Block): KindWord {
  const parent = block.getParent();
  if (!parent) {
    return 'every';
  }
  const input = parent.getInputWithBlock(block)?.name ?? '';
  if (
    LIST_INPUTS.has(input) ||
    COUNTS.has(parent.type) ||
    EVERY_SOCKETS.get(parent.type)?.has(input) ||
    // A variable holds whatever it is set to, several included.
    parent.type.startsWith('variables_set')
  ) {
    return 'every';
  }
  // A statement's subject: it runs once for each of them.
  if (!parent.outputConnection && input === 'ACTOR') {
    return 'every';
  }
  return 'first';
}

const sync = (block: Block): void => {
  const field = block.getField(KIND_WORD_FIELD) as Field<string> | null;
  const word = localization.translate(kindWordFor(block));
  if (field && field.getValue() !== word) {
    field.setValue(word);
    (block as BlockSvg).queueRender?.();
  }
};

export const KIND_WORD_EXTENSION = 'world_kind_word';

/** Keep the word in step with the socket the block is in. */
export const kindWordExtension: Extension = defineExtension(
  KIND_WORD_EXTENSION,
  {
    extension() {
      const block = this as unknown as Block;
      sync(block);
      addOnChange(block, event => {
        const moved =
          event.type === Blockly.Events.BLOCK_MOVE &&
          (event as Blockly.Events.BlockMove).blockId === block.id;
        if (
          moved ||
          event.type === Blockly.Events.FINISHED_LOADING ||
          event.type === Blockly.Events.BLOCK_CREATE
        ) {
          sync(block);
        }
      });
    },
  },
);
