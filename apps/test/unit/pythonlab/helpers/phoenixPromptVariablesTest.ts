import {pythonLabSystemPromptVariables} from '@cdo/apps/pythonlab/helpers/phoenixPromptVariables';

describe('pythonLabSystemPromptVariables', () => {
  it('enables every answer type and the plain refusal when the level has no settings', () => {
    const variables = pythonLabSystemPromptVariables(undefined, [], false);

    expect(variables.groups).toEqual({
      build: true,
      tutoring: true,
      refusal: true,
    });
    expect(variables.enabled.buildPython).toBe(true);
    expect(variables.enabled.refusal).toBe(true);
    expect(variables.enabled.refusalPythonSnippets).toBeUndefined();
  });

  it('lists the chosen answer types in order, then the refusal modes, and marks the last', () => {
    const variables = pythonLabSystemPromptVariables(
      {answerTypes: ['hint', 'explainCode']},
      [],
      false
    );

    expect(variables.answerTypes.map(item => Object.keys(item.is)[0])).toEqual([
      'hint',
      'explainCode',
      'refusal',
      'refusalPythonSnippets',
    ]);
    expect(variables.answerTypes.map(item => item.last)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(variables.groups.build).toBe(false);
  });

  it('attaches the levelbuilder text to its own answer type only', () => {
    const variables = pythonLabSystemPromptVariables(
      {
        answerTypes: ['hint', 'explainCode'],
        answerTypeCustomizations: {hint: '  End with red.  '},
      },
      [],
      false
    );

    expect(variables.answerTypes[0].customText).toBe('End with red.');
    expect(variables.answerTypes[1].customText).toBe('');
  });

  it('ignores answer types Python Lab does not have', () => {
    const variables = pythonLabSystemPromptVariables(
      {answerTypes: ['hint', 'buildHTML'] as never},
      [],
      false
    );

    expect(variables.enabled).not.toHaveProperty('buildHTML');
  });

  it('includes the video variables', () => {
    const variables = pythonLabSystemPromptVariables(
      undefined,
      [{url: '/a.json', description: 'Variables'}],
      true
    );

    expect(variables.hasVideos).toBe(true);
    expect(variables.useJsonSchema).toBe(true);
  });
});
