import {isStaticCategoryInfo} from '@cdo/apps/blockly/utils/toolbox';

import {withoutBlockTypes} from '../../blockCatalog';
import {ADD_CONSTRAINT_BLOCK_TYPE} from '../blockDefinitions/addConstraint';
import {ADD_CONTEXT_BLOCK_TYPE} from '../blockDefinitions/addContext';
import {ASK_AI_BLOCK_TYPE} from '../blockDefinitions/askAi';
import {ASK_AI_WITH_CHOICES_BLOCK_TYPE} from '../blockDefinitions/askAiWithChoices';
import {CLEAR_MEMORY_BLOCK_TYPE} from '../blockDefinitions/clearMemory';
import {SET_OUTPUT_FORMAT_BLOCK_TYPE} from '../blockDefinitions/setOutputFormat';
import {SET_PERSONA_BLOCK_TYPE} from '../blockDefinitions/setPersona';
import {SET_SYSTEM_PROMPT_BLOCK_TYPE} from '../blockDefinitions/setSystemPrompt';
import {TURN_ON_MEMORY_BLOCK_TYPE} from '../blockDefinitions/turnOnMemory';

import {ToolboxInfo} from './types';

export const AI_CATEGORY = 'AI';

export const AI_BLOCK_TYPES = [
  ASK_AI_BLOCK_TYPE,
  ASK_AI_WITH_CHOICES_BLOCK_TYPE,
  SET_SYSTEM_PROMPT_BLOCK_TYPE,
  SET_PERSONA_BLOCK_TYPE,
  ADD_CONTEXT_BLOCK_TYPE,
  SET_OUTPUT_FORMAT_BLOCK_TYPE,
  ADD_CONSTRAINT_BLOCK_TYPE,
  TURN_ON_MEMORY_BLOCK_TYPE,
  CLEAR_MEMORY_BLOCK_TYPE,
];

const AI_BLOCK_TYPE_SET: ReadonlySet<string> = new Set(AI_BLOCK_TYPES);

export function withoutAiBlocks(toolbox: ToolboxInfo): ToolboxInfo {
  const stripped = withoutBlockTypes(toolbox, AI_BLOCK_TYPE_SET);
  return {
    ...stripped,
    contents: stripped.contents.filter(
      entry => !isStaticCategoryInfo(entry) || entry.contents.length > 0
    ),
  };
}
