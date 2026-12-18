import {videoPromptVariables} from '@cdo/apps/aiTutor/phoenix/promptTemplates';
import {JsonVideoFileMetadata} from '@cdo/apps/jsonVideo/jsonVideoPrompt';
import {AiTutorAnswerType} from '@cdo/apps/pythonlab/types';
import {AiTutorPromptSettings} from '@cdo/apps/weblab2/types';

import {
  ALL_PYTHONLAB_ANSWER_TYPES,
  ANSWER_TYPE_GROUPS,
  generateFinalAnswerTypeList,
} from './aiTutorPromptGenerator';

export const PYTHONLAB_PHOENIX_PROMPT = 'pythonlab-ai-tutor';

// Names the template uses for the groups in ANSWER_TYPE_GROUPS, in the same order.
export const ANSWER_TYPE_GROUP_KEYS = ['build', 'tutoring', 'refusal'];

/**
 * Variables for the system-prompt part of the Python Lab tutor prompt in
 * Phoenix. Mustache cannot compare values, so every choice the prompt depends
 * on is a flag here: which answer types the level enables, and for each one the
 * extra instructions the levelbuilder typed for it.
 */
export function pythonLabSystemPromptVariables(
  settings: Partial<AiTutorPromptSettings> | undefined,
  videos: JsonVideoFileMetadata[] | undefined,
  useJsonSchema: boolean
) {
  const requested = Array.isArray(settings?.answerTypes)
    ? (settings.answerTypes as AiTutorAnswerType[]).filter(type =>
        ALL_PYTHONLAB_ANSWER_TYPES.includes(type)
      )
    : ALL_PYTHONLAB_ANSWER_TYPES;
  const answerTypes = generateFinalAnswerTypeList(requested);
  const customizations = (settings?.answerTypeCustomizations ?? {}) as Partial<
    Record<AiTutorAnswerType, string>
  >;

  return {
    groups: Object.fromEntries(
      ANSWER_TYPE_GROUPS.map((group, index) => [
        ANSWER_TYPE_GROUP_KEYS[index],
        group.answerTypes.some(type => answerTypes.includes(type)),
      ])
    ),
    enabled: Object.fromEntries(answerTypes.map(type => [type, true])),
    answerTypes: answerTypes.map((type, index) => ({
      is: {[type]: true},
      customText: customizations[type]?.trim() ?? '',
      last: index === answerTypes.length - 1,
    })),
    ...videoPromptVariables(videos, useJsonSchema),
  };
}
