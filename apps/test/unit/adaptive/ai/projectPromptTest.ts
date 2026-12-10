import {labEnvironment} from '@cdo/apps/adaptive/ai/labEnvironments';
import {
  PROJECT_PROMPT_FALLBACK,
  ProjectPromptInput,
  buildProjectPrompt,
  projectOutputSchema,
} from '@cdo/apps/adaptive/ai/projectPrompt';
import {Checkpoint, LevelStep, Pathway} from '@cdo/apps/adaptive/types';
import {codeBlock} from '@cdo/apps/codebridge/utils/codeBlock';
import {hashString} from '@cdo/apps/utils';

jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({logError: jest.fn()}),
    }),
  },
}));

// The pre-Langfuse prompt, frozen: version 1 must compile to exactly this.
function legacyBuildProjectPrompt({
  pathway,
  checkpoint,
  step,
  plan,
  files,
}: ProjectPromptInput): string {
  const environment = labEnvironment(pathway);
  return [
    "You build the first version of a student's project in a project-based learning pathway. The student has said what they want to make; turn that into a working starting point they will keep building on, by rewriting the template files below.",
    environment ? `How the student works in this lab:\n${environment}` : '',
    `Pathway: ${pathway.title}\nObjective: ${pathway.objective}`,
    `Checkpoint: ${checkpoint.title}\n${checkpoint.description}`,
    `Step: ${step.title}\nWhat the first version should be:\n${step.projectPrompt}`,
    plan.sentence
      ? `The student's plan, as they saw it before asking for this build:\n${plan.sentence}`
      : '',
    [
      'What the student said, in their own words:',
      ...plan.answers.map(
        ({question, answer}) => `Q: ${question}\nA: ${answer}`
      ),
    ].join('\n\n'),
    [
      'TEMPLATE FILES. These are the only files, and the only ones that may be rewritten:',
      ...files.map(
        file => `filename: ${file.name}\n${codeBlock(file.contents)}`
      ),
    ].join('\n\n'),
    [
      'RULES',
      '',
      '- Return the full contents of every file you change, under its exact filename. Do not add files; a file you leave out stays as it is.',
      '- Format each file the way the template is: one element, rule or statement per line, indented two spaces. A student reads and edits this code, so never put a whole file on one line.',
      "- Keep the template's structure, ids and classes where they still fit, so later instructions about the template's parts still apply.",
      '- Stay close to the idea the student described: their topic, words and names. Where they left the look or content open, make a reasonable choice that fits the topic, and label any placeholder text plainly.',
      '- Keep it simple. This is a first draft the student will change, not a finished site.',
      '- Plain language at an 8th grade reading level. No personal information, profanity or unsafe content.',
      "- name: the project's name in at most five words, taken from or fitting the student's answers.",
      '- description: one sentence saying what the project is and who it is for.',
    ].join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

const step: LevelStep = {
  id: 'generated',
  title: 'Your generated site',
  kind: 'level',
  level: 'generated-level',
  project: true,
  projectPrompt: 'A one-page site with a hero and a call-to-action.',
};
const checkpoint: Checkpoint = {
  id: 'intro',
  title: 'Intro',
  description: 'Start here.',
  steps: [step],
};
const pathway: Pathway = {
  formatVersion: 4,
  id: 'p',
  title: 'Build a website',
  objective: 'Make a site.',
  project: {templateLevel: 'tmpl', description: 'A site.'},
  skills: {},
  checkpoints: [checkpoint],
};
const webLab: Pathway = {
  ...pathway,
  project: {
    ...pathway.project,
    levelProperties: {id: 1, name: 'tmpl', appName: 'weblab2'},
  },
};
const answer = {
  slot: 'what',
  question: 'What will you make?',
  answer: 'A site about my dog Rex.',
  typed: true,
};
const plan = {answers: [answer]};
const file = {
  id: '1',
  name: 'index.html',
  contents: '<h1>Hi</h1>',
  folderId: '0',
};
const input: ProjectPromptInput = {
  pathway,
  checkpoint,
  step,
  plan,
  files: [file],
};

function inputCombinations(): ProjectPromptInput[] {
  const inputs: ProjectPromptInput[] = [];
  for (const p of [pathway, webLab]) {
    for (const sentence of [undefined, '', 'A site about Rex for me.']) {
      for (const answers of [
        [answer],
        [
          answer,
          {...answer, slot: 'who', question: 'Who is it for?', answer: 'Me.'},
        ],
      ]) {
        for (const files of [
          [file],
          [
            file,
            {...file, id: '2', name: 'style.css', contents: 'h1 {}'},
            {...file, id: '3', name: 'empty.js', contents: ''},
          ],
        ]) {
          inputs.push({
            pathway: p,
            checkpoint,
            step,
            plan: {answers, sentence},
            files,
          });
        }
      }
    }
  }
  return inputs;
}

describe('buildProjectPrompt', () => {
  it('compiles the fallback to exactly the prompt built in code before Langfuse', () => {
    const inputs = inputCombinations();
    expect(inputs).toHaveLength(24);
    for (const combination of inputs) {
      expect(buildProjectPrompt(combination)).toEqual({
        prompt: legacyBuildProjectPrompt(combination),
        templateHash: PROJECT_PROMPT_FALLBACK.hash,
      });
    }
  });

  it('puts only bare names in braces, as Langfuse requires', () => {
    for (const [tag] of PROJECT_PROMPT_FALLBACK.text.matchAll(/\{\{.*?\}\}/g)) {
      expect(tag).toMatch(/^\{\{[A-Za-z][A-Za-z_]*\}\}$/);
    }
  });

  it('compiles a Langfuse template and links its version', () => {
    const text = 'Build {{step_prompt}} from:\n{{student_answers}}\n';
    expect(
      buildProjectPrompt(input, {
        text,
        name: 'adaptive/project-generation',
        version: 2,
      })
    ).toEqual({
      prompt:
        'Build A one-page site with a hero and a call-to-action. from:\nQ: What will you make?\nA: A site about my dog Rex.',
      templateHash: hashString(text),
      langfusePrompt: {name: 'adaptive/project-generation', version: 2},
    });
  });
});

describe('projectOutputSchema', () => {
  it('needs a name, a description and at least one file', () => {
    expect(
      projectOutputSchema.safeParse({
        name: 'Rex Rules',
        description: 'A site about Rex.',
        files: [{name: 'index.html', contents: '<h1>Rex</h1>'}],
      }).success
    ).toBe(true);
    expect(
      projectOutputSchema.safeParse({
        name: 'Rex Rules',
        description: 'x',
        files: [],
      }).success
    ).toBe(false);
  });
});
