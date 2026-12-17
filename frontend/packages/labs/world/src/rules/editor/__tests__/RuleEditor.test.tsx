// The Rule Editor (specs/RULE_EDITOR_PLAN.md, step 2).

import {fireEvent, render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {WORLD_SCENARIOS} from '../../../fixtures/scenarios';

// The starter's project, whose Gravity is the library's, held by reference.
const SOURCE: MultiFileSource = WORLD_SCENARIOS.simple.source;
const GRAVITY = Object.values(SOURCE.files).find(
  file => file.name === 'gravity.rule',
)!;

const replaceSources = vi.fn();
/** The confirm dialog: answered yes. */
const showDialog = vi.fn(async () => ({type: 'confirm', args: ''}));
vi.mock('@code-dot-org/lab/contexts', () => ({
  useSources: () => ({currentSources: {source: SOURCE}, replaceSources}),
  useDialogControl: () => ({showDialog}),
  useMaybeLevelProperties: () => undefined,
}));
// A member's picture is a Blockly workspace, which jsdom cannot lay out.
vi.mock('../../../actors/editor/MemberPicture', () => ({
  MemberPicture: ({label}: {label: string}) => (
    <span role="img" aria-label={label} />
  ),
}));
// The code is the file editor over the rule's view; what it is handed and
// what it saves are what is asked about here.
const blocks: {
  onChange?: (contents: string) => void;
  contents?: string;
} = {};
vi.mock('../../../blockly/BlocklyFileEditor', () => ({
  BlocklyFileEditor: (props: {
    initialContents: string;
    onChange: (contents: string) => void;
  }) => {
    blocks.onChange = props.onChange;
    blocks.contents = props.initialContents;
    return <div data-testid="blocks" />;
  },
}));

const {RuleFileEditor} = await import('../RuleEditor');

const onChange = vi.fn();

/** A definition's summary in the panel: the rule's own, or a trait's. */
const definition = (name: string): HTMLElement =>
  within(screen.getByRole('region', {name: 'Properties and traits'}))
    .getByText(name, {selector: 'summary *'})
    .closest('summary')!;
beforeEach(() => {
  onChange.mockClear();
  replaceSources.mockClear();
});

const open = (contents = GRAVITY.contents, isReadOnly = false) =>
  render(
    <RuleFileEditor
      fileId={GRAVITY.id}
      initialContents={contents}
      language="rule"
      isReadOnly={isReadOnly}
      onChange={onChange}
    />,
  );

const written = () => JSON.parse(onChange.mock.calls.at(-1)![0] as string);

describe('the Rule Editor', () => {
  it('opens a rule as data, its traits in the panel', () => {
    open();
    expect(screen.getByTestId('rule-editor')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {name: 'Rule: Gravity'}),
    ).toBeInTheDocument();
    const panel = screen.getByRole('region', {name: 'Properties and traits'});
    expect(within(panel).getByText('Affected by Gravity')).toBeInTheDocument();
    expect(within(panel).getByText('Acts as Ground')).toBeInTheDocument();
    expect(screen.queryByTestId('blocks')).toBeNull();
  });

  it('read-only, says its properties and links its traits in place of the panel', () => {
    open(GRAVITY.contents, true);
    expect(
      screen.queryByRole('region', {name: 'Properties and traits'}),
    ).toBeNull();
    const world = screen.getByRole('region', {name: 'Properties of the world'});
    expect(
      within(world).getByText(/^Amount of gravity, a number, starts at/),
    ).toBeInTheDocument();
    const traits = screen.getByRole('region', {name: 'Traits'});
    fireEvent.click(
      within(traits).getByRole('button', {name: 'Affected by Gravity'}),
    );

    expect(
      screen.getByRole('heading', {name: 'Trait: Affected by Gravity'}),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', {name: 'Properties added to the actor'}),
    ).toBeInTheDocument();
    const partOf = screen.getByText(/^Part of the/);
    fireEvent.click(within(partOf).getByRole('button', {name: 'Gravity'}));
    expect(
      screen.getByRole('heading', {name: 'Rule: Gravity'}),
    ).toBeInTheDocument();
  });

  it('writes a default as data, the reference becoming the learner’s', () => {
    open();
    const field = screen.getByRole('spinbutton', {
      name: 'Amount of gravity',
    });
    fireEvent.change(field, {target: {value: '12'}});
    fireEvent.blur(field);

    const data = written();
    expect(data.type).toBe('rule');
    expect(
      data.properties.find(
        (one: {name: string}) => one.name === 'amount of gravity',
      ).value,
    ).toBe('12');
  });

  it('draws what it is for, and edits it as markdown on Edit', () => {
    open();
    const what = screen.getByRole('group', {name: 'What it is for'});
    expect(what.querySelector('strong')).not.toBeNull();
    fireEvent.click(
      within(what).getByRole('button', {name: 'Edit what it is for'}),
    );
    const box = screen.getByRole('textbox', {name: 'What it is for'});
    expect(box).toHaveFocus();
    expect((box as HTMLTextAreaElement).value).toMatch(/\*\*/);
    fireEvent.change(box, {target: {value: 'Pulls *down*.'}});
    expect(written().description).toBe('Pulls *down*.');
    fireEvent.keyDown(box, {key: 'Escape'});
    expect(
      screen.getByRole('button', {name: 'Edit what it is for'}),
    ).toHaveFocus();
    expect(
      screen.getByRole('group', {name: 'What it is for'}).querySelector('em'),
    ).not.toBeNull();
  });

  it('says a property is the rule’s alone to set, in its edit', () => {
    open();
    const said = () =>
      screen.queryAllByRole('img', {name: 'Only this rule sets it'}).length;
    const before = said();
    fireEvent.click(
      screen.getByRole('button', {name: 'Edit direction of gravity'}),
    );
    const form = screen.getByRole('group', {
      name: 'Edit direction of gravity',
    });
    fireEvent.click(
      within(form).getByRole('checkbox', {name: 'Only this rule sets it'}),
    );
    fireEvent.click(within(form).getByRole('button', {name: 'Update'}));
    expect(written().properties[0].access).toBe('readonly');
    expect(said()).toBe(before + 1);
  });

  it('adds a property to a trait', () => {
    open();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Add a property to Affected by Gravity',
      }),
    );
    const form = screen.getByRole('group', {
      name: 'New property for Affected by Gravity',
    });
    fireEvent.change(within(form).getByLabelText('Name'), {
      target: {value: 'bounce'},
    });
    fireEvent.click(within(form).getByRole('button', {name: 'Add'}));

    const trait = written().traits.find(
      (one: {name: string}) => one.name === 'Affected by Gravity',
    );
    expect(trait.properties.at(-1)).toEqual({
      name: 'bounce',
      type: 'number',
      access: 'writable',
      value: '0',
    });
  });

  it('opens a trait with focus on it, and goes back to its name', () => {
    open();
    const name = definition('Affected by Gravity');
    fireEvent.click(name);

    const heading = screen.getByRole('heading', {
      name: 'Trait: Affected by Gravity',
    });
    expect(document.activeElement).toBe(heading);
    expect(name.querySelector('[aria-current="true"]')).not.toBeNull();
    const needs = screen.getByRole('region', {name: 'Traits it needs'});
    expect(within(needs).getByText('Can Move')).toBeInTheDocument();
    const steps = screen.getByRole('region', {name: 'Every frame'});
    expect(
      within(steps).getByText('each frame, during push'),
    ).toBeInTheDocument();

    fireEvent.click(definition('Gravity'));
    expect(document.activeElement).toBe(name);
  });

  it('adds a rule it uses, and takes one away', () => {
    open();
    const uses = screen.getByRole('region', {name: 'Rules it uses'});
    fireEvent.click(
      within(uses).getByRole('button', {name: 'Stop using Solid Bodies'}),
    );
    expect(written().uses).not.toContain('Solid Bodies');
  });

  it('says so of a rule in define rule rows, and never opens it in blocks', () => {
    open(
      JSON.stringify({
        blocks: {blocks: [{type: 'world_rule', fields: {NAME: 'Gravity'}}]},
      }),
    );
    expect(screen.getByText(/cannot be read/)).toBeInTheDocument();
    expect(screen.queryByTestId('blocks')).toBeNull();
    expect(screen.queryByRole('button', {name: 'Code'})).toBeNull();
  });
});

const traitOf = (data: {
  traits: Array<{
    name: string;
    members?: unknown[];
    steps: Array<{name: string; phase?: string}>;
  }>;
}) => data.traits.find(one => one.name === 'Affected by Gravity')!;

describe('a rule’s member', () => {
  it('opens on its page from its trait, and says what it reports', () => {
    open();
    fireEvent.click(definition('Affected by Gravity'));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Edit is on the ground?',
      }),
    );

    expect(
      screen.getByRole('heading', {name: 'Block: is on the ground?'}),
    ).toBeInTheDocument();
    const reports = screen.getByLabelText('Reports') as HTMLSelectElement;
    expect(reports.value).toBe('boolean');
    fireEvent.change(reports, {target: {value: 'number'}});

    const block = (
      traitOf(written()).members as Array<{
        kind: string;
        returns?: string;
        parts: Array<{text?: string}>;
      }>
    ).find(
      one =>
        one.kind === 'block' &&
        one.parts.some(part => part.text === 'is on the ground?'),
    )!;
    expect(block.returns).toBe('number');
  });

  it('is made in the definition it is made from', () => {
    open();
    fireEvent.click(definition('Affected by Gravity'));
    const events = screen.getByRole('region', {name: 'Events'});
    fireEvent.click(within(events).getByRole('button', {name: 'New event'}));

    const members = traitOf(written()).members as Array<{
      kind: string;
      parts: Array<{text?: string}>;
    }>;
    expect(members.at(-1)).toMatchObject({
      kind: 'event',
      parts: [{text: 'happens'}],
    });
    expect(written().members).toHaveLength(4);
    expect(
      screen.getByRole('heading', {name: 'Event: happens'}),
    ).toBeInTheDocument();
  });

  it('names what its handler calls the actor, for a trait’s event', () => {
    open();
    fireEvent.click(definition('Affected by Gravity'));
    const events = screen.getByRole('region', {name: 'Events'});
    fireEvent.click(within(events).getByRole('button', {name: 'New event'}));
    fireEvent.change(
      screen.getByRole('textbox', {
        name: 'What a handler calls the actor it happens to',
      }),
      {target: {value: 'faller'}},
    );
    const members = traitOf(written()).members as Array<{subject?: string}>;
    expect(members.at(-1)?.subject).toBe('faller');
  });

  it('names nothing for the world’s event', () => {
    open();
    const events = screen.getAllByRole('region', {name: 'Events'})[0];
    fireEvent.click(within(events).getByRole('button', {name: 'New event'}));
    expect(
      screen.getByRole('heading', {name: 'Event: happens'}),
    ).toBeInTheDocument();
    expect(written().members.at(-1)).toMatchObject({kind: 'event'});
    expect(
      screen.queryByRole('textbox', {
        name: 'What a handler calls the actor it happens to',
      }),
    ).toBeNull();
  });

  it('is deleted once the question is answered', async () => {
    open();
    fireEvent.click(
      screen.getByRole('button', {name: 'Delete invert gravity'}),
    );
    await vi.waitFor(() =>
      expect(
        written().members.map((one: {parts: Array<{text?: string}>}) =>
          one.parts.map(part => part.text).join(' '),
        ),
      ).not.toContain('invert gravity'),
    );
  });
});

describe('a rule’s step', () => {
  const openTrait = () => fireEvent.click(definition('Affected by Gravity'));

  it('opens on its page, its head saying when it runs', () => {
    open();
    openTrait();
    fireEvent.click(screen.getByRole('button', {name: 'Edit applyVelocity'}));

    const heading = screen.getByRole('heading', {name: 'Step: applyVelocity'});
    expect(document.activeElement).toBe(heading);
    const head = JSON.parse(blocks.contents!).blocks.blocks[0];
    expect(head).toMatchObject({
      type: 'world_step_head',
      fields: {
        MOMENT:
          'each frame, during push, for each actor with Affected by Gravity',
      },
    });
    expect(head.next.block).toBeDefined();
  });

  it('is renamed and given another moment', () => {
    open();
    openTrait();
    fireEvent.click(screen.getByRole('button', {name: 'Edit applyVelocity'}));
    const name = screen.getByLabelText('Name');
    fireEvent.change(name, {target: {value: 'fall'}});
    fireEvent.blur(name);
    expect(traitOf(written()).steps[0].name).toBe('fall');

    fireEvent.change(screen.getByLabelText('Runs'), {
      target: {value: 'move'},
    });
    expect(traitOf(written()).steps[0].phase).toBe('move');
  });

  it('is made under its trait', () => {
    open();
    openTrait();
    const steps = screen.getByRole('region', {name: 'Every frame'});
    fireEvent.click(within(steps).getByRole('button', {name: 'New step'}));
    expect(traitOf(written()).steps.at(-1)).toEqual({
      name: 'do something',
      phase: 'decide',
    });
    expect(
      screen.getByRole('heading', {name: 'Step: do something'}),
    ).toBeInTheDocument();
  });

  it('is deleted, what it does with it', async () => {
    open();
    openTrait();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Delete handleCollisions',
      }),
    );
    await vi.waitFor(() =>
      expect(
        traitOf(written()).steps.map((one: {name: string}) => one.name),
      ).toEqual(['applyVelocity']),
    );
  });

  it('is deleted from its own page, back on its trait', async () => {
    open();
    openTrait();
    fireEvent.click(screen.getByRole('button', {name: 'Edit applyVelocity'}));

    fireEvent.click(screen.getByRole('button', {name: 'Delete step'}));

    await vi.waitFor(() =>
      expect(
        traitOf(written()).steps.map((one: {name: string}) => one.name),
      ).toEqual(['handleCollisions']),
    );
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', {
          name: 'Edit handleCollisions',
        }),
      ),
    );
  });
});

describe('a rule’s trait', () => {
  const openTrait = () => fireEvent.click(definition('Acts as Ground'));

  it('is renamed across the project, and stays open under its new name', () => {
    open();
    openTrait();
    fireEvent.click(
      screen.getByRole('button', {name: 'Rename Acts as Ground'}),
    );
    const form = screen.getByRole('group', {name: 'Rename Acts as Ground'});
    fireEvent.change(within(form).getByLabelText('Name'), {
      target: {value: 'Holds Things Up'},
    });
    fireEvent.click(within(form).getByRole('button', {name: 'Save name'}));

    const source = replaceSources.mock.calls.at(-1)![0]
      .source as MultiFileSource;
    expect(source.files[GRAVITY.id].contents).toContain('Holds Things Up');
  });

  it('is deleted once asked, focus going back to the rule', async () => {
    open();
    openTrait();
    fireEvent.click(
      screen.getByRole('button', {name: 'Delete Acts as Ground'}),
    );
    await vi.waitFor(() =>
      expect(written().traits.map((one: {name: string}) => one.name)).toEqual([
        'Affected by Gravity',
        'Stacks',
      ]),
    );
    expect(document.activeElement).toBe(definition('Gravity'));
  });
});
