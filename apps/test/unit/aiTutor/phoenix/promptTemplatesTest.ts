import {
  EDITOR_CONTEXT_PART,
  SYSTEM_PROMPT_PART,
  editorContextVariables,
  findPart,
  partMarker,
  renderTemplate,
  videoPromptVariables,
} from '@cdo/apps/aiTutor/phoenix/promptTemplates';

describe('promptTemplates', () => {
  describe('findPart', () => {
    const messages = [
      `${partMarker(SYSTEM_PROMPT_PART)}\nYou are a tutor.`,
      `${partMarker(EDITOR_CONTEXT_PART)}\n{{sourceCode}}`,
      '{{studentMessage}}',
    ];

    it('finds a message by the part named in its comment', () => {
      expect(findPart(messages, EDITOR_CONTEXT_PART)).toBe(messages[1]);
      expect(findPart(messages.reverse(), SYSTEM_PROMPT_PART)).toContain(
        'You are a tutor.'
      );
    });

    it('returns undefined when no message names the part', () => {
      expect(
        findPart(['You are a tutor.'], SYSTEM_PROMPT_PART)
      ).toBeUndefined();
    });
  });

  describe('renderTemplate', () => {
    it('renders the part comment to nothing', () => {
      expect(
        renderTemplate(
          `${partMarker(SYSTEM_PROMPT_PART)}\nYou are a tutor.`,
          {}
        )
      ).toBe('You are a tutor.');
    });

    it('does not HTML-escape values', () => {
      expect(
        renderTemplate('{{code}} {{{url}}}', {
          code: 'if (a < b && c) "x"',
          url: '/assets/js/json/a.json',
        })
      ).toBe('if (a < b && c) "x" /assets/js/json/a.json');
    });
  });

  describe('videoPromptVariables', () => {
    it('reports no videos for an empty or missing list', () => {
      expect(videoPromptVariables(undefined, false).hasVideos).toBe(false);
      expect(videoPromptVariables([], true).hasVideos).toBe(false);
    });

    it('escapes quotes in descriptions and names the first url as the example', () => {
      const variables = videoPromptVariables(
        [
          {url: '/a.json', description: 'Variables as "boxes"'},
          {url: '/b.json', description: 'Loops'},
        ],
        true
      );
      expect(variables.hasVideos).toBe(true);
      expect(variables.useJsonSchema).toBe(true);
      expect(variables.exampleVideoUrl).toBe('/a.json');
      expect(variables.videoFiles[0].description).toBe(
        'Variables as \\"boxes\\"'
      );
    });
  });

  describe('editorContextVariables', () => {
    const extras = {
      documentationLocation: '/docs',
      examplesLocation: '',
      maxConsoleLines: 50,
    };

    it('turns run and edit state into flags that are set only when known to be false', () => {
      expect(
        editorContextVariables({hasRun: false, hasEdited: true}, extras)
      ).toMatchObject({hasNotRun: true, hasNotEdited: false});
      expect(editorContextVariables({}, extras)).toMatchObject({
        hasNotRun: false,
        hasNotEdited: false,
      });
    });

    it('flags validation as not run when there is validation code but no results', () => {
      expect(
        editorContextVariables({validationContents: 'assert x'}, extras)
          .validationNotRun
      ).toBe(true);
      expect(
        editorContextVariables(
          {validationContents: 'assert x', validationResults: '[]'},
          extras
        ).validationNotRun
      ).toBe(false);
    });
  });
});
