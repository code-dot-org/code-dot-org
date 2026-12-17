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
