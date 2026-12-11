// Builds the Mustache template for Python Lab's tutor prompt from the production prompt sources,
// and renders production's own generateAiTutorPrompt for a list of level settings so the two can
// be compared. Bundled and run by tools/build_prompt.sh.
import fs from 'fs';

import {
  ALL_PYTHONLAB_ANSWER_TYPES,
  generateAiTutorPrompt,
} from '@cdo/apps/pythonlab/helpers/aiTutorPromptGenerator';
import basePrompt from '@cdo/apps/pythonlab/prompts/basePrompt.md';
import environmentPrompt from '@cdo/apps/pythonlab/prompts/environment.md';
import {
  ANSWER_TYPE_CONTRACTS,
  ANSWER_TYPE_TRIGGERS,
} from '@cdo/apps/pythonlab/prompts/promptMaps';
import {AiTutorAnswerType} from '@cdo/apps/pythonlab/types';

// Copied from aiTutorPromptGenerator.ts, which does not export it. The comparison in
// check_prompt.py fails if this drifts from production.
const GROUPS: {key: string; heading: string; answerTypes: AiTutorAnswerType[]}[] = [
  {
    key: 'build',
    heading: '### Build Modes (produce code now)',
    answerTypes: ['buildPython', 'buildCSV', 'buildJSON'],
  },
  {
    key: 'tutoring',
    heading: '### Tutoring Modes (no runnable Python)',
    answerTypes: ['ask', 'debug', 'documentation', 'example', 'explainCode', 'hint', 'pseudocode', 'testCase'],
  },
  {
    key: 'refusal',
    heading: '### Refusal Modes',
    answerTypes: ['refusal', 'refusalPythonSnippets'],
  },
];

const router = GROUPS.map(group =>
  [
    `{{#groups.${group.key}}}`,
    group.heading,
    ...group.answerTypes.flatMap(type => [
      `{{#enabled.${type}}}`,
      `- ${ANSWER_TYPE_TRIGGERS[type].trim()}`,
      `{{/enabled.${type}}}`,
    ]),
    '',
    `{{/groups.${group.key}}}`,
  ].join('\n')
).join('\n');

// One list item per enabled answer type, in the level's order. Each item names its type, so
// exactly one of these sections renders, followed by the text the levelbuilder typed for it.
const contracts = [
  '{{#answerTypes}}',
  ...(Object.keys(ANSWER_TYPE_CONTRACTS) as AiTutorAnswerType[]).flatMap(type => [
    `{{#is.${type}}}`,
    ANSWER_TYPE_CONTRACTS[type].trim(),
    `{{/is.${type}}}`,
  ]),
  '{{#customText}}',
  '{{{customText}}}',
  '{{/customText}}',
  '{{^last}}',
  '',
  '{{/last}}',
  '{{/answerTypes}}',
].join('\n');

const template = [
  environmentPrompt.trim(),
  '',
  basePrompt.trim(),
  '',
  '---',
  '',
  '## Mode Router (deterministic)',
  'Choose exactly one mode per reply using these rules:',
  '',
  router,
  '',
  '--------',
  '## Mode Answer Contracts',
  '',
  contracts,
].join('\n');

const [, , templatePath, settingsPath, expectedPath] = process.argv;
fs.writeFileSync(templatePath, template + '\n');

if (settingsPath) {
  const settings: {answerTypes?: AiTutorAnswerType[]; answerTypeCustomizations?: Record<string, string>}[] =
    JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  const expected = settings.map(setting => {
    // The same filtering PythonlabView applies before calling the generator.
    const answerTypes = Array.isArray(setting.answerTypes)
      ? setting.answerTypes.filter(type => ALL_PYTHONLAB_ANSWER_TYPES.includes(type))
      : ALL_PYTHONLAB_ANSWER_TYPES;
    return generateAiTutorPrompt(answerTypes, setting.answerTypeCustomizations);
  });
  fs.writeFileSync(expectedPath, JSON.stringify(expected));
}
