// The prompt behind a generated project, the template rewritten around what
// the student said they want to make, and the shape it must come back in.

import {codeBlock} from '@codebridge/utils/codeBlock';
import {z} from 'zod';

import {ProjectFile} from '@cdo/apps/lab2/types';
import {AdaptivePromptKeys} from '@cdo/generated-scripts/sharedConstants';

import {CheckpointPlan} from '../project/plan';
import {Checkpoint, LevelStep, Pathway} from '../types';

import {labEnvironment} from './labEnvironments';
import {
  BuiltPrompt,
  buildPrompt,
  fallbackTemplate,
} from './langfuse/buildPrompt';
import {PromptVariables} from './langfuse/compilePrompt';
import {LangfusePromptTemplate, PromptKey} from './langfuse/prompt';
import projectGenerationTemplate from './prompts/project-generation.md';

export const PROJECT_PROMPT_KEY: PromptKey =
  AdaptivePromptKeys.PROJECT_GENERATION;

export const PROJECT_PROMPT_FALLBACK = fallbackTemplate(
  projectGenerationTemplate
);

export const projectOutputSchema = z.object({
  /** The project's name, a few words. */
  name: z.string().min(1).max(60),
  /** One sentence on what the project is, for the project card. */
  description: z.string().min(1).max(300),
  /** Template files rewritten in full. A file left out stays as authored. */
  files: z
    .array(z.object({name: z.string().min(1), contents: z.string()}))
    .min(1),
});

export type ProjectOutput = z.infer<typeof projectOutputSchema>;

export interface ProjectPromptInput {
  pathway: Pathway;
  checkpoint: Checkpoint;
  step: LevelStep;
  /** The checkpoint's plan: the answers, and the sentence they fill once complete. */
  plan: CheckpointPlan;
  /** The template's editable files, the only ones the model may rewrite. */
  files: ProjectFile[];
}

export function buildProjectPrompt(
  input: ProjectPromptInput,
  template?: LangfusePromptTemplate
): BuiltPrompt {
  return buildPrompt(
    projectPromptVariables(input),
    template,
    PROJECT_PROMPT_FALLBACK
  );
}

export function projectPromptVariables({
  pathway,
  checkpoint,
  step,
  plan,
  files,
}: ProjectPromptInput): PromptVariables {
  return {
    lab_environment: labEnvironment(pathway) ?? '',
    pathway_title: pathway.title,
    pathway_objective: pathway.objective,
    checkpoint_title: checkpoint.title,
    checkpoint_description: checkpoint.description,
    step_title: step.title,
    step_prompt: step.projectPrompt ?? '',
    plan_sentence: plan.sentence ?? '',
    student_answers: plan.answers
      .map(({question, answer}) => `Q: ${question}\nA: ${answer}`)
      .join('\n\n'),
    template_files: files
      .map(file => `filename: ${file.name}\n${codeBlock(file.contents)}`)
      .join('\n\n'),
  };
}
