// The starter mode: a narrower way in to the same project, for a level
// written for third grade (specs/STARTER_MODE_PLAN.md).
//
// The bargain is App Builder's (`appBuilder`): what the mode does not offer
// is left out, not withheld, and no file is refused. A project holding a
// layer, a camera or a script the mode has no control for loads and runs.
//
// A level says which tier with `levelData.interface`. Each tier is the one
// before it with more offered:
//
//   place    the stage and the preview: put actors down, move them, play
//   verbs    and what an actor can do, as a checklist
//   events   and what it does when something happens, as short stacks

import {useMaybeLevelProperties} from '@code-dot-org/lab/contexts';

import {
  starterTier,
  type StarterTier,
  type WorldLevelProperties,
} from './levelData';

/** The level's tier, or undefined for the lab as it is. For a component. */
export function useStarterTier(): StarterTier | undefined {
  return starterTier(useMaybeLevelProperties<WorldLevelProperties>());
}
