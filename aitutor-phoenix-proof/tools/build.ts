// Generates the Phoenix prompt templates and the dataset from production code, and checks that
// rendering the templates gives exactly what production's string-building code gives.
//
// Writes prompts/system_prompt.mustache, prompts/editor_context.mustache and dataset.json, plus
// work/parity.json for tools/check_parity.py, which repeats the comparison with Phoenix's renderer.
// Bundled and run by tools/build.sh.
import fs from 'fs';
import path from 'path';

import {
  AiTutorContextHelper,
  MAX_CONSOLE_LINES,
} from '@cdo/apps/aiTutor/helpers/aiTutorContextHelper';
import {
  EDITOR_CONTEXT_PART,
  SYSTEM_PROMPT_PART,
  editorContextVariables,
  partMarker,
  renderTemplate,
} from '@cdo/apps/aiTutor/phoenix/promptTemplates';
import {AiTutorContext} from '@cdo/apps/aiTutor/types';
import {
  getJsonVideoPrompt,
  JsonVideoFileMetadata,
} from '@cdo/apps/jsonVideo/jsonVideoPrompt';
import {
  ALL_PYTHONLAB_ANSWER_TYPES,
  ANSWER_TYPE_GROUPS,
  generateAiTutorPrompt,
} from '@cdo/apps/pythonlab/helpers/aiTutorPromptGenerator';
import {
  ANSWER_TYPE_GROUP_KEYS,
  pythonLabSystemPromptVariables,
} from '@cdo/apps/pythonlab/helpers/phoenixPromptVariables';
import basePrompt from '@cdo/apps/pythonlab/prompts/basePrompt.md';
import environmentPrompt from '@cdo/apps/pythonlab/prompts/environment.md';
import {
  ANSWER_TYPE_CONTRACTS,
  ANSWER_TYPE_TRIGGERS,
} from '@cdo/apps/pythonlab/prompts/promptMaps';
import {AiTutorAnswerType} from '@cdo/apps/pythonlab/types';

const [, , repo, here] = process.argv;
const DOCUMENTATION_LOCATION = 'https://studio.code.org/docs/ide/pythonlab';

type Settings = {
  answerTypes?: AiTutorAnswerType[];
  answerTypeCustomizations?: Record<string, string>;
};

// ---- System prompt: the answer-type prompt followed by the video prompt -------------------------

const router = ANSWER_TYPE_GROUPS.map((group, index) =>
  [
    `{{#groups.${ANSWER_TYPE_GROUP_KEYS[index]}}}`,
    group.heading,
    ...group.answerTypes.flatMap(type => [
      `{{#enabled.${type}}}`,
      `- ${ANSWER_TYPE_TRIGGERS[type].trim()}`,
      `{{/enabled.${type}}}`,
    ]),
    '',
    `{{/groups.${ANSWER_TYPE_GROUP_KEYS[index]}}}`,
  ].join('\n')
).join('\n');

// One list item per enabled answer type, in the level's order. Each item names its type, so
// exactly one of these sections renders, followed by the text the levelbuilder typed for it.
const contracts = [
  '{{#answerTypes}}',
  ...(Object.keys(ANSWER_TYPE_CONTRACTS) as AiTutorAnswerType[]).flatMap(
    type => [
      `{{#is.${type}}}`,
      ANSWER_TYPE_CONTRACTS[type].trim(),
      `{{/is.${type}}}`,
    ]
  ),
  '{{#customText}}',
  '{{{customText}}}',
  '{{/customText}}',
  '{{^last}}',
  '',
  '{{/last}}',
  '{{/answerTypes}}',
].join('\n');

// getJsonVideoPrompt is called with a marker video to recover its text around the video list.
const URL = '\u0001url';
const DESCRIPTION = '\u0001description';
function videoPromptPieces(useJsonSchema: boolean) {
  const text = getJsonVideoPrompt(
    [{url: URL, description: DESCRIPTION}],
    useJsonSchema
  );
  const line = `{"url": "${URL}", "description": "${DESCRIPTION}"}`;
  const [before, after] = text.split(line);
  if (after === undefined || !before.startsWith('\n\n')) {
    throw new Error('getJsonVideoPrompt no longer has the expected shape');
  }
  return {
    before: before.slice(1),
    line: line.replace(URL, '{{{url}}}').replace(DESCRIPTION, '{{{description}}}'),
    after: after.slice(1).split(URL).join('{{{exampleVideoUrl}}}'),
  };
}
const plainVideo = videoPromptPieces(false);
const schemaVideo = videoPromptPieces(true);
if (plainVideo.before !== schemaVideo.before) {
  throw new Error('The two video prompts no longer share their opening');
}
const videoPrompt = [
  '{{#hasVideos}}',
  plainVideo.before.replace(/\n$/, ''),
  '{{#videoFiles}}',
  plainVideo.line,
  '{{/videoFiles}}',
  '{{#useJsonSchema}}',
  schemaVideo.after.replace(/\n$/, ''),
  '{{/useJsonSchema}}',
  '{{^useJsonSchema}}',
  plainVideo.after.replace(/\n$/, ''),
  '{{/useJsonSchema}}',
  '{{/hasVideos}}',
].join('\n');

const systemPromptTemplate = [
  partMarker(SYSTEM_PROMPT_PART),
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
  videoPrompt,
  '',
].join('\n');

// ---- Editor context: what AiTutorContextHelper sends as hidden context --------------------------

class ContextHelper extends AiTutorContextHelper<object> {
  constructor(
    private context: AiTutorContext,
    documentationLocation = '',
    examplesLocation = ''
  ) {
    super();
    this.documentationLocation = documentationLocation;
    this.examplesLocation = examplesLocation;
  }
  protected getAiTutorContext() {
    return this.context;
  }
  protected setAiTutorContext() {}
}

const log = console.log;
async function productionContext(
  context: AiTutorContext,
  documentationLocation = '',
  examplesLocation = ''
): Promise<string> {
  console.log = () => {};
  try {
    return await new ContextHelper(
      context,
      documentationLocation,
      examplesLocation
    ).getHiddenContextCallback()();
  } finally {
    console.log = log;
  }
}

// Each sentence is recovered by asking the helper for a context that holds only that field.
async function editorContextTemplate(): Promise<string> {
  const value = (name: string) => `{{{${name}}}}`;
  const field = async (name: keyof AiTutorContext) =>
    [name, await productionContext({[name]: value(name)})] as const;
  const validation = (
    await productionContext({validationContents: value('validationContents')})
  ).split('\n\n');
  const sections: (readonly [string, string])[] = [
    await field('sourceCode'),
    ['hasNotRun', await productionContext({hasRun: false})],
    ['hasNotEdited', await productionContext({hasEdited: false})],
    await field('hiddenSourceCode'),
    await field('readOnlySourceCode'),
    ['validationNotRun', validation[0]],
    ['validationContents', validation[1]],
    await field('validationResults'),
    await field('longInstructions'),
    await field('documentation'),
    ['documentationLocation', await productionContext({}, value('documentationLocation'))],
    ['examplesLocation', await productionContext({}, '', value('examplesLocation'))],
    [
      'consoleOutput',
      (await field('consoleOutput'))[1].replace(
        ` ${MAX_CONSOLE_LINES} `,
        ' {{maxConsoleLines}} '
      ),
    ],
  ];
  return [
    partMarker(EDITOR_CONTEXT_PART),
    ...sections.flatMap(([name, sentence]) => [
      `{{#${name}}}`,
      sentence,
      '',
      `{{/${name}}}`,
    ]),
    '',
  ].join('\n');
}

// ---- Comparison with production -----------------------------------------------------------------

function levelSettings(): Settings[] {
  const directory = path.join(repo, 'dashboard/config/levels/custom/pythonlab');
  const distinct = new Map<string, Settings>([['{}', {}]]);
  for (const file of fs.readdirSync(directory)) {
    const config = /<config><!\[CDATA\[([\s\S]*?)\]\]><\/config>/.exec(
      fs.readFileSync(path.join(directory, file), 'utf8')
    );
    const settings = config && JSON.parse(config[1]).properties?.ai_tutor_prompt_settings;
    if (settings) {
      distinct.set(JSON.stringify(settings), settings);
    }
  }
  return [...distinct.values()];
}

const SAMPLE_VIDEOS: JsonVideoFileMetadata[] = [
  {url: '/assets/js/json/Variables_V1abc.json', description: 'Variables as "labeled boxes" & <types>'},
  {url: '/assets/js/json/While_Loops_V1def.json', description: 'While loops'},
];

function productionSystemPrompt(
  settings: Settings,
  videos: JsonVideoFileMetadata[],
  useJsonSchema: boolean
): string {
  // The same filtering PythonlabView applies before calling the generator.
  const answerTypes = Array.isArray(settings.answerTypes)
    ? settings.answerTypes.filter(type => ALL_PYTHONLAB_ANSWER_TYPES.includes(type))
    : ALL_PYTHONLAB_ANSWER_TYPES;
  return (
    generateAiTutorPrompt(answerTypes, settings.answerTypeCustomizations) +
    getJsonVideoPrompt(videos, useJsonSchema)
  );
}

// A fixed pseudo-random sequence, so the sampled contexts are the same on every run.
let seed = 12345;
const chance = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 < 0.5;

function sampleContext(): AiTutorContext {
  const text = (name: string) => (chance() ? `<${name}>\nsecond line & "quotes"` : undefined);
  const flag = () => (chance() ? undefined : chance());
  return {
    sourceCode: text('sourceCode'),
    hiddenSourceCode: text('hiddenSourceCode'),
    readOnlySourceCode: text('readOnlySourceCode'),
    validationContents: text('validationContents'),
    validationResults: text('validationResults'),
    longInstructions: text('longInstructions'),
    documentation: text('documentation'),
    consoleOutput: text('consoleOutput'),
    hasRun: flag(),
    hasEdited: flag(),
  };
}

async function main() {
  const contextTemplate = await editorContextTemplate();
  const parity: {template: string; variables: object; expected: string}[] = [];
  const failures: string[] = [];
  const compare = (template: string, name: string, variables: object, expected: string, what: string) => {
    parity.push({template: name, variables, expected});
    if (renderTemplate(template, variables as Record<string, unknown>).trim() !== expected.trim()) {
      failures.push(what);
    }
  };

  const cases = JSON.parse(fs.readFileSync(path.join(here, 'cases.json'), 'utf8')).cases;
  const allSettings = [
    ...levelSettings(),
    ...cases.map((c: {customText: Record<string, string>}) => ({answerTypeCustomizations: c.customText})),
  ];
  const videoVariants: [JsonVideoFileMetadata[], boolean][] = [
    [[], false],
    [SAMPLE_VIDEOS, false],
    [SAMPLE_VIDEOS, true],
  ];
  const seen = new Set<string>();
  for (const settings of allSettings) {
    for (const [videos, useJsonSchema] of videoVariants) {
      const key = JSON.stringify([settings, videos.length, useJsonSchema]);
      if (seen.has(key)) continue;
      seen.add(key);
      compare(
        systemPromptTemplate,
        'system_prompt',
        pythonLabSystemPromptVariables(settings, videos, useJsonSchema),
        productionSystemPrompt(settings, videos, useJsonSchema),
        `system prompt for ${key.slice(0, 200)}`
      );
    }
  }
  const systemCount = parity.length;

  for (let i = 0; i < 300; i++) {
    const context = sampleContext();
    const documentationLocation = chance() ? DOCUMENTATION_LOCATION : '';
    const examplesLocation = chance() ? 'https://studio.code.org/examples' : '';
    compare(
      contextTemplate,
      'editor_context',
      editorContextVariables(context, {documentationLocation, examplesLocation, maxConsoleLines: MAX_CONSOLE_LINES}),
      await productionContext(context, documentationLocation, examplesLocation),
      `editor context ${JSON.stringify(context).slice(0, 200)}`
    );
  }

  console.log(`system prompt: ${systemCount} settings and video combinations compared with production`);
  console.log(`editor context: ${parity.length - systemCount} sampled contexts compared with production`);
  if (failures.length) {
    console.error(`${failures.length} differ from production. First: ${failures[0]}`);
    process.exit(1);
  }

  fs.writeFileSync(path.join(here, 'prompts/system_prompt.mustache'), systemPromptTemplate);
  fs.writeFileSync(path.join(here, 'prompts/editor_context.mustache'), contextTemplate);
  fs.mkdirSync(path.join(here, 'work'), {recursive: true});
  fs.writeFileSync(path.join(here, 'work/parity.json'), JSON.stringify(parity));

  // The dataset holds each case's template variables, computed by the same functions the live tutor uses.
  const dataset = cases.map((c: Record<string, never>) => ({
    input: {
      ...pythonLabSystemPromptVariables({answerTypeCustomizations: c.customText}, [], false),
      ...editorContextVariables(
        {
          // Phoenix refuses to run a row that lacks a variable the template names, so a field a
          // case does not use is an empty string, not absent.
          hiddenSourceCode: '',
          readOnlySourceCode: '',
          validationContents: '',
          documentation: '',
          sourceCode: c.sourceCode,
          hasRun: !c.hasNotRun,
          hasEdited: !c.hasNotEdited,
          longInstructions: c.longInstructions,
          consoleOutput: c.consoleOutput,
          validationResults: c.validationResults,
        },
        {documentationLocation: DOCUMENTATION_LOCATION, examplesLocation: '', maxConsoleLines: MAX_CONSOLE_LINES}
      ),
      exampleVideoUrl: '',
      studentMessage: c.studentMessage,
    },
    output: {expectRed: c.expectRed},
    metadata: {test: c.test, description: c.description, customText: c.customText, levelId: c.levelId, state: c.state},
  }));
  fs.writeFileSync(path.join(here, 'dataset.json'), JSON.stringify(dataset, null, 1) + '\n');
  console.log(`wrote prompts/system_prompt.mustache, prompts/editor_context.mustache and dataset.json (${dataset.length} cases)`);
}

main();
