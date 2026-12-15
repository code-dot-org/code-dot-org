import {z, ZodType} from 'zod';

import '@cdo/apps/lab2/levelEditors/schemaForm/schemaMeta';

export const CHECKLIST_WIDGET = 'checklist';

/** A checklist whose steps use the lab's own kinds of check. */
export function checklistSchema<Check extends ZodType>(check: Check) {
  const step = z.strictObject({
    text: z.string().min(1, 'Required.').meta({
      title: 'Text',
      widget: 'markdown',
      placeholder: 'Select **Run**.',
    }),
    check: check.meta({title: 'Done when'}),
    shownWhen: check.optional().meta({
      title: 'Hidden until',
      feature: 'Hide this step until something is done',
    }),
    id: z.string().optional().meta({
      title: 'Id',
      description: "Names the step to the lab's hover and click handling.",
    }),
  });
  return z
    .strictObject({
      title: z.string().optional().meta({title: 'Title', widget: 'markdown'}),
      steps: z
        .array(step.meta({title: 'Step'}))
        .optional()
        .meta({
          title: 'Steps',
          description:
            'The student continues once every step is done. With no steps they can continue from the start.',
        }),
      collapsedText: z.string().optional().meta({
        title: 'Collapsed text',
        description:
          'A short line that stays in view when the steps are collapsed.',
      }),
    })
    .meta({widget: CHECKLIST_WIDGET});
}
