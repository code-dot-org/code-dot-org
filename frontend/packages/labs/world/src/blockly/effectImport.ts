// The seam between an effect dropdown and the import dialog.
//
// `ruleImport`'s sibling, on `libraryImport`'s mechanism: picking `(import…)`
// has to open a dialog, write a file into the project, and come back with the
// new module path. A channel of its own, for the reason given there.

import {importSeam, type ImportHandler} from './libraryImport';

/** The sentinel a dropdown carries for its `(import…)` row. */
export const IMPORT_EFFECT_VALUE = '__import_effect__';

/**
 * Opens the import dialog and resolves with the module path of whatever was
 * imported, or undefined if the learner canceled.
 */
export type EffectImportHandler = ImportHandler;

const seam = importSeam();

export const setEffectImportHandler = seam.register;
export const requestEffectImport = seam.request;

/**
 * Opens the effect picker the Actor Editor's Add Effect opens, and resolves
 * with the module path chosen, made or imported, or undefined on Close. The
 * `add effect` blocks ask it in place of their dropdown's menu.
 */
const pickSeam = importSeam<[current: string | undefined]>();
let picking = false;

export const setEffectPickHandler: typeof pickSeam.register = next => {
  picking = next !== null;
  pickSeam.register(next);
};
export const requestEffectPick = pickSeam.request;
/** Whether an editor is mounted that can show the picker. */
export const canPickEffect = (): boolean => picking;

/**
 * Opens the chooser of stock one-shots, and resolves with the stock id
 * chosen, or undefined on Close. The `play` blocks ask it in place of their
 * dropdown's menu, for an actor or for the screen.
 */
const playSeam =
  importSeam<[current: string | undefined, fits: 'actor' | 'scene']>();
let playing = false;

export const setPlayEffectPickHandler: typeof playSeam.register = next => {
  playing = next !== null;
  playSeam.register(next);
};
export const requestPlayEffectPick = playSeam.request;
export const canPickPlayEffect = (): boolean => playing;
