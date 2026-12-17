// "How does this work?" on a block's right-click menu, for a block a rule
// declares (specs/HOW_IT_WORKS.md). Blockly's menu is global; the item shows
// only while an editor that can answer has said so.

import * as Blockly from 'blockly/core';

export interface BlockExplainer {
  /** Whether a block of this type has a rule page to show. */
  can: (type: string) => boolean;
  open: (type: string) => void;
}

const ID = 'world_how_it_works';

let explainer: BlockExplainer | null = null;

/** Offer the item while `next` answers; null takes it away again. */
export function setBlockExplainer(next: BlockExplainer | null): void {
  explainer = next;
  const registry = Blockly.ContextMenuRegistry.registry;
  if (registry.getItem(ID)) {
    return;
  }
  registry.register({
    id: ID,
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'How does this work?',
    weight: 0,
    preconditionFn: scope =>
      scope.block && explainer?.can(scope.block.type) ? 'enabled' : 'hidden',
    callback: scope => {
      if (scope.block) {
        explainer?.open(scope.block.type);
      }
    },
  });
}

/** The selected block a button offers to explain, and where it is drawn. */
export interface ExplainedSelection {
  type: string;
  /** The block's box on the page, in pixels. */
  left: number;
  top: number;
  right: number;
  /** The workspace's own box, which the button stays inside. */
  within: {left: number; top: number; right: number};
}

let selection: ExplainedSelection | null = null;
const listeners = new Set<() => void>();

const announce = (next: ExplainedSelection | null) => {
  const same =
    next === selection ||
    (next &&
      selection &&
      next.type === selection.type &&
      next.left === selection.left &&
      next.top === selection.top &&
      next.right === selection.right &&
      next.within.right === selection.within.right);
  if (!same) {
    selection = next;
    listeners.forEach(listener => listener());
  }
};

/**
 * After any event in an editable workspace: the selected block, if a rule
 * declares it and it is not being dragged, else nothing.
 */
export function noteSelection(
  workspace: Blockly.WorkspaceSvg,
  event: Blockly.Events.Abstract,
): void {
  if (event.type === Blockly.Events.BLOCK_DRAG) {
    if ((event as Blockly.Events.BlockDrag).isStart) {
      announce(null);
      return;
    }
  }
  const picked = Blockly.common.getSelected();
  const block =
    picked instanceof Blockly.BlockSvg &&
    picked.workspace === workspace &&
    !workspace.options.readOnly &&
    !picked.isInFlyout &&
    !picked.isDeadOrDying()
      ? picked
      : null;
  if (!block || !explainer?.can(block.type)) {
    if (selection && (!block || block.workspace === workspace)) {
      announce(null);
    }
    return;
  }
  const box = block.getSvgRoot().getBoundingClientRect();
  const area = workspace.getParentSvg().getBoundingClientRect();
  announce({
    type: block.type,
    left: box.left,
    top: box.top,
    right: box.right,
    within: {left: area.left, top: area.top, right: area.right},
  });
}

/** Forget the selection, as when its workspace goes. */
export const forgetSelection = (): void => announce(null);

export function subscribeSelection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const selectionNow = (): ExplainedSelection | null => selection;

/** Open the page for the selected block's type. */
export const explainSelected = (type: string): void => explainer?.open(type);
