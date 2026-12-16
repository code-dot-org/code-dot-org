// A `play … on …` block's effect field, pressed, opens the chooser of stock
// one-shots in place of its menu. The menu stays where nothing can show the
// chooser, and the field keeps its dropdown's look and its value.

import type {Block, FieldDropdown} from 'blockly';

import {defineExtension, type Extension} from '@code-dot-org/blockly';

import {canPickPlayEffect, requestPlayEffectPick} from '../effectImport';

export const PLAY_EFFECT_PICK_FIELD_EXTENSION = 'world_play_effect_pick_field';

export const playEffectPickFieldExtension: Extension = defineExtension(
  PLAY_EFFECT_PICK_FIELD_EXTENSION,
  {
    extension() {
      const block = this as unknown as Block;
      const field = block.getField('EFFECT') as FieldDropdown | null;
      if (!field) {
        return;
      }
      const dropdown = field as unknown as {
        showEditor_: (event?: Event) => void;
      };
      const menu = dropdown.showEditor_.bind(field);
      dropdown.showEditor_ = (event?: Event) => {
        if (!canPickPlayEffect()) {
          menu(event);
          return;
        }
        void requestPlayEffectPick(
          field.getValue() ?? undefined,
          block.type.startsWith('world_play_screen') ? 'scene' : 'actor',
        ).then(id => {
          if (id && !block.isDisposed() && id !== field.getValue()) {
            field.setValue(id);
          }
        });
      };
    },
  },
);
