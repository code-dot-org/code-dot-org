// One knob of an effect, on `set ⟨knob⟩ of effect …` and `⟨knob⟩ of effect …`.
//
// The KNOB dropdown lists the chosen effect's parameters, and the knob chosen
// decides the rest: the setter's value socket (a number, a flag, a color, a
// point's x and y, a picture, as `add effect`'s are) and the getter's output
// type. The knob is serialized whole on the block, for the reason
// `effectParamsMutator` gives: a saved workspace is loaded before the
// project's effects are guaranteed to be read.

import * as Blockly from 'blockly/core';

import {
  defineExtension,
  defineMutator,
  type Extension,
} from '@code-dot-org/blockly';

import type {EffectParameterType} from '../../effect/model/types';
import {COLOUR_CHECK} from '../colorCheck';
import {effectParameters, liveDropdown} from '../moduleOptions';
import {PICTURE_CHECK} from '../pictureCheck';

import {
  paramSockets,
  socketName,
  socketShadow,
  toParamState,
  type EffectParamState,
  type ParamSocketKind,
} from './effectParamsMutator';

export const EFFECT_KNOB_MUTATOR = 'effect_knob_mutator';

/** The mutator's serialized extra state: the knob chosen, if any. */
export interface EffectKnobState {
  knob?: EffectParamState;
}

const SOCKET_CHECK: Record<ParamSocketKind, string> = {
  number: 'Number',
  boolean: 'Boolean',
  color: COLOUR_CHECK,
  picture: PICTURE_CHECK,
  actor: 'Actor',
};

/** What a getter of a knob of this type reports. */
export const knobOutputCheck = (type: EffectParameterType): string =>
  type === 'vec2'
    ? 'Vector'
    : SOCKET_CHECK[paramSockets(type)[0]?.kind ?? 'number'];

/** The KNOB dropdown's rows: the effect's parameters, and the saved one. */
export const knobOptions = (
  field?: Blockly.FieldDropdown,
): Array<[string, string]> => {
  const block = field?.getSourceBlock() as
    | (Blockly.Block & {effectKnob_?: EffectParamState})
    | null
    | undefined;
  const path = block?.getFieldValue('EFFECT') ?? '';
  const rows: Array<[string, string]> = effectParameters(path).map(
    parameter => [parameter.name, parameter.id],
  );
  const saved = block?.effectKnob_;
  if (saved && !rows.some(([, id]) => id === saved.id)) {
    rows.push([saved.name, saved.id]);
  }
  return rows.length ? rows : [['(no knobs)', '']];
};

/** The KNOB dropdown, kept to the chosen effect's knobs. */
export const effectKnobOptionsExtension = liveDropdown(
  'world_effect_knob_options',
  'KNOB',
  knobOptions,
);

/** Whether this block sets a knob (it has a value socket) or reads one. */
const isSetter = (block: Blockly.Block): boolean => !block.outputConnection;

export const effectKnobMutator = defineMutator(EFFECT_KNOB_MUTATOR, {
  effectKnob_: undefined as EffectParamState | undefined,

  saveExtraState: function (): EffectKnobState {
    return this.effectKnob_ ? {knob: this.effectKnob_} : {};
  },

  loadExtraState: function (state: EffectKnobState): void {
    this.effectKnob_ = state.knob;
    this.rebuildEffectKnob_();
  },

  /** Take the knob named `id` from the project, and reshape. */
  syncEffectKnob_: function (path: string, id: string): void {
    const parameters = effectParameters(path);
    const parameter =
      parameters.find(one => one.id === id) ?? parameters[0] ?? undefined;
    const before = this.saveExtraState();
    this.effectKnob_ = parameter && toParamState(parameter);
    if (
      this.effectKnob_ &&
      this.getFieldValue('KNOB') !== this.effectKnob_.id
    ) {
      this.setFieldValue(this.effectKnob_.id, 'KNOB');
    }
    this.rebuildEffectKnob_();
    Blockly.Events.fire(
      new Blockly.Events.BlockChange(
        this,
        'mutation',
        null,
        before,
        this.saveExtraState(),
      ),
    );
  },

  rebuildEffectKnob_: function (): void {
    const eventsWereEnabled = Blockly.Events.isEnabled();
    if (eventsWereEnabled) {
      Blockly.Events.disable();
    }
    try {
      const knob = this.effectKnob_;
      if (!isSetter(this)) {
        this.setOutput(true, knob ? knobOutputCheck(knob.type) : null);
        return;
      }
      // A plugged-in block is the learner's: kept across a reshape.
      const kept: Blockly.Block[] = [];
      for (let i = this.inputList.length - 1; i >= 0; i--) {
        const input = this.inputList[i];
        if (input.name.startsWith('EPARAM_')) {
          const target = input.connection?.targetBlock();
          if (target && !target.isShadow()) {
            target.outputConnection?.disconnect();
            kept.unshift(target);
          }
          this.removeInput(input.name);
        }
      }
      if (!knob) {
        return;
      }
      paramSockets(knob.type).forEach((socket, index) => {
        const input = this.appendValueInput(socketName(0, index));
        input.appendField(index === 0 ? 'to' : '');
        if (socket.label) {
          input.appendField(socket.label);
        }
        input.setCheck(SOCKET_CHECK[socket.kind]);
        input.connection?.setShadowState(socketShadow(knob, socket, index));
        const target = kept[index];
        if (target?.outputConnection && input.connection) {
          if (
            input.connection
              .getConnectionChecker()
              .canConnect(input.connection, target.outputConnection, false)
          ) {
            input.connection.connect(target.outputConnection);
          }
        }
      });
    } finally {
      if (eventsWereEnabled) {
        Blockly.Events.enable();
      }
    }
  },
});

/**
 * Seed a fresh block with the first knob of the effect its dropdown landed
 * on, and reshape it when the effect or the knob changes.
 */
export const EFFECT_KNOB_INIT_EXTENSION = 'effect_knob_init';
export const effectKnobInitExtension: Extension = defineExtension(
  EFFECT_KNOB_INIT_EXTENSION,
  {
    extension() {
      const block = this as unknown as Blockly.Block & {
        effectKnob_?: EffectParamState;
        rebuildEffectKnob_: () => void;
        syncEffectKnob_: (path: string, id: string) => void;
      };
      const later = (reshape: () => void) =>
        // Deferred: a field's new value is not committed while it validates,
        // and the block may be gone by then.
        setTimeout(() => {
          if (!block.isDisposed()) {
            reshape();
          }
        }, 0);
      block.getField('EFFECT')?.setValidator((path: string) => {
        later(() => block.syncEffectKnob_(path, ''));
        return path;
      });
      block.getField('KNOB')?.setValidator((id: string) => {
        later(() => block.syncEffectKnob_(block.getFieldValue('EFFECT'), id));
        return id;
      });
      if (block.effectKnob_ === undefined) {
        const first = effectParameters(block.getFieldValue('EFFECT'))[0];
        block.effectKnob_ = first && toParamState(first);
        if (block.effectKnob_) {
          block.setFieldValue(block.effectKnob_.id, 'KNOB');
        }
      }
      block.rebuildEffectKnob_();
    },
  },
);
