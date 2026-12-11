// Which kind `this actor` and `object actor` are about (blockly/actorAbout).
//
// The picture is the point, and the resolver is what decides whether there is
// one: a block that shows a picture SOMETIMES is only worth having if the rule
// for when is legible. So this pins the rule rather than the drawing — the four
// places an answer comes from, and the three where the honest answer is that
// nobody knows.

import {describe, expect, it} from 'vitest';

import {Blockly} from '@code-dot-org/blockly';

import {collisionsRule} from '../../rules/stock/collisions';
import {inputRule} from '../../rules/stock/input';
import {
  actorAbout,
  kindFilterField,
  objectNameOf,
  registerKindFilter,
  registerObjectName,
  subjectNameOf,
} from '../actorAbout';
import {buildDomainPalette} from '../domainBlocks';
import {setEditingActor} from '../editingRule';
import {parseRuleMeta} from '../ruleMeta';
import {registerProjectRules} from '../ruleRegistry';

// Built for its side effects, once: defining a hat is what registers where its
// kind filter lives, and the two rules here are the two shapes — Collisions
// carries an actor, Input carries a key.
const RULES = [
  parseRuleMeta('rules/collisions', collisionsRule)!,
  parseRuleMeta('rules/input', inputRule)!,
];
registerProjectRules(RULES);
buildDomainPalette(RULES);

/** A stand-in block, with only what the walk reads. */
interface Stub {
  type?: string;
  id?: string;
  fields?: Record<string, string>;
  inputs?: Record<string, Stub>;
  parent?: Stub;
  workspace?: unknown;
  miniToolboxSourceId_?: string;
}

/** Give a chain of stand-ins the shape the resolver walks. */
const asBlock = (stub: Stub): never =>
  ({
    ...stub,
    getParent: () => (stub.parent ? asBlock(stub.parent) : null),
    getFieldValue: (name: string) => stub.fields?.[name] ?? null,
    getInputTargetBlock: (name: string) =>
      stub.inputs?.[name] ? asBlock(stub.inputs[name]) : null,
    workspace: stub.workspace,
  }) as never;

/**
 * A workspace editing the actor file `module`, whose one root is named `name`.
 *
 * What `this actor` beside or under that root is about: the file, which the
 * workspace was told about when it opened, and the name on the definition.
 */
const actorFileWith = (module: string, name: string) => {
  const workspace = new Blockly.Workspace();
  setEditingActor(workspace, module);
  const definition = {
    type: 'world_actor',
    id: 'def1',
    getFieldValue: (field: string) => (field === 'NAME' ? name : undefined),
  };
  (workspace as unknown as {getTopBlocks: () => unknown[]}).getTopBlocks =
    () => [definition];
  return {workspace, definition: {...definition, workspace} as Stub};
};

/** A screen's workspace, which is what makes a hat's subject a kind. */
const aScreen = () => {
  const blocks = [{id: 's1', type: 'world_on_screen_loads'}];
  return {
    // The game's own code (`markCode`), where a kind's hat binds `this actor`.
    holdsCodeOf: 'game',
    getTopBlocks: () => blocks,
    getBlockById: (wanted: string) =>
      blocks.find(block => block.id === wanted) ?? null,
  };
};

describe('what `this actor` is about', () => {
  it('is the kind a hat names as its subject', () => {
    const workspace = aScreen();
    const hat = {
      type: 'world_on_Collisions_StartsTouchingEvent',
      workspace,
      fields: {SUBJECT: 'actors/crate'},
    };

    expect(actorAbout(asBlock({parent: hat, workspace}), 'this')).toEqual({
      type: 'actors/crate',
      name: 'crate',
    });
  });

  it('is the actor whose definition it sits in', () => {
    const {workspace, definition} = actorFileWith('actors/crate', 'Crate');

    expect(
      actorAbout(asBlock({parent: definition, workspace}), 'this'),
    ).toEqual({type: 'actors/crate', name: 'Crate'});
  });

  it('is the kind an `add actor` body places', () => {
    // The most common `this actor` in the whole progression: a world's opening
    // lines are `add actor ⟨Coin⟩ do: set position of ⟨this actor⟩ …`, and
    // that block was showing the bare word while the identical one under
    // `define actor` showed a picture.
    const workspace = aScreen();
    const body: Stub = {type: 'world_set_position', id: 'body1', workspace};
    const add = {
      type: 'world_add_actor',
      id: 'add1',
      fields: {ACTOR: 'actors/coin'},
      inputs: {DO: body},
      workspace,
    };
    body.parent = add;

    expect(actorAbout(asBlock(body), 'this')).toEqual({
      type: 'actors/coin',
      name: 'coin',
    });
  });

  it('is not the placed kind for a block merely chained after the `add`', () => {
    // Two `add actor`s in a row: the second is a `getParent` child of the
    // first and is in nobody's scope. Its own body is its own kind, which is
    // the case above; what it is not is a Coin.
    const workspace = aScreen();
    const first = {
      type: 'world_add_actor',
      id: 'add1',
      fields: {ACTOR: 'actors/coin'},
      inputs: {DO: {type: 'world_set_position', id: 'body1', workspace}},
      workspace,
    };
    const after = {type: 'world_print', id: 'after1', parent: first, workspace};

    expect(actorAbout(asBlock(after), 'this')).toBeUndefined();
  });

  it('is nobody in the body of an `add actor` that took a name', () => {
    // `as ⟨placed⟩` exists so a body can still say `this actor` and mean the
    // actor whose file it is — a picture of the Bullet there would be a lie.
    const workspace = aScreen();
    const body: Stub = {type: 'world_set_position', id: 'body1', workspace};
    const add = {
      type: 'world_add_actor',
      id: 'add1',
      fields: {ACTOR: 'actors/bullet', NAMED: 'named'},
      inputs: {DO: body},
      workspace,
    };
    body.parent = add;

    expect(actorAbout(asBlock(body), 'this')).toBeUndefined();
  });

  it('is nobody in a rule, because a trait says nothing about who elects it', () => {
    // The row that keeps the feature honest: `this actor` in a trait step is a
    // different kind per project, and a picture there would be a guess.
    const step = {type: 'world_step_head'};

    expect(actorAbout(asBlock({parent: step}), 'this')).toBeUndefined();
  });

  it('is nobody inside a tween, whose actor is whoever it is played on', () => {
    // The Pad fades whatever steps on it, so `this actor` in the mouth is
    // not the Pad. The control is the same block outside one.
    const {workspace} = actorFileWith('actors/pad', 'Pad');
    const here = {type: 'world_play_tween_here', workspace};

    expect(actorAbout(asBlock({workspace}), 'this')).toEqual({
      type: 'actors/pad',
      name: 'Pad',
    });
    expect(
      actorAbout(asBlock({parent: here, workspace}), 'this'),
    ).toBeUndefined();
  });

  it('is nobody inside one on a screen either', () => {
    const workspace = aScreen();
    const definition = {type: 'world_actor', id: 'pad1', workspace};
    const here = {
      type: 'world_play_tween_here',
      parent: definition,
      workspace,
    };

    expect(
      actorAbout(asBlock({parent: here, workspace}), 'this'),
    ).toBeUndefined();
  });

  it('is nobody with nothing above it, which is the toolbox', () => {
    expect(actorAbout(asBlock({}), 'this')).toBeUndefined();
  });
});

describe('what `object actor` is about', () => {
  it('is the kind the hat is filtered to', () => {
    const workspace = aScreen();
    const hat = {
      type: 'world_on_Collisions_StartsTouchingEvent',
      workspace,
      fields: {FILTER0: 'actors/mark'},
    };

    expect(actorAbout(asBlock({parent: hat, workspace}), 'object')).toEqual({
      type: 'actors/mark',
      name: 'mark',
    });
  });

  it('is nobody when the hat is left on `(any)`', () => {
    // Which is the second reason to pick a kind on the hat: the block below it
    // starts saying what it is.
    const hat = {
      type: 'world_on_Collisions_StartsTouchingEvent',
      fields: {FILTER0: ''},
    };

    expect(actorAbout(asBlock({parent: hat}), 'object')).toBeUndefined();
  });

  it("is still the hat's, inside an `add actor` body under it", () => {
    // `add actor` binds a subject, not an event: what the hat heard is the
    // same block-for-block wherever in the handler you stand.
    const workspace = aScreen();
    const hat = {
      type: 'world_on_Collisions_StartsTouchingEvent',
      id: 'hat1',
      workspace,
      fields: {FILTER0: 'actors/mark'},
    };
    const body: Stub = {type: 'world_print', id: 'body1', workspace};
    const add = {
      type: 'world_add_actor',
      id: 'add1',
      fields: {ACTOR: ''},
      inputs: {DO: body},
      parent: hat,
      workspace,
    };
    body.parent = add;

    expect(actorAbout(asBlock(body), 'object')).toEqual({
      type: 'actors/mark',
      name: 'mark',
    });
  });

  it("is the hat's, in the hat's own `+`", () => {
    // A flyout block has no parent; the mini toolbox names the hat it opened
    // from, in the workspace the flyout drops blocks into.
    const workspace = aScreen();
    const hat = asBlock({
      type: 'world_on_Collisions_StartsTouchingEvent',
      id: 'hat1',
      workspace,
      fields: {FILTER0: 'actors/mark'},
    });
    const flyout = {targetWorkspace: {getBlockById: () => hat}};

    expect(
      actorAbout(
        asBlock({
          type: 'world_object_actor',
          workspace: flyout,
          miniToolboxSourceId_: 'hat1',
        }),
        'object',
      ),
    ).toEqual({type: 'actors/mark', name: 'mark'});
  });

  it('is nobody under a hat whose filter is a KEY, not a kind', () => {
    // `FILTER0` is a key on `when ⟨space⟩ is pressed` and a kind on `when ⟨any
    // Crate⟩ starts touching ⟨Mark⟩`. Reading the value and guessing would be
    // right until somebody named an actor "space".
    const hat = {
      type: 'world_on_Input_PressesEvent',
      fields: {FILTER0: 'space'},
    };

    expect(actorAbout(asBlock({parent: hat}), 'object')).toBeUndefined();
  });
});

describe('what `object actor` is called', () => {
  const COLLECTS = 'world_on_test_CollectsEvent';
  registerObjectName(COLLECTS, 'item');

  it("is the name the hat's event gives the actor it carries", () => {
    const hat = {type: COLLECTS, fields: {FILTER0: ''}};
    const print: Stub = {type: 'world_print', parent: hat};

    expect(objectNameOf(asBlock({parent: print}))).toBe('item');
  });

  it("is the hat's while taken out of its chip and not yet put down", () => {
    // No parent, and no flyout between it and the hat: the workspace it is
    // on holds the hat itself.
    const hat = asBlock({type: COLLECTS, id: 'hat1'});
    const workspace = {
      getBlockById: (id: string) => (id === 'hat1' ? hat : null),
    };

    expect(
      objectNameOf(
        asBlock({
          type: 'world_object_actor',
          workspace,
          miniToolboxSourceId_: 'hat1',
        }),
      ),
    ).toBe('item');
  });

  it('is nothing under a hat whose event did not name one', () => {
    const hat = {type: 'world_on_test_PressedEvent'};

    expect(objectNameOf(asBlock({parent: hat}))).toBeUndefined();
  });
});

describe('which field a hat keeps its kind filter in', () => {
  it('is registered by the hat that has one, and by nobody else', () => {
    expect(kindFilterField('world_on_Collisions_StartsTouchingEvent')).toBe(
      'FILTER0',
    );
    expect(kindFilterField('world_on_Input_PressesEvent')).toBeUndefined();
  });

  it('takes a registration for a hat nothing has built yet', () => {
    registerKindFilter('world_on_Test_ThingEvent', 'FILTER1');
    expect(kindFilterField('world_on_Test_ThingEvent')).toBe('FILTER1');
  });
});

describe('what `subject actor` is called', () => {
  it('is `created` under `is created`, as its event says', () => {
    // The palette registers it from the engine's event (`GameEvent.subjectName`).
    buildDomainPalette([]);
    const hat = {type: 'world_on_Space_CreatedEvent'};
    const turn: Stub = {type: 'world_turn', parent: hat};

    expect(subjectNameOf(asBlock({parent: turn}))).toBe('created');
  });

  it('is nothing under a hat whose event names no subject', () => {
    const hat = {type: 'world_on_test_PressedEvent'};

    expect(subjectNameOf(asBlock({parent: hat}))).toBeUndefined();
  });
});
