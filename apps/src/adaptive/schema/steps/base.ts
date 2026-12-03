import {z} from 'zod';

/** Base schema for all step types. */
export const stepBaseSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  /**
   * Played only while the latest answer to question `questionId` of an
   * earlier questions or review step `stepId` in the same checkpoint is
   * `choiceId`, or, for a scale question, lies between `from` and `to`
   * inclusive. OTHER_CHOICE_ID names a typed answer.
   */
  showIf: z
    .union([
      z.strictObject({
        stepId: z.string().min(1),
        questionId: z.number().int().positive(),
        choiceId: z.string().min(1),
      }),
      z
        .strictObject({
          stepId: z.string().min(1),
          questionId: z.number().int().positive(),
          from: z.number().optional(),
          to: z.number().optional(),
        })
        .refine(range => range.from !== undefined || range.to !== undefined, {
          message: 'needs from, to, or both',
        }),
    ])
    .optional(),
});
