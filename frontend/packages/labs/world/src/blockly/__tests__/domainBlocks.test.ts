import {installAllBlocks} from '@blockly/field-colour';
import {describe, expect, it} from 'vitest';

import {Blockly} from '@code-dot-org/blockly';

import {mouseRule} from '../../rules/stock/all';
import {ACTOR_INPUT_EXTENSION} from '../actorInput';
import {COLOUR_CHECK} from '../colorCheck';
import {installColorMessages} from '../colorMessages';
import {
  animationsCode,
  buildDomainPalette,
  DOMAIN_BLOCKS,
  effectPlaceOptions,
  DOMAIN_TOOLBOX,
  ROOT_BLOCK_TYPES,
  worldModulePrologue,
} from '../domainBlocks';
import {RUNTIME_ACTOR_EXTENSION} from '../extensions/actorContext';
import {paramSockets} from '../extensions/effectParamsMutator';
import {RGBA_PREVIEW_EXTENSION} from '../extensions/rgbaPreview';
import {WORLD_CONTEXT_EXTENSION} from '../extensions/worldContext';
import {
  NONE_VALUE,
  setProjectRuleModules,
  setWorldLayers,
} from '../moduleOptions';
import {parseRuleMeta} from '../ruleMeta';
import {registerProjectRules} from '../ruleRegistry';
import {forgetImageSizes, setProjectGrids} from '../spriteCells';
import {shadowFor, shadowsFor, VALUE_SHADOW_EXTENSION} from '../valueShadow';
import {markCode} from '../workspaceRoots';

// The domain blocks each carry a `world-lab` JavaScript generator. These test
// them in isolation with fake `block`/`generator` objects — no rendered Blockly
// workspace — locking the exact code each block emits. The assembly that orders
// them into a module is covered by assembleActorModule.test.ts.

/**
 * A project rule with the members no BUILT-IN rule has any more.
 *
 * Gravity used to be the worked example for world-scoped properties, a world
 * action and an actor query; it is a stock `.rule` now (`src/rules/stock`), and
 * no engine rule declares a world property or action. So the generators for
 * those are exercised against a project rule — which is the only kind that has
 * them, and therefore the honest subject.
 */
const PROJECT_RULE = parseRuleMeta(
  'rules/wind',
  JSON.stringify({
    type: 'rule',
    name: 'Has Wind',
    ability: 'Has Wind',
    properties: [
      {name: 'strength', type: 'number', access: 'writable', value: '900'},
      {
        name: 'direction',
        type: 'vector',
        access: 'writable',
        value: {x: 0, y: 1},
      },
    ],
    members: [
      {id: 'block-0', kind: 'block', parts: [{kind: 'label', text: 'Invert'}]},
    ],
    traits: [
      {
        name: 'Windblown',
        members: [
          {
            id: 'block-1',
            kind: 'block',
            parts: [{kind: 'label', text: 'is gusting'}],
            returns: 'boolean',
          },
          {
            id: 'event-2',
            kind: 'event',
            parts: [{kind: 'label', text: 'gusted'}],
          },
        ],
      },
    ],
  }),
)!;

// A stored reference names "Has Wind", so this is the project that has one:
// registered as the editor registers a project's parsed `.rule` files, and the
// only thing that can say which module the name means.
registerProjectRules([PROJECT_RULE]);

/** The palette that project rule contributes, built once. */
const PROJECT_BLOCKS = buildDomainPalette([PROJECT_RULE]);

/** A toolbox category from the project palette. */
const projectCategory = (name: string): string[] =>
  (PROJECT_BLOCKS.toolbox as Array<{name: string; blocks: string[]}>).find(
    c => c.name === name,
  )?.blocks ?? [];

/** `generatorFor`, over the project palette rather than the built-in one. */
const projectGeneratorFor = (type: string) => {
  const block = PROJECT_BLOCKS.blocks.find(b => b.type === type);
  if (!block) {
    throw new Error(`no project block '${type}'`);
  }
  return block.generator.javascript;
};

const emitProject = (
  type: string,
  fields: Record<string, unknown> = {},
  values: Record<string, string> = {},
): string =>
  projectGeneratorFor(type)(
    {getFieldValue: (name: string) => fields[name]} as never,
    {
      valueToCode: (_b: unknown, name: string) => values[name] ?? '',
      definitions_: {} as Record<string, string>,
    } as never,
    {} as never,
  ) as string;

const emitProjectValue = (
  type: string,
  fields: Record<string, unknown> = {},
  values: Record<string, string> = {},
): [string, number] =>
  projectGeneratorFor(type)(
    {getFieldValue: (name: string) => fields[name]} as never,
    {
      valueToCode: (_b: unknown, name: string) => values[name] ?? '',
      definitions_: {} as Record<string, string>,
    } as never,
    {} as never,
  ) as [string, number];

const generatorFor = (type: string) => {
  const block = DOMAIN_BLOCKS.find(b => b.type === type);
  if (!block) {
    throw new Error(`no domain block '${type}'`);
  }
  return block.generator.javascript;
};

/**
 * Run a block's generator with fake field values and statement bodies. The real
 * `block`/`generator`/`environment` are a rendered Blockly workspace's; these
 * blocks only read fields and `statementToCode`, so canned stand-ins suffice.
 */
const emit = (
  type: string,
  fields: Record<string, string | number>,
  statements: Record<string, string> = {},
  values: Record<string, string> = {},
  next = '',
): string => {
  // Cap-hat blocks (events) read their body from the next-connected chain via
  // `blockToCode(getNextBlock())`; stand that in with a sentinel + `next` string.
  const nextBlock = next ? {} : null;
  const block = {
    getFieldValue: (name: string) => fields[name],
    getNextBlock: () => nextBlock,
  };
  const generator = {
    // Imports are registered here and hoisted by Blockly's `finish()`, so a
    // block that needs one does not emit it inline (see `world_actor`).
    definitions_: {} as Record<string, string>,
    statementToCode: (_block: unknown, name: string) => statements[name] ?? '',
    valueToCode: (_block: unknown, name: string) => values[name] ?? '',
    blockToCode: (b: unknown) => (b === nextBlock && next ? next : ''),
  };
  return generatorFor(type)(
    block as never,
    generator as never,
    {} as never,
  ) as string;
};

/** The game's module up to its rows, for a game called `name`. */
const prologueOf = (
  name: string,
  definitions: Record<string, string> = {},
): string =>
  worldModulePrologue(
    {definitions_: definitions},
    {
      name,
      hoisted: [],
      own: '',
      mainScene: '',
    },
  );

/** Run a value (reporter) block's generator; returns its `[code, order]` tuple. */
const emitValue = (
  type: string,
  // A field value is usually a scalar, but a custom field (the vector field)
  // holds a structured `{x, y}`.
  fields: Record<string, unknown> = {},
  values: Record<string, string> = {},
): [string, number] => {
  const block = {getFieldValue: (name: string) => fields[name]};
  const generator = {
    valueToCode: (_block: unknown, name: string) => values[name] ?? '',
  };
  return generatorFor(type)(
    block as never,
    generator as never,
    {} as never,
  ) as [string, number];
};

describe('domain block generators', () => {
  it('world_actor builds the actor and its body, without the export', () => {
    // The body (traits/behaviors) chains below the actor root, not in a `do`
    // input — so it is fed via `next`.
    const code = emit(
      'world_actor',
      {NAME: 'Player'},
      {},
      {},
      'actor.useTraits([X]);\n',
    );
    // Registered for hoisting, not emitted inline: an effect's color
    // parameter registers the same import, and two inline copies is a
    // duplicate declaration at compile.
    expect(code).not.toContain('import ');
    // The id is derived from the name (spaces → underscores).
    expect(code).toContain(
      `const actor = new WorldLab.ActorBuilder({id: "Player", name: "Player"});`,
    );
    expect(code).toContain('actor.useTraits([X]);');
    // The export is the assembly's job, not this block's.
    expect(code).not.toContain('export default');
  });

  it('world_set_position reads a Vector from the x/y value sockets', () => {
    // X/Y are value sockets: their code comes from `valueToCode` (a shadow
    // math_number, or a plugged getter/math block). No ACTOR value → `actor`.
    expect(emit('world_set_position', {}, {}, {X: '200', Y: '20'})).toBe(
      'actor.set(WorldLab.PositionProperty, new WorldLab.Vector(200, 20));\n',
    );
    // A getter slotted into X composes into the Vector.
    expect(
      emit(
        'world_set_position',
        {},
        {},
        {X: 'actor.get(WorldLab.PositionProperty).x', Y: '20'},
      ),
    ).toBe(
      'actor.set(WorldLab.PositionProperty, ' +
        'new WorldLab.Vector(actor.get(WorldLab.PositionProperty).x, 20));\n',
    );
    // Empty sockets fall back to the block's defaults (0, 0).
    expect(emit('world_set_position', {}, {}, {})).toBe(
      'actor.set(WorldLab.PositionProperty, new WorldLab.Vector(0, 0));\n',
    );
  });

  it('world_set_position targets the ACTOR value when one is plugged in', () => {
    expect(
      emit('world_set_position', {}, {}, {ACTOR: 'touched', X: '0', Y: '0'}),
    ).toBe(
      'touched.set(WorldLab.PositionProperty, new WorldLab.Vector(0, 0));\n',
    );
  });

  it('world_this_actor yields the principal actor expression', () => {
    const thisActor = generatorFor('world_this_actor')(
      {} as never,
      {} as never,
      {} as never,
    );
    expect(Array.isArray(thisActor) && thisActor[0]).toBe('actor');
  });

  it('variables_get_Actor reads its bound variable name', () => {
    const block = {
      getFieldValue: (name: string) => (name === 'VAR' ? 'id7' : ''),
    };
    const generator = {getVariableName: (id: string) => `v_${id}`};
    const code = generatorFor('variables_get_Actor')(
      block as never,
      generator as never,
      {} as never,
    );
    expect(Array.isArray(code) && code[0]).toBe('v_id7');
  });

  it('world_is_a tests an actor value against a module path', () => {
    // Default (empty ACTOR socket → `this actor`).
    expect(emitValue('world_is_a', {TYPE: 'actors/coin'})[0]).toBe(
      'actor?.type === "actors/coin"',
    );
    // A plugged-in actor (e.g. a loop variable) is tested instead.
    expect(
      emitValue('world_is_a', {TYPE: 'actors/coin'}, {ACTOR: 'each'})[0],
    ).toBe('each?.type === "actors/coin"');
  });

  it('world_is_a answers false for a value holding no actors', () => {
    // EVERY OTHER VALUE SOCKET tolerates an empty actor value — `first actor
    // in ⟨an empty list⟩` is the ordinary "no actors" outcome and not a
    // failure — and this block alone read a field off it and threw. That made
    // "is the thing in this hole a Pilot" a question nobody could ask of an
    // empty hole, and the level that wanted to ask it had to count instead.
    //
    // The reading is not a compromise: no actor is not a Coin.
    const [code] = emitValue(
      'world_is_a',
      {TYPE: 'actors/coin'},
      {
        ACTOR: 'nobody',
      },
    );

    expect(code).toContain('?.');

    expect(new Function('nobody', `return ${code};`)(undefined)).toBe(false);
  });

  it('world_for_each iterates its source and nothing else', () => {
    // The `where` is gone: a loop that wants only some of a list walks a list
    // that is only some of it (specs/ACTOR_LISTS.md).
    const block = {
      getFieldValue: (name: string) => (name === 'VAR' ? 'vid' : ''),
    };
    const generator = {
      getVariableName: (id: string) => (id === 'vid' ? 'each' : id),
      valueToCode: () => '',
      statementToCode: (_b: unknown, name: string) =>
        name === 'DO' ? 'each.set(X, Y);\n' : '',
    };
    const code = generatorFor('world_for_each')(
      block as never,
      generator as never,
      {} as never,
    );
    // …with the loop's actor in hand around the body (specs/VIEWPORT_PLAN.md).
    expect(code).toBe(
      'for (const each of world.actors) {\n' +
        'world.enter(each);\ntry {\neach.set(X, Y);\n} finally {\nworld.leave();\n}\n}\n',
    );
  });

  it('world_any_actors asks whether a value holds any actor at all', () => {
    const [code] = generatorFor('world_any_actors')(
      {getFieldValue: () => ''} as never,
      {
        valueToCode: (_b: unknown, name: string) =>
          name === 'LIST' ? 'coins' : '',
      } as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe('WorldLab.all(coins).length > 0');
  });

  it('world_any_actors seeds `all actors`, not `this actor`', () => {
    // Its socket is a LIST. Seeded with `this actor` it would read "any actors
    // in ⟨this actor⟩" and answer true forever, which is a block that teaches
    // nothing and hides the question it exists to ask.
    expect(shadowsFor('world_any_actors')).toEqual([
      {name: 'LIST', shadow: {type: 'world_all_actors'}},
    ]);
  });

  it('world_layer_depth sets the depth of the layer it runs in', () => {
    // A layer's starting depth is the scene's; naming none, this changes the
    // one the code runs in (`World.layerHere`).
    const run = (code: string) =>
      generatorFor('world_layer_depth')(
        {} as never,
        {valueToCode: () => code} as never,
        {} as never,
      ) as string;

    expect(run('2')).toBe('world.setLayerDepth(2);\n');
    expect(run('')).toBe('world.setLayerDepth(1);\n');
  });

  it('world_move_to_layer moves each actor to the layer its words name', () => {
    const code = emit(
      'world_move_to_layer',
      {},
      {},
      {ACTOR: 'player', LAYER: 'world.layerOf(pad)'},
    );
    expect(code).toBe('world.moveToLayer(player, world.layerOf(pad));\n');
    // An empty socket is the default layer, by its id.
    expect(emit('world_move_to_layer', {}, {}, {ACTOR: 'player'})).toBe(
      'world.moveToLayer(player, "main");\n',
    );
  });

  it('world_move_to moves each actor to another, and only there in a tween', () => {
    expect(
      emit('world_move_to', {}, {}, {ACTOR: 'player', TARGET: 'pad'}),
    ).toBe('world.moveTo(player, WorldLab.one(pad));\n');
    expect(emit('world_move_to', {}, {}, {ACTOR: 'player'})).toBe('');
  });

  it('world_layer_of says the name of an actor’s layer', () => {
    expect(emitValue('world_layer_of', {}, {ACTOR: 'player'})[0]).toBe(
      'world.layerOf(player)',
    );
  });

  it('world_layer says the name of the layer its dropdown holds', () => {
    setWorldLayers([
      ['Back', 'layer1'],
      ['Main', 'main'],
    ]);
    try {
      expect(emitValue('world_layer', {LAYER: 'layer1'})[0]).toBe('"Back"');
      expect(emitValue('world_layer', {LAYER: 'main'})[0]).toBe('"Main"');
      // A layer since deleted is said by its id, which the World refuses.
      expect(emitValue('world_layer', {LAYER: 'gone'})[0]).toBe('"gone"');
    } finally {
      setWorldLayers([]);
    }
  });

  it('world_in_this_space narrows a source to the space in hand', () => {
    // `any ⟨Pilot⟩` is every Pilot in every space; this is the ones where the
    // thing in hand is (specs/SPACE_CAMERAS_PLAN.md). The world's own actors
    // when nothing is plugged in, as `first actor in` reads its source.
    const code = generatorFor('world_in_this_space')(
      {getInputTargetBlock: () => null} as never,
      {valueToCode: () => ''} as never,
      {} as never,
    ) as [string, number];
    expect(code[0]).toBe('WorldLab.inThisSpace(world, world.actors)');
  });

  it('gives a camera trait’s property a socket, not the world', () => {
    // The bug a hand-authored camera-follow rule hit. A camera-scoped property
    // is a SUBJECT property like an actor's — it belongs to whatever elected
    // the trait — so its blocks take a socket saying which. Testing for
    // `scope === 'actor'` sent it down the world-scoped path, and the game
    // died looking for a slot the world never had.
    const followRule = parseRuleMeta(
      'rules/follow',
      JSON.stringify({
        type: 'rule',
        name: 'Camera Follow',
        ability: 'Camera Follow',
        traits: [
          {
            name: 'Follows',
            subject: 'camera',
            properties: [
              {name: 'actor to follow', type: 'actors', access: 'writable'},
            ],
          },
        ],
      }),
    )!;
    const palette = buildDomainPalette([followRule]);
    const block = (type: string) =>
      palette.blocks.find(b => b.type === type) as
        | {message0: string; args0?: Array<{type: string; name: string}>}
        | undefined;

    // Keyed by the RULE's name, like every other generated member.
    const getter = block('world_get_CameraFollow_ActorToFollowProperty');
    const setter = block('world_set_CameraFollow_ActorToFollowProperty');

    // Reads as a question about one camera, and takes one.
    expect(getter?.message0).toBe('get actor to follow of %1');
    expect(getter?.args0?.[0]).toMatchObject({
      type: 'input_value',
      name: 'ACTOR',
    });
    expect(setter?.message0).toContain('set actor to follow of %1');
  });

  it('world_camera_of names a Viewport’s camera', () => {
    // A rule does not know which Viewport, and uses `all cameras` instead.
    // Actor-typed, so the property setters a camera TRAIT brings take it
    // without knowing what it is.
    const [code] = generatorFor('world_camera_of')(
      {workspace: {}} as never,
      {valueToCode: () => 'game'} as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe('world.cameraOf(WorldLab.one(game))');
  });

  it('world_all_cameras is how a rule reaches a camera at all', () => {
    // Actor-typed on purpose: `for each actor ⟨c⟩ in ⟨all cameras⟩ where ⟨…⟩`
    // then `set position of ⟨c⟩` is built entirely from blocks that already
    // existed. A dropdown cannot say "whichever cameras have this trait".
    const [code] = generatorFor('world_all_cameras')(
      {} as never,
      {} as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe('[...world.cameras]');
  });

  it('world_all_actors_in_layer narrows the source to one layer', () => {
    expect(
      emitValue('world_all_actors_in_layer', {}, {LAYER: '"Back"'})[0],
    ).toBe('world.actorsInLayer("Back")');
  });

  it('world_is_in_layer asks the same question of one actor', () => {
    expect(
      emitValue(
        'world_is_in_layer',
        {},
        {ACTOR: 'touched', LAYER: '"Back"'},
      )[0],
    ).toBe('world.isInLayer(touched, "Back")');
  });

  it('world_filter_actors is the loop’s question with the loop taken off', () => {
    // Same variable, same source, same predicate as `world_for_each` above.
    // What differs is that this hands the actors back instead of running a
    // body, which is what let the loop drop its `where` (specs/ACTOR_LISTS.md).
    const block = {
      getFieldValue: (name: string) => (name === 'VAR' ? 'vid' : ''),
    };
    const generator = {
      getVariableName: (id: string) => (id === 'vid' ? 'each' : id),
      valueToCode: (_b: unknown, name: string) =>
        name === 'WHERE' ? 'each.type === "actors/coin"' : '',
    };

    const [code] = generatorFor('world_filter_actors')(
      block as never,
      generator as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe(
      'WorldLab.filtered(world.actors, each => each.type === "actors/coin")',
    );
  });

  it('world_actors_within asks the engine, rather than spelling out a distance', () => {
    // The whole reason it is a block: written with `filter actors` this is a
    // square root and two subtractions in front of the lesson.
    const block = {
      getFieldValue: () => '',
      getInputTargetBlock: () => null,
    };
    const generator = {
      valueToCode: (_b: unknown, name: string) =>
        name === 'DISTANCE' ? '60' : 'actor',
    };

    const [code] = generatorFor('world_actors_within')(
      block as never,
      generator as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe('WorldLab.within(world.actors, actor, 60)');
  });

  it('world_first_actor takes the first of whatever it is given', () => {
    const [code] = generatorFor('world_first_actor')(
      {getFieldValue: () => '', getInputTargetBlock: () => null} as never,
      {valueToCode: () => ''} as never,
      {} as never,
    ) as unknown as [string, number];

    // The default source is `all actors`, which is already iterable — the same
    // `actorSource` shortcut the loop takes.
    expect(code).toBe('WorldLab.firstOf(world.actors)');
  });

  it('world_actors_with_trait asks the engine, not a predicate', () => {
    // Ten of the eighteen filtered loops in the stock rules test exactly this,
    // and `ActorCollection.with` has answered it since before there were lists.
    const [code] = emitValue('world_actors_with_trait', {
      TRAIT: 'AffectedByGravityTrait',
    });

    expect(code).toBe('world.actors.with(WorldLab.AffectedByGravityTrait)');
  });

  it('world_actors_with_trait emits no actors when it names nothing', () => {
    // An unfinished block is inert rather than `world.actors.with()`, which
    // throws — the bargain every other dropdown block makes.
    expect(emitValue('world_actors_with_trait', {TRAIT: ''})[0]).toBe('[]');
  });

  it('world_extreme_actor picks one by a key rather than by position', () => {
    const block = {
      getFieldValue: (name: string) =>
        name === 'VAR' ? 'vid' : name === 'END' ? 'least' : '',
    };
    const generator = {
      getVariableName: (id: string) => (id === 'vid' ? 'other' : id),
      valueToCode: (_b: unknown, name: string) =>
        name === 'KEY' ? 'distance(other)' : '',
    };

    const [code] = generatorFor('world_extreme_actor')(
      block as never,
      generator as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe(
      'WorldLab.extreme(world.actors, other => distance(other), false)',
    );
  });

  it('world_extreme_actor turns round for “most”', () => {
    const block = {
      getFieldValue: (name: string) =>
        name === 'VAR' ? 'vid' : name === 'END' ? 'most' : '',
    };
    const generator = {
      getVariableName: () => 'other',
      valueToCode: () => 'size(other)',
    };

    const [code] = generatorFor('world_extreme_actor')(
      block as never,
      generator as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toContain(', true)');
  });

  it('world_ordered_actors sorts by a key, least first by default', () => {
    const block = {
      getFieldValue: (name: string) =>
        name === 'VAR' ? 'vid' : name === 'END' ? 'least' : '',
    };
    const generator = {
      getVariableName: () => 'other',
      valueToCode: () => 'distance(other)',
    };

    const [code] = generatorFor('world_ordered_actors')(
      block as never,
      generator as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe(
      'WorldLab.ordered(world.actors, other => distance(other), false)',
    );
  });

  it('world_take_actors takes the front of a list', () => {
    const block = {getFieldValue: () => '', getInputTargetBlock: () => null};
    const generator = {
      valueToCode: (_b: unknown, name: string) => (name === 'COUNT' ? '3' : ''),
    };

    const [code] = generatorFor('world_take_actors')(
      block as never,
      generator as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe('WorldLab.taken(world.actors, 3)');
  });

  it('world_set_sprite sets the sprite on the ACTOR value (no trait election)', () => {
    // Default (empty socket → `this actor`) sets it on the current actor. The
    // cell is written every time — an actor that drew one cell and is then set
    // to a picture must stop drawing it — and (0, 0) means the whole image.
    // And whatever was playing stops, or it would put its own picture back
    // on the next frame (specs/ANIMATION_PLAN.md).
    expect(emit('world_set_sprite', {SPRITE: 'player'})).toBe(
      'actor.set(WorldLab.SpriteProperty, "player");\n' +
        'actor.set(WorldLab.SpriteCellOriginProperty, new WorldLab.Vector(0, 0));\n' +
        'actor.set(WorldLab.SpriteCellSizeProperty, new WorldLab.Vector(0, 0));\n' +
        "actor.set(WorldLab.AnimationProperty, '');\n",
    );
    // A plugged-in actor (e.g. a loop's touched actor) is set instead.
    expect(
      emit('world_set_sprite', {SPRITE: 'switch'}, {}, {ACTOR: 'touched'}),
    ).toBe(
      'touched.set(WorldLab.SpriteProperty, "switch");\n' +
        'touched.set(WorldLab.SpriteCellOriginProperty, new WorldLab.Vector(0, 0));\n' +
        'touched.set(WorldLab.SpriteCellSizeProperty, new WorldLab.Vector(0, 0));\n' +
        "touched.set(WorldLab.AnimationProperty, '');\n",
    );
  });

  it('world_set_sprite resolves a chosen cell to its rectangle', () => {
    // The field names a cell (`coinSpin.png#3`); the RECTANGLE is generated,
    // because the engine is never told about grids (blockly/spriteCells).
    setProjectGrids(
      {'coinSpin.png': {type: 'sheet', cell: {width: 32, height: 32}}},
      {'coinSpin.png': {width: 192, height: 32}},
    );

    expect(emit('world_set_sprite', {SPRITE: 'coinSpin.png#3'})).toBe(
      'actor.set(WorldLab.SpriteProperty, "coinSpin.png");\n' +
        'actor.set(WorldLab.SpriteCellOriginProperty, new WorldLab.Vector(96, 0));\n' +
        'actor.set(WorldLab.SpriteCellSizeProperty, new WorldLab.Vector(32, 32));\n' +
        "actor.set(WorldLab.AnimationProperty, '');\n",
    );

    // An index the grid no longer holds draws the whole picture: a visible
    // wrong answer beats a made-up rectangle.
    expect(emit('world_set_sprite', {SPRITE: 'coinSpin.png#99'})).toContain(
      'SpriteCellSizeProperty, new WorldLab.Vector(0, 0)',
    );
    // Both halves: grids are replaced, sizes are MERGED (a measurement arrives
    // late and must not drop the others), so clearing them takes two calls.
    // The game's prologue states every measured size, and would state this one.
    setProjectGrids({}, {});
    forgetImageSizes();
  });

  it('the game states every image the editor measured', () => {
    // No block says this, the same way no block says which animation files
    // exist: how big a picture is is a fact about the project, not a decision
    // a world makes. The engine cannot read a PNG and the editor already has.
    //
    // What needs it: `intrinsic size`, and through it `collision size of` and
    // "Stays in the Scene". Without it those only ever had an answer for a
    // SPRITESHEET, whose cells state their own size.
    setProjectGrids({}, {'b.png': {width: 8, height: 8}});
    setProjectGrids({}, {'a.png': {width: 64, height: 16}});

    // Sorted, so the same project compiles to the same text — the order two
    // measurements happened to arrive in is not part of the program.
    expect(prologueOf('W')).toContain(
      'world.useImageSizes({"a.png":{"width":64,"height":16},' +
        '"b.png":{"width":8,"height":8}});\n',
    );

    // Nothing measured, nothing said.
    forgetImageSizes();
    expect(prologueOf('W')).not.toContain('useImageSizes');
  });

  it('world_play_animation plays the animation on the ACTOR value (restarting it)', () => {
    // Default (empty socket → `this actor`) plays it on the current actor.
    expect(emit('world_play_animation', {ANIMATION: 'coinSpin'})).toBe(
      'WorldLab.playAnimation(actor, "coinSpin");\n',
    );
    // A plugged-in actor (e.g. a loop's touched actor) is played instead.
    expect(
      emit(
        'world_play_animation',
        {ANIMATION: 'switch'},
        {},
        {ACTOR: 'touched'},
      ),
    ).toBe('WorldLab.playAnimation(touched, "switch");\n');
  });

  it('world_stop_animation stops the animation on the ACTOR value', () => {
    expect(emit('world_stop_animation', {ANIMATION: 'coinSpin'})).toBe(
      'WorldLab.stopAnimation(actor, "coinSpin");\n',
    );
    expect(
      emit(
        'world_stop_animation',
        {ANIMATION: 'switch'},
        {},
        {ACTOR: 'touched'},
      ),
    ).toBe('WorldLab.stopAnimation(touched, "switch");\n');
  });

  it('world_reset_animation resets the animation on the ACTOR value', () => {
    expect(emit('world_reset_animation', {ANIMATION: 'coinSpin'})).toBe(
      'WorldLab.resetAnimation(actor, "coinSpin");\n',
    );
  });

  it('per-event blocks wrap the body chained below them (next), by event', () => {
    // Each engine event has its own `world_on_<id>` cap hat; the handler body is
    // the blocks connected below it (the next chain), wrapped in `.on(...)`.
    expect(
      emit(
        'world_on_Appearance_AnimationEndedEvent',
        {},
        {},
        {},
        'console.log("hi");\n',
      ),
    ).toBe(
      'actor.on(WorldLab.AnimationEndedEvent, (world, actor, eventValue) => {\n' +
        'console.log("hi");\n});\n',
    );
    expect(
      emit(
        'world_on_Appearance_FrameChangedEvent',
        {},
        {},
        {},
        'console.log(eventValue);\n',
      ),
    ).toBe(
      'actor.on(WorldLab.FrameChangedEvent, (world, actor, eventValue) => {\n' +
        'console.log(eventValue);\n});\n',
    );
  });

  it('event blocks register the handler on whose event it is', () => {
    // No kind named is this actor: registered on `actor`. An empty next
    // chain yields an empty handler body.
    expect(emit('world_on_Appearance_AnimationEndedEvent', {}, {}, {})).toBe(
      'actor.on(WorldLab.AnimationEndedEvent, (world, actor, eventValue) => {\n});\n',
    );
    // A kind named is the kind's TEMPLATE, so that the coins placed later
    // hear it too (`eventSubject`).
    expect(
      emit('world_on_Appearance_AnimationEndedEvent', {SUBJECT: 'actors/coin'}),
    ).toBe(
      'ActorsCoin.on(WorldLab.AnimationEndedEvent, (world, actor, eventValue) => {\n});\n',
    );
  });

  it('hands Blockly a generator for every dropdown over project content', () => {
    // Not a snapshot of one. Two reasons, and the second is the one that bit:
    //
    //  • the content changes (a project's rules, files, the events in play), and
    //  • Blockly TRIMS a static array — it factors out any word every label
    //    shares and renders it as a fixed label beside the field. Defined before
    //    a project loads, every event read "Has Appearance ▸ animation …", so
    //    that prefix was stamped onto `emit` for good; every step anchor read
    //    "Has …", so the retired `before`/`after` grew a stray "Has".
    //
    // The phase list is FIXED, so it is not here — it is the same twelve words
    // whatever the project holds, and trimming a shared prefix it does not have
    // costs nothing.
    const live = [
      ['world_add_actor', 'ACTOR'],
      ['world_scene_name', 'SCENE'],
      ['world_layer', 'LAYER'],
    ] as const;
    for (const [type, field] of live) {
      const args = (
        DOMAIN_BLOCKS.find(b => b.type === type) as {
          args0?: Array<{name?: string; options?: unknown}>;
        }
      ).args0!;
      const arg = args.find(a => a.name === field);
      expect(typeof arg?.options, `${type}.${field}`).toBe('function');
    }
  });

  it('lets an event value sit opposite anything in a comparison', () => {
    // `logic_compare` refuses two operands whose output checks disagree — that
    // is the block's own onchange, not ours — so an `event value` that claimed
    // to be a Number could not be compared against a key, and a saved handler
    // was pulled apart on load. This asks the real predicate the compare block
    // asks: are these two outputs compatible?
    const definition = (type: string) =>
      DOMAIN_BLOCKS.find(b => b.type === type) as {output?: unknown};
    expect(definition('world_event_value').output).toBeNull();

    const workspace = new Blockly.Workspace();
    const checker = workspace.connectionChecker;
    const connection = (check: string | null) => {
      const block = workspace.newBlock('logic_boolean');
      block.setOutput(true, check);
      return block.outputConnection!;
    };
    const eventValue = connection(null);
    for (const other of ['String', 'Number', 'Boolean', 'Actor', 'Vector']) {
      expect(checker.doTypeChecks(eventValue, connection(other))).toBe(true);
    }
  });

  it('a key names itself, for comparing against an event value', () => {
    // The keyboard's events are an authored rule's now, so a handler filters
    // for its key rather than being built around one: `if event value = key
    // ⟨space⟩`. This block is what keeps that from reading as `= " "`.
    expect(emitValue('world_key', {KEY: ' '})[0]).toBe('" "');
    expect(emitValue('world_key', {KEY: 'ArrowLeft'})[0]).toBe('"ArrowLeft"');
  });

  it('the mouse reads like the keyboard, one word along', () => {
    // Every mouse block is a key block with the noun changed, which is the
    // point: a learner who has read one has read both. Only the position has
    // no counterpart — a pointer is somewhere and a key is not.
    expect(emitValue('world_mouse_button', {BUTTON: 'right'})[0]).toBe(
      '"right"',
    );
    expect(emitValue('world_is_button_down', {BUTTON: 'left'})[0]).toBe(
      'world.isButtonDown("left")',
    );
    expect(emitValue('world_mouse_position')[0]).toBe('world.mousePosition()');
  });

  it('loops over the buttons that changed this frame', () => {
    // The frame boundary, which is the one thing about the mouse a rule cannot
    // work out for itself — the same reason the key loop exists.
    const run = (edge: string) =>
      generatorFor('world_for_each_button')(
        {
          getFieldValue: (name: string) => (name === 'EDGE' ? edge : 'vid'),
        } as never,
        {
          getVariableName: () => 'button',
          statementToCode: () => '  body;\n',
        } as never,
        {} as never,
      ) as string;

    expect(run('PRESSED')).toBe(
      'for (const button of world.newlyPressedButtons()) {\n  body;\n}\n',
    );
    expect(run('RELEASED')).toBe(
      'for (const button of world.newlyReleasedButtons()) {\n  body;\n}\n',
    );
  });

  it('reports the scale between a speed and a distance', () => {
    // The Engine block `rules/stock/motion` multiplies by, in both places it
    // turns a rate into a distance.
    expect(emitValue('world_pixels_per_unit')[0]).toBe(
      'WorldLab.PIXELS_PER_UNIT',
    );
  });

  it('a note generates a comment, on one line', () => {
    // The note survives into the running code, which is the point: the same
    // sentence in the editor and in what the project runs.
    expect(emit('world_comment', {TEXT: 'gravity speeds things up'})).toBe(
      '// gravity speeds things up\n',
    );
    // A pasted line break would comment out only the first line.
    expect(emit('world_comment', {TEXT: 'first\nsecond'})).toBe(
      '// first second\n',
    );
  });

  it('world_print logs a value input', () => {
    expect(emit('world_print', {}, {}, {VALUE: 'eventValue'})).toBe(
      'console.log(eventValue);\n',
    );
    // No value connected → prints an empty string, not `undefined`.
    expect(emit('world_print', {})).toBe("console.log('');\n");
  });

  it('world_return reports its value (a query body ends in one)', () => {
    expect(
      emit(
        'world_return',
        {},
        {},
        {VALUE: 'actor.get(WorldLab.SpeedProperty)'},
      ),
    ).toBe('return actor.get(WorldLab.SpeedProperty);\n');
    // No value connected → returns `undefined`, not an empty statement.
    expect(emit('world_return', {})).toBe('return undefined;\n');
  });

  it('world_step_delta yields the frame delta (bound in a step closure)', () => {
    expect(emitValue('world_step_delta')[0]).toBe('delta');
  });

  it('world_has_trait tests actor.has(trait)', () => {
    // A built-in trait reads `WorldLab.<Trait>`; the actor comes from its socket.
    expect(
      emitValue(
        'world_has_trait',
        {TRAIT: 'AffectedByGravityTrait'},
        {ACTOR: 'each'},
      )[0],
    ).toBe('each.has(WorldLab.AffectedByGravityTrait)');
    // Empty socket → the principal `actor`.
    expect(emitValue('world_has_trait', {TRAIT: 'GroundTrait'})[0]).toBe(
      'actor.has(WorldLab.GroundTrait)',
    );
  });

  it('world_add_trait / world_remove_trait mutate the subject', () => {
    // The runtime pair beside `has trait`, and the same shape: the trait comes
    // from the dropdown, the subject from the socket, and an empty socket is
    // the principal `actor`. One block serves a template body and a handler,
    // which is why the method names match on ActorBuilder and Actor alike.
    expect(
      emit(
        'world_add_trait',
        {TRAIT: 'AffectedByGravityTrait'},
        {},
        {ACTOR: 'each'},
      ),
    ).toBe('each.addTrait(WorldLab.AffectedByGravityTrait);\n');
    expect(emit('world_remove_trait', {TRAIT: 'GroundTrait'})).toBe(
      'actor.removeTrait(WorldLab.GroundTrait);\n',
    );
  });

  it('world_event_value yields the handler event value as an expression', () => {
    const result = generatorFor('world_event_value')(
      {} as never,
      {} as never,
      {} as never,
    );
    expect(Array.isArray(result) && result[0]).toBe('eventValue');
  });

  it('offers the standard logic/math/text blocks in the toolbox', () => {
    const toolboxTypes = (
      DOMAIN_TOOLBOX as Array<{blocks: Array<string | {type?: string}>}>
    )
      .flatMap(c => c.blocks ?? [])
      // A spelled-out flyout item names its type in a field, not as the entry.
      .map(item => (typeof item === 'string' ? item : (item.type ?? '')));
    for (const t of ['controls_if', 'logic_compare', 'math_number', 'text']) {
      expect(toolboxTypes).toContain(t);
    }
  });

  it('offers the two arithmetic routines the rules kept writing by hand', () => {
    // `sign of` and `kept between` were each written out longhand in more than
    // one stock rule — three for the sign, two for the clamp — which is the
    // evidence that they belong in Math rather than in a rule.
    const toolboxTypes = (
      DOMAIN_TOOLBOX as Array<{blocks: Array<string | {type?: string}>}>
    )
      .flatMap(c => c.blocks ?? [])
      .map(item => (typeof item === 'string' ? item : (item.type ?? '')));

    expect(toolboxTypes).toContain('world_sign');
    expect(toolboxTypes).toContain('math_constrain');
  });

  it('counts zero as positive, which is why `sign of` is not `Math.sign`', () => {
    // `Math.sign(0)` is 0, and a factor of zero is a rule that stops working
    // the moment a value settles exactly on the line: a body resting at zero
    // velocity would be pushed neither way. Every caller means "which side of
    // zero is this on, with the line itself counting as the positive side".
    // A reporter, so `emit` hands back the expression and its precedence.
    const of = (num: string): string =>
      (emit('world_sign', {}, {}, {NUM: num}) as unknown as [string])[0];

    expect(of('0')).toBe('(0 < 0 ? -1 : 1)');
    expect(eval(of('0'))).toBe(1);
    expect(eval(of('-3'))).toBe(-1);
    expect(eval(of('4'))).toBe(1);
  });

  it('generated actor-property set blocks set the property on the ACTOR value', () => {
    // The value comes from a socket (`valueToCode`) — a shadow number, or a
    // slotted getter/math block. A number actor property (spatial rotation):
    expect(
      emit('world_set_Space_RotationProperty', {}, {}, {VALUE: '45'}),
    ).toBe('actor.set(WorldLab.RotationProperty, 45);\n');
    // Plugged-in actor value targets it instead.
    expect(
      emit(
        'world_set_Space_RotationProperty',
        {},
        {},
        {ACTOR: 'touched', VALUE: '90'},
      ),
    ).toBe('touched.set(WorldLab.RotationProperty, 90);\n');
    // A getter slotted into the value composes through.
    expect(
      emit(
        'world_set_Space_RotationProperty',
        {},
        {},
        {VALUE: 'actor.get(WorldLab.RotationProperty)'},
      ),
    ).toBe(
      'actor.set(WorldLab.RotationProperty, actor.get(WorldLab.RotationProperty));\n',
    );
    // An empty socket falls back to the property default (rotation 0).
    expect(emit('world_set_Space_RotationProperty', {}, {}, {})).toBe(
      'actor.set(WorldLab.RotationProperty, 0);\n',
    );
    // A point actor property (spatial scale): two number x/y sockets → a Vector.
    expect(
      emit('world_set_Space_ScaleProperty', {}, {}, {X: '2', Y: '3'}),
    ).toBe('actor.set(WorldLab.ScaleProperty, new WorldLab.Vector(2, 3));\n');
  });

  it('generated world-property set blocks set the property on the world', () => {
    // A number world property — no ACTOR input, targets the world. Read off a
    // PROJECT rule: no built-in declares a world property any more.
    expect(
      emitProject(
        `world_set_${'HasWind_'}StrengthProperty`,
        {},
        {VALUE: '500'},
      ),
    ).toBe('world.set(HasWind_StrengthProperty, 500);\n');
    // Empty socket → the property default (900).
    expect(emitProject(`world_set_${'HasWind_'}StrengthProperty`)).toBe(
      'world.set(HasWind_StrengthProperty, 900);\n',
    );
    // A vector world property is a single Vector socket — a world_vector
    // literal, or another Vector block, slots straight in.
    expect(
      emitProject(
        `world_set_${'HasWind_'}DirectionProperty`,
        {},
        {
          VALUE: 'new WorldLab.Vector(0, -1)',
        },
      ),
    ).toBe(
      'world.set(HasWind_DirectionProperty, new WorldLab.Vector(0, -1));\n',
    );
    // Empty socket → the property default (0, 1).
    expect(emitProject(`world_set_${'HasWind_'}DirectionProperty`)).toBe(
      'world.set(HasWind_DirectionProperty, new WorldLab.Vector(0, 1));\n',
    );
  });

  it('generated actor-property get blocks read the property off the ACTOR value', () => {
    // A number actor property reports the value directly.
    expect(emitValue('world_get_Space_RotationProperty')[0]).toBe(
      'actor.get(WorldLab.RotationProperty)',
    );
    // Plugged-in actor value is read instead.
    expect(
      emitValue('world_get_Space_RotationProperty', {}, {ACTOR: 'touched'})[0],
    ).toBe('touched.get(WorldLab.RotationProperty)');
    // A point actor property reads one axis via the x/y dropdown.
    expect(
      emitValue('world_get_Space_ScaleProperty', {COMPONENT: 'y'})[0],
    ).toBe('actor.get(WorldLab.ScaleProperty).y');
  });

  it('generated world-property get blocks read the property off the world', () => {
    expect(emitProjectValue(`world_get_${'HasWind_'}StrengthProperty`)[0]).toBe(
      'world.get(HasWind_StrengthProperty)',
    );
    // A vector property reads the whole Vector (no axis dropdown).
    expect(
      emitProjectValue(`world_get_${'HasWind_'}DirectionProperty`)[0],
    ).toBe('world.get(HasWind_DirectionProperty)');
  });

  it('world_vector builds a Vector literal from its field', () => {
    // The field holds a structured {x, y}; the block emits a Vector.
    expect(emitValue('world_vector', {VECTOR: {x: 3, y: -2}})[0]).toBe(
      'new WorldLab.Vector(3, -2)',
    );
    const block = DOMAIN_BLOCKS.find(b => b.type === 'world_vector') as {
      output?: string;
      style?: string;
    };
    expect(block.output).toBe('Vector'); // plugs into vector sockets
    expect(block.style).toBe('location_blocks');
  });

  it('world_vector_component reads one axis of a Vector as a Number', () => {
    expect(
      emitValue('world_vector_component', {COMPONENT: 'y'}, {VEC: 'v'})[0],
    ).toBe('v.y');
    // Empty socket falls back to a zero vector.
    expect(emitValue('world_vector_component', {COMPONENT: 'x'})[0]).toBe(
      'new WorldLab.Vector(0, 0).x',
    );
  });

  it('a vector getter/property outputs a Vector styled as a location', () => {
    const dir = PROJECT_BLOCKS.blocks.find(
      b => b.type === `world_get_${'HasWind_'}DirectionProperty`,
    ) as {output?: string; style?: string};
    expect(dir.output).toBe('Vector');
    expect(dir.style).toBe('location_blocks');
  });

  it('generated world-action blocks run the action on the world', () => {
    // A no-argument world action (gravity Invert) → `world.act(Action)`.
    expect(emitProject(`world_do_${'HasWind_'}InvertAction`)).toBe(
      'world.act(HasWind_InvertAction);\n',
    );
  });

  it('generated actor-action blocks run the action on the ACTOR value', () => {
    // A number-argument actor action (Rotate to). The argument is a value socket
    // (a shadow number, or a slotted getter/math), and the actor is the `on …`
    // socket (default `this actor`).
    expect(emit('world_do_Space_RotateAction', {}, {}, {VALUE: '45'})).toBe(
      'actor.act(WorldLab.RotateAction, 45);\n',
    );
    // Plugged-in actor value runs it on that actor.
    expect(
      emit(
        'world_do_Space_RotateAction',
        {},
        {},
        {ACTOR: 'touched', VALUE: '90'},
      ),
    ).toBe('touched.act(WorldLab.RotateAction, 90);\n');
    // Empty argument socket falls back to the param default (0 degrees).
    expect(emit('world_do_Space_RotateAction', {}, {}, {})).toBe(
      'actor.act(WorldLab.RotateAction, 0);\n',
    );
    // A vector-argument actor action (Move to) → a Vector argument.
    expect(emit('world_do_Space_MoveAction', {}, {}, {X: '3', Y: '4'})).toBe(
      'actor.act(WorldLab.MoveAction, new WorldLab.Vector(3, 4));\n',
    );
  });

  it('generated query blocks read the query as a boolean reporter', () => {
    // Gravity's "is on the ground?" — reads the ACTOR value (default `this actor`).
    expect(emitProjectValue(`world_query_${'HasWind_'}IsGustingQuery`)[0]).toBe(
      'actor.query(HasWind_IsGustingQuery)',
    );
    expect(
      emitProjectValue(
        `world_query_${'HasWind_'}IsGustingQuery`,
        {},
        {
          ACTOR: 'touched',
        },
      )[0],
    ).toBe('touched.query(HasWind_IsGustingQuery)');
    // It is a Boolean reporter styled as logic, so it plugs into `if`/comparisons.
    const block = PROJECT_BLOCKS.blocks.find(
      b => b.type === `world_query_${'HasWind_'}IsGustingQuery`,
    ) as {output?: string; style?: string};
    expect(block.output).toBe('Boolean');
    expect(block.style).toBe('logic_blocks');
  });

  it('registers every world_ block the toolbox references', () => {
    // The rule categories reference generated event types (`world_on_<id>`); this
    // catches any drift between what the toolbox lists and what is registered.
    const registered = new Set(DOMAIN_BLOCKS.map(b => b.type));
    const toolboxTypes = (
      DOMAIN_TOOLBOX as Array<{blocks: Array<string | {type?: string}>}>
    )
      .flatMap(c => c.blocks ?? [])
      // A spelled-out flyout item names its type in a field, not as the entry.
      .map(item => (typeof item === 'string' ? item : (item.type ?? '')));
    for (const t of toolboxTypes.filter(t => t.startsWith('world_'))) {
      expect(registered).toContain(t);
    }
    // Each built-in rule's events are surfaced. The keyboard's are not among
    // them any more: they belong to `rules/stock/input`, whose hats the project
    // palette generates (see arrowsRule/inputRule tests).
    for (const t of [
      'world_on_Appearance_AnimationEndedEvent',
      'world_on_Appearance_FrameChangedEvent',
    ]) {
      expect(toolboxTypes).toContain(t);
    }
  });

  it('puts the actor-placing blocks in the World category, and scenes in Scene', () => {
    // A world holds both the laws and the actors, so `add actor` belongs
    // beside the rules it runs under. Loading a whole scene is a scene's
    // topic, in the Scene drawer (specs/TOOLBOX_TOPICS.md).
    const drawer = (name: string) =>
      (DOMAIN_TOOLBOX as Array<{name: string; blocks: string[]}>).find(
        c => c.name === name,
      )?.blocks;
    expect(drawer('Scene')).toEqual(
      expect.arrayContaining(['world_start_scene']),
    );
    expect(drawer('World')).toEqual(
      expect.arrayContaining([
        'world_add_actor',
        // Taking actors out belongs beside putting them in.
        'world_remove_actor',
        // The subject a screen's blocks take, and half of "remove every
        // coin" — offered in the category that file is built from.
        'world_actor_kind',
      ]),
    );
  });

  it('surfaces generated property setters in their rule categories', () => {
    const category = (name: string) =>
      (DOMAIN_TOOLBOX as Array<{name: string; blocks: string[]}>).find(
        c => c.name === name,
      )?.blocks ?? [];
    // Spatial's, which is the only built-in rule left with a settable property
    // a learner writes: motion's velocity went with motion (rules/stock/motion).
    expect(category('Space')).toEqual(
      expect.arrayContaining(['world_set_position']),
    );
    // Gravity gains its world properties and its actor property, set and get.
    expect(projectCategory('Has Wind')).toEqual(
      expect.arrayContaining([
        `world_set_${'HasWind_'}StrengthProperty`,
        `world_get_${'HasWind_'}StrengthProperty`,
        `world_set_${'HasWind_'}DirectionProperty`,
        `world_get_${'HasWind_'}DirectionProperty`,
      ]),
    );
    // Spatial keeps the bespoke set-position and gains scale/rotation/skew.
    expect(category('Space')).toEqual(
      expect.arrayContaining([
        'world_set_position',
        'world_set_Space_ScaleProperty',
        'world_get_Space_ScaleProperty',
        'world_set_Space_RotationProperty',
        'world_get_Space_RotationProperty',
        'world_set_Space_SkewProperty',
        'world_get_Space_SkewProperty',
      ]),
    );
  });

  it('surfaces generated rule-action blocks in their rule categories', () => {
    const category = (name: string) =>
      (DOMAIN_TOOLBOX as Array<{name: string; blocks: string[]}>).find(
        c => c.name === name,
      )?.blocks ?? [];
    // Gravity's world action, Motion's + Spatial's actor actions.
    expect(projectCategory('Has Wind')).toContain(
      `world_do_${'HasWind_'}InvertAction`,
    );
    // Motion's `apply force` is a project block now (rules/stock/motion), so
    // the built-in categories carry only Spatial's and Animation's actions.
    expect(category('Space')).toContain('world_do_Space_MoveAction');
    expect(category('Space')).toEqual(
      expect.arrayContaining([
        'world_do_Space_MoveAction',
        'world_do_Space_RotateAction',
        'world_do_Space_ScaleAction',
        'world_do_Space_ResizeAction',
      ]),
    );
  });

  it('surfaces generated query reporters in their rule categories', () => {
    const category = (name: string) =>
      (DOMAIN_TOOLBOX as Array<{name: string; blocks: string[]}>).find(
        c => c.name === name,
      )?.blocks ?? [];
    // A project rule's query gets a block in that rule's own category —
    // collision's "is touching" and "collision size of" are project blocks now,
    // covered by solidRule.test; what is left built in is Motion's.
    expect(projectCategory('Has Wind')).toContain(
      `world_query_${'HasWind_'}IsGustingQuery`,
    );
    void category;
    expect(
      (DOMAIN_TOOLBOX as Array<{blocks: Array<string | {type?: string}>}>)
        .flatMap(c => c.blocks ?? [])
        // An entry may be a whole flyout item rather than a bare type — the
        // random block spells out the shadows in its sockets — so read the
        // type off either shape.
        .map(item => (typeof item === 'string' ? item : (item.type ?? '')))
        .filter(t => t.startsWith('world_query_')),
    ).toEqual([
      // Motion's "position before" went with motion, as collision's went with
      // collision — a query a rule offers belongs in that rule's category.
      //
      // Space's is the one that stayed, because Space is the foundation and no
      // world elects it: the scene's edges are not something an actor opts into
      // having a relationship with. `is outside the scene` is the ask-anytime
      // half of the pair; `when ⟨actor⟩ leaves the scene` is the other.
      'world_query_Space_OutsideSceneQuery',
    ]);
  });
});

describe('how many of a kind', () => {
  it('counts one kind in a list of actors', () => {
    // The question a game asks — how many coins the player has, how many bricks
    // are left — where `how many actors in ⟨…⟩` only answers "how many of
    // anything". The general form would be a filter block and a bound variable
    // to ask one short question.
    expect(
      emitValue(
        'world_count_of_kind',
        {TYPE: 'actors/coin'},
        {LIST: 'held'},
      )[0],
    ).toBe(
      'WorldLab.all(held).filter(each => each.type === "actors/coin").length',
    );
  });

  it('compares kinds the way `is a` does', () => {
    // Both resolve the dropdown to a module path and compare it to `.type`. Two
    // notions of what a kind is would mean `how many ⟨Coin⟩` and `is a ⟨Coin⟩`
    // disagreeing about the same coin.
    const counted = emitValue(
      'world_count_of_kind',
      {TYPE: 'actors/coin'},
      {LIST: 'held'},
    )[0];
    const tested = emitValue(
      'world_is_a',
      {TYPE: 'actors/coin'},
      {ACTOR: 'who'},
    )[0];

    expect(counted).toContain('.type === "actors/coin"');
    expect(tested).toContain('.type === "actors/coin"');
  });

  it('is offered beside the count it narrows', () => {
    const actors =
      (
        DOMAIN_TOOLBOX as Array<{
          name: string;
          blocks: Array<string | {type?: string}>;
        }>
      )
        .find(category => category.name === 'Actor')
        ?.blocks.map(item =>
          typeof item === 'string' ? item : (item.type ?? ''),
        ) ?? [];

    expect(actors).toContain('world_count_of_kind');
    expect(actors.indexOf('world_count_of_kind')).toBe(
      actors.indexOf('world_count_actors') + 1,
    );
  });
});

describe('the scene edges', () => {
  const spaceBlocks = () =>
    (
      DOMAIN_TOOLBOX as Array<{
        name: string;
        blocks: Array<string | {type?: string}>;
      }>
    )
      .find(category => category.name === 'Space')
      ?.blocks.map(item =>
        typeof item === 'string' ? item : (item.type ?? ''),
      ) ?? [];

  it('offers both ways of asking, in the foundation', () => {
    // One question, asked two ways because a game asks it two ways: a brick
    // game wants the moment the ball goes past the paddle, a shooter wants to
    // sweep its bullets and drop the ones that are gone. In Space rather than a
    // rule of their own — the scene's edges are not something an actor elects to
    // have a relationship with.
    expect(spaceBlocks()).toContain('world_query_Space_OutsideSceneQuery');
    expect(spaceBlocks()).toContain('world_on_Space_LeftSceneEvent');
  });

  it('registers the hat on the actor it is about', () => {
    // The runtime half: `X.on(event, handler)`, the same shape every actor hat
    // uses. Nothing else in the suite exercises Space's, and an event that is
    // raised into a registration that never happened looks exactly like an
    // event that is never raised.
    expect(
      emit('world_on_Space_LeftSceneEvent', {}, {}, {}, 'body;\n'),
    ).toContain('.on(WorldLab.LeftSceneEvent');
  });

  it('asks the actor, not the world', () => {
    // A trait's query is asked OF a subject: `⟨this actor⟩ is outside the scene`.
    expect(
      emitValue('world_query_Space_OutsideSceneQuery', {}, {ACTOR: 'who'})[0],
    ).toContain('.query(WorldLab.OutsideSceneQuery)');
  });

  it('reads as a sentence either way', () => {
    const message = (type: string) =>
      (DOMAIN_BLOCKS as Array<{type: string; message0?: string}>).find(
        block => block.type === type,
      )?.message0;

    expect(message('world_query_Space_OutsideSceneQuery')).toBe(
      '%1 is outside the scene',
    );
    // `%1`…`%5` are `when` and whose event it is (`eventSubject`).
    // …then the edge it went out by, its value's chip and its filter.
    expect(message('world_on_Space_LeftSceneEvent')).toMatch(
      /^when %1 %2 %3 %4 %5 leaves the %6( %\d+)* of the scene$/,
    );
  });
});

describe('the two time blocks', () => {
  const inCategory = (name: string, type: string) =>
    (
      DOMAIN_TOOLBOX as Array<{
        name: string;
        blocks: Array<string | {type?: string}>;
      }>
    )
      .find(category => category.name === name)
      ?.blocks.some(
        item => (typeof item === 'string' ? item : item.type) === type,
      ) ?? false;

  it('asks the world for the time rather than reading a clock', () => {
    // `world.time()` is the sum of the deltas the world was ticked by, so it
    // agrees exactly with anything integrated from `delta` and stops while the
    // game is paused. A `Date.now()` here would do neither.
    const code = generatorFor('world_time')(
      {} as never,
      {} as never,
      {} as never,
    ) as [string, number];

    expect(code[0]).toBe('world.time()');
  });

  it('asks the actor its own age', () => {
    // Not `world.time() - something the learner stored`: an age needs no
    // property to keep a birthday in, which is the whole reason a bullet can
    // expire without a trait of its own.
    const block = DOMAIN_BLOCKS.find(b => b.type === 'world_actor_age');

    expect(block?.output).toBe('Number');
    expect(block?.args0).toContainEqual(
      expect.objectContaining({name: 'ACTOR', check: 'Actor'}),
    );
  });

  it('defaults the age block to the actor asking', () => {
    // `age of ⟨this actor⟩` is the form a bullet's own step uses, so it is what
    // the block arrives holding — the same shadow every actor-scoped reporter
    // carries.
    const names = (
      DOMAIN_BLOCKS.find(b => b.type === 'world_actor_age')?.extensions ?? []
    ).map(extension =>
      typeof extension === 'string' ? extension : extension.name,
    );

    expect(names).toContain(ACTOR_INPUT_EXTENSION);
  });

  it('files each where its subject is', () => {
    // The clock is a fact about the world; an age is a fact about an actor.
    // Filing the age under World would put it beside `scene size`, which is the
    // one place a learner is not looking for something about a bullet.
    expect(inCategory('Clock', 'world_time')).toBe(true);
    expect(inCategory('Actor', 'world_actor_age')).toBe(true);
  });

  it('keeps `delta` where it was, in Rule', () => {
    // Time and delta are different questions: `delta` is only meaningful inside
    // a step and generates a bare parameter name, where `time` is a call on the
    // world and works in an event handler or a query.
    expect(inCategory('Rule', 'world_step_delta')).toBe(true);
    expect(inCategory('World', 'world_step_delta')).toBe(false);
  });
});

describe('the two random blocks', () => {
  const mathCategory = () =>
    (
      DOMAIN_TOOLBOX as Array<{
        name: string;
        blocks: Array<string | {type?: string; inputs?: unknown}>;
      }>
    ).find(category => category.name === 'Math')?.blocks ?? [];

  const entry = (type: string) =>
    mathCategory().find(
      item => (typeof item === 'string' ? item : item.type) === type,
    );

  it('both live under Math, where a learner looks for a random', () => {
    expect(entry('math_random_int')).toBeDefined();
    expect(entry('world_random_place')).toBeDefined();
  });

  it('gives the core random block filled sockets', () => {
    // Blockly's stock toolbox seeds these in XML we do not use, and our own
    // `valueShadowExtension` never runs on a block we did not define. Without
    // them the block reads `random integer from ⟨⟩ to ⟨⟩` and generates
    // `mathRandomInt(0, 0)` — always 0, and nothing says so.
    expect(entry('math_random_int')).toEqual({
      kind: 'block',
      type: 'math_random_int',
      inputs: {
        FROM: {shadow: {type: 'math_number', fields: {NUM: 1}}},
        TO: {shadow: {type: 'math_number', fields: {NUM: 100}}},
      },
    });
  });

  it('asks the world for a place rather than doing the arithmetic here', () => {
    // So the same question has one answer: `world.randomPlace()` reads the
    // scene's own size, and a project that resizes its scene scatters over the new
    // one without touching a block.
    const code = generatorFor('world_random_place')(
      {} as never,
      {} as never,
      {} as never,
    ) as [string, number];

    expect(code[0]).toBe('world.randomPlace()');
  });

  it('reports a Vector, so `x of`/`y of` can take it apart', () => {
    // `set position` wants an x and a y, so this is how it gets there.
    const block = DOMAIN_BLOCKS.find(b => b.type === 'world_random_place');

    expect(block?.output).toBe('Vector');
    expect(
      DOMAIN_BLOCKS.find(b => b.type === 'world_vector_component')?.args0,
    ).toContainEqual(expect.objectContaining({name: 'VEC', check: 'Vector'}));
  });

  it('warns when there is no world to ask, like the other world questions', () => {
    // `scene size` and `view size` carry the same extension: dragged somewhere
    // with no `world` in scope they say so rather than generating a reference
    // to an undefined name.
    const block = DOMAIN_BLOCKS.find(b => b.type === 'world_random_place');
    const names = (block?.extensions ?? []).map(extension =>
      typeof extension === 'string' ? extension : extension.name,
    );

    expect(names).toContain(WORLD_CONTEXT_EXTENSION);
  });
});

describe('world_slider', () => {
  it('generates the bare number, like the math_number it stands in for', () => {
    const code = generatorFor('world_slider')(
      {getFieldValue: () => 0.035} as never,
      {} as never,
      {} as never,
    ) as [string, number];

    expect(code[0]).toBe('0.035');
  });

  it('generates 0 rather than NaN for an empty field', () => {
    // A shadow the learner has cleared must not emit `actor.addEffect(…, NaN)`,
    // which reaches the shader as a uniform and blanks the sprite.
    const code = generatorFor('world_slider')(
      {getFieldValue: () => null} as never,
      {} as never,
      {} as never,
    ) as [string, number];

    expect(code[0]).toBe('0');
  });
});

describe('world_rgba', () => {
  const rgbaCode = (values: Record<string, string>) =>
    (
      generatorFor('world_rgba')(
        {} as never,
        {
          valueToCode: (_block: unknown, name: string) => values[name] ?? '',
        } as never,
        {} as never,
      ) as [string, number]
    )[0];

  it('emits floats, not hex', () => {
    // The whole reason this block exists beside the picker: hex cannot carry
    // an alpha, and round-tripping through it would quantize every channel to
    // 8 bits — a slider dragged to 0.337 would arrive as 0.3372549.
    expect(rgbaCode({R: '1', G: '0.5', B: '0', A: '0.337'})).toBe(
      '[1, 0.5, 0, 0.337]',
    );
  });

  it('passes an expression through untouched', () => {
    // A channel can be driven by something — a variable, a query, arithmetic.
    // That is the other thing the picker cannot do.
    expect(rgbaCode({R: 'other', G: '0', B: '0', A: '1'})).toBe(
      '[other, 0, 0, 1]',
    );
  });

  it('defaults a cleared channel to 0, and a cleared alpha to opaque', () => {
    // Alpha is the odd one out: an empty socket meaning "invisible" would make
    // clearing it look like the block broke.
    expect(rgbaCode({})).toBe('[0, 0, 0, 1]');
  });
});

describe('color spelling', () => {
  // The lab is US English throughout — the effect editor calls a vec3
  // "color (RGB)", the stock effects name the parameter `color` — and the
  // stock Blockly blocks in this category ship British text. This pins the
  // replacement so a Blockly upgrade re-introducing "colour" is caught here
  // rather than by someone reading the toolbox.
  it('replaces the British text on the stock color blocks', () => {
    installColorMessages();

    for (const key of [
      'COLOUR_PICKER_TOOLTIP',
      'COLOUR_RANDOM_TITLE',
      'COLOUR_RANDOM_TOOLTIP',
      'COLOUR_BLEND_COLOUR1',
      'COLOUR_BLEND_TOOLTIP',
      'COLOUR_RGB_TITLE',
      'COLOUR_RGB_TOOLTIP',
    ]) {
      expect(Blockly.Msg[key]).not.toMatch(/colour/i);
      expect(Blockly.Msg[key]).toMatch(/color/i);
    }
  });

  it('leaves the rest of the locale intact', () => {
    // The trap this hit: `Agent.inject` loads English only when `Blockly.Msg`
    // is empty, so assigning a single override skips the whole locale and
    // every other message reads undefined.
    installColorMessages();

    expect(Blockly.Msg.WORKSPACE_LABEL_MANY_STACKS).toBeTruthy();
    expect(Object.keys(Blockly.Msg).length).toBeGreaterThan(100);
  });

  it('names the category in US spelling', () => {
    const names = (DOMAIN_TOOLBOX as Array<{name: string}>).map(c => c.name);
    expect(names).toContain('Color');
    expect(names).not.toContain('Colour');
  });
});

describe('the block that raises an event', () => {
  // Generated per event, from the same signature the hat is built from — so it
  // says which event in its own words and takes exactly what that event
  // carries. It replaces a pair of hand-written blocks that named their event
  // in a dropdown and always said "with", whether there was anything to carry
  // or not.
  it('mints no `emit` for an event the engine owns', () => {
    // An event says something happened, and who may say so is the source that
    // owns it. `created`, `removed`, `left the scene`, `animation ends` are the
    // engine's own observations — a block that let a program announce one
    // would let it announce something untrue, and every handler listening
    // would believe it. The HAT is still there: hearing one is what it is for.
    const emits = DOMAIN_BLOCKS.filter(b =>
      /^world_emit_(Space|Appearance)_/.test(b.type),
    );
    const hats = DOMAIN_BLOCKS.filter(b =>
      /^world_on_(Space|Appearance)_/.test(b.type),
    );

    expect(emits).toEqual([]);
    expect(hats.length).toBeGreaterThan(0);
  });

  it('imports a project rule’s event from its module', () => {
    const defs: Record<string, string> = {};
    const block = PROJECT_BLOCKS.blocks.find(
      b => b.type === 'world_emit_HasWind_GustedEvent',
    )!;

    const code = block.generator.javascript(
      {getFieldValue: () => null} as never,
      {
        definitions_: defs,
        valueToCode: () => 'other',
      } as never,
      {} as never,
    ) as string;

    expect(code).toBe('world.emit(HasWind_GustedEvent, other);\n');
    expect(defs['named:rules/wind:GustedEvent']).toBe(
      'import {GustedEvent as HasWind_GustedEvent} from "rules/wind";',
    );
  });

  it('is offered only while a `.rule` is being edited', () => {
    // Raising an event is a rule-authoring act. An event is a rule's own
    // vocabulary and the rule is the authority on when it happened — gravity
    // is what knows a fall started. An `.actor` or a `.screen` firing one is
    // announcing something it is not the authority on, and every listener then
    // believes it. So the category carries the hat everywhere and the emit only
    // where the rule is being written.
    const hat = 'world_on_HasWind_GustedEvent';
    const raise = 'world_emit_HasWind_GustedEvent';

    // The palette an `.actor` or `.screen` editor gets: no ownRuleModule.
    expect(projectCategory('Has Wind')).toContain(hat);
    expect(projectCategory('Has Wind')).not.toContain(raise);

    // …and the rule's own editor, which gets both.
    const editing = buildDomainPalette([PROJECT_RULE], {
      ownRuleModule: 'rules/wind',
    });
    const blocks =
      (editing.toolbox as Array<{name: string; blocks: string[]}>).find(
        category => category.name === 'Has Wind',
      )?.blocks ?? [];
    expect(blocks).toContain(hat);
    expect(blocks).toContain(raise);
  });

  it('stays REGISTERED where it is not offered', () => {
    // Taking it off the menu is not emptying the kitchen. An `.actor` that
    // already holds one has to keep loading and generating: a palette that
    // could not define the block would fail the whole project rather than the
    // one block (see shippedBlocks).
    expect(PROJECT_BLOCKS.blocks.map(block => block.type)).toContain(
      'world_emit_HasWind_GustedEvent',
    );
  });
});

describe('vector arithmetic', () => {
  // Gravity's step is the worked example: "add direction × strength × delta to
  // the velocity" could not be written at all before this block, and reads as
  // one sentence because either side may be a vector or a number.
  const value = (
    type: string,
    values: Record<string, string>,
    fields: Record<string, string> = {},
    leftCheck: string[] | null = ['Vector'],
  ) =>
    (
      generatorFor(type)(
        {
          getFieldValue: (name: string) => fields[name] ?? null,
          getInputTargetBlock: (name: string) =>
            name === 'A' && values.A
              ? {outputConnection: {getCheck: () => leftCheck}}
              : null,
        } as never,
        {
          valueToCode: (_b: unknown, name: string) => values[name] ?? '',
        } as never,
        {} as never,
      ) as [string, number]
    )[0];

  it('maps each operator to its component-wise method', () => {
    const ops = {
      ADD: 'add',
      SUBTRACT: 'subtract',
      MULTIPLY: 'multiply',
      DIVIDE: 'divide',
    };
    for (const [op, method] of Object.entries(ops)) {
      expect(value('world_vector_math', {A: 'v', B: 'w'}, {OP: op})).toBe(
        `v.${method}(w)`,
      );
    }
  });

  it('takes a number on either side, GLSL-style', () => {
    // `velocity × delta` — a scalar on the right needs nothing: the engine's
    // Vector methods broadcast it (core/Vector).
    expect(
      value('world_vector_math', {A: 'v', B: 'delta'}, {OP: 'MULTIPLY'}),
    ).toBe('v.multiply(delta)');
    // `2 × direction` — a scalar on the LEFT has no method to call, so it is
    // broadcast into a vector first. Same rule, other side.
    expect(
      value('world_vector_math', {A: '2', B: 'v'}, {OP: 'MULTIPLY'}, [
        'Number',
      ]),
    ).toBe('WorldLab.Vector.broadcast(2).multiply(v)');
  });

  it('defaults to adding when the operator is missing', () => {
    // A block deserialized without its field still has to generate something.
    expect(value('world_vector_math', {A: 'v', B: 'w'})).toBe('v.add(w)');
  });

  it('falls back to a zero vector rather than emitting nothing', () => {
    // An empty socket must still produce a Vector: `undefined.add(…)` would
    // take the game down on the first tick.
    expect(value('world_vector_math', {}, {OP: 'ADD'}, null)).toBe(
      'WorldLab.Vector.broadcast(new WorldLab.Vector(0, 0)).add(0)',
    );
  });

  it('still rotates, which is not arithmetic', () => {
    expect(value('world_vector_rotate', {VECTOR: 'v', DEGREES: '180'})).toBe(
      'v.rotate(180)',
    );
  });
});

describe('world_rgba block shape', () => {
  const rgbaBlock = () => {
    const block = DOMAIN_BLOCKS.find(b => b.type === 'world_rgba');
    if (!block) {
      throw new Error('no world_rgba block');
    }
    return block;
  };

  it('leads with a color swatch, then the four channels', () => {
    // The swatch is what the channels are working toward; reading it first is
    // the point. It is also where the presets live (rgbaPreview).
    const args = (rgbaBlock().args0 ?? []) as Array<{name?: string}>;
    expect(args.map(arg => arg.name)).toEqual(['PREVIEW', 'R', 'G', 'B', 'A']);
  });

  it('carries the extension that keeps the swatch and channels in step', () => {
    const names = (rgbaBlock().extensions ?? []).map(extension =>
      typeof extension === 'string' ? extension : extension.name,
    );
    expect(names).toContain(RGBA_PREVIEW_EXTENSION);
    // …and the one that seeds each channel with a slider.
    expect(names).toContain(VALUE_SHADOW_EXTENSION);
  });

  it('outputs what the stock color blocks actually output', () => {
    // Built and asked, rather than compared against a literal. A connection
    // check is a string equality, and asserting a literal is precisely what
    // failed to catch it when a spelling sweep changed our side and the test
    // together, leaving the picker unable to plug into its own socket:
    //
    //   Output Connection of "colour_picker" expected Color, found Color
    //
    // Reading it off the block we have to connect to cannot drift that way.
    installAllBlocks({});
    const workspace = new Blockly.Workspace();
    const picker = workspace.newBlock('colour_picker');

    expect(picker.outputConnection?.getCheck()).toEqual([rgbaBlock().output]);
  });

  it('offers exactly what an effect’s color socket checks for', () => {
    // The other half of the same equality. Both sides read one constant now,
    // and this is the assertion that says so.
    expect(rgbaBlock().output).toBe(COLOUR_CHECK);
    expect(paramSockets('vec3')[0].kind).toBe('color');
  });
});

describe('actor-placing block generators', () => {
  // These blocks read block.id and register imports on generator.definitions_
  // (which Blockly's finish() hoists), so they need richer fakes than `emit`.
  // `world_add_actor` reads its `DO` input via `statementToCode` — the fake
  // returns `body` for both that and the next chain.
  const run = (
    type: string,
    block: Record<string, unknown>,
    definitions: Record<string, string>,
    body: string,
  ) => {
    const nextBlock = body ? {} : null;
    return generatorFor(type)(
      {
        getFieldValue: (n: string) => block[n],
        id: block.id,
        getNextBlock: () => nextBlock,
      } as never,
      {
        definitions_: definitions,
        statementToCode: () => body,
        blockToCode: (b: unknown) => (b === nextBlock ? body : ''),
        // Blockly scenes a variable id to a safe identifier; the id here stands
        // in for one the workspace made.
        getVariableName: () => 'placed',
      } as never,
      {} as never,
    ) as string;
  };

  it('world_add_actor block-scopes the instance, using the block id as its id', () => {
    const defs: Record<string, string> = {};
    const code = run(
      'world_add_actor',
      {ACTOR: 'actors/coin', id: 'add-coin'},
      defs,
      'actor.set(X);\n',
    );
    expect(code).toBe(
      '{\nconst actor = world.addActor(ActorsCoin, "add-coin", "actors/coin", "main");\n' +
        'actor.set(X);\n}\n',
    );
    expect(defs['mod:actors/coin']).toBe(
      'import ActorsCoin from "actors/coin";',
    );
  });

  it('binds `actor` when no name was chosen, as every saved block expects', () => {
    // The compatibility case. A block saved before the field existed has no
    // NAMED value, and its body says `this actor` MEANING the new actor — so
    // the absence of state has to keep binding `actor`.
    const code = run(
      'world_add_actor',
      {ACTOR: 'actors/coin', id: 'add-coin'},
      {},
      '',
    );

    expect(code).toContain('const actor = world.addActor(');
  });

  it('binds the variable instead when one is named', () => {
    // Which is the whole point: `actor` is left alone, so the body's
    // `this actor` goes on meaning whatever encloses the block — the player
    // doing the placing, rather than the bullet being placed.
    const code = run(
      'world_add_actor',
      {ACTOR: 'actors/coin', id: 'add-coin', NAMED: 'named', VAR: 'v1'},
      {},
      '',
    );

    expect(code).toContain('const placed = world.addActor(');
    expect(code).not.toContain('const actor = world.addActor(');
  });
});

describe('world block generators', () => {
  // The world root reads its body from the next chain, like the actor root.
  const run = (
    type: string,
    block: Record<string, unknown>,
    definitions: Record<string, string>,
    body: string,
    // Value sockets, by input name — what `valueToCode` would return. An input
    // with no entry reads as '' (a socket emptied of its shadow).
    sockets: Record<string, string> = {},
    // `add effect`'s serialized parameter list, which its generator reads off
    // the block to know which sockets exist.
    effectParams?: unknown[],
  ) => {
    const nextBlock = body ? {} : null;
    return generatorFor(type)(
      {
        getFieldValue: (n: string) => block[n],
        id: block.id,
        getNextBlock: () => nextBlock,
        effectParams_: effectParams,
        effectKnob_: block.effectKnob_,
      } as never,
      {
        definitions_: definitions,
        statementToCode: () => body,
        blockToCode: (b: unknown) => (b === nextBlock ? body : ''),
        valueToCode: (_block: unknown, name: string) => sockets[name] ?? '',
      } as never,
      {} as never,
    ) as string;
  };

  it('the game’s prologue builds the world, named for the game', () => {
    const defs: Record<string, string> = {};
    // The id is derived from the name: spaces become underscores.
    expect(prologueOf('Platform World', defs)).toBe(
      'const world = new WorldLab.WorldBuilder({id: "Platform_World", name: "Platform World"});\n',
    );
    expect(defs['world_lab']).toBe(`import * as WorldLab from 'world-lab';`);
  });

  it('world_add_effect imports the .effect as data and applies it', () => {
    // The path is passed alongside the document because it is the effect's
    // identity: the driver registers one shader render node per path, so the
    // same effect on many actors is one compiled program.
    //
    // With the ACTOR socket empty the target is the bare identifier `actor` —
    // which is the template under `define actor` and the live actor inside a
    // handler. One block, both jobs; `addEffect` is on both objects.
    const defs: Record<string, string> = {};
    const code = run('world_add_effect', {EFFECT: 'effects/ripple'}, defs, '');
    expect(code).toBe('actor.addEffect("effects/ripple", EffectsRipple);\n');
    expect(defs['mod:effects/ripple']).toBe(
      'import EffectsRipple from "effects/ripple";',
    );
  });

  it('world_add_effect passes parameter values by parameter id', () => {
    // The sockets are built from the block's own serialized parameter list, so
    // the generator reads that same list to know what to emit.
    const defs: Record<string, string> = {};
    const code = run(
      'world_add_effect',
      {EFFECT: 'effects/ripple'},
      defs,
      '',
      {EPARAM_0_0: '0.05'},
      [{id: 'strength', name: 'strength', type: 'float', defaultValue: 0.02}],
    );
    expect(code).toBe(
      'actor.addEffect("effects/ripple", EffectsRipple, {"strength": 0.05});\n',
    );
  });

  it('world_add_effect falls back to a parameter default for an empty socket', () => {
    // A socket emptied of its shadow reads as '' — the declared default is what
    // the effect would have used anyway, so emit that rather than 0.
    const code = run(
      'world_add_effect',
      {EFFECT: 'effects/ripple'},
      {},
      '',
      {},
      [{id: 'strength', name: 'strength', type: 'float', defaultValue: 0.02}],
    );
    expect(code).toContain('{"strength": 0.02}');
  });

  it('world_add_effect passes a picture by file name, or none', () => {
    const picture = [
      {id: 'fill', name: 'fill', type: 'picture', defaultValue: 0},
    ];
    expect(
      run(
        'world_add_effect',
        {EFFECT: 'effects/pictureFill'},
        {},
        '',
        {EPARAM_0_0: '"stars.png"'},
        picture,
      ),
    ).toContain('{"fill": "stars.png"}');
    // Emptied: no picture, not the test picture the editor previews with.
    expect(
      run(
        'world_add_effect',
        {EFFECT: 'effects/pictureFill'},
        {},
        '',
        {},
        picture,
      ),
    ).toContain(`{"fill": ''}`);
  });

  it('world_add_effect gathers a vec2 into an array', () => {
    // A vec2 is a direction or an offset, not a color — it keeps its pair of
    // number sockets.
    const code = run(
      'world_add_effect',
      {EFFECT: 'effects/skew'},
      {},
      '',
      {EPARAM_0_0: '1', EPARAM_0_1: '0.5'},
      [{id: 'offset', name: 'offset', type: 'vec2', defaultValue: [0, 0]}],
    );
    expect(code).toContain('{"offset": [1, 0.5]}');
  });

  it('world_add_effect converts a vec3 color socket to shader floats', () => {
    // The socket holds a color block, which speaks `#rrggbb`; the uniform
    // wants three 0–1 floats. Converting in the generated code rather than in
    // the block is what lets any color block feed the socket.
    const defs: Record<string, string> = {};
    const code = run(
      'world_add_effect',
      {EFFECT: 'effects/tint'},
      defs,
      '',
      {EPARAM_0_0: "'#ff8800'"},
      [{id: 'color', name: 'color', type: 'vec3', defaultValue: [0, 0, 0]}],
    );
    expect(code).toContain(`{"color": WorldLab.rgb('#ff8800')}`);
    // …and the module it names has to be imported.
    expect(defs['world_lab']).toBe(`import * as WorldLab from 'world-lab';`);
  });

  it('world_add_effect takes a vec4 from its single color socket', () => {
    // Alpha rides in the value: `#rrggbbaa` from the picker, or the floats
    // `r g b a` produces.
    const code = run(
      'world_add_effect',
      {EFFECT: 'effects/tint'},
      {},
      '',
      {EPARAM_0_0: '[1, 0.5, 0, 0.25]'},
      [{id: 'color', name: 'color', type: 'vec4', defaultValue: [0, 0, 0, 1]}],
    );
    expect(code).toContain(`{"color": WorldLab.rgba([1, 0.5, 0, 0.25])}`);
  });

  it('world_color_alpha answers its color and opacity as one hex', () => {
    expect(run('world_color_alpha', {COLOUR: '#ff880040'}, {}, '')).toEqual([
      '"#ff880040"',
      0,
    ]);
  });

  it('world_add_effect falls back to the declared color as floats', () => {
    // An emptied color socket still has to produce the effect's own default.
    // Handed over as floats, not hex: `rgb`/`rgba` take either, and hex would
    // drop a vec4's alpha and quantize the rest for nothing.
    const code = run('world_add_effect', {EFFECT: 'effects/tint'}, {}, '', {}, [
      {id: 'color', name: 'color', type: 'vec3', defaultValue: [1, 0.5, 0]},
    ]);
    expect(code).toContain(`{"color": WorldLab.rgb([1, 0.5, 0])}`);
  });

  it('world_add_effect keeps a vec4 default’s alpha in the fallback', () => {
    const code = run('world_add_effect', {EFFECT: 'effects/tint'}, {}, '', {}, [
      {
        id: 'color',
        name: 'color',
        type: 'vec4',
        defaultValue: [1, 0.6, 0.6, 0.5],
      },
    ]);
    expect(code).toContain(`{"color": WorldLab.rgba([1, 0.6, 0.6, 0.5])}`);
  });

  it('world_add_effect emits a boolean parameter as true/false', () => {
    const code = run('world_add_effect', {EFFECT: 'effects/glow'}, {}, '', {}, [
      {id: 'on', name: 'on', type: 'bool', defaultValue: 1},
    ]);
    expect(code).toContain('{"on": true}');
  });

  it('world_add_effect omits the argument when the effect has no parameters', () => {
    const code = run('world_add_effect', {EFFECT: 'effects/ripple'}, {}, '');
    expect(code).toBe('actor.addEffect("effects/ripple", EffectsRipple);\n');
  });

  it('world_add_effect names the socket target when one is plugged in', () => {
    const defs: Record<string, string> = {};
    const code = run('world_add_effect', {EFFECT: 'effects/glow'}, defs, '', {
      ACTOR: 'actor',
    });
    expect(code).toBe('actor.addEffect("effects/glow", EffectsGlow);\n');
    expect(defs['mod:effects/glow']).toBe(
      'import EffectsGlow from "effects/glow";',
    );
  });

  it('world_add_effect passes explicit values alongside a socket target', () => {
    const code = run(
      'world_add_effect',
      {EFFECT: 'effects/glow'},
      {},
      '',
      {ACTOR: 'actor', EPARAM_0_0: '0.8'},
      [{id: 'bright', name: 'bright', type: 'float', defaultValue: 0.2}],
    );
    expect(code).toContain('{"bright": 0.8}');
  });

  it('world_add_effect targets whatever is in the ACTOR socket', () => {
    // A loop's touched actor, say — not just `this actor`.
    const code = run('world_add_effect', {EFFECT: 'effects/glow'}, {}, '', {
      ACTOR: 'touched',
    });
    expect(code).toBe('touched.addEffect("effects/glow", EffectsGlow);\n');
  });

  it('world_remove_effect needs only the path, so imports nothing', () => {
    const defs: Record<string, string> = {};
    const code = run(
      'world_remove_effect',
      {EFFECT: 'effects/glow'},
      defs,
      '',
      {
        ACTOR: 'actor',
      },
    );
    expect(code).toBe('actor.removeEffect("effects/glow");\n');
    expect(Object.keys(defs)).toEqual([]);
  });

  it('the runtime effect blocks emit nothing without a chosen effect', () => {
    expect(run('world_add_effect', {EFFECT: ''}, {}, '', {})).toBe('');
    expect(run('world_remove_effect', {EFFECT: ''}, {}, '', {})).toBe('');
  });

  it('world_remove_actor takes out whatever is in its socket', () => {
    // An instance, not a kind: the coin that was touched, the actor a loop is
    // looking at, `this actor`.
    expect(run('world_remove_actor', {}, {}, '', {ACTOR: 'touched'})).toBe(
      'world.removeActor(touched);\n',
    );
  });

  it('world_remove_actor falls back to this actor', () => {
    // The socket's shadow is `this actor`; an emptied socket still means the
    // actor whose handler this is.
    expect(run('world_remove_actor', {}, {}, '', {})).toBe(
      'world.removeActor(actor);\n',
    );
  });

  it('world_add_effect emits nothing when the project has no effects', () => {
    // The dropdown shows a "(none)" placeholder with an empty value; emitting
    // `actor.addEffect("", undefined)` would be a runtime error for a block the
    // learner has not finished filling in.
    const defs: Record<string, string> = {};
    expect(run('world_add_effect', {EFFECT: ''}, defs, '')).toBe('');
    expect(Object.keys(defs)).toEqual([]);
  });

  it('adds an effect to each place, by the engine call for that place', () => {
    const add = (PLACE: string) =>
      run('world_add_place_effect', {EFFECT: 'effects/flash', PLACE}, {}, '');
    expect(add('world')).toBe(
      'world.addEffect("effects/flash", EffectsFlash);\n',
    );
    expect(add('screen')).toBe(
      'world.addScreenEffect("effects/flash", EffectsFlash);\n',
    );
    // "This layer" is the engine's to find: the one the code runs in.
    expect(add('layer')).toBe(
      'world.addLayerEffect("effects/flash", EffectsFlash);\n',
    );
    expect(add('background')).toBe(
      'world.addBackgroundEffect("effects/flash", EffectsFlash);\n',
    );
    expect(add('layer:fog')).toBe(
      'world.addLayerEffect("effects/flash", EffectsFlash, undefined, "fog");\n',
    );
    expect(add('background:fog')).toBe(
      'world.addBackgroundEffect("effects/flash", EffectsFlash, undefined, "fog");\n',
    );
  });

  it('imports the effect it adds, and carries its settings', () => {
    const defs: Record<string, string> = {};
    const code = run(
      'world_add_place_effect',
      {EFFECT: 'effects/underwater', PLACE: 'background:fog'},
      defs,
      '',
      {EPARAM_0_0: '0.4'},
      [{id: 'murk', name: 'murk', type: 'float', defaultValue: 0.1}],
    );
    expect(code).toBe(
      'world.addBackgroundEffect("effects/underwater", EffectsUnderwater, {"murk": 0.4}, "fog");\n',
    );
    expect(defs['mod:effects/underwater']).toBe(
      'import EffectsUnderwater from "effects/underwater";',
    );
  });

  it('removes an effect from each place by its path alone', () => {
    const defs: Record<string, string> = {};
    const remove = (PLACE: string) =>
      run(
        'world_remove_place_effect',
        {EFFECT: 'effects/flash', PLACE},
        defs,
        '',
      );
    expect(remove('world')).toBe('world.removeEffect("effects/flash");\n');
    expect(remove('screen')).toBe(
      'world.removeScreenEffect("effects/flash");\n',
    );
    expect(remove('layer:fog')).toBe(
      'world.removeLayerEffect("effects/flash", "fog");\n',
    );
    expect(remove('background')).toBe(
      'world.removeBackgroundEffect("effects/flash");\n',
    );
    expect(Object.keys(defs)).toEqual([]);
  });

  describe('one knob of an effect', () => {
    const heading = {
      id: 'heading',
      name: 'heading',
      type: 'angle',
      defaultValue: 0,
    };
    const tint = {
      id: 'tint',
      name: 'tint',
      type: 'vec3',
      defaultValue: [1, 1, 1],
    };
    const offset = {
      id: 'offset',
      name: 'offset',
      type: 'vec2',
      defaultValue: [0, 0],
    };
    const glow = {
      id: 'glow',
      name: 'glow',
      type: 'vec4',
      defaultValue: [1, 1, 1, 0.5],
    };

    it('sets one on an actor, and on each place', () => {
      expect(
        run(
          'world_set_effect_knob',
          {EFFECT: 'effects/p', effectKnob_: heading},
          {},
          '',
          {EPARAM_0_0: '90'},
        ),
      ).toBe('actor.setEffectValue("effects/p", "heading", 90);\n');
      expect(
        run(
          'world_set_place_effect_knob',
          {EFFECT: 'effects/p', PLACE: 'layer:track', effectKnob_: heading},
          {},
          '',
          {EPARAM_0_0: '90'},
        ),
      ).toBe(
        'world.setPlaceEffectValue("layer", "effects/p", "heading", 90, "track");\n',
      );
      expect(
        run(
          'world_set_place_effect_knob',
          {EFFECT: 'effects/p', PLACE: 'screen', effectKnob_: heading},
          {},
          '',
        ),
      ).toBe(
        'world.setPlaceEffectValue("screen", "effects/p", "heading", 0);\n',
      );
    });

    it('hands a color over as floats and a point as a pair', () => {
      const defs: Record<string, string> = {};
      expect(
        run(
          'world_set_effect_knob',
          {EFFECT: 'effects/p', effectKnob_: tint},
          defs,
          '',
          {EPARAM_0_0: "'#ff0000'"},
        ),
      ).toBe(
        'actor.setEffectValue("effects/p", "tint", WorldLab.rgb(\'#ff0000\'));\n',
      );
      expect(defs['world_lab']).toBeDefined();
      expect(
        run(
          'world_set_place_effect_knob',
          {EFFECT: 'effects/p', PLACE: 'world', effectKnob_: offset},
          {},
          '',
          {EPARAM_0_0: '3', EPARAM_0_1: '4'},
        ),
      ).toBe(
        'world.setPlaceEffectValue("world", "effects/p", "offset", [3, 4]);\n',
      );
    });

    it('reads one, with its default to fall back on', () => {
      const read = (type: string, block: Record<string, unknown>) =>
        (
          generatorFor(type)(
            {
              getFieldValue: (n: string) => block[n],
              effectKnob_: block.effectKnob_,
            } as never,
            {definitions_: {}, valueToCode: () => ''} as never,
            {} as never,
          ) as unknown as [string, number]
        )[0];
      expect(
        read('world_effect_knob', {EFFECT: 'effects/p', effectKnob_: heading}),
      ).toBe('actor.effectValue("effects/p", "heading", 0)');
      expect(
        read('world_place_effect_knob', {
          EFFECT: 'effects/p',
          PLACE: 'background:track',
          effectKnob_: tint,
        }),
      ).toBe(
        'WorldLab.toHex(world.placeEffectValue("background", "effects/p", "tint", [1,1,1], "track"))',
      );
      // With its alpha, as the setter's swatch takes it.
      expect(
        read('world_effect_knob', {EFFECT: 'effects/p', effectKnob_: glow}),
      ).toBe(
        'WorldLab.toHexAlpha(actor.effectValue("effects/p", "glow", [1,1,1,0.5]))',
      );
      expect(
        read('world_place_effect_knob', {
          EFFECT: 'effects/p',
          PLACE: 'world',
          effectKnob_: offset,
        }),
      ).toBe(
        'new WorldLab.Vector(...world.placeEffectValue("world", "effects/p", "offset", [0,0]))',
      );
    });

    it('emits nothing without an effect or a knob', () => {
      expect(
        run(
          'world_set_effect_knob',
          {EFFECT: '', effectKnob_: heading},
          {},
          '',
        ),
      ).toBe('');
      expect(
        run(
          'world_set_place_effect_knob',
          {EFFECT: 'effects/p', PLACE: 'world'},
          {},
          '',
        ),
      ).toBe('');
    });
  });

  it('the place blocks emit nothing without a chosen effect', () => {
    for (const type of [
      'world_add_place_effect',
      'world_remove_place_effect',
    ]) {
      expect(run(type, {EFFECT: '', PLACE: 'world'}, {}, ''), type).toBe('');
    }
  });

  it('world_set_background names a whole image, never a cell', () => {
    // The sprite field can carry `coinSpin.png#3`; this one cannot. A backdrop
    // is stretched over the viewport, so a grid of it means nothing.
    expect(run('world_set_background', {BACKGROUND: 'cave.png'}, {}, '')).toBe(
      'world.setBackground("cave.png");\n',
    );
  });

  it('generates the four blocks of a layer’s background, and no foreground', () => {
    // A layer has one image slot: something in front of the actors is a layer
    // above them (specs/LAYERS_PLAN.md).
    const types = DOMAIN_BLOCKS.map(block => block.type);
    expect(types).toContain('world_set_background');
    expect(types).toContain('world_clear_background');
    expect(types).toContain('world_set_background_offset');
    expect(types).toContain('world_set_background_repeat');
    expect(types.filter(type => type.includes('foreground'))).toEqual([]);
  });

  it('takes an image away again, in the layer it was written in', () => {
    // The half that was missing: `set background to ⟨…⟩` put a sky up and
    // nothing took it down. An empty dropdown there is an unfinished block —
    // see the case below — so removing it had to be said out loud, the way
    // `stop music` is.
    expect(run('world_clear_background', {}, {}, '')).toBe(
      'world.setBackground(undefined);\n',
    );
  });

  it('slides a slot by a vector, naming the layer it is written in', () => {
    const code = generatorFor('world_set_background_offset')(
      {getFieldValue: () => null} as never,
      {
        valueToCode: () => 'new WorldLab.Vector(8, 0)',
      } as never,
      {} as never,
    ) as string;

    expect(code).toBe(
      'world.setBackgroundOffset(new WorldLab.Vector(8, 0));\n',
    );
  });

  it('defaults a slide to no movement rather than to nothing', () => {
    // An emptied socket is a vector of zero, not a syntax error.
    const code = generatorFor('world_set_background_offset')(
      {getFieldValue: () => null} as never,
      {valueToCode: () => ''} as never,
      {} as never,
    ) as string;

    expect(code).toBe(
      'world.setBackgroundOffset(new WorldLab.Vector(0, 0));\n',
    );
  });

  it('turns tiling on and off with a word rather than a boolean socket', () => {
    // Whether an image tiles is an authoring choice, not something a program
    // computes — so it reads `draw background ⟨tiled⟩`.
    const run = (value: string) =>
      generatorFor('world_set_background_repeat')(
        {getFieldValue: () => value} as never,
        {} as never,
        {} as never,
      ) as string;

    expect(run('true')).toBe('world.setBackgroundRepeat(true);\n');
    expect(run('false')).toBe('world.setBackgroundRepeat(false);\n');
  });

  it('world_set_background_color hands the color over as it arrived', () => {
    // Not through `WorldLab.rgb`, unlike an effect's color parameter: a uniform
    // needs floats, `setBackgroundColor` takes either, and converting here
    // would drop the alpha of an `r g b a` block on the way past.
    expect(
      run('world_set_background_color', {}, {}, '', {COLOR: "'#88ccff'"}),
    ).toBe("world.setBackgroundColor('#88ccff');\n");
    expect(
      run('world_set_background_color', {}, {}, '', {
        COLOR: '[1, 0.5, 0, 0.25]',
      }),
    ).toBe('world.setBackgroundColor([1, 0.5, 0, 0.25]);\n');
  });

  it('has one add/remove pair for every place that is not an actor', () => {
    const types = DOMAIN_BLOCKS.map(block => block.type);
    expect(types).toContain('world_add_place_effect');
    expect(types).toContain('world_remove_place_effect');
    expect(
      types.filter(type => /^world_(add|remove)_\w+_effect$/.test(type)),
    ).toEqual(['world_add_place_effect', 'world_remove_place_effect']);
  });

  it('keeps the ACTOR pair apart, because it takes a socket', () => {
    // An actor effect must be able to name the coin that was touched, or
    // `any ⟨Coin⟩`, and a dropdown cannot say either.
    const actorAdd = DOMAIN_BLOCKS.find(
      block => block.type === 'world_add_effect',
    ) as {args0: Array<{type: string; name: string}>};

    expect(actorAdd.args0.some(arg => arg.type === 'input_value')).toBe(true);
  });

  it('offers each of the World’s layers, and its background, as a place', () => {
    setWorldLayers([
      ['Track', 'track'],
      ['Main', 'main'],
    ]);
    try {
      expect(effectPlaceOptions()).toEqual([
        ['the world', 'world'],
        ['the screen', 'screen'],
        ['this layer', 'layer'],
        ['this layer’s background', 'background'],
        ['the Track layer', 'layer:track'],
        ['the Track layer’s background', 'background:track'],
        ['the Main layer', 'layer:main'],
        ['the Main layer’s background', 'background:main'],
      ]);
    } finally {
      setWorldLayers([]);
    }
  });

  it('the background blocks emit nothing before they are filled in', () => {
    // A "(none)" dropdown and an emptied socket both read as ''; emitting a
    // call with it would be a runtime error for a half-built block.
    expect(run('world_set_background', {BACKGROUND: ''}, {}, '')).toBe('');
    expect(run('world_set_background_color', {}, {}, '', {COLOR: ''})).toBe('');
  });

  it('declares an actor\u2019s animations on its kind, and plays its Main', () => {
    // Written from the actor's data (specs/ANIMATION_PLAN.md).
    setProjectGrids(
      {'coin.png': {type: 'sheet', cell: {width: 16, height: 16}}},
      {'coin.png': {width: 48, height: 16}},
    );
    const definitions: Record<string, string> = {};
    const code = animationsCode(
      {
        Main: {
          loop: true,
          tracks: {
            sprite: [{at: 0, value: 'coin.png#2'}],
            'effect:effects/glow': [{at: 0.5, value: true}],
          },
        },
      },
      {definitions_: definitions},
    );
    // A cell is resolved to its rectangle, as `set sprite`'s is…
    expect(code).toContain(
      '"value":{"sprite":"coin.png","cell":{"x":32,"y":0,"width":16,"height":16}}',
    );
    // …an effect a track switches on is imported, for its graph…
    expect(code).toContain('"effects/glow": {document: EffectsGlow}');
    expect(definitions['mod:effects/glow']).toBe(
      'import EffectsGlow from "effects/glow";',
    );
    // …and Main plays when the actor is made.
    expect(code).toContain('WorldLab.playAnimation(actor, "Main");');
    setProjectGrids({}, {});
    forgetImageSizes();
  });

  it('puts every rule the project holds in play, with no block for it', () => {
    // A file is not a thing a world opts into, it is a thing the project
    // HAS.
    // What made it safe to say is that a rule with no elected trait does
    // nothing, so gravity in a world with nothing falling costs a learner
    // nothing but used to cost them a row.
    setProjectRuleModules([
      ['input', 'rules/input'],
      ['gravity', 'rules/gravity'],
    ]);
    const defs: Record<string, string> = {};

    const code = prologueOf('Platform World', defs);

    expect(code).toContain('world.useRules([RulesInput]);');
    expect(code).toContain('world.useRules([RulesGravity]);');
    expect(defs['mod:rules/input']).toBe(
      'import RulesInput from "rules/input";',
    );
    expect(defs['mod:rules/gravity']).toBe(
      'import RulesGravity from "rules/gravity";',
    );
    setProjectRuleModules([]);
  });

  it('emits no rule the project does not hold', () => {
    // Delete the file and nothing is emitted — the world generator never
    // conjures a module the project has not got.
    const defs: Record<string, string> = {};

    const code = prologueOf('Platform World', defs);

    expect(code).not.toContain('useRules');
    expect(defs['mod:rules/input']).toBeUndefined();
  });
});

describe('the Look blocks', () => {
  it('are the engine’s look functions, by name', () => {
    expect(emit('world_make_size', {SIZE: 'large'}, {}, {ACTOR: 'me'})).toBe(
      'WorldLab.makeSize(me, "large");\n',
    );
    expect(emit('world_grow', {}, {}, {ACTOR: 'me'})).toBe(
      'WorldLab.grow(me);\n',
    );
    expect(emit('world_shrink', {}, {}, {ACTOR: 'me'})).toBe(
      'WorldLab.grow(me, false);\n',
    );
    expect(emit('world_turn', {WAY: 'left'}, {}, {ACTOR: 'me'})).toBe(
      'WorldLab.turnBy(me, "left");\n',
    );
    expect(emit('world_turn_toward', {WAY: 'up'}, {}, {ACTOR: 'me'})).toBe(
      'WorldLab.turnToward(me, "up");\n',
    );
    expect(emit('world_face', {WAY: 'left'}, {}, {ACTOR: 'me'})).toBe(
      'WorldLab.face(me, "left");\n',
    );
  });

  it('copy from another actor, or do nothing without one', () => {
    expect(emit('world_size_like', {}, {}, {ACTOR: 'me', OTHER: 'you'})).toBe(
      'WorldLab.makeSizeLike(me, WorldLab.one(you));\n',
    );
    expect(emit('world_turn_like', {}, {}, {ACTOR: 'me', OTHER: 'you'})).toBe(
      'WorldLab.turnLike(me, WorldLab.one(you));\n',
    );
    expect(emit('world_face_like', {}, {}, {ACTOR: 'me', OTHER: 'you'})).toBe(
      'WorldLab.faceLike(me, WorldLab.one(you));\n',
    );
    expect(emit('world_face_like', {}, {}, {ACTOR: 'me'})).toBe('');
  });

  it('ask a word of an actor', () => {
    expect(emitValue('world_is_size', {WORD: 'large'}, {ACTOR: 'me'})[0]).toBe(
      'WorldLab.sizeOfLook(me) === "large"',
    );
    expect(emitValue('world_is_turned', {WORD: 'up'}, {ACTOR: 'me'})[0]).toBe(
      'WorldLab.turnOf(me) === "up"',
    );
    expect(emitValue('world_is_facing', {WORD: 'left'}, {ACTOR: 'me'})[0]).toBe(
      'WorldLab.facingOf(me) === "left"',
    );
  });
});

describe('world_start_scene generator', () => {
  it('replaces the World’s scene with the one its socket names', () => {
    // By path or name: every scene is registered on the world, so nothing is
    // imported (specs/ONE_WORLD_PLAN.md).
    expect(emit('world_start_scene', {}, {}, {SCENE: '"scenes/level1"'})).toBe(
      'world.startScene("scenes/level1");\n',
    );
    expect(emit('world_start_scene', {}, {}, {SCENE: 'next'})).toBe(
      'world.startScene(next);\n',
    );
    expect(emit('world_start_scene', {}, {})).toBe('');
  });

  it('loads the next scene, and the current one again, with nothing to name', () => {
    expect(emit('world_start_next_scene', {}, {})).toBe(
      'world.startNextScene();\n',
    );
    expect(emit('world_restart_scene', {}, {})).toBe('world.restartScene();\n');
  });

  it('zooms a camera named, and the game’s own by a word', () => {
    expect(
      emit('world_set_camera_zoom', {}, {}, {CAMERA: 'cam', VALUE: '2'}),
    ).toBe('world.zoomCamera(cam, 2);\n');
    expect(emit('world_set_camera_zoom', {}, {})).toBe(
      'world.zoomCamera(undefined, 1);\n',
    );
    expect(emit('world_camera_zoom', {}, {}, {CAMERA: 'cam'})).toEqual([
      '(cam?.zoom ?? 1)',
      expect.any(Number),
    ]);
    expect(emit('world_zoom_game_camera', {ZOOM: '0.5'}, {})).toBe(
      'world.zoomCamera(world.gameCamera(), 0.5);\n',
    );
  });

  it('names only event hats as events', () => {
    // The add-an-event menu takes a `world_on_` type for a hat (`isEventHat`).
    const misnamed = (
      DOMAIN_BLOCKS as unknown as Array<Record<string, unknown>>
    )
      .filter(definition => String(definition.type).startsWith('world_on_'))
      .filter(
        definition =>
          'output' in definition || 'previousStatement' in definition,
      )
      .map(definition => definition.type);
    expect(misnamed).toEqual([]);
  });

  it('asks which scene the World is', () => {
    expect(emitValue('world_is_last_scene', {})[0]).toBe(
      'world.onLastWorldScene()',
    );
    expect(emitValue('world_scene_is', {}, {SCENE: '"scenes/level1"'})[0]).toBe(
      'world.worldSceneIs("scenes/level1")',
    );
    expect(emitValue('world_scene_is', {})[0]).toBe('false');
  });

  it('wears the scene its dropdown names, said by its path', () => {
    expect(emitValue('world_scene_name', {SCENE: 'scenes/level1'})[0]).toBe(
      '"scenes/level1"',
    );
    expect(emitValue('world_scene_name', {SCENE: NONE_VALUE})[0]).toBe('');
  });
});

describe('buildDomainPalette (project rule blocks)', () => {
  // A declarative project rule: a world `strength` property, and a
  // `Windblown` trait with a `gusted` event.
  const wind = parseRuleMeta(
    'rules/wind',
    JSON.stringify({
      type: 'rule',
      name: 'Has Wind',
      ability: 'Has Wind',
      properties: [
        {name: 'strength', type: 'number', access: 'writable', value: '0'},
      ],
      traits: [
        {
          name: 'Windblown',
          members: [
            {
              id: 'event-0',
              kind: 'event',
              parts: [{kind: 'label', text: 'gusted'}],
            },
          ],
        },
      ],
    }),
  )!;

  it('returns the built-in palette unchanged with no project rules', () => {
    const p = buildDomainPalette([]);
    expect(p.blocks).toBe(DOMAIN_BLOCKS);
    expect(p.toolbox).toBe(DOMAIN_TOOLBOX);
    expect(p.rootTypes).toBe(ROOT_BLOCK_TYPES);
  });

  it('extends the palette with a project rule’s blocks (collision-safe types)', () => {
    const {blocks, toolbox, rootTypes} = buildDomainPalette([wind]);
    const types = blocks.map(b => b.type);
    // Namespaced by the RULE, so two rules' same-named members cannot collide —
    // and a member keeps its block type if its rule's file is renamed.
    expect(types).toContain('world_set_HasWind_StrengthProperty');
    expect(types).toContain('world_get_HasWind_StrengthProperty');
    expect(types).toContain('world_on_HasWind_GustedEvent'); // project event hat
    // Built-ins are still present, namespaced the same way.
    expect(types).toContain('world_set_position'); // Spatial's, a hand-written one
    expect(types).toContain('world_get_Space_PositionProperty');
    // A toolbox category for the project rule, carrying its blocks.
    const cats = toolbox as Array<{name: string; blocks: string[]}>;
    expect(cats.find(c => c.name === 'Has Wind')?.blocks).toContain(
      'world_set_HasWind_StrengthProperty',
    );
    // The project event hat is a root (so the generator owns its next chain).
    expect(rootTypes.has('world_on_HasWind_GustedEvent')).toBe(true);
  });

  it('generates a project member’s codegen as an import from its module', () => {
    const {blocks} = buildDomainPalette([wind]);
    const setBlock = blocks.find(
      b => b.type === 'world_set_HasWind_StrengthProperty',
    )!;
    const defs: Record<string, string> = {};
    const code = setBlock.generator.javascript(
      {getFieldValue: () => ''} as never,
      {valueToCode: () => '5', definitions_: defs} as never,
      {} as never,
    );
    expect(code).toBe('world.set(HasWind_StrengthProperty, 5);\n');
    expect(defs['named:rules/wind:StrengthProperty']).toBe(
      'import {StrengthProperty as HasWind_StrengthProperty} from "rules/wind";',
    );
  });

  // A project rule whose members take parameters (declared via the params
  // mutator's `extraState`): a world action `Nudge(number amount, vector push)`
  // and an actor query `Near(actor other)`.
  const pushRule = parseRuleMeta(
    'rules/push',
    JSON.stringify({
      variables: [
        {id: 'a', name: 'amount', type: 'Number'},
        {id: 'b', name: 'push', type: 'Vector'},
        {id: 'c', name: 'other', type: 'Actor'},
      ],
      type: 'rule',
      name: 'Pushes',
      ability: 'Pushes',
      members: [
        {
          id: 'block-0',
          kind: 'block',
          parts: [
            {kind: 'label', text: 'Nudge'},
            {kind: 'param', type: 'number', var: 'a'},
            {kind: 'param', type: 'vector', var: 'b'},
          ],
        },
      ],
      traits: [
        {
          name: 'Pushable',
          members: [
            {
              id: 'block-1',
              kind: 'block',
              parts: [
                {kind: 'label', text: 'Near'},
                {kind: 'param', type: 'actor', var: 'c'},
              ],
              returns: 'boolean',
            },
          ],
        },
      ],
    }),
  )!;

  it('a project action’s call-site block passes all its params positionally', () => {
    // Registered as well as built: a member block whose rule the registry
    // cannot find generates nothing, which is how a deleted rule stops taking
    // the whole project down (`refResolves`). The editor does both together.
    registerProjectRules([pushRule]);
    const {blocks} = buildDomainPalette([pushRule]);
    const nudge = blocks.find(b => b.type === 'world_do_Pushes_NudgeAction')!;
    // Two params → two labeled sockets (AMOUNT, PUSH); both passed to `act`.
    const code = nudge.generator.javascript(
      {getFieldValue: () => ''} as never,
      {
        valueToCode: (_b: unknown, name: string) =>
          name === 'AMOUNT'
            ? '5'
            : name === 'PUSH'
              ? 'new WorldLab.Vector(1, 0)'
              : '',
        definitions_: {},
      } as never,
      {} as never,
    );
    expect(code).toBe(
      'world.act(Pushes_NudgeAction, 5, new WorldLab.Vector(1, 0));\n',
    );
  });

  it('a project actor-query block takes its param after the actor', () => {
    registerProjectRules([pushRule]);
    const {blocks} = buildDomainPalette([pushRule]);
    const near = blocks.find(b => b.type === 'world_query_Pushes_NearQuery')!;
    const [code] = near.generator.javascript(
      {getFieldValue: () => ''} as never,
      {
        valueToCode: (_b: unknown, name: string) =>
          name === 'ACTOR' ? 'actor' : name === 'OTHER' ? 'other' : '',
        definitions_: {},
      } as never,
      {} as never,
    ) as [string, number];
    expect(code).toBe('actor.query(Pushes_NearQuery, other)');
  });
});

describe('rule authoring blocks (`.rule` files)', () => {
  it('offers a Rule toolbox category of what only a body says', () => {
    // What a rule declares is its data, made in the Rule Editor
    // (specs/RULE_EDITOR_PLAN.md); its drawer holds what a body needs.
    const cats = DOMAIN_TOOLBOX as Array<{name: string; blocks: string[]}>;
    expect(cats.find(c => c.name === 'Rule')?.blocks).toEqual([
      'world_return',
      'world_step_delta',
    ]);
  });
});

// Blocks that call a method only `ActorBuilder` has must warn when they are
// placed where `actor` is the live instance instead — an event handler. The
// predicate is covered in extensions/__tests__/actorContext.test.ts; what is
// checked here is that the extension is actually attached to the blocks that
// need it, and to no others.
describe('builder-context warnings', () => {
  const extensionsOf = (type: string): string[] => {
    const block = DOMAIN_BLOCKS.find(b => b.type === type);
    if (!block) {
      throw new Error(`no domain block '${type}'`);
    }
    return (block.extensions ?? []).map(extension =>
      typeof extension === 'string' ? extension : extension.name,
    );
  };

  it('offers a Variables category, paired by flavour', () => {
    // Paired get/set per type rather than all-gets-then-all-sets: the question
    // a learner arrives with is "how do I keep a vector?", so both blocks for
    // a type should be together when they find it.
    //
    // …and the blocks that MAKE one first, which this drawer went without: a
    // getter and a setter were here and nothing declared a name, so the only
    // variables in the lab were the ones a loop bound and the ones a rule
    // took as parameters (`localDeclaration`).
    const variables = (
      DOMAIN_TOOLBOX as Array<{name: string; blocks: string[]}>
    ).find(c => c.name === 'Variables')?.blocks;
    expect(variables).toEqual([
      'world_let_number',
      'world_let_angle',
      'world_let_word',
      'world_let_boolean',
      'world_let_vector',
      // …and the same vector said as two numbers, which is what a PLACE is
      // easier to write (`world_let_position`).
      'world_let_position',
      'world_let_actor',
      'world_let_list',
      'variables_get_Number',
      'variables_set_Number',
      'variables_get_Boolean',
      'variables_set_Boolean',
      'variables_get_String',
      'variables_set_String',
      'variables_get_Vector',
      'variables_set_Vector',
      'variables_get_Actor',
      'variables_set_Actor',
      // …and a list, which is the flavour that arrived last and is last in the
      // drawer for it (specs/LISTS.md).
      'variables_get_List',
      'variables_set_List',
    ]);
  });

  it('leaves the actor getter in the Actor category too', () => {
    // Deliberate duplication: the `for each` loop binds an actor variable, and
    // reading it belongs beside the loop that made it as much as in Variables.
    const actor = (
      DOMAIN_TOOLBOX as Array<{name: string; blocks: string[]}>
    ).find(c => c.name === 'Actor')?.blocks;
    expect(actor).toContain('variables_get_Actor');
  });

  it('guards `remove effect`, which needs a live actor', () => {
    // `Actor.removeEffect` has no builder counterpart — un-declaring on a
    // template described once means nothing — so under `define actor`, where
    // `actor` is the builder, this would throw.
    expect(extensionsOf('world_remove_effect')).toContain(
      RUNTIME_ACTOR_EXTENSION,
    );
  });

  it('leaves `remove effect from the world` alone under `when this screen loads`', () => {
    // It was guarded there, on the grounds that un-declaring something
    // described once means nothing. That was true of a builder accumulating
    // state and false of one recording calls: `add effect` then `remove effect`
    // is a sequence, and replaying it leaves no effect.
    //
    // It still carries `worldContext`, which answers a different question —
    // whether `world` is bound to anything at all.
    expect(extensionsOf('world_remove_place_effect')).toContain(
      WORLD_CONTEXT_EXTENSION,
    );
  });

  it('does NOT guard the two blocks that load a scene, which the World does now', () => {
    // They were guarded, and for a true reason: `loadScene` instantiated
    // templates against a type registry the builder owned, and a World had no
    // `define` at all. Both moved to the World the day a scene had to be loaded
    // while the game runs — a menu over a game, in a handler — and the guard
    // would now warn a learner off the thing a lesson asks for.
    //
    // The same move `add actor` made below, for the same reason. What is left
    // on them is `worldContext` alone — the ordinary question of whether
    // `world` is bound — where `builderWorld` used to subsume it, so neither
    // block carries two warnings that say one thing.
    for (const type of ['world_start_scene']) {
      expect(extensionsOf(type), type).toContain(WORLD_CONTEXT_EXTENSION);
    }
  });

  it('guards `any ⟨kind⟩` only where `world` is unbound', () => {
    // Read as a value it compiles to `world.actors.ofType(…)`, so it needs a
    // `world` — caught in the editor rather than as a TypeError on a line the
    // learner never wrote. It does not fire on the case that made this block:
    // plugged into an event hat's subject socket it names the TEMPLATE and
    // touches no world, and a hat counts as binding one.
    expect(extensionsOf('world_actor_kind')).toContain(WORLD_CONTEXT_EXTENSION);
  });

  it('lets the actor-reading blocks sit under `when this screen loads`', () => {
    // `start scene` then `set actor to follow ⟨camera⟩` ← `first actor of type
    // ⟨Player⟩` is the program this is for. It warned before, correctly: the
    // builder had no `actors`, so the call was a TypeError. It has them now —
    // it hands back the actors of the world it is describing — so the warning
    // would be about a program that works, which is worse than none.
    for (const type of [
      'world_actor_kind',
      'world_all_actors',
      'world_remove_actor',
      'world_remove_place_effect',
    ]) {
      expect(extensionsOf(type), type).not.toContain('world_needs_live_world');
    }
  });

  it('leaves `add effect` alone, because `addEffect` exists on both', () => {
    // The same reasoning as the `set` blocks below, and the reason there is no
    // separate `use effect`: `ActorBuilder.addEffect` and `Actor.addEffect`
    // agree, so this one block is valid as a template default AND at runtime.
    // Guarding it either way would warn about correct programs.
    const names = extensionsOf('world_add_effect');
    expect(names).not.toContain(RUNTIME_ACTOR_EXTENSION);

    const worldNames = extensionsOf('world_add_place_effect');
    // …but `world` must still be bound to something.
    expect(worldNames).toContain(WORLD_CONTEXT_EXTENSION);
  });

  it('leaves the `set` blocks alone, because `set` exists on both', () => {
    // `set sprite` and `set position` emit `target.set(Property, value)`, and
    // both `ActorBuilder` and `Actor` have `set`. They are legitimately valid
    // as a template default AND at runtime, so a guard here would warn about
    // correct programs.
    for (const type of ['world_set_sprite', 'world_set_position']) {
      const names = extensionsOf(type);
      expect(names).not.toContain(RUNTIME_ACTOR_EXTENSION);
    }
  });
});

describe('what an actor list’s source socket wears', () => {
  // `all actors` is almost never the list somebody wanted; it was the default
  // because it was the only list there was. `any ⟨Coin ▾⟩` is one dropdown
  // click from what a learner meant, where a learner is the one holding it.
  const LIST_BLOCKS = [
    'world_for_each',
    'world_filter_actors',
    'world_actors_within',
    'world_ordered_actors',
    'world_extreme_actor',
  ];

  /** A stand-in workspace holding one top block of the given type. */
  const workspaceWith = (type: string) => {
    const workspace = {getTopBlocks: () => (type === 'world' ? [] : [{type}])};
    if (type === 'world') {
      markCode(workspace as never, 'game');
    }
    return workspace as never;
  };

  const sourceShadow = (blockType: string, rootType: string) => {
    const entry = shadowsFor(blockType)?.find(s => s.name === 'SOURCE');
    return shadowFor(entry!.shadow, {
      workspace: workspaceWith(rootType),
    } as never);
  };

  it('offers a kind to pick from in the game’s code or an actor file', () => {
    for (const type of LIST_BLOCKS) {
      expect(sourceShadow(type, 'world')).toEqual({
        type: 'world_actor_kind',
      });
      expect(sourceShadow(type, 'world_actor')).toEqual({
        type: 'world_actor_kind',
      });
    }
  });

  it('offers every actor in a rule, which may not name a kind', () => {
    // Not a preference: a rule is generic over the actors that elect its
    // traits, and the dropdown there would offer a rule author precisely the
    // thing they must not name (specs/ACTOR_LISTS.md).
    // A rule's body is in a workspace marked as a rule's (`markCode`).
    const rule = {getTopBlocks: () => []};
    markCode(rule as never, 'rule');
    for (const type of LIST_BLOCKS) {
      const entry = shadowsFor(type)?.find(s => s.name === 'SOURCE');
      expect(shadowFor(entry!.shadow, {workspace: rule} as never)).toEqual({
        type: 'world_all_actors',
      });
    }
  });

  it('world_any_actor asks the engine for a random one', () => {
    const [code] = generatorFor('world_any_actor')(
      {getFieldValue: () => '', getInputTargetBlock: () => null} as never,
      {valueToCode: () => ''} as never,
      {} as never,
    ) as unknown as [string, number];

    expect(code).toBe('WorldLab.anyOf(world.actors)');
  });

  it('leaves the wrapping blocks on `all actors`', () => {
    // What goes in these is almost always another list block rather than a
    // kind, so the shadow is replaced by a drag either way and the broader
    // default costs nothing.
    for (const type of [
      'world_first_actor',
      'world_any_actor',
      'world_take_actors',
    ]) {
      const entry = shadowsFor(type)?.find(s => s.name === 'SOURCE');
      expect(entry?.shadow).toEqual({type: 'world_all_actors'});
    }
  });
});

describe('a vector and its polar halves', () => {
  // Nothing turned a direction into an angle before these — no arctangent, no
  // angle-of-a-vector — so `turn to face ⟨actor⟩` could not be written at all
  // and the Steering rule shipped without it.
  it('world_vector_length asks how long', () => {
    expect(emitValue('world_vector_length', {}, {VECTOR: 'v'})[0]).toBe(
      'v.length()',
    );
  });

  it('world_vector_direction asks which way', () => {
    expect(emitValue('world_vector_direction', {}, {VECTOR: 'v'})[0]).toBe(
      'v.angle()',
    );
  });

  it('world_vector_from_angle makes one from the two', () => {
    // Length then angle, because that is the order the sentence wants — "5 in
    // direction 90" — while the engine takes the angle first.
    expect(
      emitValue('world_vector_from_angle', {}, {LENGTH: '5', DEGREES: '90'})[0],
    ).toBe('WorldLab.Vector.fromAngle(90, 5)');
  });

  it('stands in for an empty socket rather than emitting nothing', () => {
    // An unplugged vector socket is `(0, 0)`, as the sibling vector blocks
    // already treat one; an unplugged length is 1, so the block answers a
    // direction rather than a point.
    expect(emitValue('world_vector_length')[0]).toBe(
      'new WorldLab.Vector(0, 0).length()',
    );
    expect(emitValue('world_vector_from_angle')[0]).toBe(
      'WorldLab.Vector.fromAngle(0, 1)',
    );
  });
});

describe('the pointer, from a file that is not a rule', () => {
  /**
   * `mouse position` has to be reachable from an `.actor`.
   *
   * It was defined for every file and LISTED only in the Engine category,
   * which a `.rule` gets and an `.actor` does not — so "the pointer is a place
   * you can ask for" was a true sentence a learner could not act on, and
   * `input/mouse`, written to teach the click that lands on you AND the place
   * you can ask for, taught the half that was reachable.
   */
  const mouseCategories = (
    options: Parameters<typeof buildDomainPalette>[1],
  ) => {
    const meta = parseRuleMeta('rules/mouse', mouseRule)!;
    const palette = buildDomainPalette([meta], options);
    const named = (name: string) =>
      (palette.toolbox as Array<{name: string; blocks: string[]}>).find(
        category => category.name === name,
      )?.blocks ?? [];
    return {mouse: named('Mouse'), engine: named('Engine')};
  };

  it('lists it in the Mouse drawer of an actor file', () => {
    const {mouse, engine} = mouseCategories({fileKind: 'actor'});

    // The drawer the rule's own events are in, which is where somebody who has
    // just been told a click landed on them will look next.
    expect(mouse).toContain('world_mouse_position');
    // …and it is still the only place an `.actor` can find it.
    expect(engine).toEqual([]);
  });

  it('does not mint a second block to do it', () => {
    // A LISTING. One type, in two drawers for whoever is writing the rule
    // itself — not a rule-declared `where the pointer is` that would be the
    // same question in other words. The Engine drawer belongs to the file
    // being EDITED as a rule (`ownRuleModule`), which is what an `.actor`
    // never is.
    const {mouse, engine} = mouseCategories({
      fileKind: 'rule',
      ownRuleModule: 'rules/mouse',
    });

    expect(mouse).toContain('world_mouse_position');
    expect(engine).toContain('world_mouse_position');
    expect(
      buildDomainPalette([parseRuleMeta('rules/mouse', mouseRule)!], {
        fileKind: 'actor',
      })
        .blocks.map(block => block.type)
        .filter(type => type.includes('mouse_position')),
    ).toEqual(['world_mouse_position']);
  });
});

describe('a dropdown with a way in', () => {
  /**
   * The import row is LAST, and never the only row.
   *
   * A fresh block takes its first option as its value, so a list whose one
   * entry opens a dialog hands the block a dialog for a value — and a saved
   * block whose file was deleted falls back to the same place. The sound,
   * effect and background dropdowns say this in their own headers; `set sprite`
   * filtered its placeholder out instead, so an empty project met a
   * `set sprite ⟨(import…)⟩`.
   */
  it('names what the project has not got before offering to import', () => {
    const setSprite = DOMAIN_BLOCKS.find(
      block => block.type === 'world_set_sprite',
    );
    const field = setSprite?.args0?.find(
      arg => (arg as {name?: string}).name === 'SPRITE',
    ) as {options?: () => Array<[unknown, string]>} | undefined;
    const rows = field?.options?.() ?? [];

    // No project sprites are registered in this file, so this is the empty
    // case — the one a learner opening a new project sees.
    expect(rows.map(([label]) => String(label))).toEqual([
      '(no sprites yet)',
      '(import…)',
    ]);
    expect(rows[0][1]).toBe('');
  });
});
