// A level's callouts (the callouts level property): a bouncing arrow at
// one of the lab's tabs, scene controls, the Continue button, or a block,
// shown while the level's condition holds. The first callout whose
// condition holds is the one shown.
//
// Instructions can also summon an arrow: [text](#clickable=id) in the
// level's markdown renders as clickable text, and clickedCallout maps the
// clicked id to a spot. A checklist item's id works the same way.

import * as BlocklyCore from 'blockly/core';

import {instructionsContinueButtonElementId} from '@cdo/apps/lab2/views/components/Instructions/ResourcePanel/constants';

import {realBlocks, WorkspaceSource} from './objectives';
import {Tab} from './redux/spriteLab2Redux';
import {CalloutDirection} from './views/components/Callout';
import {editorSwitchButtonId} from './views/components/EditorSwitch';
import {
  sceneDropdownButtonId,
  sceneMenuItemId,
} from './views/components/SceneDropdown';

export type CalloutTarget =
  | 'images-tab'
  | 'world-tab'
  | 'code-tab'
  /** The scene menu's button. */
  | 'scene-menu'
  /** A scene's entry in the open scene menu; `scene` names it. */
  | 'scene-option'
  /** The instructions panel's Continue, once the level lets it show. */
  | 'continue-button'
  /** A block in the toolbox; `block` names its type. */
  | 'toolbox-block'
  /** A block in the workspace; `block` names its type. */
  | 'workspace-block';

/** Where an arrow goes. */
export interface CalloutSpot {
  target: CalloutTarget;
  /** The scene a scene-option callout points at, by id. */
  scene?: string;
  /** The type of the block a block callout points at. */
  block?: string;
  /** Which way the arrow points at its target; up when unset, left for a
      block. */
  direction?: CalloutDirection;
}

export interface LevelCallout extends CalloutSpot {
  /** Where the arrow goes while the target is not on the page: at the
      scene menu's button while the menu is closed, say. */
  fallback?: CalloutSpot;
  when?: {
    /** Checklist items, by index, that must be done. */
    done?: number[];
    /** Checklist items, by index, that must not be done yet. */
    notDone?: number[];
    /** The arrow shows while the student is not on this tab. */
    tabNot?: Tab;
    /** The arrow shows while the editor is not on this scene. */
    sceneNot?: string;
    /** The arrow shows while no block of this type is in the open scene's
        code: at the toolbox block until the student drags it in, say. */
    blockNot?: string;
  };
}

/** What the student has done so far and where they are, for the callout
    conditions. */
export interface CalloutState {
  done: ReadonlySet<number>;
  tab: Tab;
  /** The scene open in the editor. */
  scene?: string;
  /** Block types in the open scene's code. */
  blocks?: ReadonlySet<string>;
}

/** The types of the enabled blocks in a scene's code. A disabled block does
    not count, matching the objectives' block checks. */
export function usedBlockTypes(
  source: WorkspaceSource | undefined
): ReadonlySet<string> {
  const types = new Set<string>();
  for (const top of source?.blocks?.blocks ?? []) {
    for (const block of realBlocks(top)) {
      if (!block.disabledReasons?.length) {
        types.add(block.type);
      }
    }
  }
  return types;
}

/** The CSS selector for the element a spot names, as the lab renders it.
    A block spot has no selector (resolveCallout looks blocks up per poll),
    so as a plain selector it points at the Code tab. */
export function calloutSelector({target, scene}: CalloutSpot): string {
  switch (target) {
    case 'toolbox-block':
    case 'workspace-block':
      return `#${editorSwitchButtonId('Code')}`;
    case 'images-tab':
      return `#${editorSwitchButtonId('Images')}`;
    case 'world-tab':
      return `#${editorSwitchButtonId('World')}`;
    case 'code-tab':
      return `#${editorSwitchButtonId('Code')}`;
    case 'scene-menu':
      return `#${sceneDropdownButtonId()}`;
    case 'scene-option':
      if (scene === undefined) {
        console.warn('scene-option callout names no scene');
      }
      return `#${sceneMenuItemId(scene ?? '')}`;
    case 'continue-button':
      return `#${instructionsContinueButtonElementId}`;
  }
}

export function calloutHolds(
  callout: LevelCallout,
  state: CalloutState
): boolean {
  const when = callout.when ?? {};
  return (
    (when.done ?? []).every(i => state.done.has(i)) &&
    (when.notDone ?? []).every(i => !state.done.has(i)) &&
    (when.tabNot === undefined || state.tab !== when.tabNot) &&
    (when.sceneNot === undefined || state.scene !== when.sceneNot) &&
    (when.blockNot === undefined || !state.blocks?.has(when.blockNot))
  );
}

export function activeCallout(
  callouts: LevelCallout[] | undefined,
  state: CalloutState
): LevelCallout | undefined {
  return callouts?.find(callout => calloutHolds(callout, state));
}

/** A callout resolved to what the arrow component takes. */
export interface ResolvedCallout {
  /** A CSS selector, or a lookup run per poll for elements Blockly
      re-creates, such as blocks. */
  selector: string | (() => Element | null);
  direction?: CalloutDirection;
  fallback?: {
    selector: string | (() => Element | null);
    direction?: CalloutDirection;
  };
}

/** The first block of the type, in the toolbox's flyout or the workspace. */
const blockByType = (home: 'toolbox' | 'workspace', type: string) => () => {
  const workspace = BlocklyCore.getMainWorkspace() as
    | BlocklyCore.WorkspaceSvg
    | undefined;
  const holder =
    home === 'toolbox' ? workspace?.getFlyout()?.getWorkspace() : workspace;
  const block = holder?.getBlocksByType(type, true)[0] as
    | BlocklyCore.BlockSvg
    | undefined;
  return block?.pathObject.svgPath ?? null;
};

const codeTabSpot = {selector: calloutSelector({target: 'code-tab'})};

const blockHome = (target: CalloutTarget) =>
  target === 'toolbox-block'
    ? 'toolbox'
    : target === 'workspace-block'
    ? 'workspace'
    : undefined;

/** A spot's selector and direction: a chrome spot by its CSS selector, a
    block spot by per-poll lookup on the Code tab and at the Code tab's
    button on any other. */
function resolveSpot(
  spot: CalloutSpot,
  tab: Tab
): Omit<ResolvedCallout, 'fallback'> {
  const home = blockHome(spot.target);
  if (home === undefined) {
    return {selector: calloutSelector(spot), direction: spot.direction};
  }
  if (spot.block === undefined) {
    console.warn(`${spot.target} callout names no block`);
  }
  if (tab !== 'Code') {
    return codeTabSpot;
  }
  return {
    selector: blockByType(home, spot.block ?? ''),
    direction: spot.direction ?? 'left',
  };
}

/**
 * What the arrow component renders for a level callout. A block spot points
 * at the Code tab's button until the student is on the Code tab (a hidden
 * pane's blocks still have on-page rectangles), and once there it looks the
 * block up per poll — as a fallback too, so an arrow at a workspace block
 * can fall back to the toolbox copy while none is placed yet.
 */
export function resolveCallout(
  callout: LevelCallout,
  tab: Tab
): ResolvedCallout {
  const spot = resolveSpot(callout, tab);
  if (spot === codeTabSpot) {
    // The Code tab's button is always on the page: no fallback would show.
    return spot;
  }
  return {
    ...spot,
    fallback: callout.fallback && resolveSpot(callout.fallback, tab),
  };
}

/**
 * The spot a clicked instructions id names, or undefined for an id this lab
 * does not know. Ids are the CalloutTarget names, `scene-option:<sceneId>`,
 * or a block as `toolbox:<blockType>` / `workspace:<blockType>`. A block
 * spot points at the Code tab's button until the student is on the Code
 * tab: a hidden pane is clipped, not unmounted, so its blocks still have
 * on-page rectangles.
 */
export function clickedCallout(
  id: string,
  tab: Tab
): ResolvedCallout | undefined {
  const colon = id.indexOf(':');
  const kind = colon === -1 ? id : id.slice(0, colon);
  const arg = colon === -1 ? undefined : id.slice(colon + 1);
  switch (kind) {
    case 'images-tab':
    case 'world-tab':
    case 'code-tab':
    case 'scene-menu':
    case 'continue-button':
      return {selector: calloutSelector({target: kind})};
    case 'scene-option':
      if (!arg) {
        break;
      }
      return {
        selector: calloutSelector({target: 'scene-option', scene: arg}),
        // At the menu's button while the menu is closed.
        fallback: {selector: calloutSelector({target: 'scene-menu'})},
      };
    case 'toolbox':
    case 'workspace': {
      if (!arg) {
        break;
      }
      if (tab !== 'Code') {
        return codeTabSpot;
      }
      // On the Code tab a missing block gets no arrow: an arrow at the tab
      // the student is already on would say nothing.
      const block = blockByType(kind, arg);
      if (!block()) {
        console.warn(`clickable callout block is not on the page: ${id}`);
      }
      return {selector: block, direction: 'left'};
    }
  }
  console.warn(`clickable callout names no known spot: ${id}`);
  return undefined;
}
