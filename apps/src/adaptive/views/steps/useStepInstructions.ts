import {useEffect, useState} from 'react';

import {
  StepInstructionsOptions,
  resolveStepInstructions,
} from '../../ai/resolveStepInstructions';
import {usePathwayContext} from '../PathwayContext';

const NO_INSTRUCTIONS = null;

/**
 * Returns instructions for a step via resolveStepInstructions and a flag
 * indicating if the computation has resolved. Callers can pass plain
 * values without memoizing, since this hook handles memoization internally.
 */
export function useStepInstructions(
  opts: Omit<StepInstructionsOptions, 'isReadonly'>
) {
  const {isReadonly} = usePathwayContext();
  // Undefined until resolved; null when resolved to no text at all.
  const [resolved, setResolved] = useState<string | typeof NO_INSTRUCTIONS>();
  const {name, description} = opts.projectInfo;
  // Only generated instructions read the project; a level without one
  // never loads sources.
  const needsSources = !!opts.step.project && !!opts.step.instructionsPrompt;
  useEffect(() => {
    // Nothing to resolve until the project has loaded.
    if (needsSources && opts.sources === undefined) return;
    // Intentionally don't setResolved(undefined) here. After the lab first
    // mounts, a rerun replaces the text in place rather than unmounting the lab.
    let cancelled = false;
    resolveStepInstructions({
      pathway: opts.pathway,
      checkpoint: opts.checkpoint,
      step: opts.step,
      projectInfo: {name, description},
      sources: opts.sources,
      authoredInstructions: opts.authoredInstructions,
      generatedInstructions: opts.generatedInstructions,
      saveGeneratedInstructions: opts.saveGeneratedInstructions,
      aichatContext: opts.aichatContext,
      isReadonly,
    }).then(instructions => {
      if (!cancelled) setResolved(instructions ?? NO_INSTRUCTIONS);
    });
    return () => {
      cancelled = true;
    };
  }, [
    opts.pathway,
    opts.checkpoint,
    opts.step,
    name,
    description,
    needsSources,
    opts.sources,
    opts.authoredInstructions,
    opts.generatedInstructions,
    opts.saveGeneratedInstructions,
    opts.aichatContext,
    isReadonly,
  ]);
  return {
    instructions: resolved ?? undefined,
    isResolved: resolved !== undefined,
  };
}
