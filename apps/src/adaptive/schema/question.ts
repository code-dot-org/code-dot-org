import {z} from 'zod';

import {QuizQuestionSummary} from '@cdo/apps/quiz/types';

import {stepBaseSchema} from './steps/base';
import {subsetOf} from './subsetOf';

/**
 * What a question's answer says about one skill. A graded question, one with
 * `correctChoiceId`, measures `evidenceLevel` when answered correctly and
 * nothing otherwise; a survey question measures the evidence level listed
 * for the chosen choice. Evidence level 0 is no evidence.
 */
export const measuresSchema = z.union([
  z.strictObject({
    skillId: z.string().min(1),
    evidenceLevel: z.number().int().min(1),
  }),
  z.strictObject({
    skillId: z.string().min(1),
    /**
     * The evidence level each choice shows, by choice id. A choice left out
     * measures nothing.
     */
    evidenceLevels: z.record(z.string().min(1), z.number().int().min(0)),
  }),
]);

/** What a question's answer says about one skill. */
export type Measures = z.infer<typeof measuresSchema>;

/** The answer id of a typed answer to a multiple choice question that allows one. */
export const OTHER_CHOICE_ID = 'other';

/**
 * The slot of the checkpoint's plan template this question's answer fills.
 * Quoted to the prompts that build on the plan.
 */
const planSlotSchema = z.string().min(1).optional();

/** A multiple choice question that does not rely on Quiz BE (but looks like a Quiz).
 * This should be used for diagnostics and surveys and Quiz backed levels (when implemented)
 * should be used for evaluation.
 */
export const multipleChoiceDiagnosticQuestionSchema = subsetOf<
  Omit<QuizQuestionSummary, 'page'> & {
    correctChoiceId?: string;
    measures?: Measures;
    allowOther?: {placeholder?: string};
    plan?: string;
  }
>()(
  z.strictObject({
    id: z.number().int().positive(),
    type: z.literal('MultipleChoiceQuestion'),
    questionName: z.string().min(1),
    questionTitle: z.string().min(1),
    choices: z
      .array(z.strictObject({id: z.string().min(1), text: z.string().min(1)}))
      .min(2),
    /**
     * When supplied, the student retries until correct.
     * Otherwise any option allows the student to continue.
     */
    correctChoiceId: z.string().min(1).optional(),
    measures: measuresSchema.optional(),
    /**
     * Offers a typed answer beside the choices, saved under the answer id
     * OTHER_CHOICE_ID with its text.
     */
    allowOther: z
      .strictObject({placeholder: z.string().min(1).optional()})
      .optional(),
    plan: planSlotSchema,
  })
);

export const freeResponseQuestionSchema = z.strictObject({
  id: z.number().int().positive(),
  type: z.literal('freeResponse'),
  text: z.string().min(1),
  /** Shown above the text area. */
  descriptionText: z.string().min(1).optional(),
  placeholder: z.string().optional(),
  plan: planSlotSchema,
});

/** Under `none`, Submit waits for the student to pick a value. */
export const SCALE_STARTS = ['none', 'min', 'mid', 'high'] as const;

/** Numbers above the track: at every position, at min and max, or none. */
export const SCALE_NUMBER_LABELS = ['none', 'ends', 'all'] as const;

/** Keeps keyboard travel and tick marks usable. */
const MAX_SCALE_POSITIONS = 100;

const scaleIntSchema = z.number().int({error: 'must be a whole number'});

/** Bounds included; a missing one is open. */
export interface ScaleRange {
  from?: number;
  to?: number;
}

export function scaleValues({
  min,
  max,
  step = 1,
}: {
  min: number;
  max: number;
  step?: number;
}): number[] {
  const count = (max - min) / step + 1;
  return Array.from({length: count}, (_, i) => min + i * step);
}

export function isInScaleRange(value: number, {from, to}: ScaleRange) {
  return (
    (from === undefined || value >= from) && (to === undefined || value <= to)
  );
}

/** A value in no range measures nothing. */
export const scaleMeasuresSchema = z.strictObject({
  skillId: z.string().min(1),
  ranges: z
    .array(
      z.strictObject({
        from: scaleIntSchema,
        to: scaleIntSchema,
        evidenceLevel: z.number().int().min(0),
      })
    )
    .min(1),
});

export const scaleQuestionSchema = z
  .strictObject({
    id: z.number().int().positive(),
    type: z.literal('scale'),
    text: z.string().min(1),
    /** Shown under the question. */
    descriptionText: z.string().min(1).optional(),
    min: scaleIntSchema,
    max: scaleIntSchema,
    /** Defaults to 1. */
    step: scaleIntSchema.positive().optional(),
    lowLabel: z.string().min(1),
    highLabel: z.string().min(1),
    /** Defaults to `none`. */
    start: z.enum(SCALE_STARTS).optional(),
    showTicks: z.boolean().optional(),
    /** Defaults to `none`. */
    numberLabels: z.enum(SCALE_NUMBER_LABELS).optional(),
    measures: scaleMeasuresSchema.optional(),
  })
  .superRefine((question, ctx) => {
    const {min, max} = question;
    const step = question.step ?? 1;
    if (min >= max) {
      ctx.addIssue({code: 'custom', path: ['max'], message: 'must exceed min'});
      return;
    }
    if ((max - min) % step !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['step'],
        message: 'max is not a whole number of steps from min',
      });
    } else if ((max - min) / step + 1 > MAX_SCALE_POSITIONS) {
      ctx.addIssue({
        code: 'custom',
        path: ['step'],
        message: `more than ${MAX_SCALE_POSITIONS} positions`,
      });
    }
  });

/** One of a questions step's questions. */
export const questionSchema = z.discriminatedUnion('type', [
  multipleChoiceDiagnosticQuestionSchema,
  freeResponseQuestionSchema,
  scaleQuestionSchema,
]);

/** A questions step, played one question at a time in order. */
export const questionsStepSchema = stepBaseSchema.extend({
  kind: z.literal('questions'),
  description: z.string().optional(),
  questions: z.array(questionSchema).min(1),
});
