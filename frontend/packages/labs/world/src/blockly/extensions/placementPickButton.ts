// The picker beside the name in `the ⟨placement⟩`: a crosshairs button that
// leaves the code for the stage, where a click on an actor names it
// (`placementPick`). A new block starts naming the first placement there is;
// a stored name replaces that as the block loads.

import type {Block} from 'blockly';

import {defineExtension, type Extension} from '@code-dot-org/blockly';
import {FieldButton} from '@code-dot-org/blockly/fields/fieldButton';

import {currentPlacementIds} from '../moduleOptions';
import {placementPickOn, requestPlacementPick} from '../placementPick';

import {glyphIcon} from './glyphIcon';

export const PLACEMENT_PICK_BUTTON_EXTENSION = 'world_placement_pick_button';

/** FontAwesome's `crosshairs` (f05b), the cursor a pick wears. */
const CROSSHAIRS = '';

const FIELD_NAME = 'PICK';

export const placementPickButtonExtension: Extension = defineExtension(
  PLACEMENT_PICK_BUTTON_EXTENSION,
  {
    extension() {
      const block = this as unknown as Block;
      const name = block.getField('NAME');
      if (name && !name.getValue()) {
        name.setValue(currentPlacementIds()[0] ?? '');
      }
      const input = block.inputList[block.inputList.length - 1];
      if (!input || block.getField(FIELD_NAME)) {
        return;
      }
      input.appendField(
        new FieldButton({
          value: '',
          // After the click is finished with: the pick takes this workspace
          // away, and Blockly is still inside its gesture.
          onClick: () => {
            if (!block.isInFlyout) {
              setTimeout(() => requestPlacementPick(block.id), 0);
            }
          },
          icon: glyphIcon(CROSSHAIRS),
        }),
        FIELD_NAME,
      );
      const field = block.getField(FIELD_NAME);
      field?.setTooltip(
        `Pick the actor on the ${placementPickOn() ?? 'screen or scene'}`,
      );
      field?.recomputeAriaContext();
      // Not saved: it has no value (`openSourceButton`, which says why both).
      if (field) {
        field.SERIALIZABLE = false;
        field.EDITABLE = false;
      }
    },
  },
);
