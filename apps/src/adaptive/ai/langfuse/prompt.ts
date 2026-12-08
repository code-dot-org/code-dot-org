// Prompt templates kept in Langfuse and served through Rails. Every failure
// yields undefined, and the caller uses its own copy of the template.

import HttpClient from '@cdo/apps/util/HttpClient';

import {
  countAdaptive,
  httpStatus,
  reportAdaptiveError,
} from '../../observability';
import {withTimeout} from '../withTimeout';

import {LangfusePromptRef} from './trace';

/** Keys Rails serves; each names one Langfuse prompt. */
export type PromptKey = 'step-instructions';

export interface LangfusePromptTemplate extends LangfusePromptRef {
  text: string;
}

// Rails gives up on Langfuse after 3s and answers 204; this is the backstop.
const FETCH_TIMEOUT_MS = 4_000;

// Keyed by prompt and level, since Rails checks access per level.
const requests = new Map<string, Promise<LangfusePromptTemplate | undefined>>();

/**
 * The template Langfuse serves this environment for `key`, fetched once per
 * level per page load. Undefined when it cannot be had.
 */
export function fetchPromptTemplate(
  key: PromptKey,
  levelId: number
): Promise<LangfusePromptTemplate | undefined> {
  const cacheKey = `${key}:${levelId}`;
  let request = requests.get(cacheKey);
  if (!request) {
    request = requestTemplate(key, levelId);
    requests.set(cacheKey, request);
  }
  return request;
}

async function requestTemplate(
  key: PromptKey,
  levelId: number
): Promise<LangfusePromptTemplate | undefined> {
  const url = `/adaptive/prompts/${key}?levelId=${levelId}`;
  try {
    const response = await withTimeout(HttpClient.get(url), FETCH_TIMEOUT_MS);
    if (response.status === 204) {
      countAdaptive('Adaptive.PromptFetch', {Outcome: 'fallback'});
      return undefined;
    }
    const template = parseTemplate(await response.json());
    if (!template) throw new Error('unexpected prompt response');
    countAdaptive('Adaptive.PromptFetch', {Outcome: 'ok'});
    return template;
  } catch (error) {
    const status = httpStatus(error);
    countAdaptive('Adaptive.PromptFetch', {Outcome: 'error', Status: status});
    reportAdaptiveError('Adaptive prompt fetch failed', error, {key, status});
    return undefined;
  }
}

function parseTemplate(body: unknown): LangfusePromptTemplate | undefined {
  const {prompt, name, version} = (body ?? {}) as Record<string, unknown>;
  if (typeof prompt !== 'string' || typeof name !== 'string') return undefined;
  if (typeof version !== 'number') return undefined;
  return {text: prompt, name, version};
}
