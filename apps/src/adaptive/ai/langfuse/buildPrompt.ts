import {hashString} from '@cdo/apps/utils';

import {reportAdaptiveError} from '../../observability';

import {PromptVariables, compilePrompt} from './compilePrompt';
import {LangfusePromptTemplate} from './prompt';
import {LangfusePromptRef} from './trace';

export interface FallbackTemplate {
  text: string;
  hash: string;
}

export interface BuiltPrompt {
  prompt: string;
  templateHash: string;
  langfusePrompt?: LangfusePromptRef;
}

/** Drops trailing whitespace, so a final newline in the .md file does not change the hash. */
export function fallbackTemplate(raw: string): FallbackTemplate {
  const text = raw.trimEnd();
  return {text, hash: hashString(text)};
}

export function buildPrompt(
  variables: PromptVariables,
  template: LangfusePromptTemplate | undefined,
  fallback: FallbackTemplate
): BuiltPrompt {
  if (template) {
    try {
      return {
        prompt: compilePrompt(template.text, variables).trimEnd(),
        templateHash: hashString(template.text),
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
    prompt: compilePrompt(fallback.text, variables).trimEnd(),
    templateHash: fallback.hash,
  };
}
