import Mustache from 'mustache';

import HttpClient from '@cdo/apps/util/HttpClient';

export interface ArizeTemplates {
  persona: string;
  videoPrompt: string;
  editorContext: string;
}

// Names of the three prompt templates stored in Arize Phoenix.
const PROMPT_NAMES = {
  persona: 'ai-tutor-persona',
  videoPrompt: 'ai-tutor-video-prompt',
  editorContext: 'ai-tutor-editor-context',
} as const;

async function fetchTemplate(name: string): Promise<string> {
  const url = `/ai_prompt_management/get_arize_prompt?name=${encodeURIComponent(name)}&tag=production`;
  const response = await HttpClient.get(url);
  const body = await response.json();
  if (!body.prompt) {
    throw new Error(`Arize prompt "${name}" returned no template: ${JSON.stringify(body)}`);
  }
  return body.prompt as string;
}

// Fetch all three AI tutor prompt templates from Arize Phoenix in parallel.
export async function fetchArizeTemplates(): Promise<ArizeTemplates> {
  const [persona, videoPrompt, editorContext] = await Promise.all([
    fetchTemplate(PROMPT_NAMES.persona),
    fetchTemplate(PROMPT_NAMES.videoPrompt),
    fetchTemplate(PROMPT_NAMES.editorContext),
  ]);
  return {persona, videoPrompt, editorContext};
}

// Render a Mustache template with the given variables.
// Handles {{variable}}, {{#section}}...{{/section}} loops and conditionals.
export function renderTemplate(template: string, vars: Record<string, unknown>): string {
  return Mustache.render(template, vars);
}
