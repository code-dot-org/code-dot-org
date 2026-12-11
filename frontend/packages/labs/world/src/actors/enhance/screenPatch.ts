// The game's own file, as an enhancement reads and rewrites it: the Main
// Screen's placements, its layout and its code.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {fileIdAt} from '../../runtime/projectFiles';
import type {ActorData} from '../actorData';

import {edit} from './actorPatch';
import type {EnhanceTarget} from './enhancements';

/** One actor placed on the screen. */
export interface ScreenPlacement {
  type?: string;
  id?: string;
  camera?: {traits?: string[]; values?: Array<{setter?: string}>};
  [key: string]: unknown;
}

/** A layout: a placement docked, or a region split in two (`docking`). */
export type ScreenLayout =
  | {dock: string}
  | {
      first: ScreenLayout;
      second: ScreenLayout;
      split?: string;
      fixed?: string;
      size?: number;
    };

/** A screen, as much of it as an enhancement touches. */
export interface ScreenData {
  actors?: ScreenPlacement[];
  layout?: ScreenLayout;
  /** Its code, in the shape an actor keeps its own (`patch`). */
  blocks?: ActorData['blocks'];
  size?: {width: number; height: number};
  tile?: {width: number; height: number};
  /** A rule's world values set for the game (`blockly/screenData`). */
  rules?: Array<{setter: string; type: string; value: string}>;
  [key: string]: unknown;
}

/** The screen's code, to hand the helpers written for an actor's (`patch`). */
export const codeOf = (screen: ScreenData | undefined): ActorData =>
  ({blocks: screen?.blocks}) as ActorData;

const idOf = (source: MultiFileSource, target: EnhanceTarget) =>
  fileIdAt(source, `${target.path}.screen`);

/** The game's screen, or nothing when the project has no such file. */
export const screenAt = (
  source: MultiFileSource,
  target: EnhanceTarget,
): ScreenData | undefined => {
  const id = idOf(source, target);
  try {
    return id === undefined
      ? undefined
      : (JSON.parse(source.files[id].contents) as ScreenData);
  } catch {
    return undefined;
  }
};

/** Rewrite the game's screen, leaving the rest of the project alone. */
export const editScreen = (
  source: MultiFileSource,
  target: EnhanceTarget,
  change: (screen: ScreenData) => ScreenData,
): MultiFileSource => {
  const id = idOf(source, target);
  const screen = screenAt(source, target);
  if (id === undefined || !screen) {
    return source;
  }
  const next = change(screen);
  return next === screen
    ? source
    : edit(source, id, () => JSON.stringify(next, null, 2));
};

/** The layout with the placements named `gone` out of it, or none left. */
export const withoutDocked = (
  layout: ScreenLayout | undefined,
  gone: ReadonlySet<string>,
): ScreenLayout | undefined => {
  if (!layout) {
    return undefined;
  }
  if ('dock' in layout) {
    return gone.has(layout.dock) ? undefined : layout;
  }
  const first = withoutDocked(layout.first, gone);
  const second = withoutDocked(layout.second, gone);
  // A split with one side gone is the other side.
  return first && second ? {...layout, first, second} : (first ?? second);
};
