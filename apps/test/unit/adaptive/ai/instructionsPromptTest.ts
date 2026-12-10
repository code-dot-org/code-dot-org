import {
  INSTRUCTIONS_PROMPT_FALLBACK,
  InstructionsPromptInput,
  buildInstructionsPrompt,
  generatedInstructionsSchema,
  savedTemplateHash,
} from '@cdo/apps/adaptive/ai/instructionsPrompt';
import {labEnvironment} from '@cdo/apps/adaptive/ai/labEnvironments';
import {summarizeProjectFiles} from '@cdo/apps/adaptive/project/summarizeProjectFiles';
import {Checkpoint, LevelStep, Pathway, Skill} from '@cdo/apps/adaptive/types';
import {codeBlock} from '@cdo/apps/codebridge/utils/codeBlock';
import {ProjectFileType} from '@cdo/apps/lab2/types';
import {hashString} from '@cdo/apps/utils';

const mockLogError = jest.fn();
jest.mock('@cdo/apps/lab2/Lab2Registry', () => ({
  __esModule: true,
  default: {
    getInstance: () => ({
      getMetricsReporter: () => ({logError: mockLogError}),
    }),
  },
}));

// The pre-Langfuse prompt, frozen: version 1 must compile to exactly this or saved inputsHashes go stale.
function legacyDescribeEvidenceLevels(skill: Skill): string {
  const levels = Object.entries(skill.evidenceLevels ?? {});
  if (levels.length === 0) return '';
  return [
    `EVIDENCE LEVELS for the skill "${skill.title}": ${skill.description}`,
    ...levels.map(([level, description]) => `- ${level}: ${description}`),
  ].join('\n');
}

function legacyBuildInstructionsPrompt({
  pathway,
  checkpoint,
  step,
  project,
  fallback,
}: InstructionsPromptInput): string {
  const name = project.name ? `"${project.name}"` : 'untitled so far';
  const environment = labEnvironment(pathway);
  const {validation} = step;
  const skill = validation && pathway.skills[validation.measures.skillId];
  const levels = skill ? legacyDescribeEvidenceLevels(skill) : '';
  return [
    'You write the instructions a student reads for one step of a project-based learning pathway. The student is building their own project in a coding lab, and these instructions tell them what to do next in it.',
    environment ? `How the student works in this lab:\n${environment}` : '',
    `Pathway: ${pathway.title}\nObjective: ${pathway.objective}`,
    `Checkpoint: ${checkpoint.title}\n${checkpoint.description}`,
    `Step: ${step.title}\nWhat this step should get the student to do:\n${step.instructionsPrompt}`,
    `The student's project is called ${name}.${
      project.description ? `\nThey describe it as: ${project.description}` : ''
    }`,
    project.sourceCode
      ? `Their project files right now:\n${project.sourceCode}`
      : 'Their project has no files yet.',
    fallback
      ? [
          'TEMPLATE. These are the authored instructions for this step, written for any student. Base yours on them: keep the same structure (including any heading such as "Do This:"), markdown formatting, tone and objective, and change only the content so it fits this student\'s project.',
          codeBlock(fallback),
        ].join('\n')
      : '',
    validation
      ? [
          'HOW THE WORK IS CHECKED',
          'When the student finishes, the change they made in this step is checked against this condition:',
          validation.condition,
          levels,
        ]
          .filter(Boolean)
          .join('\n')
      : '',
    [
      'Write the instructions for this student. The goal is for them to actually read and act on the box, so it must be scannable, action-first, and concrete.',
      '',
      '- If the template has a heading, start with that same heading on its own line.',
      validation
        ? '- The steps must ask for exactly what the condition names, in terms of their project, so work that follows them meets it. Do not mention the check or quote the condition.'
        : '',
      levels ? '- Ask for work at the highest evidence level listed.' : '',
      '- An opening acknowledgement is fine if it is short and part of a sentence that leads into the first step, such as "Your header looks great! Now add...". No separate recap of what the page already has.',
      '- Name their actual project content (title, description, page text) where it shows them what to do.',
      '- Stay within what the step asks for; do not add goals.',
      '- Second person, markdown, plain language at an 8th grade reading level.',
      '',
      'FORMAT RULES',
      '',
      '1. One step per prompt the student must write.',
      '   - If the task involves two separate prompts, write two steps.',
      '   - Each step contains exactly one action. Do not combine actions in a single step or bury a second task in a sub-clause.',
      '   - No more than three steps, ideally one or two.',
      '   - Number the steps only when there are two or more. A single step goes unnumbered on the line after the heading.',
      '',
      '2. Bold the action verb phrase in each step.',
      '   - Bold only the core task (for example, "change the font" or "add one short sentence"), not the whole sentence.',
      '   - Bold nothing else in the steps, so the bolding stays meaningful on a skim.',
      '   - Start each step with a verb, and keep each step to one short line.',
      '',
      '3. Keep it short.',
      '   - The whole box, heading included, is 50 words at most; aim for 40.',
      '   - Put the first action at the top. Put rationale or background after the steps, or leave it out.',
      '',
      'EXAMPLE OUTPUT FORMAT, two steps',
      '',
      '**Do This:**',
      '1. [Verb] **[bolded action]** [object and location].',
      '2. [Verb] **[bolded action]** [object and location].',
      '',
      'EXAMPLE OUTPUT FORMAT, one step',
      '',
      '**Do This:**',
      '[Verb] **[bolded action]** [object and location].',
      '',
      'Return only the formatted box, with no preamble or commentary.',
    ].join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

const step: LevelStep = {
  id: 'build',
  title: 'Build the header',
  kind: 'level',
  level: 'project-level',
  project: true,
  instructionsPrompt: 'Get the site name into the header.',
};
const checkedStep: LevelStep = {
  ...step,
  validation: {
    condition: 'The header shows the site name.',
    measures: {skillId: 'build'},
  },
};
const checkpoint: Checkpoint = {
  id: 'basics',
  title: 'Basics',
  description: 'First steps.',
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
const skill: Skill = {
  id: 'build',
  title: 'Build with AI',
  description: 'Steering AI.',
  evidenceLevels: {'0': 'Nothing yet', '1': 'Asks for one thing'},
};
const fullInput: InstructionsPromptInput = {
  pathway,
  checkpoint,
  step,
  project: {
    name: 'Cat Corner',
    description: 'All about cats.',
    sourceCode: 'filename: index.html\n```\n<h1>Hi</h1>\n```',
  },
  fallback: 'Put your name in the header.',
};

function inputCombinations(): InstructionsPromptInput[] {
  const steps: {step: LevelStep; skills: Pathway['skills']}[] = [
    {step, skills: {}},
    {step: checkedStep, skills: {}},
    {step: checkedStep, skills: {build: {...skill, evidenceLevels: {}}}},
    {step: checkedStep, skills: {build: skill}},
  ];
  const inputs: InstructionsPromptInput[] = [];
  for (const base of [pathway, webLab]) {
    for (const {step: inputStep, skills} of steps) {
      for (const name of [undefined, '', 'Cat Corner']) {
        for (const description of [undefined, 'All about cats.']) {
          for (const sourceCode of [
            '',
            'filename: a.html\n```\n{{x}} [[#x]]\n```',
          ]) {
            for (const fallback of [undefined, '**Do This:**\nAdd a title.']) {
              inputs.push({
                pathway: {...base, skills},
                checkpoint,
                step: inputStep,
                project: {name, description, sourceCode},
                fallback,
              });
            }
          }
        }
      }
    }
  }
  return inputs;
}

describe('buildInstructionsPrompt', () => {
  beforeEach(() => jest.clearAllMocks());

  it('compiles the fallback to exactly the prompt built in code before Langfuse', () => {
    const inputs = inputCombinations();
    expect(inputs).toHaveLength(192);
    for (const input of inputs) {
      expect(buildInstructionsPrompt(input).prompt).toBe(
        legacyBuildInstructionsPrompt(input)
      );
    }
  });

  // Saved instructions carry this hash; it must not change when the text moves.
  it('hashes the fallback as it was hashed before it moved to a .md file', () => {
    expect(INSTRUCTIONS_PROMPT_FALLBACK.hash).toBe(
      '0ce75db70d55f10f5debf39b420ab680'
    );
  });

  it('puts only bare names in braces, as Langfuse requires', () => {
    for (const [tag] of INSTRUCTIONS_PROMPT_FALLBACK.text.matchAll(
      /\{\{.*?\}\}/g
    )) {
      expect(tag).toMatch(/^\{\{[A-Za-z][A-Za-z_]*\}\}$/);
    }
  });

  it('compiles a Langfuse template and links its version', () => {
    const built = buildInstructionsPrompt(fullInput, {
      text: 'Help with {{step_title}} in "{{project_name}}".\n',
      name: 'adaptive/step-instructions',
      version: 4,
    });

    expect(built).toEqual({
      prompt: 'Help with Build the header in "Cat Corner".',
      templateHash: hashString(
        'Help with {{step_title}} in "{{project_name}}".\n'
      ),
      langfusePrompt: {name: 'adaptive/step-instructions', version: 4},
    });
  });

  it('falls back, and reports it, when the Langfuse template does not compile', () => {
    const built = buildInstructionsPrompt(fullInput, {
      text: 'Help with {{unknown_variable}}.',
      name: 'adaptive/step-instructions',
      version: 5,
    });

    expect(built).toEqual({
      prompt: legacyBuildInstructionsPrompt(fullInput),
      templateHash: INSTRUCTIONS_PROMPT_FALLBACK.hash,
    });
    expect(mockLogError).toHaveBeenCalledWith(
      'Adaptive prompt template did not compile',
      expect.any(Error),
      expect.objectContaining({
        prompt: 'adaptive/step-instructions',
        version: 5,
      })
    );
  });

  it('describes the lab from the project level, when known', () => {
    expect(
      buildInstructionsPrompt({...fullInput, pathway: webLab}).prompt
    ).toContain(
      'How the student works in this lab:\nStudents build the site in Web Lab 2'
    );
    expect(buildInstructionsPrompt(fullInput).prompt).not.toContain(
      'How the student works in this lab'
    );
  });

  it('gives the condition and evidence levels a checked step is judged on', () => {
    const prompt = buildInstructionsPrompt({
      ...fullInput,
      pathway: {...pathway, skills: {build: skill}},
      step: checkedStep,
    }).prompt;

    expect(prompt).toContain(
      'HOW THE WORK IS CHECKED\nWhen the student finishes, the change they made in this step is checked against this condition:\nThe header shows the site name.\nEVIDENCE LEVELS for the skill "Build with AI": Steering AI.\n- 0: Nothing yet\n- 1: Asks for one thing'
    );
    expect(prompt).toContain('exactly what the condition names');
    expect(prompt).toContain('highest evidence level listed');
  });

  it('says nothing about checking for an unchecked step', () => {
    const prompt = buildInstructionsPrompt(fullInput).prompt;

    expect(prompt).not.toContain('HOW THE WORK IS CHECKED');
    expect(prompt).not.toContain('condition');
  });
});

describe('savedTemplateHash', () => {
  it('counts instructions saved without a template hash as made from the fallback', () => {
    expect(savedTemplateHash(undefined)).toBe(
      INSTRUCTIONS_PROMPT_FALLBACK.hash
    );
    expect(savedTemplateHash('abc')).toBe('abc');
  });
});

describe('generatedInstructionsSchema', () => {
  it('requires non-empty instructions', () => {
    expect(
      generatedInstructionsSchema.safeParse({instructions: ''}).success
    ).toBe(false);
    expect(
      generatedInstructionsSchema.safeParse({instructions: 'x'}).success
    ).toBe(true);
  });
});

describe('summarizeProjectFiles', () => {
  it('lists readable files by path, images by path alone, and skips validation files', () => {
    const summary = summarizeProjectFiles({
      source: {
        folders: {f1: {id: 'f1', name: 'css', parentId: '0'}},
        files: {
          a: {
            id: 'a',
            name: 'index.html',
            contents: '<p>hi</p>',
            folderId: '0',
          },
          b: {id: 'b', name: 'style.css', contents: 'p{}', folderId: 'f1'},
          c: {
            id: 'c',
            name: 'check.js',
            contents: 'x',
            folderId: '0',
            type: ProjectFileType.VALIDATION,
          },
          d: {
            id: 'd',
            name: 'cat.png',
            contents: '',
            folderId: '0',
            url: 'http://img',
          },
        },
      },
    });

    expect(summary).toContain('filename: index.html\n```\n<p>hi</p>\n```');
    expect(summary).toContain('filename: /css/style.css\n```\np{}\n```');
    expect(summary).not.toContain('check.js');
    expect(summary).toContain('image: cat.png');
  });

  it('is empty with no sources', () => {
    expect(summarizeProjectFiles(undefined)).toBe('');
  });
});
