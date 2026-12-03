// Checks the schemas alone cannot make: skill references, checkpoint graph
// shape, question and choice ids, branch conditions, plan slots, each level
// played by at most one step, and whether each level step's `project` flag
// agrees with the level the server resolved for it.

import {z} from 'zod';

import {PROJECT_STEP_ID} from '../../progress/model';
import {allCheckpoints} from '../helpers';
import {pathwaySchema, pathwaySourceSchema} from '../pathway';
import {planTemplateSlots} from '../planTemplate';
import {
  OTHER_CHOICE_ID,
  ScaleRange,
  isInScaleRange,
  scaleQuestionSchema,
  scaleValues,
} from '../question';
import {REVIEW_DECISIONS} from '../steps/review';

// A source has no resolved levels, so its project flags go unchecked.
type Pathway =
  | z.infer<typeof pathwaySchema>
  | z.infer<typeof pathwaySourceSchema>;
type Checkpoint = Pathway['checkpoints'][number];

// Where a checkpoint lives in the file, for messages.
const at = (pathway: Pathway, checkpoint: Checkpoint): string =>
  checkpoint === pathway.finish?.checkpoint
    ? 'finish.checkpoint'
    : `checkpoints.${checkpoint.id}`;

/**
 * Detects and returns any reference problems in a pathway.
 */
export function findReferenceProblems(pathway: Pathway): string[] {
  return [
    ...findSkillProblems(pathway),
    ...findCheckpointProblems(pathway),
    ...findQuestionProblems(pathway),
    ...findBranchProblems(pathway),
    ...findPlanProblems(pathway),
    ...findLevelReuseProblems(pathway),
    ...findLevelStepProblems(pathway),
    ...findEvidenceProblems(pathway),
  ];
}

/**
 * Detects question ids used more than once, counting a review step's
 * decision as a question, and multiple choice questions whose choice ids
 * repeat, take the typed answer's id, or whose correct choice is not among
 * them.
 */
function findQuestionProblems(pathway: Pathway): string[] {
  const problems: string[] = [];
  const seen = new Set<string | number>();
  const duplicates = new Set<string | number>();
  for (const checkpoint of allCheckpoints<Checkpoint>(pathway)) {
    for (const step of checkpoint.steps) {
      if (step.kind === 'review') {
        if (seen.has(step.questionId)) duplicates.add(step.questionId);
        seen.add(step.questionId);
      }
      if (step.kind !== 'questions') continue;
      step.questions.forEach((question, index) => {
        if (seen.has(question.id)) duplicates.add(question.id);
        seen.add(question.id);

        if (question.type !== 'MultipleChoiceQuestion') return;
        const where = `${at(pathway, checkpoint)}.steps.${
          step.id
        }.questions.${index}`;
        const choiceIds = new Set<string>();
        const repeated = new Set<string>();
        for (const {id} of question.choices) {
          if (choiceIds.has(id)) repeated.add(id);
          choiceIds.add(id);
        }
        for (const id of repeated) {
          problems.push(`${where}: choice id '${id}' is used more than once`);
        }
        if (choiceIds.has(OTHER_CHOICE_ID)) {
          problems.push(
            `${where}: choice id '${OTHER_CHOICE_ID}' is reserved for a typed answer`
          );
        }
        const {correctChoiceId} = question;
        if (correctChoiceId !== undefined && !choiceIds.has(correctChoiceId)) {
          problems.push(
            `${where}.correctChoiceId: '${correctChoiceId}' is not one of its choices`
          );
        }
      });
    }
  }
  return [
    ...[...duplicates].map(
      id => `checkpoints: question id '${id}' is used more than once`
    ),
    ...problems,
  ];
}

/**
 * Detects branch conditions that can never be met: `showIf` must name an
 * earlier questions step in the same checkpoint, a multiple choice question
 * in it, and one of that question's choices, or the typed answer where the
 * question allows one; or a scale question in it and a range that overlaps
 * the scale; or an earlier review step, its question id and one of its
 * decisions.
 */
function findBranchProblems(pathway: Pathway): string[] {
  const problems: string[] = [];
  for (const checkpoint of allCheckpoints<Checkpoint>(pathway)) {
    checkpoint.steps.forEach((step, index) => {
      if (!step.showIf) return;
      const where = `${at(pathway, checkpoint)}.steps.${step.id}.showIf`;
      const {stepId, questionId} = step.showIf;
      const choiceId =
        'choiceId' in step.showIf ? step.showIf.choiceId : undefined;
      const target = checkpoint.steps
        .slice(0, index)
        .find(earlier => earlier.id === stepId);
      if (!target) {
        problems.push(
          `${where}: '${stepId}' is not an earlier step in the checkpoint`
        );
        return;
      }
      if (target.kind === 'review') {
        if (choiceId === undefined) {
          problems.push(`${where}: a review step's decision needs a choiceId`);
        } else if (target.questionId !== questionId) {
          problems.push(
            `${where}: '${stepId}' saves its decision under question ${target.questionId}, not ${questionId}`
          );
        } else if (
          !(REVIEW_DECISIONS as readonly string[]).includes(choiceId)
        ) {
          problems.push(
            `${where}: '${choiceId}' is not a review decision (${REVIEW_DECISIONS.join(
              ', '
            )})`
          );
        }
        return;
      }
      if (target.kind !== 'questions') {
        problems.push(`${where}: '${stepId}' is not a questions step`);
        return;
      }
      const question = target.questions.find(q => q.id === questionId);
      if (!('choiceId' in step.showIf)) {
        if (!question || question.type !== 'scale') {
          problems.push(
            `${where}: '${stepId}' has no scale question ${questionId}`
          );
        } else {
          problems.push(...scaleRangeProblems(where, question, step.showIf));
        }
        return;
      }
      if (!question || question.type !== 'MultipleChoiceQuestion') {
        problems.push(
          `${where}: '${stepId}' has no multiple choice question ${questionId}`
        );
        return;
      }
      const allowed =
        question.choices.some(c => c.id === choiceId) ||
        (choiceId === OTHER_CHOICE_ID && !!question.allowOther);
      if (!allowed) {
        problems.push(
          `${where}: '${choiceId}' is not one of question ${questionId}'s choices`
        );
      }
    });
  }
  return problems;
}

/**
 * Detects plan slots that do not line up: every slot a checkpoint's plan
 * template names must be filled by a plan question in the checkpoint, every
 * plan question must fill a slot the template names, and a review step needs
 * the checkpoint's plan and a later project step with a prompt to build.
 */
function findPlanProblems(pathway: Pathway): string[] {
  const problems: string[] = [];
  for (const checkpoint of allCheckpoints<Checkpoint>(pathway)) {
    const where = `${at(pathway, checkpoint)}`;
    const slots = checkpoint.plan
      ? planTemplateSlots(checkpoint.plan.template)
      : [];
    const filled = new Set<string>();
    checkpoint.steps.forEach((step, index) => {
      if (step.kind === 'review') {
        if (!checkpoint.plan) {
          problems.push(
            `${where}.steps.${step.id}: a review step needs the checkpoint's plan template`
          );
        }
        const builds = checkpoint.steps
          .slice(index + 1)
          .some(later => later.kind === 'level' && later.projectPrompt);
        if (!builds) {
          problems.push(
            `${where}.steps.${step.id}: no later project step with a projectPrompt to build`
          );
        }
      }
      if (step.kind !== 'questions') return;
      step.questions.forEach((question, qi) => {
        if (question.type === 'scale' || !question.plan) return;
        const at = `${where}.steps.${step.id}.questions.${qi}.plan`;
        if (!checkpoint.plan) {
          problems.push(`${at}: the checkpoint has no plan template`);
        } else if (!slots.includes(question.plan)) {
          problems.push(
            `${at}: the plan template has no slot '{${question.plan}}'`
          );
        }
        filled.add(question.plan);
      });
    });
    for (const slot of slots) {
      if (!filled.has(slot)) {
        problems.push(
          `${where}.plan.template: no plan question fills '{${slot}}'`
        );
      }
    }
  }
  return problems;
}

/**
 * Detects a level played by more than one step, or by a step and the project
 * view: level steps must be unique and must not name the project template.
 */
function findLevelReuseProblems(pathway: Pathway): string[] {
  const problems: string[] = [];
  const template = pathway.project.templateLevel;
  const firstUse = new Map<string, string>();
  for (const checkpoint of allCheckpoints<Checkpoint>(pathway)) {
    for (const step of checkpoint.steps) {
      if (step.kind !== 'level') continue;
      const where = `${at(pathway, checkpoint)}.steps.${step.id}`;
      if (step.level === template) {
        problems.push(
          `${where}: level '${step.level}' is the project template level, which only the project view plays`
        );
      }
      const earlier = firstUse.get(step.level);
      if (earlier) {
        problems.push(
          `${where}: level '${step.level}' is already played by ${earlier}`
        );
      } else {
        firstUse.set(step.level, where);
      }
    }
  }
  return problems;
}

/**
 * Detects level steps whose `project` flag disagrees with their level: a
 * project step's level must share the pathway's project template, and a
 * sandbox step's must not (skipped when the level did not resolve), and
 * sandbox steps that ask for generated instructions, a generated project or
 * validation.
 */
function findLevelStepProblems(pathway: Pathway): string[] {
  const problems: string[] = [];
  const template = pathway.project.templateLevel;
  for (const checkpoint of allCheckpoints<Checkpoint>(pathway)) {
    for (const step of checkpoint.steps) {
      if (step.kind !== 'level') continue;
      const where = `${at(pathway, checkpoint)}.steps.${step.id}`;
      if (step.instructionsPrompt && !step.project) {
        problems.push(
          `${where}: instructionsPrompt needs the student's project, so the step must be marked project`
        );
      }
      if (step.projectPrompt && !step.project) {
        problems.push(
          `${where}: projectPrompt builds the student's project, so the step must be marked project`
        );
      }
      if (step.validation && !step.project) {
        problems.push(
          `${where}: validation judges the student's project, so the step must be marked project`
        );
      }
      if (!('levelProperties' in step) || !step.levelProperties) continue;
      const sharesProject =
        step.level === template ||
        step.levelProperties.projectTemplateLevelName === template;
      if (step.project && !sharesProject) {
        problems.push(
          `${where}: marked project but level '${step.level}' does not use template '${template}'`
        );
      } else if (!step.project && sharesProject) {
        problems.push(
          `${where}: level '${step.level}' uses the project template but the step is not marked project`
        );
      }
    }
  }
  return problems;
}

/**
 * Detects and returns any problems with skills: map keys must match ids and
 * checkpoints may only reference skills in the map.
 */
function findSkillProblems(pathway: Pathway): string[] {
  const problems: string[] = [];
  for (const [skillId, skill] of Object.entries(pathway.skills)) {
    if (skill.id !== skillId) {
      problems.push(`skills.${skillId}: id '${skill.id}' does not match key`);
    }
  }
  for (const checkpoint of allCheckpoints<Checkpoint>(pathway)) {
    for (const skillId of checkpoint.skillIds || []) {
      if (!pathway.skills[skillId]) {
        problems.push(
          `${at(pathway, checkpoint)}.skillIds: unknown skill '${skillId}'`
        );
      }
    }
  }
  return problems;
}

/**
 * Detects and returns any problems with the checkpoint graph: ids are
 * unique, `requires` name known checkpoints, at least one checkpoint is a
 * root, every checkpoint can eventually unlock, meaning its `requires`
 * chains all lead back to a root rather than looping, only a checkpoint
 * that no other checkpoints require has a `destination`, and a destination
 * is one the pathway declares when it declares any.
 */
function findCheckpointProblems(pathway: Pathway): string[] {
  const where = 'checkpoints';
  const problems: string[] = [];
  const ids = new Set(pathway.checkpoints.map(c => c.id));
  if (ids.size !== pathway.checkpoints.length) {
    problems.push(`${where}: ids must be unique`);
  }
  if (!pathway.checkpoints.some(c => !c.requires?.length)) {
    problems.push(`${where}: no root (every checkpoint has requires)`);
  }

  const unknownRequires = new Set<string>();
  for (const checkpoint of pathway.checkpoints) {
    for (const req of checkpoint.requires || []) {
      if (!ids.has(req)) {
        unknownRequires.add(checkpoint.id);
        problems.push(
          `${where}.${checkpoint.id}.requires: unknown checkpoint '${req}'`
        );
      }
    }
  }

  // A checkpoint can unlock only if every requires chain beneath it ends at
  // a root. A cycle anywhere in those chains strands it forever.
  const requiresOf = new Map(
    pathway.checkpoints.map(c => [c.id, c.requires || []])
  );
  const state = new Map<string, 'visiting' | boolean>();
  const reachesRoot = (id: string): boolean => {
    const known = state.get(id);
    if (known === 'visiting') return false;
    if (known !== undefined) return known;
    state.set(id, 'visiting');
    const requires = requiresOf.get(id);
    const result =
      requires !== undefined &&
      requires.every(r => ids.has(r) && reachesRoot(r));
    state.set(id, result);
    return result;
  };
  for (const checkpoint of pathway.checkpoints) {
    if (unknownRequires.has(checkpoint.id)) continue;
    if (!reachesRoot(checkpoint.id)) {
      problems.push(
        `${where}.${checkpoint.id}: can never unlock; its requires never lead back to a root`
      );
    }
  }

  const requiredBy = new Map<string, string>();
  for (const checkpoint of pathway.checkpoints) {
    for (const req of checkpoint.requires || []) {
      if (!requiredBy.has(req)) requiredBy.set(req, checkpoint.id);
    }
  }
  for (const checkpoint of pathway.checkpoints) {
    const child = requiredBy.get(checkpoint.id);
    if (checkpoint.destination && child) {
      problems.push(
        `${where}.${checkpoint.id}.destination: only a checkpoint that no other checkpoints require may have one but '${child}' requires it`
      );
    }
    if (
      checkpoint.destination &&
      pathway.destinations &&
      !pathway.destinations[checkpoint.destination]
    ) {
      problems.push(
        `${where}.${checkpoint.id}.destination: unknown destination '${checkpoint.destination}'`
      );
    }
  }

  const required = pathway.finish?.requiredCheckpoints;
  if (required !== undefined && required > pathway.checkpoints.length) {
    problems.push(
      `finish.requiredCheckpoints: ${required} is more than the pathway's ${pathway.checkpoints.length} checkpoints`
    );
  }

  const finish = pathway.finish?.checkpoint;
  if (finish && ids.has(finish.id)) {
    problems.push(
      `finish.checkpoint: id '${finish.id}' is already a checkpoint's`
    );
  }
  for (const field of [
    'requires',
    'destination',
    'routeAfterCompletion',
    'skippable',
  ] as const) {
    if (finish?.[field] !== undefined) {
      problems.push(
        `finish.checkpoint.${field}: the finish checkpoint has no place on the map`
      );
    }
  }

  const stepIds = allCheckpoints<Checkpoint>(pathway).flatMap(c =>
    c.steps.map(s => s.id)
  );
  if (new Set(stepIds).size !== stepIds.length) {
    problems.push(`${where}: step ids must be unique across checkpoints`);
  }
  // The project screen plays a step of its own under this id.
  if (stepIds.includes(PROJECT_STEP_ID)) {
    problems.push(`${where}: step id '${PROJECT_STEP_ID}' is reserved`);
  }
  return problems;
}

/**
 * Detects and returns any problems with evidence fields: a question's
 * `measures` must name a known skill, take the graded form exactly when the
 * question has a correct choice, list only real choice ids, and name only
 * evidence levels the skill describes in `evidenceLevels`; a checkpoint's
 * `targetEvidenceLevels` must name only skills in its `skillIds`, at evidence
 * levels they describe; `skippable` needs `skillIds`; and a level step's
 * `validation` must measure a skill in its checkpoint's `skillIds` that
 * describes evidence levels to rate on.
 */
function findEvidenceProblems(pathway: Pathway): string[] {
  const problems: string[] = [];
  const checkEvidenceLevel = (
    where: string,
    skillId: string,
    evidenceLevel: number
  ) => {
    const described = pathway.skills[skillId]?.evidenceLevels;
    if (evidenceLevel > 0 && described && !(evidenceLevel in described)) {
      problems.push(
        `${where}: skill '${skillId}' describes no evidence level ${evidenceLevel}`
      );
    }
  };

  for (const checkpoint of allCheckpoints<Checkpoint>(pathway)) {
    const where = `${at(pathway, checkpoint)}`;
    if (checkpoint.skippable && !checkpoint.skillIds?.length) {
      problems.push(`${where}: skippable needs skillIds`);
    }
    for (const [skillId, evidenceLevel] of Object.entries(
      checkpoint.targetEvidenceLevels || {}
    )) {
      if (!checkpoint.skillIds?.includes(skillId)) {
        problems.push(
          `${where}.targetEvidenceLevels: '${skillId}' is not in skillIds`
        );
      } else if (pathway.skills[skillId]) {
        checkEvidenceLevel(
          `${where}.targetEvidenceLevels.${skillId}`,
          skillId,
          evidenceLevel
        );
      }
    }

    for (const step of checkpoint.steps) {
      if (step.kind === 'level' && step.validation) {
        const where = `${at(pathway, checkpoint)}.steps.${
          step.id
        }.validation.measures`;
        const {skillId} = step.validation.measures;
        if (!checkpoint.skillIds?.includes(skillId)) {
          problems.push(`${where}: '${skillId}' is not in skillIds`);
        } else if (!pathway.skills[skillId]?.evidenceLevels) {
          problems.push(
            `${where}: skill '${skillId}' describes no evidence levels to rate on`
          );
        }
      }
      if (step.kind !== 'questions') continue;
      step.questions.forEach((question, index) => {
        if (question.type === 'freeResponse' || !question.measures) return;
        const where = `${at(pathway, checkpoint)}.steps.${
          step.id
        }.questions.${index}.measures`;
        const {skillId} = question.measures;
        if (!pathway.skills[skillId]) {
          problems.push(`${where}: unknown skill '${skillId}'`);
        }
        if (question.type === 'scale') {
          const {ranges} = question.measures;
          ranges.forEach((range, ri) => {
            problems.push(
              ...scaleRangeProblems(`${where}.ranges.${ri}`, question, range)
            );
            checkEvidenceLevel(
              `${where}.ranges.${ri}`,
              skillId,
              range.evidenceLevel
            );
          });
          const sorted = [...ranges].sort((a, b) => a.from - b.from);
          for (let i = 1; i < sorted.length; i++) {
            if (sorted[i].from <= sorted[i - 1].to) {
              problems.push(
                `${where}: ranges ${sorted[i - 1].from}-${
                  sorted[i - 1].to
                } and ${sorted[i].from}-${sorted[i].to} overlap`
              );
            }
          }
          return;
        }
        const {measures} = question;
        const graded = question.correctChoiceId !== undefined;
        if ('evidenceLevel' in measures) {
          if (!graded) {
            problems.push(
              `${where}: evidenceLevel needs a correctChoiceId; a survey question lists evidenceLevels by choice`
            );
          }
          checkEvidenceLevel(where, measures.skillId, measures.evidenceLevel);
          return;
        }
        if (graded) {
          problems.push(
            `${where}: a question with a correctChoiceId measures one evidenceLevel, not evidenceLevels by choice`
          );
        }
        const choiceIds = new Set(question.choices.map(c => c.id));
        if (question.allowOther) choiceIds.add(OTHER_CHOICE_ID);
        for (const [choiceId, evidenceLevel] of Object.entries(
          measures.evidenceLevels
        )) {
          if (!choiceIds.has(choiceId)) {
            problems.push(`${where}: '${choiceId}' is not one of its choices`);
          }
          checkEvidenceLevel(
            `${where}.${choiceId}`,
            measures.skillId,
            evidenceLevel
          );
        }
      });
    }
  }
  return problems;
}

/** Detects a scale range no answer can fall in. */
function scaleRangeProblems(
  where: string,
  question: z.infer<typeof scaleQuestionSchema>,
  range: ScaleRange
): string[] {
  const {from, to} = range;
  const fractional = [from, to].find(
    bound => bound !== undefined && !Number.isInteger(bound)
  );
  if (fractional !== undefined) {
    return [`${where}: ${fractional} must be a whole number`];
  }
  if (from !== undefined && to !== undefined && from > to) {
    return [`${where}: from ${from} exceeds to ${to}`];
  }
  if (scaleValues(question).some(value => isInScaleRange(value, range))) {
    return [];
  }
  return [`${where}: no value of question ${question.id}'s scale lies in it`];
}
