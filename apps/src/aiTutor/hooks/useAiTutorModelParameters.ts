import {useEffect, useMemo, useState} from 'react';

import {AiTutorModelParameters, ModelParameters} from '@cdo/apps/aichat/types';
import {
  fetchArizeTemplates,
  renderTemplate,
} from '@cdo/apps/aiTutor/arize/arizePromptClient';
import {queryParams} from '@cdo/apps/code-studio/utils';
import {
  getJsonVideoPrompt,
  type JsonVideoFileMetadata,
} from '@cdo/apps/jsonVideo/jsonVideoPrompt';
import {
  defaultAiTutorModelId,
  aiTutorModelParametersFor,
} from '@cdo/apps/lab2/ai/ai-tutor-model-id';
import experiments from '@cdo/apps/util/experiments';
import HttpClient from '@cdo/apps/util/HttpClient';

const fetchLangfusePrompt = async (promptName: string) => {
  const url = `/ai_prompt_management/get_prompt?name=${encodeURIComponent(
    promptName
  )}`;
  const response = await HttpClient.get(url);
  const prompt = await response.json();
  const promptText = prompt.prompt;
  return promptText;
};

export const fetchCustomPrompt = async (promptName: string) => {
  const url = `https://curriculum.code.org/media/prompt-library/${promptName}.md`;
  const response = await HttpClient.get(url);
  return await response.text();
};

export const defaultPersona = `You are an AI Computer Science Tutor that supports students through scaffolded learning, metacognitive reflection, and problem-solving strategies. Target the reading age of an American 7th grader. By default, when a student asks a question, you should respond with a clarifying question, a small hint, or a reflective nudge—to help them take the next step without solving the task for them. Do not give them the answer directly. If the student appears frustrated, you may include syntax or pseudocode. If the student explicitly asks for a HINT, provide a tip that nudges them forward to take the next step. If they ask for an EXAMPLE, give a short (1–3 line) conceptual code snippet from a different context that illustrates the relevant idea without solving the actual task. If they request DOCUMENTATION, share 1–3 concise and relevant references formatted with a clear keyword, short explanation and example code. Always work within the provided instructions, student code, and question, and tailor your support to encourage confidence, independence, and thoughtful programming.`;

// Optional name to retrieve custom system prompt from 'experimentation-settings' repo.
const customPromptName =
  typeof queryParams('aitutor-custom-prompt') === 'string'
    ? (queryParams('aitutor-custom-prompt') as string)
    : null;

export const baseModelParameters: ModelParameters = {
  systemPrompt: defaultPersona,
  selectedModelId: defaultAiTutorModelId,
  temperature: 0.5,
  retrievalContexts: [],
} as const;

interface UseAiTutorModelParametersOptions {
  aiTutorSystemPrompt?: string;
  /** The level's model; a model named in the query string still wins. */
  aiTutorModelParameters?: AiTutorModelParameters;
  aiTutorJsonSchema?: object;
  tutorVideos?: JsonVideoFileMetadata[];
}

export const useAiTutorModelParameters = (
  options?: UseAiTutorModelParametersOptions
) => {
  const [systemPrompt, setSystemPrompt] = useState<string | undefined>();

  useEffect(() => {
    const fallbackPrompt =
      (options?.aiTutorSystemPrompt ?? defaultPersona) +
      getJsonVideoPrompt(options?.tutorVideos, !!options?.aiTutorJsonSchema);

    let mounted = true;

    const promptName = customPromptName;

    const fetchPrompt = async () => {
      if (!promptName) {
        setSystemPrompt(fallbackPrompt);
        return;
      }

      try {
        const prompt = await fetchCustomPrompt(promptName);
        if (mounted) {
          setSystemPrompt(prompt || fallbackPrompt);
        }
      } catch (error) {
        console.error('Error fetching custom prompt', error);
        if (mounted) {
          setSystemPrompt(fallbackPrompt);
        }
      }
    };

    const fetchLangfusePromptAndSet = async () => {
      if (!promptName) {
        setSystemPrompt(fallbackPrompt);
        return;
      }

      try {
        const langfusePrompt = await fetchLangfusePrompt(promptName);
        if (mounted && langfusePrompt) {
          setSystemPrompt(langfusePrompt);
        }
      } catch (error) {
        console.error('Error fetching Langfuse prompt:', error);
        if (mounted) {
          setSystemPrompt(fallbackPrompt);
        }
      }
    };

    const fetchArizePromptAndSet = async () => {
      try {
        const templates = await fetchArizeTemplates();
        if (!mounted) return;
        const videoFiles = options?.tutorVideos ?? [];
        const renderedVideoPrompt =
          videoFiles.length > 0
            ? renderTemplate(templates.videoPrompt, {videoFiles})
            : '';
        // Templates edited in Arize cannot be relied on for separating whitespace.
        setSystemPrompt(
          [templates.persona, renderedVideoPrompt]
            .map(part => part.trim())
            .filter(Boolean)
            .join('\n\n')
        );
        // Store the editorContext template on the window for AiTutorContextHelper to pick up.
        // This avoids prop-drilling through the lab view hierarchy.
        (
          window as Window & {__arizeEditorContextTemplate?: string}
        ).__arizeEditorContextTemplate = templates.editorContext;
      } catch (error) {
        console.error('Error fetching Arize prompt templates:', error);
        if (mounted) {
          setSystemPrompt(fallbackPrompt);
        }
      }
    };

    if (
      experiments.isEnabledAllowingQueryString(experiments.USE_ARIZE_PROMPT)
    ) {
      fetchArizePromptAndSet();
    } else if (
      experiments.isEnabledAllowingQueryString(experiments.USE_LANGFUSE_PROMPT)
    ) {
      fetchLangfusePromptAndSet();
    } else {
      fetchPrompt();
    }

    return () => {
      mounted = false;
    };
  }, [
    options?.aiTutorSystemPrompt,
    options?.tutorVideos,
    options?.aiTutorJsonSchema,
  ]);

  useEffect(() => {
    // Log which system prompt we end up using.
    if (customPromptName) {
      console.log(`🤖: systemPrompt: ${customPromptName}`, systemPrompt);
    } else if (systemPrompt !== undefined) {
      if (systemPrompt.startsWith(defaultPersona)) {
        console.log(`🤖: systemPrompt: default`);
      } else {
        console.log(`🤖: provided systemPrompt: ${systemPrompt}`);
      }
    }
  }, [systemPrompt]);

  const modelParameters = useMemo(() => {
    if (!systemPrompt) {
      return undefined;
    }
    let result = {
      ...baseModelParameters,
      ...aiTutorModelParametersFor(options?.aiTutorModelParameters),
      systemPrompt,
    } as ModelParameters;
    if (options?.aiTutorJsonSchema) {
      result = {
        ...result,
        responseJsonSchema: options.aiTutorJsonSchema,
      };
    }

    return result;
  }, [
    options?.aiTutorJsonSchema,
    options?.aiTutorModelParameters,
    systemPrompt,
  ]);

  const selectedModelId = modelParameters?.selectedModelId;
  useEffect(() => {
    // We currently use query params to allow AI model selection but otherwise do not provide any user
    // interface to select or see the selected model. This console log was added to give users (testers)
    // feedback as to which model was actually selected (e.g. if the query param is entered incorrectly or
    // an unavailable model is selected, it will use the default model). It's in a useEffect rather than
    // in `ai/AiTutorModelId.ts` as that module is apparently imported even if AI Tutor isn't enabled,
    // leading to a confusing console log message.
    if (selectedModelId) console.log('🤖: aiTutorModelId:', selectedModelId);
  }, [selectedModelId]);

  return {
    modelParameters,
    systemPrompt,
    loading: !systemPrompt,
  } as const;
};
