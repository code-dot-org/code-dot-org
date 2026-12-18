// A generated project: the template rewritten around the student's answers
// by one model call, laid over the template's sources. No answers, no
// editable files, no AI, a failed call, answers that do not clear
// moderation or a result that does not all mean nothing is generated, and
// the template stands.

import {AichatContext} from '@cdo/apps/aichat/types';
import Lab2Registry from '@cdo/apps/lab2/Lab2Registry';
import {ProjectSources} from '@cdo/apps/lab2/types';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';

import {
  sendAdaptiveEvent,
  sendAiStaticFallbackUsed,
  stepProperties,
} from '../metricsHelpers';
import {Progress} from '../progress/model';
import {checkpointPlan} from '../project/plan';
import {applyGeneratedFiles, editableFiles} from '../project/projectGeneration';
import {Checkpoint, LevelStep, Pathway} from '../types';

import {isAdaptiveAiAvailable} from './access';
import {generate, moderateInput, moderateOutput} from './generate';
import {fetchPromptTemplate} from './langfuse/prompt';
import {ADAPTIVE_MODELS} from './models';
import {
  PROJECT_PROMPT_KEY,
  buildProjectPrompt,
  projectOutputSchema,
} from './projectPrompt';

export interface GenerateProjectOptions {
  pathway: Pathway;
  checkpoint: Checkpoint;
  step: LevelStep;
  progress: Progress;
  /** What the project is built over: the template, so a rebuild starts clean. */
  sources: ProjectSources;
  /** The shell's own context, not the mounted chat's. */
  aichatContext: AichatContext;
}

export interface GeneratedProject {
  name: string;
  description: string;
  sources: ProjectSources;
  /** The Langfuse trace it was built under. */
  traceId: string;
  templateHash: string;
}

/**
 * Builds the project a project step asks for, named and described by the
 * model from the same call. What the student typed is moderated first; the
 * model is never asked about answers that did not clear. What the model
 * wrote is moderated too, as the student's site and its name, before any
 * of it is laid over the template.
 */
export async function generateProject({
  pathway,
  checkpoint,
  step,
  progress,
  sources,
  aichatContext,
}: GenerateProjectOptions): Promise<GeneratedProject | undefined> {
  if (!step.projectPrompt || !step.project) return undefined;
  const levelId = aichatContext.currentLevelId;
  if (!isAdaptiveAiAvailable() || levelId === null) {
    sendAiStaticFallbackUsed('project', 'aiUnavailable', checkpoint, step);
    return undefined;
  }
  const plan = checkpointPlan(checkpoint, progress);
  const files = editableFiles(sources);
  if (plan.answers.length === 0 || files.length === 0) return undefined;

  const {prompt, templateHash, langfusePrompt} = buildProjectPrompt(
    {pathway, checkpoint, step, plan, files},
    await fetchPromptTemplate(PROJECT_PROMPT_KEY, levelId)
  );
  const startedAt = Date.now();
  const sendGenerated = (errorType?: string) => {
    sendAdaptiveEvent(EVENTS.ADAPTIVE_PROJECT_GENERATED, {
      ...stepProperties(checkpoint, step),
      success: !errorType,
      latencyMs: Date.now() - startedAt,
      errorType,
    });
    if (errorType)
      sendAiStaticFallbackUsed('project', errorType, checkpoint, step);
  };
  // Only what the student wrote is moderated; a chosen answer is authored text.
  const typed = plan.answers.filter(a => a.typed).map(a => a.answer);
  const moderation = typed.length
    ? await moderateInput(typed.join('\n\n'), aichatContext)
    : 'ok';
  if (moderation !== 'ok') {
    Lab2Registry.getInstance().getMetricsReporter().logWarning({
      message:
        'Adaptive project not generated: answers did not clear moderation',
      moderation,
      pathwayId: pathway.id,
      stepId: step.id,
    });
    sendGenerated(
      moderation === 'flagged'
        ? 'answersFlaggedByModeration'
        : 'moderationCheckFailed'
    );
    return undefined;
  }

  const {output, traceId} = await generate({
    schema: projectOutputSchema,
    model: ADAPTIVE_MODELS.STANDARD,
    prompt,
    context: aichatContext,
    trace: {
      name: 'adaptive-project',
      metadata: {
        pathwayId: pathway.id,
        checkpointId: checkpoint.id,
        stepId: step.id,
      },
    },
    langfusePrompt,
  });
  if (!output || !traceId) {
    sendGenerated('modelErrorOrInvalidOutput');
    return undefined;
  }
  const written = [
    output.name,
    output.description,
    ...output.files.map(file => file.contents),
  ].join('\n\n');
  const outputModeration = await moderateOutput(written, aichatContext);
  if (outputModeration !== 'ok') {
    Lab2Registry.getInstance().getMetricsReporter().logWarning({
      message:
        'Adaptive project not used: the generated site did not clear moderation',
      moderation: outputModeration,
      pathwayId: pathway.id,
      stepId: step.id,
      traceId,
    });
    sendGenerated(
      outputModeration === 'flagged'
        ? 'outputFlaggedByModeration'
        : 'moderationCheckFailed'
    );
    return undefined;
  }
  const seeded = applyGeneratedFiles(sources, output.files);
  if (!seeded) {
    sendGenerated('noGeneratedFileMatchedProject');
    return undefined;
  }
  sendGenerated();
  return {
    name: output.name,
    description: output.description,
    sources: seeded,
    traceId,
    templateHash,
  };
}
