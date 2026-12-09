import HttpClient from '@cdo/apps/util/HttpClient';
import {AdaptivePromptKeys} from '@cdo/generated-scripts/sharedConstants';

import {
  countAdaptive,
  httpStatus,
  reportAdaptiveError,
} from '../../observability';
import {withTimeout} from '../withTimeout';

import {LangfusePromptRef} from './trace';

export type PromptKey =
  (typeof AdaptivePromptKeys)[keyof typeof AdaptivePromptKeys];

export interface LangfusePromptTemplate extends LangfusePromptRef {
  text: string;
}

// Rails gives up on Langfuse after 3s and answers 204; this is the backstop.
const FETCH_TIMEOUT_MS = 4_000;

// Not keyed by level: every Adaptive level gets the same answer from Rails.
const requests = new Map<
  PromptKey,
  Promise<LangfusePromptTemplate | undefined>
>();

/** Fetched once per page load; undefined on any failure. */
export function fetchPromptTemplate(
  key: PromptKey,
  levelId: number
): Promise<LangfusePromptTemplate | undefined> {
  let request = requests.get(key);
  if (!request) {
    request = requestTemplate(key, levelId);
    requests.set(key, request);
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
