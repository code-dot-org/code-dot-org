import {z} from 'zod';

import {
  AdaptiveContentError,
  checkpointsInProgressionOrder,
  parsePathway,
  parsePathwaySource,
  pathwaySchema,
  pathwaySourceSchema,
  pathwayStandards,
  findReferenceProblems,
  referencedSkillIds,
} from '@cdo/apps/adaptive/schema';

const resolvedStandard = {
  framework: 'csta2026',
  shortcode: 'MS-ALG-PS-05',
  frameworkName: 'CSTA',
  description: 'Do the thing.',
};

// The served pathway's input type gives tests typed access. Corruptions the
// type forbids go through Object.assign.
type Raw = z.input<typeof pathwaySchema>;
type RawSource = z.input<typeof pathwaySourceSchema>;
type Step = Raw['checkpoints'][number]['steps'][number];

// What the server inlines for a level it found.
const levelProperties = (id: number, name: string, template?: string) => ({
  id,
  name,
  appName: 'weblab2' as const,
  longInstructions: `Instructions for ${name}.`,
  projectTemplateLevelName: template,
});

const panels = (id: string): Step => ({
  id,
  title: id,
  kind: 'panels',
  panels: [{key: `${id}-1`, imageUrl: 'hello.png', text: 'Hello'}],
});

const video = (id: string): Step => ({
  id,
  title: id,
  kind: 'video',
  videoKey: `${id}-key`,
});

const served = (): Raw => ({
  formatVersion: 4,
  id: 'sample',
  title: 'Sample',
  objective: 'Learn things.',
  project: {
    templateLevel: 'web-template',
    description: 'A site.',
    levelProperties: levelProperties(1, 'web-template'),
  },
  skills: {
    prompting: {
      id: 'prompting',
      title: 'Prompting',
      description: 'Prompt well.',
      standards: [resolvedStandard],
    },
    css: {id: 'css', title: 'CSS', description: 'Style.'},
  },
  checkpoints: [
    {
      id: 'intro',
      title: 'Introduction',
      description: 'Start here.',
      steps: [
        panels('welcome'),
        {
          id: 'quiz',
          title: 'Quiz',
          kind: 'questions',
          questions: [
            {
              id: 1,
              type: 'MultipleChoiceQuestion',
              questionName: 'pick-one',
              questionTitle: 'Pick one',
              choices: [
                {id: 'a', text: 'A'},
                {id: 'b', text: 'B'},
              ],
              correctChoiceId: 'a',
            },
          ],
        },
        video('intro-watch'),
      ],
    },
    {
      id: 'basics',
      title: 'Basics',
      description: 'Basics of prompting.',
      skillIds: ['prompting'],
      requires: ['intro'],
      steps: [
        {
          id: 'build',
          title: 'Build',
          kind: 'level',
          level: 'web-project-basics',
          project: true,
          levelProperties: levelProperties(
            2,
            'web-project-basics',
            'web-template'
          ),
        },
        {
          id: 'practice',
          title: 'Practice',
          kind: 'level',
          level: 'web-sandbox-basics',
          instructions: 'Try it.',
          levelProperties: levelProperties(3, 'web-sandbox-basics'),
        },
      ],
    },
    {
      id: 'style',
      title: 'Style',
      description: 'CSS.',
      skillIds: ['css'],
      requires: ['intro'],
      steps: [panels('css-intro')],
    },
  ],
});

function withoutLevelProperties<T extends {levelProperties?: unknown}>(
  object: T
): Omit<T, 'levelProperties'> {
  const copy = {...object};
  delete copy.levelProperties;
  return copy;
}

// The authored file behind served(): no server-filled fields.
const source = (): RawSource => {
  const raw = served();
  return {
    ...raw,
    project: withoutLevelProperties(raw.project),
    skills: {
      ...raw.skills,
      prompting: {
        ...raw.skills.prompting,
        standards: [{framework: 'csta2026', shortcode: 'MS-ALG-PS-05'}],
      },
    },
    checkpoints: raw.checkpoints.map(checkpoint => ({
      ...checkpoint,
      steps: checkpoint.steps.map(step =>
        step.kind === 'level' ? withoutLevelProperties(step) : step
      ),
    })),
  };
};

const questionOf = (raw: Raw) => {
  const quiz = raw.checkpoints[0].steps[1];
  if (quiz.kind !== 'questions') throw new Error('fixture has no quiz');
  return quiz.questions[0];
};

function problemsOf(raw: unknown): string[] {
  try {
    parsePathway(raw);
    return [];
  } catch (e) {
    if (e instanceof AdaptiveContentError) return e.problems;
    throw e;
  }
}

function sourceProblemsOf(raw: unknown): string[] {
  try {
    parsePathwaySource(raw);
    return [];
  } catch (e) {
    if (e instanceof AdaptiveContentError) return e.problems;
    throw e;
  }
}

describe('parsePathway', () => {
  it('accepts valid content and keeps the inlined level properties', () => {
    const pathway = parsePathway(served());
    const build = pathway.checkpoints[1].steps[0];
    expect(build.kind === 'level' && build.levelProperties?.id).toBe(2);
    expect(pathway.project.levelProperties?.appName).toBe('weblab2');
  });

  it('coerces string booleans in inlined level properties', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    Object.assign(build.levelProperties!, {hideShareAndRemix: 'false'});
    Object.assign(raw.project.levelProperties!, {hideShareAndRemix: 'true'});
    const pathway = parsePathway(raw);
    const step = pathway.checkpoints[1].steps[0];
    if (step.kind !== 'level') throw new Error('fixture changed');
    expect(step.levelProperties?.hideShareAndRemix).toBe(false);
    expect(pathway.project.levelProperties?.hideShareAndRemix).toBe(true);
  });

  it('rejects a key the quiz question summary lacks', () => {
    const raw = served();
    Object.assign(raw.checkpoints[0].steps[1], {
      questions: [{...questionOf(raw), multiSelect: true}],
    });
    expect(problemsOf(raw)).toHaveLength(1);
  });

  it('rejects a question page, as a step shows one question at a time', () => {
    const raw = served();
    Object.assign(raw.checkpoints[0].steps[1], {
      questions: [{...questionOf(raw), page: 2}],
    });
    expect(problemsOf(raw)).toHaveLength(1);
  });

  it('accepts a question with no correct choice', () => {
    const raw = served();
    const question = {...questionOf(raw)} as {correctChoiceId?: string};
    delete question.correctChoiceId;
    Object.assign(raw.checkpoints[0].steps[1], {questions: [question]});
    expect(problemsOf(raw)).toEqual([]);
  });

  it('rejects a quiz setting, as steps have no attempts', () => {
    const raw = served();
    Object.assign(raw.checkpoints[0].steps[1], {showCorrectness: true});
    expect(problemsOf(raw)).toHaveLength(1);
  });

  it('accepts a congrats step for a panel it knows', () => {
    const raw = served();
    raw.checkpoints[0].steps.push({
      id: 'done',
      title: 'Done',
      kind: 'congrats',
      panelId: 'hoai2026',
    });
    expect(problemsOf(raw)).toEqual([]);
    raw.checkpoints[0].steps.push({
      ...panels('bad'),
      kind: 'congrats',
      panelId: 'hoc2024',
    } as unknown as Step);
    expect(problemsOf(raw)[0]).toMatch(/panelId/);
  });

  it('accepts a stats step, with or without a choice of figures', () => {
    const raw = served();
    raw.checkpoints[0].steps.push(
      {
        id: 'so-far',
        title: 'So far',
        kind: 'stats',
        heading: 'Great job!',
        logoUrl: 'https://images.code.org/logo.svg',
      },
      {
        id: 'changes',
        title: 'Changes',
        kind: 'stats',
        heading: 'Changes',
        stats: ['aiChangesRejected', 'checkpoints'],
      }
    );
    expect(problemsOf(raw)).toEqual([]);
    raw.checkpoints[0].steps.push({
      ...panels('bad'),
      kind: 'stats',
      heading: 'Bad',
      stats: ['medals'],
    } as unknown as Step);
    expect(problemsOf(raw)[0]).toMatch(/stats/);
  });

  it('accepts a markdown step with an outside link', () => {
    const raw = served();
    raw.checkpoints[0].steps.push({
      id: 'next',
      title: 'Next',
      kind: 'markdown',
      markdown:
        '## What next?\n\n![](https://example.com/x.png)\n\nKeep going.',
      link: {label: 'Learn more', href: 'https://code.org'},
      continueLabel: 'Done',
    });
    expect(problemsOf(raw)).toEqual([]);
  });

  it('accepts a finish block whose checkpoint takes a last look at the project', () => {
    const raw = served();
    raw.finish = {
      dialog: {title: 'Ready?', body: 'Sure?'},
      checkpoint: {
        id: 'wrap-up',
        title: 'Wrap up',
        description: 'The end.',
        steps: [
          {id: 'so-far', title: 'So far', kind: 'stats', heading: 'Great!'},
          {
            id: 'showcase',
            title: 'Showcase',
            kind: 'level',
            level: 'web-showcase',
            project: true,
            levelProperties: levelProperties(9, 'web-showcase', 'web-template'),
          },
        ],
      },
    };
    expect(problemsOf(raw)).toEqual([]);
    expect(parsePathway(raw).finish?.checkpoint?.id).toBe('wrap-up');
  });

  it("accepts a finish block that holds I'm finished until some checkpoints are cleared", () => {
    const raw = served();
    raw.finish = {requiredCheckpoints: 2};
    expect(problemsOf(raw)).toEqual([]);
    expect(parsePathway(raw).finish?.requiredCheckpoints).toBe(2);
  });

  it('flags a finish requirement the pathway has too few checkpoints for', () => {
    const raw = served();
    raw.finish = {requiredCheckpoints: 99};
    expect(problemsOf(raw)).toEqual([
      "finish.requiredCheckpoints: 99 is more than the pathway's 3 checkpoints",
    ]);
  });

  it('checks the finish checkpoint with the others, apart from its place on the map', () => {
    const raw = served();
    raw.finish = {
      checkpoint: {
        id: 'intro',
        title: 'Wrap up',
        description: 'The end.',
        requires: ['intro'],
        skillIds: ['ghost'],
        steps: [panels('welcome')],
      },
    };
    expect(problemsOf(raw)).toEqual([
      "finish.checkpoint.skillIds: unknown skill 'ghost'",
      "finish.checkpoint: id 'intro' is already a checkpoint's",
      'finish.checkpoint.requires: the finish checkpoint has no place on the map',
      'checkpoints: step ids must be unique across checkpoints',
    ]);
  });

  it('accepts a markdown step with its own button label', () => {
    const raw = served();
    raw.checkpoints[0].steps.push({
      id: 'card',
      title: 'Card',
      kind: 'markdown',
      markdown: '## Welcome\n\nA note.',
      continueLabel: 'Start',
    });
    expect(problemsOf(raw)).toEqual([]);
    expect(parsePathway(raw).checkpoints[0].steps.at(-1)).toMatchObject({
      kind: 'markdown',
      continueLabel: 'Start',
    });
  });

  it('resolves a destination through the declared destinations and flags an unknown one', () => {
    const raw = served();
    raw.destinations = {
      polish: {title: 'Polish', icon: 'palette', color: 'strawberry'},
    };
    raw.checkpoints[2].destination = 'polish';
    expect(problemsOf(raw)).toEqual([]);
    raw.checkpoints[2].destination = 'shine';
    expect(problemsOf(raw)).toEqual([
      "checkpoints.style.destination: unknown destination 'shine'",
    ]);
  });

  it('rejects a destination color outside the palette', () => {
    const raw = served();
    Object.assign(raw, {
      destinations: {polish: {title: 'Polish', color: 'pink'}},
    });
    expect(problemsOf(raw)[0]).toMatch(/destinations\.polish\.color/);
  });

  it('accepts an icon on a checkpoint', () => {
    const raw = served();
    raw.checkpoints[0].icon = 'location-dot';
    expect(problemsOf(raw)).toEqual([]);
    expect(parsePathway(raw).checkpoints[0].icon).toBe('location-dot');
  });

  it('accepts an icon on a skill', () => {
    const raw = served();
    raw.skills.css.icon = 'message-code';
    expect(problemsOf(raw)).toEqual([]);
    expect(parsePathway(raw).skills.css.icon).toBe('message-code');
  });

  it('accepts a video step with resolved URLs', () => {
    const raw = served();
    const watch = raw.checkpoints[0].steps[2];
    if (watch.kind !== 'video') throw new Error('fixture changed');
    Object.assign(watch, {
      src: 'https://www.youtube-nocookie.com/embed/abc123',
      download: 'https://videos.code.org/youtube/some.mp4',
      thumbnail: 'https://videos.code.org/youtube/some.jpg',
    });
    expect(problemsOf(raw)).toEqual([]);
  });

  it('accepts a level step the server could not resolve', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    delete build.levelProperties;
    const parsed = parsePathway(raw).checkpoints[1].steps[0];
    expect(parsed.kind === 'level' && parsed.levelProperties).toBeUndefined();
  });

  it('rejects level properties without the keys every lab needs', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    Object.assign(build, {levelProperties: {name: 'x'}});
    expect(problemsOf(raw)).toEqual([
      expect.stringMatching(/^checkpoints\.1\.steps\.0\.levelProperties:/),
    ]);
  });

  it('reports the path of a schema violation', () => {
    const raw = served();
    raw.checkpoints[0].steps = [];
    expect(problemsOf(raw)).toEqual([
      expect.stringMatching(/^checkpoints\.0\.steps:/),
    ]);
  });

  it('accepts a served standard the server could not resolve', () => {
    const raw = served();
    raw.skills.prompting.standards = [
      {framework: 'csta2026', shortcode: 'MS-NOPE'},
    ];
    expect(parsePathway(raw).skills.prompting.standards).toEqual([
      {framework: 'csta2026', shortcode: 'MS-NOPE'},
    ]);
  });

  it('rejects an unknown format version', () => {
    expect(problemsOf({...served(), formatVersion: 3})).toEqual([
      expect.stringMatching(/^formatVersion:/),
    ]);
  });

  it('rejects an unknown key anywhere, so a misspelled field cannot vanish', () => {
    const raw = served();
    Object.assign(raw.checkpoints[0], {requries: ['x']});
    expect(problemsOf(raw)).toEqual([
      expect.stringMatching(/^checkpoints\.0:/),
    ]);
  });

  it('rejects pathway-level steps', () => {
    expect(problemsOf({...served(), steps: []})).toEqual([
      expect.stringMatching(/^\(root\):/),
    ]);
  });
});

describe('parsePathwaySource', () => {
  it('accepts an authored file with bare standard and level references', () => {
    expect(() => parsePathwaySource(source())).not.toThrow();
  });

  it('rejects server-filled fields in an authored file', () => {
    expect(sourceProblemsOf(served())).toEqual([
      expect.stringMatching(/^project:/),
      expect.stringMatching(/^skills\.prompting\.standards\.0:/),
      expect.stringMatching(/^checkpoints\.1\.steps\.0:/),
      expect.stringMatching(/^checkpoints\.1\.steps\.1:/),
    ]);
  });

  it('rejects video URL fields in an authored file', () => {
    const raw = source();
    const watch = raw.checkpoints[0].steps[2];
    if (watch.kind !== 'video') throw new Error('fixture changed');
    Object.assign(watch, {
      src: 'https://www.youtube-nocookie.com/embed/abc123',
    });
    expect(sourceProblemsOf(raw)).toEqual([
      expect.stringMatching(/^checkpoints\.0\.steps\.2:/),
    ]);
  });

  it('does not check references', () => {
    const raw = source();
    raw.skills.prompting.standards = undefined;
    raw.checkpoints[1].requires = ['nope'];
    expect(() => parsePathwaySource(raw)).not.toThrow();
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.requires: unknown checkpoint 'nope'",
    ]);
  });
});

describe('findReferenceProblems', () => {
  it('finds nothing wrong with consistent content', () => {
    expect(findReferenceProblems(parsePathway(served()))).toEqual([]);
  });

  it('flags an unknown skill id', () => {
    const raw = served();
    raw.checkpoints[2].skillIds = ['html'];
    expect(problemsOf(raw)).toEqual([
      "checkpoints.style.skillIds: unknown skill 'html'",
    ]);
  });

  it('flags a skill key that does not match its id', () => {
    const raw = served();
    raw.skills.css.id = 'styles';
    expect(problemsOf(raw)).toEqual([
      "skills.css: id 'styles' does not match key",
    ]);
  });

  it('flags a graph with no root', () => {
    const raw = served();
    raw.checkpoints[0] = {...raw.checkpoints[0], requires: ['basics']};
    expect(problemsOf(raw)).toEqual([
      'checkpoints: no root (every checkpoint has requires)',
      'checkpoints.intro: can never unlock; its requires never lead back to a root',
      'checkpoints.basics: can never unlock; its requires never lead back to a root',
      'checkpoints.style: can never unlock; its requires never lead back to a root',
    ]);
  });

  it('flags every checkpoint stranded behind a cycle, even with a root present', () => {
    const raw = served();
    raw.checkpoints[1].requires = ['intro', 'style'];
    raw.checkpoints[2].requires = ['basics'];
    expect(problemsOf(raw)).toEqual([
      'checkpoints.basics: can never unlock; its requires never lead back to a root',
      'checkpoints.style: can never unlock; its requires never lead back to a root',
    ]);
  });

  it('does not double-report a checkpoint whose requires is unknown', () => {
    const raw = served();
    raw.checkpoints[2].requires = ['nowhere'];
    expect(problemsOf(raw)).toEqual([
      "checkpoints.style.requires: unknown checkpoint 'nowhere'",
    ]);
  });

  it("flags an authored step that takes the project screen's id", () => {
    const raw = served();
    raw.checkpoints[2].steps = [panels('project')];
    expect(problemsOf(raw)).toEqual([
      "checkpoints: step id 'project' is reserved",
    ]);
  });

  it('accepts a map layout and orientation and rejects an unknown orientation', () => {
    const raw = served();
    raw.map = {layout: 'destinations', orientation: 'w'};
    expect(problemsOf(raw)).toEqual([]);
    Object.assign(raw.map, {orientation: 'nw'});
    expect(problemsOf(raw)).toHaveLength(1);
  });

  it('accepts a destination on a checkpoint nothing requires and flags one on a checkpoint another requires', () => {
    const raw = served();
    raw.checkpoints[2].destination = 'Polish';
    expect(problemsOf(raw)).toEqual([]);
    raw.checkpoints[0].destination = 'Polish';
    expect(problemsOf(raw)).toEqual([
      "checkpoints.intro.destination: only a checkpoint that no other checkpoints require may have one but 'basics' requires it",
    ]);
  });

  it('flags duplicate checkpoint and step ids', () => {
    const raw = served();
    raw.checkpoints[2].id = 'basics';
    raw.checkpoints[2].steps = [panels('build')];
    expect(problemsOf(raw)).toEqual([
      'checkpoints: ids must be unique',
      'checkpoints: step ids must be unique across checkpoints',
    ]);
  });

  it('flags a question id used in two steps, once', () => {
    const raw = served();
    const quiz = raw.checkpoints[0].steps[1];
    raw.checkpoints[2].steps = [
      {...quiz, id: 'quiz-2'},
      {...quiz, id: 'quiz-3'},
    ];
    expect(problemsOf(raw)).toEqual([
      "checkpoints: question id '1' is used more than once",
    ]);
  });

  it('accepts a typed answer and a plan slot on a question', () => {
    const raw = served();
    raw.checkpoints[0].plan = {template: 'A site that is {which}.'};
    Object.assign(questionOf(raw), {
      allowOther: {placeholder: 'Or type your own'},
      plan: 'which',
    });
    raw.checkpoints[2].plan = {template: 'Because {why}.'};
    raw.checkpoints[2].steps.push({
      id: 'why',
      title: 'Why',
      kind: 'questions',
      questions: [{id: 2, type: 'freeResponse', text: 'Why?', plan: 'why'}],
    });
    expect(problemsOf(raw)).toEqual([]);
  });

  describe('plan', () => {
    const review = (id: string, questionId = 9): Step => ({
      id,
      title: id,
      kind: 'review',
      questionId,
    });
    // A plan question in the intro, then the review, then a step that builds.
    const planned = (): Raw => {
      const raw = served();
      raw.checkpoints[0].plan = {template: 'A site that is {which}.'};
      Object.assign(questionOf(raw), {plan: 'which'});
      raw.checkpoints[0].steps.push(review('review'), {
        id: 'starter',
        title: 'Starter',
        kind: 'level',
        level: 'web-starter',
        project: true,
        projectPrompt: 'A first version.',
        levelProperties: levelProperties(9, 'web-starter', 'web-template'),
      });
      return raw;
    };

    it('accepts a review step between plan questions and a project step with a prompt', () => {
      expect(problemsOf(planned())).toEqual([]);
    });

    it('flags a template slot no question fills, and a question filling a slot the template lacks', () => {
      const raw = planned();
      raw.checkpoints[0].plan = {template: 'A {what} site that is {which}.'};
      Object.assign(questionOf(raw), {plan: 'how'});
      expect(problemsOf(raw)).toEqual([
        "checkpoints.intro.steps.quiz.questions.0.plan: the plan template has no slot '{how}'",
        "checkpoints.intro.plan.template: no plan question fills '{what}'",
        "checkpoints.intro.plan.template: no plan question fills '{which}'",
      ]);
    });

    it('flags a plan question and a review step in a checkpoint with no plan', () => {
      const raw = planned();
      delete raw.checkpoints[0].plan;
      expect(problemsOf(raw)).toEqual([
        'checkpoints.intro.steps.quiz.questions.0.plan: the checkpoint has no plan template',
        "checkpoints.intro.steps.review: a review step needs the checkpoint's plan template",
      ]);
    });

    it('flags a review step with no later project step to build', () => {
      const raw = planned();
      raw.checkpoints[0].steps.pop();
      expect(problemsOf(raw)).toEqual([
        'checkpoints.intro.steps.review: no later project step with a projectPrompt to build',
      ]);
    });

    it("counts a review step's question id with the others", () => {
      const raw = planned();
      raw.checkpoints[0].steps.splice(-1, 0, review('again', 1));
      expect(problemsOf(raw)).toEqual([
        "checkpoints: question id '1' is used more than once",
      ]);
    });

    it('accepts a branch on a review decision and flags any other condition on it', () => {
      const raw = planned();
      raw.checkpoints[0].steps.push({
        ...panels('built'),
        showIf: {stepId: 'review', questionId: 9, choiceId: 'build'},
      });
      expect(problemsOf(raw)).toEqual([]);

      const where = 'checkpoints.intro.steps.built.showIf';
      raw.checkpoints[0].steps.at(-1)!.showIf = {
        stepId: 'review',
        questionId: 9,
        choiceId: 'maybe',
      };
      expect(problemsOf(raw)).toEqual([
        `${where}: 'maybe' is not a review decision (build, skip)`,
      ]);
      raw.checkpoints[0].steps.at(-1)!.showIf = {
        stepId: 'review',
        questionId: 1,
        choiceId: 'build',
      };
      expect(problemsOf(raw)).toEqual([
        `${where}: 'review' saves its decision under question 9, not 1`,
      ]);
    });
  });

  it("flags a choice that takes the typed answer's id", () => {
    const raw = served();
    const question = questionOf(raw);
    if (question.type !== 'MultipleChoiceQuestion') throw new Error();
    question.choices.push({id: 'other', text: 'Other'});
    expect(problemsOf(raw)).toEqual([
      "checkpoints.intro.steps.quiz.questions.0: choice id 'other' is reserved for a typed answer",
    ]);
  });

  describe('showIf', () => {
    // A survey question in the intro, followed by the step under test.
    const branched = (
      showIf: {stepId: string; questionId: number; choiceId: string},
      allowOther = false
    ): Raw => {
      const raw = served();
      const question = questionOf(raw);
      if (question.type !== 'MultipleChoiceQuestion') throw new Error();
      delete question.correctChoiceId;
      if (allowOther) question.allowOther = {};
      raw.checkpoints[0].steps.push({...panels('branch'), showIf});
      return raw;
    };
    const where = 'checkpoints.intro.steps.branch.showIf';

    it('accepts a condition on an earlier choice, or the typed answer where allowed', () => {
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 1, choiceId: 'b'}))
      ).toEqual([]);
      expect(
        problemsOf(
          branched({stepId: 'quiz', questionId: 1, choiceId: 'other'}, true)
        )
      ).toEqual([]);
    });

    it('flags a step that is not earlier in the checkpoint', () => {
      expect(
        problemsOf(
          branched({stepId: 'css-intro', questionId: 1, choiceId: 'a'})
        )
      ).toEqual([
        `${where}: 'css-intro' is not an earlier step in the checkpoint`,
      ]);
      expect(
        problemsOf(branched({stepId: 'branch', questionId: 1, choiceId: 'a'}))
      ).toEqual([
        `${where}: 'branch' is not an earlier step in the checkpoint`,
      ]);
    });

    it('flags a step with no questions and a question it does not have', () => {
      expect(
        problemsOf(branched({stepId: 'welcome', questionId: 1, choiceId: 'a'}))
      ).toEqual([`${where}: 'welcome' is not a questions step`]);
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 7, choiceId: 'a'}))
      ).toEqual([`${where}: 'quiz' has no multiple choice question 7`]);
    });

    it('flags a choice the question lacks, including a typed answer it does not allow', () => {
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 1, choiceId: 'z'}))
      ).toEqual([`${where}: 'z' is not one of question 1's choices`]);
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 1, choiceId: 'other'}))
      ).toEqual([`${where}: 'other' is not one of question 1's choices`]);
    });
  });

  it('flags a choice id used twice in one question, once', () => {
    const raw = served();
    Object.assign(questionOf(raw), {
      choices: [
        {id: 'a', text: 'A'},
        {id: 'b', text: 'B'},
        {id: 'b', text: 'C'},
        {id: 'b', text: 'D'},
      ],
    });
    expect(problemsOf(raw)).toEqual([
      "checkpoints.intro.steps.quiz.questions.0: choice id 'b' is used more than once",
    ]);
  });

  it('flags a correct choice that is not one of the choices', () => {
    const raw = served();
    Object.assign(questionOf(raw), {correctChoiceId: 'z'});
    expect(problemsOf(raw)).toEqual([
      "checkpoints.intro.steps.quiz.questions.0.correctChoiceId: 'z' is not one of its choices",
    ]);
  });

  it('flags a project step whose level does not share the template', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    build.levelProperties = levelProperties(2, 'web-project-basics');
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.steps.build: marked project but level 'web-project-basics' does not use template 'web-template'",
    ]);
  });

  it('flags a sandbox step whose level shares the template', () => {
    const raw = served();
    const practice = raw.checkpoints[1].steps[1];
    if (practice.kind !== 'level') throw new Error('fixture changed');
    practice.levelProperties = levelProperties(
      3,
      'web-sandbox-basics',
      'web-template'
    );
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.steps.practice: level 'web-sandbox-basics' uses the project template but the step is not marked project",
    ]);
  });

  it('flags a step that plays the project template level', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    build.level = 'web-template';
    build.levelProperties = levelProperties(1, 'web-template');
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.steps.build: level 'web-template' is the project template level, which only the project view plays",
    ]);
  });

  it('flags a finish checkpoint step that plays the project template level', () => {
    const raw = served();
    raw.finish = {
      checkpoint: {
        id: 'wrap-up',
        title: 'Wrap up',
        description: 'The end.',
        steps: [
          {
            id: 'showcase',
            title: 'Showcase',
            kind: 'level',
            level: 'web-template',
            project: true,
            levelProperties: levelProperties(1, 'web-template'),
          },
        ],
      },
    };
    expect(problemsOf(raw)).toEqual([
      "finish.checkpoint.steps.showcase: level 'web-template' is the project template level, which only the project view plays",
    ]);
  });

  it('flags a level played by two steps', () => {
    const raw = served();
    raw.checkpoints[2].steps = [
      {
        id: 'style-build',
        title: 'Build again',
        kind: 'level',
        level: 'web-project-basics',
        project: true,
        levelProperties: levelProperties(
          2,
          'web-project-basics',
          'web-template'
        ),
      },
    ];
    expect(problemsOf(raw)).toEqual([
      "checkpoints.style.steps.style-build: level 'web-project-basics' is already played by checkpoints.basics.steps.build",
    ]);
  });

  it('flags an instructions prompt on a sandbox step', () => {
    const raw = served();
    const practice = raw.checkpoints[1].steps[1];
    if (practice.kind !== 'level') throw new Error('fixture changed');
    practice.instructionsPrompt = 'Make it personal.';
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.steps.practice: instructionsPrompt needs the student's project, so the step must be marked project",
    ]);
  });

  it('accepts an instructions prompt on a project step', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    build.instructionsPrompt = 'Make it personal.';
    expect(problemsOf(raw)).toEqual([]);
  });

  it('flags a project prompt on a sandbox step', () => {
    const raw = served();
    const practice = raw.checkpoints[1].steps[1];
    if (practice.kind !== 'level') throw new Error('fixture changed');
    practice.projectPrompt = 'A one-page site.';
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.steps.practice: projectPrompt builds the student's project, so the step must be marked project",
    ]);
  });

  it('accepts a project prompt on a project step', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    build.projectPrompt = 'A one-page site.';
    expect(problemsOf(raw)).toEqual([]);
  });

  it('does not check the flag on a level the server could not resolve', () => {
    const raw = served();
    const build = raw.checkpoints[1].steps[0];
    if (build.kind !== 'level') throw new Error('fixture changed');
    delete build.levelProperties;
    expect(problemsOf(raw)).toEqual([]);
  });
});

describe('evidence fields', () => {
  // A survey question beside the fixture's graded one, and evidence levels on both skills.
  const withEvidence = (): Raw => {
    const raw = served();
    raw.skills.prompting.evidenceLevels = {
      1: 'Asks',
      2: 'Specifies',
      3: 'Judges',
    };
    raw.skills.css.evidenceLevels = {
      0: 'Has not styled yet',
      1: 'Spots a rule',
    };
    Object.assign(questionOf(raw), {
      measures: {skillId: 'prompting', evidenceLevel: 2},
    });
    const quiz = raw.checkpoints[0].steps[1];
    if (quiz.kind !== 'questions') throw new Error('fixture has no quiz');
    quiz.questions.push({
      id: 2,
      type: 'MultipleChoiceQuestion',
      questionName: 'self-check',
      questionTitle: 'Which sounds like you?',
      choices: [
        {id: 'a', text: 'New'},
        {id: 'b', text: 'Some'},
      ],
      measures: {skillId: 'prompting', evidenceLevels: {a: 0, b: 1}},
    });
    raw.checkpoints[1] = {
      ...raw.checkpoints[1],
      skippable: true,
      targetEvidenceLevels: {prompting: 2},
    };
    return raw;
  };
  const surveyOf = (raw: Raw) => {
    const quiz = raw.checkpoints[0].steps[1];
    if (quiz.kind !== 'questions') throw new Error('fixture has no quiz');
    return quiz.questions[1];
  };
  const where = 'checkpoints.intro.steps.quiz.questions';

  it('accepts a graded evidence level, survey evidence levels by choice, and a skippable target', () => {
    expect(problemsOf(withEvidence())).toEqual([]);
  });

  it('rejects evidence level 0 where an evidence level is a claim', () => {
    const raw = withEvidence();
    Object.assign(questionOf(raw), {
      measures: {skillId: 'prompting', evidenceLevel: 0},
    });
    expect(problemsOf(raw)).toHaveLength(1);
    const target = withEvidence();
    target.checkpoints[1].targetEvidenceLevels = {prompting: 0};
    expect(problemsOf(target)).toHaveLength(1);
  });

  it('flags measures naming an unknown skill', () => {
    const raw = withEvidence();
    Object.assign(questionOf(raw), {
      measures: {skillId: 'html', evidenceLevel: 1},
    });
    expect(problemsOf(raw)).toEqual([
      `${where}.0.measures: unknown skill 'html'`,
    ]);
  });

  it('flags one evidence level on a survey question and evidence levels by choice on a graded one', () => {
    const raw = withEvidence();
    Object.assign(questionOf(raw), {
      measures: {skillId: 'prompting', evidenceLevels: {a: 1}},
    });
    Object.assign(surveyOf(raw), {
      measures: {skillId: 'prompting', evidenceLevel: 1},
    });
    expect(problemsOf(raw)).toEqual([
      `${where}.0.measures: a question with a correctChoiceId measures one evidenceLevel, not evidenceLevels by choice`,
      `${where}.1.measures: evidenceLevel needs a correctChoiceId; a survey question lists evidenceLevels by choice`,
    ]);
  });

  it('accepts an evidence level for the typed answer only where the question allows one', () => {
    const raw = served();
    const question = questionOf(raw);
    if (question.type !== 'MultipleChoiceQuestion') throw new Error();
    delete question.correctChoiceId;
    question.measures = {skillId: 'prompting', evidenceLevels: {other: 1}};
    expect(problemsOf(raw)).toEqual([
      "checkpoints.intro.steps.quiz.questions.0.measures: 'other' is not one of its choices",
    ]);
    question.allowOther = {};
    expect(problemsOf(raw)).toEqual([]);
  });

  it('flags a choice id that is not among the choices', () => {
    const raw = withEvidence();
    Object.assign(surveyOf(raw), {
      measures: {skillId: 'prompting', evidenceLevels: {a: 0, z: 1}},
    });
    expect(problemsOf(raw)).toEqual([
      `${where}.1.measures: 'z' is not one of its choices`,
    ]);
  });

  it('flags evidence levels the skill does not describe', () => {
    const raw = withEvidence();
    Object.assign(questionOf(raw), {
      measures: {skillId: 'prompting', evidenceLevel: 4},
    });
    Object.assign(surveyOf(raw), {
      measures: {skillId: 'prompting', evidenceLevels: {a: 0, b: 5}},
    });
    raw.checkpoints[2] = {
      ...raw.checkpoints[2],
      skippable: true,
      targetEvidenceLevels: {css: 2},
    };
    expect(problemsOf(raw)).toEqual([
      `${where}.0.measures: skill 'prompting' describes no evidence level 4`,
      `${where}.1.measures.b: skill 'prompting' describes no evidence level 5`,
      "checkpoints.style.targetEvidenceLevels.css: skill 'css' describes no evidence level 2",
    ]);
  });

  it('rejects an evidence level key that is not a whole number', () => {
    const raw = withEvidence();
    raw.skills.css.evidenceLevels = {'1.5': 'Half', '-1': 'Less'};
    expect(problemsOf(raw)).toHaveLength(2);
  });

  it('does not bound evidence levels for a skill with no described evidence levels', () => {
    const raw = withEvidence();
    delete raw.skills.prompting.evidenceLevels;
    Object.assign(questionOf(raw), {
      measures: {skillId: 'prompting', evidenceLevel: 9},
    });
    expect(problemsOf(raw)).toEqual([]);
  });

  it('flags a target for a skill the checkpoint does not develop', () => {
    const raw = withEvidence();
    raw.checkpoints[1].targetEvidenceLevels = {css: 1};
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.targetEvidenceLevels: 'css' is not in skillIds",
    ]);
  });

  it('accepts validation on a project step measuring a checkpoint skill with evidence levels', () => {
    const raw = withEvidence();
    Object.assign(raw.checkpoints[1].steps[0], {
      validation: {
        condition: 'Adds a heading.',
        measures: {skillId: 'prompting'},
      },
    });
    expect(problemsOf(raw)).toEqual([]);
  });

  it('flags validation on a sandbox step, on a skill the checkpoint lacks, and on a skill with no evidence levels', () => {
    const raw = withEvidence();
    const validation = {
      condition: 'Adds a heading.',
      measures: {skillId: 'css'},
    };
    Object.assign(raw.checkpoints[1].steps[1], {validation});
    expect(problemsOf(raw)).toEqual([
      "checkpoints.basics.steps.practice: validation judges the student's project, so the step must be marked project",
      "checkpoints.basics.steps.practice.validation.measures: 'css' is not in skillIds",
    ]);
    delete raw.skills.prompting.evidenceLevels;
    Object.assign(raw.checkpoints[1].steps[1], {
      validation: {...validation, measures: {skillId: 'prompting'}},
    });
    expect(problemsOf(raw)).toContain(
      "checkpoints.basics.steps.practice.validation.measures: skill 'prompting' describes no evidence levels to rate on"
    );
  });

  it('flags skippable on a checkpoint with no skills', () => {
    const raw = withEvidence();
    raw.checkpoints[0] = {...raw.checkpoints[0], skippable: true};
    expect(problemsOf(raw)).toEqual([
      'checkpoints.intro: skippable needs skillIds',
    ]);
  });
});

describe('scale questions', () => {
  // The fixture's quiz with a scale question after its graded one, and a
  // panels step after the quiz.
  const scale = (fields: object) =>
    Object.assign(
      {
        id: 3,
        type: 'scale' as const,
        text: 'How sure are you?',
        min: 1,
        max: 5,
        lowLabel: 'Not sure',
        highLabel: 'Very sure',
      },
      fields
    );
  const withScale = (fields: object = {}): Raw => {
    const raw = served();
    raw.skills.css.evidenceLevels = {
      0: 'Has not styled yet',
      1: 'Spots a rule',
    };
    const quiz = raw.checkpoints[0].steps[1];
    if (quiz.kind !== 'questions') throw new Error('fixture has no quiz');
    quiz.questions.push(scale(fields));
    return raw;
  };
  const branched = (showIf: object, fields: object = {}): Raw => {
    const raw = withScale(fields);
    raw.checkpoints[0].steps.push(
      Object.assign(panels('branch'), {showIf}) as Step
    );
    return raw;
  };
  const measured = (ranges: object[]) =>
    withScale({measures: {skillId: 'css', ranges}});
  const where = 'checkpoints.intro.steps';

  it('accepts a scale with its optional fields, served or authored', () => {
    const fields = {
      descriptionText: 'No wrong answer.',
      step: 2,
      start: 'mid',
      showTicks: true,
      numberLabels: 'ends',
    };
    expect(problemsOf(withScale(fields))).toEqual([]);
    const authored = source();
    const quiz = authored.checkpoints[0].steps[1];
    if (quiz.kind !== 'questions') throw new Error('fixture has no quiz');
    quiz.questions.push(scale(fields));
    expect(sourceProblemsOf(authored)).toEqual([]);
  });

  it('rejects a min that is not below max', () => {
    expect(problemsOf(withScale({min: 5}))).toEqual([
      expect.stringContaining('max: must exceed min'),
    ]);
  });

  it('rejects a step that does not reach max, and too many positions', () => {
    expect(problemsOf(withScale({step: 3}))).toEqual([
      expect.stringContaining(
        'step: max is not a whole number of steps from min'
      ),
    ]);
    expect(problemsOf(withScale({max: 1000}))).toEqual([
      expect.stringContaining('step: more than 100 positions'),
    ]);
    expect(problemsOf(withScale({min: 0, max: 10, step: 2}))).toEqual([]);
  });

  it('rejects a min, max, step or range bound that is not a whole number', () => {
    const whole = expect.stringContaining('must be a whole number');
    expect(problemsOf(withScale({step: 0.5}))).toEqual([whole]);
    expect(problemsOf(withScale({min: 0.5}))).toEqual([whole]);
    expect(
      problemsOf(branched({stepId: 'quiz', questionId: 3, from: 2.5}))
    ).toEqual([whole]);
    expect(
      problemsOf(
        withScale({
          measures: {
            skillId: 'css',
            ranges: [{from: 1, to: 2.5, evidenceLevel: 1}],
          },
        })
      )
    ).toEqual([whole]);
  });

  it('rejects an unknown start or numberLabels, and a plan slot', () => {
    expect(problemsOf(withScale({start: 'max'}))).toHaveLength(1);
    expect(problemsOf(withScale({numberLabels: 'some'}))).toHaveLength(1);
    expect(problemsOf(withScale({plan: 'confidence'}))).toHaveLength(1);
  });

  describe('showIf', () => {
    it('accepts a range on an earlier scale question, open at either end', () => {
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 3, from: 4}))
      ).toEqual([]);
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 3, from: 2, to: 3}))
      ).toEqual([]);
    });

    it('rejects a range with neither bound', () => {
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 3}))
      ).toHaveLength(1);
    });

    it('flags a range on a question that is not a scale, and a choice on one that is', () => {
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 1, from: 2}))
      ).toEqual([`${where}.branch.showIf: 'quiz' has no scale question 1`]);
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 3, choiceId: 'a'}))
      ).toEqual([
        `${where}.branch.showIf: 'quiz' has no multiple choice question 3`,
      ]);
    });

    it('flags reversed bounds and a range no position of the scale lies in', () => {
      expect(
        problemsOf(branched({stepId: 'quiz', questionId: 3, from: 4, to: 2}))
      ).toEqual([`${where}.branch.showIf: from 4 exceeds to 2`]);
      expect(
        problemsOf(
          branched({stepId: 'quiz', questionId: 3, from: 2, to: 2}, {step: 2})
        )
      ).toEqual([
        `${where}.branch.showIf: no value of question 3's scale lies in it`,
      ]);
    });
  });

  describe('measures', () => {
    const at = `${where}.quiz.questions.1.measures`;

    it('accepts ranges at evidence levels the skill describes, with gaps between', () => {
      expect(
        problemsOf(
          measured([
            {from: 1, to: 2, evidenceLevel: 0},
            {from: 4, to: 5, evidenceLevel: 1},
          ])
        )
      ).toEqual([]);
    });

    it('flags overlapping ranges', () => {
      expect(
        problemsOf(
          measured([
            {from: 3, to: 5, evidenceLevel: 1},
            {from: 1, to: 3, evidenceLevel: 0},
          ])
        )
      ).toEqual([`${at}: ranges 1-3 and 3-5 overlap`]);
    });

    it('flags an undescribed evidence level and a range outside the scale', () => {
      expect(
        problemsOf(measured([{from: 1, to: 5, evidenceLevel: 2}]))
      ).toEqual([`${at}.ranges.0: skill 'css' describes no evidence level 2`]);
      expect(
        problemsOf(measured([{from: 6, to: 9, evidenceLevel: 1}]))
      ).toEqual([`${at}.ranges.0: no value of question 3's scale lies in it`]);
    });

    it('flags an unknown skill', () => {
      expect(
        problemsOf(
          withScale({
            measures: {
              skillId: 'html',
              ranges: [{from: 1, to: 5, evidenceLevel: 1}],
            },
          })
        )
      ).toEqual([`${at}: unknown skill 'html'`]);
    });
  });
});

describe('standards helpers', () => {
  it('referencedSkillIds lists skills once, in progression order rather than file order', () => {
    const raw = served();
    raw.checkpoints[0].skillIds = ['css'];
    raw.checkpoints[2].skillIds = ['css', 'prompting'];
    raw.checkpoints.reverse();
    expect(referencedSkillIds(parsePathway(raw))).toEqual(['css', 'prompting']);
  });

  it('checkpointsInProgressionOrder puts roots first and keeps ties in file order', () => {
    const raw = served();
    raw.checkpoints.reverse();
    expect(
      checkpointsInProgressionOrder(parsePathway(raw)).map(c => c.id)
    ).toEqual(['intro', 'style', 'basics']);
  });

  it("pathwayStandards unions the referenced skills' standards without duplicates", () => {
    const raw = served();
    raw.skills.css.standards = [
      resolvedStandard,
      {...resolvedStandard, shortcode: 'MS-PRO-RD-18'},
    ];
    expect(pathwayStandards(parsePathway(raw)).map(s => s.shortcode)).toEqual([
      'MS-ALG-PS-05',
      'MS-PRO-RD-18',
    ]);
  });
});
