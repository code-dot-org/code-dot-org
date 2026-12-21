import {z} from 'zod';

import {AdaptivePromptKeys} from '@cdo/generated-scripts/sharedConstants';

import {Checkpoint, LevelStep, Pathway, PathwayProjectInfo} from '../types';

import {evidenceLevelLines} from './evidenceLevels';
import {labEnvironment} from './labEnvironments';
import {
  BuiltPrompt,
  buildPrompt,
  fallbackTemplate,
} from './langfuse/buildPrompt';
import {PromptVariables} from './langfuse/compilePrompt';
import {LangfusePromptTemplate, PromptKey} from './langfuse/prompt';
import stepInstructionsTemplate from './prompts/step-instructions.md';

export const INSTRUCTIONS_PROMPT_KEY: PromptKey =
  AdaptivePromptKeys.STEP_INSTRUCTIONS;

/** Version 1, which compiles to the pre-Langfuse prompt so saved inputsHashes still match. */
export const INSTRUCTIONS_PROMPT_FALLBACK = fallbackTemplate(
  stepInstructionsTemplate
);

export const generatedInstructionsSchema = z.object({
  /** Markdown the student reads, in place of the authored instructions. */
  instructions: z.string().min(1),
});

export type GeneratedInstructions = z.infer<typeof generatedInstructionsSchema>;

export interface InstructionsPromptInput {
  pathway: Pathway;
  checkpoint: Checkpoint;
  step: LevelStep;
  project: PathwayProjectInfo & {sourceCode: string};
  /** The authored instructions, whose objective, tone and length the result keeps. */
  fallback?: string;
}

/** Instructions saved without a template hash were built from version 1. */
export const savedTemplateHash = (templateHash: string | undefined): string =>
  templateHash ?? INSTRUCTIONS_PROMPT_FALLBACK.hash;

export function buildInstructionsPrompt(
  input: InstructionsPromptInput,
  template?: LangfusePromptTemplate
): BuiltPrompt {
  return buildPrompt(
    instructionsPromptVariables(input),
    template,
    INSTRUCTIONS_PROMPT_FALLBACK
  );
}

export function instructionsPromptVariables({
  pathway,
  checkpoint,
  step,
  project,
  fallback,
}: InstructionsPromptInput): PromptVariables {
  const {validation} = step;
  const skill = validation && pathway.skills[validation.measures.skillId];
  const levels = skill ? evidenceLevelLines(skill) : '';
  return {
    lab_environment: labEnvironment(pathway) ?? '',
    pathway_title: pathway.title,
    pathway_objective: pathway.objective,
    checkpoint_title: checkpoint.title,
    checkpoint_description: checkpoint.description,
    step_title: step.title,
    step_prompt: step.instructionsPrompt ?? '',
    project_name: project.name ?? '',
    project_description: project.description ?? '',
    project_files: project.sourceCode,
    authored_instructions: fallback ?? '',
    condition: validation?.condition ?? '',
    skill_title: levels && skill ? skill.title : '',
    skill_description: levels && skill ? skill.description : '',
    evidence_levels: levels,
  };
}
