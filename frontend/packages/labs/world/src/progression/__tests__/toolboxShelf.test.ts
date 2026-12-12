// What a gated lesson offers, and the one way gating can go badly wrong.
//
// Hiding blocks is easy; hiding a block a lesson tells the learner to add is a
// trap that looks exactly like a gate. So the table below says, for each lesson
// written so far, which blocks its instructions ask the learner to REACH FOR —
// and the test insists every one of them is in the toolbox at that point.
//
// The table is written by hand and read from the instructions, because nothing
// else knows: a lesson's starting project does not contain the blocks the
// lesson asks for, and its solved project is a thing only a test has.

import {describe, expect, it} from 'vitest';

import type {ActorData} from '../../actors/actorData';
import {buildDomainPalette, pathSlug} from '../../blockly/domainBlocks';
import {projectOwnMetas, projectRuleMetas} from '../../blockly/projectModules';
import {clickableNames, placeNamed} from '../../callouts/places';
import {refFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {TILES} from '../catalogue';
import {GRANTED_BY, tile} from '../index';
import {LESSONS} from '../lessons';
import {holds as heldBy, shelfKeys} from '../shelf';
import {shelvedToolbox, EARNED_BLOCKS} from '../toolboxShelf';
import type {TileId} from '../types';

/**
 * The blocks each lesson tells the learner to go and find.
 *
 * NOT everything a solved project contains — the starter's own blocks are
 * already on screen, and a block in a rule's drawer was never gated. These are
 * the ones the instructions send somebody to the toolbox for.
 */
const ASKS_FOR: Partial<Record<TileId, readonly string[]>> = {
  // Told on the scene (specs/PILOT_PLAN.md): the second Hero is a click, and
  // the one block the lesson reaches for is already on screen in the Hero's
  // file, where its picture is changed.
  'origin/first-world': [],
  // Elected by a tick in Enhance; the rows it wrote are read and moved, and
  // nothing is fetched.
  'input/arrows': [],
  // …and step five, which writes what the event carried rather than a word of
  // the learner's — the same block either way, since it takes a value and
  // wears a text shadow (`domainBlocks.worldPrint`).
  'input/press': ['world_print', 'world_event_value'],
  'input/mouse': ['world_print'],
  'input/two-hands': [],
  'motion/speed': [],
  // Two ticks in Enhance, then the blocks half: a hat of the Gravity rule's,
  // which nothing gates, and something to say in it.
  'motion/gravity': ['world_on_Gravity_StopsFallingEvent', 'world_print'],
  'motion/force': [],
  'motion/units': [],
  'motion/drag': [],
  'motion/tween': ['world_play_tween_here', 'world_set_position'],
  'logic/if': [
    'controls_if',
    'logic_compare',
    'world_get_Space_PositionProperty',
  ],
  'logic/collision': ['world_print'],
  'logic/and-or': ['logic_operation', 'world_get_Space_PositionProperty'],
  'look/sprite': ['world_set_sprite'],
  'place/position': ['world_set_position', 'world_random_place', 'math_number'],
  'logic/kinds': [
    'controls_if',
    'world_is_a',
    'world_object_actor',
    'world_print',
  ],
  // The two Memory lessons need numbers and arithmetic, which are Place's
  // lesson on a branch they never touch — so those tiles OFFER them, and these
  // two rows are what says an offer reaches the toolbox as a grant does.
  'memory/variable': [
    'variables_set_Number',
    'variables_get_Number',
    'math_number',
    'math_arithmetic',
  ],
  'memory/many': ['world_for_each', 'world_all_actors', 'world_set_sprite'],
  // The drawer this lesson grants, and the words the learner types into the
  // literal.
  'memory/lists': [
    'lists_create_with',
    'world_for_each_word',
    'variables_set_List',
    'variables_get_List',
    'text',
  ],
  'memory/world-state': ['world_as_text', 'text'],
  'memory/actor-state': [],
  'memory/score': ['world_print', 'math_number'],
  'look/drawing': ['math_arithmetic'],
  'look/background': [
    'world_set_background',
    'world_set_background_repeat',
    'world_set_background_offset',
    'world_vector',
  ],
  'look/animation': [
    'world_play_animation',
    'world_stop_animation',
    'world_reset_animation',
  ],
  'look/effect': ['world_add_effect', 'world_add_place_effect'],
  'look/knob': ['world_set_effect_knob', 'world_effect_knob'],
  'place/edges': [],
  'place/scene': [],
  // Both made in the scene editor's camera inspector, which asks for no block.
  'place/camera': [],
  'place/camera-feel': [],
  // In a PLACEMENT's workspace, which is the scene editor's third view: the hat
  // is the Mouse rule's and `the ⟨…⟩` is what the tile grants. `set text of`
  // is the Label's own, minted from its file and gated by nothing
  // (`toolboxShelf.generatedElsewhere`), so it is not a thing to list.
  'place/script': ['world_on_Mouse_IsClickedWithEvent', 'world_placement'],
  // Nothing from the toolbox: the lesson is done in the scene editor's layer
  // strip, and no toolbox offers a block that defines a layer.
  'place/layers': [],
  'platformer/jump': [],
  'platformer/jetpack': [
    // The release is the half of the switch the lesson before it never
    // needed: a jump is a press and nothing else.
    'world_on_Input_ReleasesEvent',
  ],
  // Two traits, from Enhance Actor, and nothing else: the control scheme is a
  // trait, so the four handlers a project would otherwise write are not
  // written. A trait is the panel's, not the toolbox's
  // (specs/ACTORS_AS_DATA_PLAN.md, step 7), as in every lesson below.
  'platformer/ladders': [],
  // Four traits and one number: everything the lesson asks for is in the
  // panel or in the rule's own drawer.
  'platformer/surfaces': [],
  'platformer/enemies': [],
  // Only the traits: naming what to hunt reuses the value block the
  // starter's chaser already has on screen. `first actor in` is unlocked on
  // another branch, so a lesson that sent somebody for one would be asking
  // for a block they have not got.
  'platformer/hunter': [],
  'platformer/flier': [],
  'platformer/pads': [],
  'platformer/walls': [],
  'platformer/digging': [],
  'platformer/ground': [],
  'platformer/pickups': ['world_print'],
  'platformer/hazards': ['world_print'],
  'arcade/bounce': [],
  'arcade/paddle': [],
  'arcade/zap': [],
  'arcade/bricks': [
    'controls_if',
    'logic_compare',
    'world_count_of_kind',
    'world_all_actors',
  ],
  'arcade/waves': ['math_arithmetic'],
  'story/text': ['world_add_actor', 'world_set_position'],
  'story/reveal': ['world_add_trait'],
  'story/script': [
    'world_add_trait',
    'controls_if',
    'logic_compare',
    'math_number',
  ],
  'story/choice': ['controls_if', 'logic_compare', 'world_object_actor'],
  'story/scene': [
    'world_set_sprite',
    'world_set_background',
    'world_set_music',
  ],
  // The three rows a form's order is set with, and nothing else: the fields
  // and the rule arrive placed and elected, so what the lesson asks for is the
  // property, the actor to hang it on, and a number to put in it.
  'story/screen': ['world_show_screen'],
  'story/watch': [
    'world_on_Health_IsDamagedEvent',
    'world_get_Health_HealthProperty',
    'world_get_Health_MostHealthProperty',
    'world_subject_actor',
    'math_arithmetic',
  ],
  'story/form': [
    'world_set_TabNavigation_TabOrderProperty',
    'world_this_actor',
    'math_number',
  ],
  'simulation/many': [
    'controls_repeat_ext',
    'world_print',
    'world_count_actors',
  ],
  'simulation/steering': [],
  // A Making lesson is spent in a `.rule` file, whose palette is the rule
  // author's rather than the world's — the toolbox this table checks is the
  // world's, and what the learner reaches for there is the generated setter,
  // which no gate can hide (`toolboxShelf`, "what the project mints").
  'making/property': [],
  // Both Making lessons so far are spent in a `.rule`, whose palette is the
  // rule author's rather than the world's.
  'making/change': [],
  'making/trait': [],
  'making/rule': [],
  'making/read': [],
  'making/block': [],
  'puzzle/grid': [],
  'puzzle/push': [],
  'puzzle/turns': [],
  // Not `any ⟨Dot⟩`: the new block's source socket wears one already, so the
  // one trip to the toolbox is for the block itself.
  'simulation/neighbors': ['world_actors_within'],
  // One block and the value it wears: `scene ⟨…⟩` is the shadow in its socket,
  // and `the ⟨Viewport⟩` is the kind block every handler here already uses.
  'adventure/rooms': ['world_start_scene'],
  'adventure/keys': [
    'controls_if',
    'world_object_actor',
    'world_remove_actor',
    'text',
  ],
  // Only the declaration: the getter it mints does not exist until the
  // property does, so it cannot be in a toolbox built from the starter.
  'simulation/dials': [],
  'simulation/emergent': [
    'world_set_Physics_VelocityProperty',
    'world_get_Physics_VelocityProperty',
    'world_vector_math',
    'world_query_Steering_FromTowardOverQuery',
    'world_query_Steering_DistanceFromToQuery',
  ],
  // Nothing but the number: the kind is picked on the hat, so the two handlers
  // are a hat and one block each.
  'puzzle/goal': ['math_number'],
  'puzzle/undo': ['world_on_Input_PressesEvent'],
  'adventure/world': ['world_set_background', 'world_set_background_repeat'],
  'adventure/people': ['world_add_trait'],
  'adventure/errand': ['math_arithmetic', 'world_count_of_kind'],
  'platformer/level': [
    'controls_if',
    'world_is_a',
    'world_object_actor',
    'world_print',
  ],
};

/** Every tile on the shortest way to this one, itself excluded. */
const before = (id: TileId): TileId[] => {
  const done: TileId[] = [];
  const walk = (at: TileId) => {
    for (const need of tile(at).requires) {
      if (!done.includes(need)) {
        walk(need);
        done.push(need);
      }
    }
  };
  walk(id);
  return done;
};

/**
 * The toolbox a learner sees while doing a lesson, having done its run-up.
 *
 * Across BOTH kinds of tab the lesson opens: the world, and the actors it
 * places, each a file of its own. An instruction that says "under define
 * actor ⟨Hero⟩" sends the learner to the Hero's tab, whose toolbox is an
 * actor file's — `each frame` is offered there and not in the world's.
 */
const offeredAt = (id: TileId): Set<string> => {
  const files = projectFiles(LESSONS[id]!.source);
  // The run-up done, and this lesson open — which is what lends a learner the
  // block their own instructions send them to find (`shelfKeys`).
  const keys = shelfKeys(new Set(before(id)), id);
  const granted = new Set(GRANTED_BY.keys());
  const offered = new Set<string>();
  // …and a placement's workspace, for a lesson that opens on the scene: the
  // scene editor's Script view has a palette of its own, and only such a
  // lesson sends anybody there.
  const onTheScene = LESSONS[id]!.levelData?.worldView === 'scene';
  const kinds: Array<'screen' | 'actor' | 'placement'> = [
    'screen',
    'actor',
    ...(onTheScene ? (['placement'] as const) : []),
  ];
  for (const fileKind of kinds) {
    const {toolbox} = buildDomainPalette(projectRuleMetas(files), {fileKind});
    const shown = shelvedToolbox(toolbox, {
      holds: unlock => heldBy(keys, granted, unlock),
    }) as {blocks?: unknown[]}[];
    for (const category of shown) {
      for (const item of category.blocks ?? []) {
        const type =
          typeof item === 'string' ? item : (item as {type?: string}).type;
        if (typeof type === 'string') {
          offered.add(type);
        }
      }
    }
  }
  return offered;
};

const written = Object.keys(LESSONS) as TileId[];

describe.each(written)('the %s lesson', id => {
  it('offers every block a Show me in it points at', () => {
    // A pointer at a block the toolbox does not hold is refused by the
    // toolbox and says only its words (`blockly/revealInToolbox`) — which is
    // right for a learner looking round, and wrong for a lesson's own step.
    const offered = offeredAt(id);
    for (const name of clickableNames(LESSONS[id]!.instructions)) {
      // Read off the place, which is what parses `@Hero` and the rest.
      for (const step of placeNamed(name)?.reveals ?? []) {
        if (step.kind === 'toolbox' && step.block) {
          expect(offered.has(step.block), `${id} points at ${name}`).toBe(true);
        }
      }
    }
  });

  it('offers every block its instructions send you to find', () => {
    const asked = ASKS_FOR[id];
    expect(asked, `${id} is not in ASKS_FOR`).toBeDefined();
    const offered = offeredAt(id);
    for (const type of asked ?? []) {
      expect(offered.has(type), `${id} asks for ${type}`).toBe(true);
    }
  });
});

describe('a gated first lesson', () => {
  // The number this whole mechanism exists for. Ungated it is twelve drawers
  // and a hundred and fifty-seven blocks, on a screen whose own detail pane
  // says the lesson unlocks the Actor drawer.
  //
  // TWENTY-FOUR NOW, AND THE DAY HAS COME. The Viewport's `shows a scene` hat
  // took it from twenty-three, and of the twenty-four, FOURTEEN are a
  // foundation rule's own blocks — eight of them the Viewport's — because
  // `generatedElsewhere` exempts every rule's generated blocks from gating
  // except Space's and Appearance's, which is the pair that were built in when
  // it was written. Viewport, Boxed and Styled are built in the same way and
  // for the same reason, and the exemption has never been extended to them.
  //
  // The fix is the one the test below has predicted since the second drift:
  // treat every built-in rule as Space and Appearance are treated, so their
  // blocks are EARNED — and then say which tile teaches `set width` and which
  // teaches a Viewport's scene, since a block nobody grants is one nobody can
  // reach (`shelfCoverage`). That is curriculum, and not a change to make from
  // the tail of a camera event; the number is raised by one here and the
  // decision is recorded (specs/SPACE_CAMERAS_PLAN.md, step 12).
  //
  // TWENTY-EIGHT, three commits later. `mirrors the world` and `mirrors` on
  // the Viewport (specs/MIRRORING_PLAN.md) are two more properties on a
  // foundation rule, which is four more ungated blocks, which is the whole
  // mechanism this test was written to defend now more than half swallowed by
  // one rule nobody has taught. The number is raised again and the note is
  // not softened: the first lesson's screen says it unlocks the Actor drawer
  // and shows eighteen blocks that are not that.
  // …and then six more, when the lessons became screens: the Viewport a
  // screen shows its level through requires Camera Follow and Camera
  // Confined, so that it can be aimed from its inspector, and each rule's
  // properties are ungated blocks (specs/LESSONS_AS_SCREENS_PLAN.md).
  it('is small enough to read', () => {
    const offered = offeredAt('origin/first-world');
    expect(offered.size).toBeLessThan(35);
  });

  it('and nine of what it offers are a FOUNDATION rule’s own blocks', () => {
    // Which is where the number above actually comes from, and is worth
    // asserting rather than leaving as a surprise. A rule's own property
    // blocks are never gated — that is deliberate, and it is what lets a
    // project reach `set width` on a kind it just gave a box — but the
    // foundation rules are in play in EVERY world, so their getters and
    // setters are in play in every lesson, including the one whose detail
    // pane says it unlocks the Actor drawer.
    //
    // Nine, then eleven, then thirteen, then seventeen, then sixteen, then
    // fourteen, then nine. `Has a Style` is the fourth foundation trait and
    // cost two (specs/STYLES_PLAN.md); a Viewport's `shows through` cost two
    // the same way (specs/SPACE_CAMERAS_PLAN.md); its `mirrors the world` and
    // `mirrors` cost four and went with one World, a Scroll View's `scroll`
    // and `content` cost three, a Viewport's `scene` gave back two when the
    // Main Screen took it, and its `scroll`, `content` and `shows through`
    // gave back five when it kept one camera (specs/ONE_WORLD_PLAN.md).
    // Nobody chose any of them and nothing is broken by them; the day it
    // matters, the fix is to gate a foundation rule's blocks with the trait
    // that elects them, which is a curriculum decision rather than a styling,
    // a camera or a mirroring one.
    //
    // THE NUMBER DRIFTING TWICE IS THE ARGUMENT FOR THAT FIX. Each property a
    // foundation rule gains is two more blocks in the first lesson, and the
    // test above — the one that says the lesson is small enough to read — is
    // the one that will fail eventually.
    const foundation = [...offeredAt('origin/first-world')].filter(type =>
      /^world_(get|set)_(Boxed|Styled|Viewport|Scrolling)_/.test(type),
    );
    expect(foundation).toHaveLength(9);
  });

  it('is not so small the lesson cannot be done', () => {
    // The lesson places a second Hero, so `add actor` has to be there; the
    // Hero's own file offers `define actor`, which is the other half.
    const offered = offeredAt('origin/first-world');
    expect(offered.has('world_add_actor')).toBe(true);
  });
});

describe('the earned set', () => {
  // A rule's blocks are never gated: a project that HOLDS Gravity has Gravity's
  // blocks, earned or not, because a lesson may hand you anything (an edge
  // means readiness, not possession). No tile grants a rule's blocks one by
  // one, so no rule drawer can become earned — this says so.
  it('holds no block a project rule generates', () => {
    const generated = [...EARNED_BLOCKS].filter(type =>
      /^world_(do|get|set|on|query|emit)_[A-Z]/.test(type),
    );
    // Space and Appearance only: the engine's own two rules, which every
    // project has, and whose `set position` and `set sprite` are core
    // vocabulary rather than a mechanic anybody opted into.
    expect(generated.every(type => /_(Space|Appearance)_/.test(type))).toBe(
      true,
    );
  });

  // …and the catalogue is still allowed to SAY it grants one, because that is
  // what a learner reads. `arcade/bounce` unlocks "the bounciness property";
  // it simply does not gate the drawer that property lives in.
  it('lets a tile still name one as an unlock', () => {
    const named = TILES.flatMap(t =>
      t.unlocks
        .filter(u => u.kind === 'block')
        .map(u => (u as {type: string}).type),
    );
    expect(named).toContain('world_set_SolidBodies_BouncinessProperty');
    expect(EARNED_BLOCKS.has('world_set_SolidBodies_BouncinessProperty')).toBe(
      false,
    );
  });
});

describe('a property the learner just declared', () => {
  // Its get and set are minted from the declaring file and the name
  // typed into the block, so no tile can grant them and nothing knows them
  // ahead of time — and they land in the Actor drawer, which IS earned. Gated
  // by the ordinary rule they would be hidden the moment they appeared, which
  // is the one thing a lesson about declaring properties cannot survive.
  const declaring = (id: TileId, path: string, root: string): Set<string> => {
    const files = {...projectFiles(LESSONS[id]!.source)};
    const written = files[path];
    // A screen declares its values as data, as its inspector writes them
    // (`screenData`).
    if (path.endsWith('.screen')) {
      const screen = JSON.parse(written) as {properties?: object[]};
      files[path] = JSON.stringify({
        ...screen,
        properties: [
          ...(screen.properties ?? []),
          {name: 'lives', type: 'number', value: '3'},
        ],
      });
      return offeredIn(id, files);
    }
    // An actor declares its properties as data, as its editor writes them.
    if (path.endsWith('.actor')) {
      const data = JSON.parse(written) as ActorData;
      files[path] = JSON.stringify({
        ...data,
        properties: [
          ...(data.properties ?? []),
          {name: 'lives', type: 'number', access: 'writable', value: '3'},
        ],
      });
      return offeredIn(id, files);
    }
    const workspace = JSON.parse(written) as {
      blocks: {blocks: {type?: string; next?: unknown}[]};
    };
    const at = workspace.blocks.blocks.find(block => block.type === root)!;
    at.next = {
      block: {
        type: 'world_rule_property',
        fields: {
          TYPE: 'number',
          ACCESS: 'writable',
          NAME: 'lives',
          DEFAULT: '3',
        },
        next: at.next,
      },
    };
    files[path] = JSON.stringify(workspace);
    return offeredIn(id, files);
  };

  /** What the Main Screen's palette offers, with this lesson's run-up done. */
  const offeredIn = (id: TileId, files: Record<string, string>) => {
    const {toolbox} = buildDomainPalette(projectRuleMetas(files), {
      fileKind: 'screen',
      ownProperties: projectOwnMetas(files),
    });
    // The run-up done, and this lesson open — which is what lends a learner
    // the block their own instructions send them to find (`shelfKeys`).
    const keys = shelfKeys(new Set(before(id)), id);
    const granted = new Set(GRANTED_BY.keys());
    const shown = shelvedToolbox(toolbox, {
      holds: unlock => heldBy(keys, granted, unlock),
    }) as {blocks?: unknown[]}[];
    return new Set(
      shown.flatMap(category =>
        (category.blocks ?? [])
          .map(item =>
            typeof item === 'string' ? item : (item as {type?: string}).type,
          )
          .filter((type): type is string => typeof type === 'string'),
      ),
    );
  };

  it('is offered by the screen that declares it', () => {
    const offered = declaring(
      'memory/world-state',
      'screens/main.screen',
      'world_on_screen_loads',
    );
    expect(offered.has('world_get_ScreensMain_LivesProperty')).toBe(true);
    expect(offered.has('world_set_ScreensMain_LivesProperty')).toBe(true);
  });

  it('is offered by the actor that declares it', () => {
    const offered = declaring(
      'memory/actor-state',
      'actors/lamp.actor',
      'world_actor',
    );
    // Minted from the Lamp's file id, as everything names it (`fileIds`).
    const lamp = pathSlug(
      refFor(
        projectFiles(LESSONS['memory/actor-state']!.source),
        'actors/lamp',
      ),
    );
    expect(offered.has(`world_get_${lamp}_LivesProperty`)).toBe(true);
  });
});
