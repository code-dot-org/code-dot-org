import {useEffect, useState} from 'react';

import experiments from '@cdo/apps/util/experiments';
import HttpClient from '@cdo/apps/util/HttpClient';

import {
  EDITOR_CONTEXT_PART,
  SYSTEM_PROMPT_PART,
  findPart,
} from './promptTemplates';

export interface PhoenixPrompt {
  systemPrompt: string;
  editorContext: string;
  version: string;
}

const prompts = new Map<string, Promise<PhoenixPrompt | null>>();

async function fetchPrompt(name: string): Promise<PhoenixPrompt | null> {
  try {
    const response = await HttpClient.get(
      `/ai_prompt_management/get_phoenix_prompt?name=${encodeURIComponent(
        name
      )}&tag=production`
    );
    const body = await response.json();
    const messages: string[] = body.messages.map(
      (message: {content: string}) => message.content
    );
    const systemPrompt = findPart(messages, SYSTEM_PROMPT_PART);
    const editorContext = findPart(messages, EDITOR_CONTEXT_PART);
    if (!systemPrompt || !editorContext) {
      throw new Error(`Phoenix prompt "${name}" is missing a part`);
    }
    console.log(`🤖: tutor prompt from Phoenix: ${name} ${body.version}`);
    return {systemPrompt, editorContext, version: body.version};
  } catch (error) {
    console.error(`Error fetching Phoenix prompt "${name}"`, error);
    return null;
  }
}

/**
 * The tutor prompt stored in Phoenix under `name`, or null when the experiment
 * is off or the prompt could not be loaded. Fetched once per page load.
 */
export function getPhoenixPrompt(name: string): Promise<PhoenixPrompt | null> {
  if (
    !experiments.isEnabledAllowingQueryString(experiments.USE_PHOENIX_PROMPT)
  ) {
    return Promise.resolve(null);
  }
  if (!prompts.has(name)) {
    prompts.set(name, fetchPrompt(name));
  }
  return prompts.get(name)!;
}

export function usePhoenixPrompt(name: string): PhoenixPrompt | null {
  const [prompt, setPrompt] = useState<PhoenixPrompt | null>(null);
  useEffect(() => {
    let mounted = true;
    getPhoenixPrompt(name).then(result => mounted && setPrompt(result));
    return () => {
      mounted = false;
    };
  }, [name]);
  return prompt;
}
