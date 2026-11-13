// Turns the pick row of `the ⟨placement⟩` into a pick on the stage.
//
// The row is not a value: the validator rejects it, which leaves the field as
// it was, and asks the editor to pick (`placementPick`). The editor writes the
// pick into the saved blocks by this block's id.

import type {Block, FieldDropdown} from 'blockly';

import {defineExtension, type Extension} from '@code-dot-org/blockly';

import {PICK_PLACEMENT_VALUE, requestPlacementPick} from '../placementPick';

export const PLACEMENT_PICK_EXTENSION = 'world_placement_pick';

export const placementPickExtension: Extension = defineExtension(
  PLACEMENT_PICK_EXTENSION,
  {
    extension() {
      const block = this as unknown as Block;
      const field = block.getField('NAME') as FieldDropdown | null;
      if (!field) {
        return;
      }
      const inner = field.getValidator();
      field.setValidator(function (this: unknown, value: string) {
        if (value !== PICK_PLACEMENT_VALUE) {
          return inner ? inner.call(this, value) : value;
        }
        // After the menu has closed and Blockly has finished with the field.
        setTimeout(() => requestPlacementPick(block.id));
        return null;
      });
    },
  },
);
