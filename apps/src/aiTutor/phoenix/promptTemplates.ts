import Mustache from 'mustache';

import {AiTutorContext} from '@cdo/apps/aiTutor/types';
import {JsonVideoFileMetadata} from '@cdo/apps/jsonVideo/jsonVideoPrompt';

// A tutor prompt in Phoenix is a list of messages. Each message is one part of
// what the tutor sends, and starts with a Mustache comment naming the part, so
// a part is found by name and the comment renders to nothing.
export const SYSTEM_PROMPT_PART = 'system-prompt';
export const EDITOR_CONTEXT_PART = 'editor-context';

export const partMarker = (part: string) => `{{! part: ${part} }}`;

export function findPart(messages: string[], part: string): string | undefined {
  return messages.find(message => message.includes(partMarker(part)));
}

// Mustache HTML-escapes {{variable}} by default, which would corrupt code and URLs.
export function renderTemplate(
  template: string,
  variables: Record<string, unknown>
): string {
  return Mustache.render(template, variables, {}, {escape: text => text});
}

export function videoPromptVariables(
  videos: JsonVideoFileMetadata[] | undefined,
  useJsonSchema: boolean
) {
  const videoFiles = (videos ?? []).map(video => ({
    url: video.url,
    // The template writes each video as a line of JSON.
    description: video.description.replace(/"/g, '\\"'),
  }));
  return {
    hasVideos: videoFiles.length > 0,
    useJsonSchema,
    videoFiles,
    exampleVideoUrl: videoFiles[0]?.url,
  };
}

export function editorContextVariables(
  context: AiTutorContext,
  extras: {
    documentationLocation: string;
    examplesLocation: string;
    maxConsoleLines: number;
  }
) {
  return {
    ...context,
    ...extras,
    hasNotRun: context.hasRun === false,
    hasNotEdited: context.hasEdited === false,
    validationNotRun: !!(
      context.validationContents && !context.validationResults
    ),
  };
}
