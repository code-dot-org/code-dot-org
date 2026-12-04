// The prompt behind generated step instructions, and the shape it must come
// back in. Its wording lives in Langfuse as adaptive/step-instructions; this
// file supplies the variables and a fallback copy.

import {z} from 'zod';

import {hashString} from '@cdo/apps/utils';

import {reportAdaptiveError} from '../observability';
import {Checkpoint, LevelStep, Pathway, PathwayProjectInfo} from '../types';

import {evidenceLevelLines} from './evidenceLevels';
import {labEnvironment} from './labEnvironments';
import {
  LangfusePromptTemplate,
  PromptKey,
  PromptVariables,
  compilePrompt,
} from './langfuse/prompt';
import {LangfusePromptRef} from './langfuse/trace';

export const INSTRUCTIONS_PROMPT_KEY: PromptKey = 'step-instructions';

/** Version 1, which compiles to the pre-Langfuse prompt so saved inputsHashes still match. */
export const INSTRUCTIONS_PROMPT_FALLBACK = [
  'You write the instructions a student reads for one step of a project-based learning pathway. The student is building their own project in a coding lab, and these instructions tell them what to do next in it.',
  '',
  '[[#lab_environment]]',
  'How the student works in this lab:',
  '{{lab_environment}}',
  '',
  '[[/lab_environment]]',
  'Pathway: {{pathway_title}}',
  'Objective: {{pathway_objective}}',
  '',
  'Checkpoint: {{checkpoint_title}}',
  '{{checkpoint_description}}',
  '',
  'Step: {{step_title}}',
  'What this step should get the student to do:',
  '{{step_prompt}}',
  '',
  'The student\'s project is called [[#project_name]]"{{project_name}}"[[/project_name]][[^project_name]]untitled so far[[/project_name]].',
  '[[#project_description]]',
  'They describe it as: {{project_description}}',
  '[[/project_description]]',
  '',
  '[[#project_files]]',
  'Their project files right now:',
  '{{project_files}}',
  '[[/project_files]]',
  '[[^project_files]]',
  'Their project has no files yet.',
  '[[/project_files]]',
  '',
  '[[#authored_instructions]]',
  'TEMPLATE. These are the authored instructions for this step, written for any student. Base yours on them: keep the same structure (including any heading such as "Do This:"), markdown formatting, tone and objective, and change only the content so it fits this student\'s project.',
  '```',
  '{{authored_instructions}}',
  '```',
  '',
  '[[/authored_instructions]]',
  '[[#condition]]',
  'HOW THE WORK IS CHECKED',
  'When the student finishes, the change they made in this step is checked against this condition:',
  '{{condition}}',
  '[[#evidence_levels]]',
  'EVIDENCE LEVELS for the skill "{{skill_title}}": {{skill_description}}',
  '{{evidence_levels}}',
  '[[/evidence_levels]]',
  '',
  '[[/condition]]',
  'Write the instructions for this student. The goal is for them to actually read and act on the box, so it must be scannable, action-first, and concrete.',
  '',
  '- If the template has a heading, start with that same heading on its own line.',
  '[[#condition]]- The steps must ask for exactly what the condition names, in terms of their project, so work that follows them meets it. Do not mention the check or quote the condition.[[/condition]]',
  '[[#evidence_levels]]- Ask for work at the highest evidence level listed.[[/evidence_levels]]',
  '- An opening acknowledgement is fine if it is short and part of a sentence that leads into the first step, such as "Your header looks great! Now add...". No separate recap of what the page already has.',
  '- Name their actual project content (title, description, page text) where it shows them what to do.',
  '- Stay within what the step asks for; do not add goals.',
  '- Second person, markdown, plain language at an 8th grade reading level.',
  '',
  'FORMAT RULES',
  '',
  '1. One step per prompt the student must write.',
  '   - If the task involves two separate prompts, write two steps.',
  '   - Each step contains exactly one action. Do not combine actions in a single step or bury a second task in a sub-clause.',
  '   - No more than three steps, ideally one or two.',
  '   - Number the steps only when there are two or more. A single step goes unnumbered on the line after the heading.',
  '',
  '2. Bold the action verb phrase in each step.',
  '   - Bold only the core task (for example, "change the font" or "add one short sentence"), not the whole sentence.',
  '   - Bold nothing else in the steps, so the bolding stays meaningful on a skim.',
  '   - Start each step with a verb, and keep each step to one short line.',
  '',
  '3. Keep it short.',
  '   - The whole box, heading included, is 50 words at most; aim for 40.',
  '   - Put the first action at the top. Put rationale or background after the steps, or leave it out.',
  '',
  'EXAMPLE OUTPUT FORMAT, two steps',
  '',
  '**Do This:**',
  '1. [Verb] **[bolded action]** [object and location].',
  '2. [Verb] **[bolded action]** [object and location].',
  '',
  'EXAMPLE OUTPUT FORMAT, one step',
  '',
  '**Do This:**',
  '[Verb] **[bolded action]** [object and location].',
  '',
  'Return only the formatted box, with no preamble or commentary.',
].join('\n');

const FALLBACK_TEMPLATE_HASH = hashTemplate(INSTRUCTIONS_PROMPT_FALLBACK);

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

export interface InstructionsPrompt {
  prompt: string;
  /** Saved with what it generates, to tell a template change from an input change. */
  templateHash: string;
  /** Absent when the prompt came from the fallback. */
  langfusePrompt?: LangfusePromptRef;
}

export function hashTemplate(template: string): string {
  return hashString(template);
}

/** Instructions saved without a template hash were built from version 1. */
export const savedTemplateHash = (templateHash: string | undefined): string =>
  templateHash ?? FALLBACK_TEMPLATE_HASH;

/** A Langfuse template that does not compile is reported and replaced by the fallback. */
export function buildInstructionsPrompt(
  input: InstructionsPromptInput,
  template?: LangfusePromptTemplate
): InstructionsPrompt {
  const variables = instructionsPromptVariables(input);
  if (template) {
    try {
      return {
        prompt: compilePrompt(template.text, variables).trimEnd(),
        templateHash: hashTemplate(template.text),
        langfusePrompt: {name: template.name, version: template.version},
      };
    } catch (error) {
      reportAdaptiveError('Adaptive prompt template did not compile', error, {
        prompt: template.name,
        version: template.version,
      });
    }
  }
  return {
    prompt: compilePrompt(INSTRUCTIONS_PROMPT_FALLBACK, variables),
    templateHash: FALLBACK_TEMPLATE_HASH,
  };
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
