// The checks, against a lesson that has been DONE.
//
// A check that fails an unsolved project proves nothing on its own — so does a
// check that always fails. What has to be true is both halves: it refuses the
// starter the lesson ships with, and it accepts the project a learner has when
// they have finished. Nothing but a solved project can show the second, so each
// case here does the lesson, the way its instructions say to, and then plays
// the same script the sandbox would.
//
// The same runner the sandbox uses (`runtime/playCheck`), for the reason that
// module exists: a check tested against a different runner from the one that
// judges a learner is a check nobody has tested.

import {describe, expect, it} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {byPaths} from '../../__tests__/support/byPaths';
import {compileProject} from '../../__tests__/support/compileProject';
import {
  CREATED_HAT,
  isActorData,
  readMember,
  readProperty,
  readValue,
  stillAnimation,
  withMainAnimation,
  type ActorData,
  type ActorMember,
  type ActorProperty,
  type ActorStep,
  type Block,
  type Socket,
} from '../../actors/actorData';
import {climbArrowsHandlers} from '../../actors/enhance/climbArrows';
import {enhanceWith} from '../../actors/enhance/enhancements';
import {importStockActor} from '../../actors/importStockActor';
import {stockActorById} from '../../actors/stock';
import {
  importStockAnimation,
  importStockSprite,
} from '../../appearance/importStock';
import {stockAnimation, stockSprite} from '../../appearance/stock';
import type {ScreenProperty} from '../../blockly/screenData';
import {importStockEffect} from '../../effect/importStockEffect';
import {stockEffect} from '../../effect/stock';
import {seedFor} from '../../files/newThing';
import {referByIds} from '../../files/referByIds';
import {importStockRule} from '../../rules/importStockRule';
import {isRuleData, type RuleData} from '../../rules/ruleData';
import {ruleDataOf, setPropertyDefault} from '../../rules/ruleEdits';
import {resolveRuleContents} from '../../rules/ruleReference';
import {stockRule} from '../../rules/stock';
import {refFor} from '../../runtime/fileIds';
import {playCheck} from '../../runtime/playCheck';
import {projectFiles} from '../../runtime/projectFiles';
import {tile} from '../index';
import {LESSONS} from '../lessons';
import type {MainCameraSettings} from '../lessons/worlds';
import {actorPath} from '../lessons/worlds';
import type {TileId} from '../types';

/**
 * Play a tile's check against a project and say whether it passes.
 *
 * Both halves, in the order the lab runs them: the workspace first (it needs no
 * world), then the script. A check with no `inspect` simply skips the first.
 */
const check = async (id: TileId, source: MultiFileSource) => {
  const {check: spec} = tile(id);
  if (!spec.run || !spec.passes) {
    throw new Error(`${id} has no check written`);
  }
  // A solution here is written by path, as a fixture is (`referByIds`).
  const files = projectFiles(referByIds(source));
  if (spec.inspect && !spec.inspect(files)) {
    return {passes: false, result: {samples: {}, console: []}};
  }
  const {world} = await compileProject(files);
  const result = playCheck(world, spec.run);
  return {passes: spec.passes(result), result};
};

/**
 * A project with one file rewritten — how a solved lesson is expressed here.
 *
 * By NAME rather than by id: a project's file ids are numbers assigned in
 * order, and a test that named one would be a test about `buildProject`.
 *
 * `GAME` IS THE MAIN SCREEN AND ITS ACTORS TOGETHER. Every actor is a file
 * of its own, and a lesson shows them as tabs beside the screen; an edit the
 * instructions describe as "add this to the Hero" is an edit to `hero.actor`.
 * Asked for `GAME`, or for an actor's file, this hands the change one
 * workspace (`GameView`) and files each root back where it came from. A root
 * the change adds goes to the screen — unless it is a `define actor`, which
 * becomes a file.
 */
/** What `editing` is asked for to edit the game (`GameView`). */
const GAME = 'the game';

const editing = (
  named: MultiFileSource,
  name: string,
  edit: (contents: string) => string,
): MultiFileSource => {
  // Edited as written, by path; `check` names them by id again.
  const source = byPaths(named);
  // An edit that changes nothing has missed what it was written against, and
  // a check that refuses the lesson unedited passes it anyway.
  const change = (contents: string) => {
    const changed = edit(contents);
    if (changed === contents) {
      throw new Error(`an edit to ${name} that changed nothing`);
    }
    return changed;
  };
  // An actor is edited where its lesson shows it, beside the screen's roots.
  if (name === GAME || name.endsWith('.actor')) {
    return editingGame(source, change);
  }
  const entry = Object.entries(source.files).find(
    ([, file]) => file.name === name,
  );
  if (!entry) {
    throw new Error(`no file called ${name}`);
  }
  const [id, file] = entry;
  // Resolved first, the way the editor resolves one to put it on screen: a
  // rule the learner has not touched is stored as a reference to the
  // library's (rules/ruleReference, specs/NEXT.md §2), and there is nothing
  // in a reference to edit. Edited as data, which is what the Rule Editor
  // saves — including the part where editing a rule makes it theirs.
  return {
    ...source,
    files: {
      ...source.files,
      [id]: {...file, contents: change(resolveRuleContents(file.contents))},
    },
  };
};

const SCREEN_LOADS = 'world_on_screen_loads';

/** Where a merged root came from, stamped on it for the way back. */
const FROM = '__from';
/** An actor's data, held on its `define actor` while it is edited. */
const DATA = '__data';

/**
 * How the view shows an actor's drawing and its steps: as the rows they were
 * written as before they were data, chained under its `define actor`, which
 * is where the edits here reach for them.
 */
const DRAWING_ROW = 'world_define_drawing';
const STEP_ROW = 'world_trait_step';

/** An actor's drawing and steps as the view's rows. */
const codeRowsOf = (data: ActorData): Row[] =>
  [
    ...(data.drawing
      ? [
          {
            type: DRAWING_ROW,
            inputs: {
              WIDTH: data.drawing.width,
              HEIGHT: data.drawing.height,
              ...(data.drawing.body ? {DO: {block: data.drawing.body}} : {}),
            },
          },
        ]
      : []),
    ...(data.steps ?? []).map(step => ({
      type: STEP_ROW,
      fields: {PHASE: step.phase ?? 'decide', NAME: step.name},
      ...(step.body ? {inputs: {DO: {block: step.body}}} : {}),
    })),
  ] as unknown as Row[];

/** …and back. */
const fromCodeRow = (data: ActorData, row: Row): ActorData => {
  const body = row.inputs?.DO?.block as Block | undefined;
  if (row.type === DRAWING_ROW) {
    return {
      ...data,
      drawing: {
        width: (row.inputs?.WIDTH ?? {}) as Socket,
        height: (row.inputs?.HEIGHT ?? {}) as Socket,
        ...(body ? {body} : {}),
      },
    };
  }
  const step: ActorStep = {
    name: String(row.fields?.NAME ?? ''),
    phase: String(row.fields?.PHASE ?? 'decide'),
    ...(body ? {body} : {}),
  };
  return {...data, steps: [...(data.steps ?? []), step]};
};

/** Rows chained under a root, as its `next`. */
const chainOf = (rows: readonly Row[]): {next?: {block: Row}} => {
  const first = rows.reduceRight<Row | undefined>(
    (next, row) => ({
      ...withoutPlace(row),
      ...(next ? {next: {block: next}} : {}),
    }),
    undefined,
  );
  return first ? {next: {block: first}} : {};
};

/** A row taken off a chain: without where it sat, or the row after it. */
const withoutPlace = (row: Row): Row =>
  Object.fromEntries(
    Object.entries(row).filter(([key]) => !['x', 'y', 'next'].includes(key)),
  ) as Row;

/**
 * The data a merged `define actor` stands for: its data, with the code
 * chained under it and the handlers given, a row the data holds in place
 * (`place`) and any other row under it code.
 */
const dataOf = (root: Row, handlers: readonly Row[]): ActorData => {
  let data: ActorData = {
    ...((root as Record<string, unknown>)[DATA] as ActorData),
    name: String(root.fields?.NAME ?? ''),
  };
  delete data.drawing;
  delete data.steps;
  for (let at = root.next?.block; at; at = at.next?.block) {
    if (at.type === DRAWING_ROW || at.type === STEP_ROW) {
      data = fromCodeRow(data, withoutPlace(at));
    } else {
      data = place(data, withoutPlace(at), 'last');
    }
  }
  return {
    ...data,
    blocks: {
      ...data.blocks,
      blocks: {
        languageVersion: 0,
        blocks: handlers.map((one, at) => ({
          ...one,
          x: 20,
          y: 20 + at * 40,
        })),
      },
    },
  };
};

/**
 * A row the Actor Editor would write as data, written into the data: first
 * among its kind, as `under` chains a row above the rest, or last.
 */
const place = (
  data: ActorData,
  row: Row,
  where: 'first' | 'last',
): ActorData => {
  const add = <T,>(list: T[] | undefined, one: T): T[] =>
    where === 'first' ? [one, ...(list ?? [])] : [...(list ?? []), one];
  const value = readValue(row as Block);
  const property = readProperty(row as Block);
  const member = readMember(row as Block, data.members?.length ?? 0);
  switch (true) {
    case row.type === 'world_use_trait':
      return {...data, traits: add(data.traits, String(row.fields?.TRAIT))};
    case row.type === 'world_acts_like':
      return {...data, actsLike: String(row.fields?.ACTOR)};
    case row.type === 'world_set_sprite':
      return withMainAnimation(
        data,
        stillAnimation(String(row.fields?.SPRITE)),
      );
    case row.type === 'world_add_effect':
      return {
        ...data,
        effects: add(data.effects, {
          effect: String(row.fields?.EFFECT),
          on: true,
        }),
      };
    case property !== undefined:
      return {...data, properties: add(data.properties, property!)};
    case value !== undefined:
      return {...data, values: add(data.values, value!)};
    case member !== undefined:
      return {...data, members: add(data.members, member!)};
    default:
      throw new Error(`no place in an actor's data for ${row.type}`);
  }
};

/**
 * The game as one workspace, which is what `editing` hands a change to `GAME`:
 *
 *  - `blocks`: the Main Screen's code, `when this screen loads` first and its
 *    handlers after; then each actor file as a `define actor` holding its
 *    data, its code chained under it, and its handlers beside it (`actorIn`);
 *  - `screen`: the rest of the Main Screen — its properties, events, rules
 *    and placements, among them the Game Viewport and its camera;
 *  - `map`: `main.map`, the level, when the game has one.
 */
interface GameView {
  blocks: {blocks: Row[]};
  variables?: unknown[];
  screen: Record<string, unknown> & {actors?: Array<Record<string, unknown>>};
  map?: Record<string, unknown>;
}

/** Declare a property of the Main Screen's own, as its inspector does. */
const declaring = (view: GameView, property: ScreenProperty): void => {
  view.screen.properties = [
    ...((view.screen.properties as ScreenProperty[] | undefined) ?? []),
    property,
  ];
};

/** Take the Main Screen's own property called `name` away. */
const undeclaring = (view: GameView, name: string): void => {
  const held = (view.screen.properties as ScreenProperty[] | undefined) ?? [];
  if (!held.some(one => one.name === name)) {
    throw new Error(`the Main Screen has no property called ${name}`);
  }
  view.screen.properties = held.filter(one => one.name !== name);
};

const editingGame = (
  source: MultiFileSource,
  change: (contents: string) => string,
): MultiFileSource => {
  const entries = Object.entries(source.files);
  const named = (name: string) =>
    entries.find(([, file]) => file.name === name);
  const screenFile = named('main.screen');
  const mapFile = named('main.map');
  if (!screenFile) {
    throw new Error('no file called main.screen');
  }
  const actors = entries.filter(([, file]) => file.name.endsWith('.actor'));

  const {blocks: code, ...screen} = JSON.parse(screenFile[1].contents) as {
    blocks?: {blocks?: {blocks?: Row[]}; variables?: unknown[]};
  } & GameView['screen'];
  const screenRoots = (code?.blocks?.blocks ?? []).map(
    root => ({...root, x: undefined, y: undefined}) as Row,
  );
  const view: GameView = {
    blocks: {
      blocks: [
        ...screenRoots.filter(root => root.type === SCREEN_LOADS),
        ...screenRoots.filter(root => root.type !== SCREEN_LOADS),
      ],
    },
    ...(code?.variables ? {variables: code.variables} : {}),
    screen,
    ...(mapFile ? {map: JSON.parse(mapFile[1].contents)} : {}),
  };
  for (const [id, file] of actors) {
    const data = JSON.parse(file.contents) as ActorData;
    const roots = (data.blocks?.blocks?.blocks ?? []) as Row[];
    view.blocks.blocks.push(
      {
        type: 'world_actor',
        fields: {NAME: data.name},
        [FROM]: id,
        [DATA]: data,
        ...chainOf(codeRowsOf(data)),
      } as Row,
      ...roots.map(root => ({...root, [FROM]: id}) as Row),
    );
  }

  // Pretty-printed, as a lesson's files are: some edits are string edits on
  // the JSON as a learner would see it (`"x": 60`).
  const changed = JSON.parse(change(JSON.stringify(view, null, 2))) as GameView;
  const files = {...source.files};
  const roots = new Map<string, Row[]>();
  const handlers: Row[] = [];
  const loads: Row[] = [];
  const defined = new Map<string, Row>();
  for (const root of changed.blocks.blocks) {
    const from = (root as Record<string, unknown>)[FROM];
    if (typeof from === 'string' && root.type === 'world_actor') {
      defined.set(from, root);
    } else if (typeof from === 'string') {
      delete (root as Record<string, unknown>)[FROM];
      roots.set(from, [...(roots.get(from) ?? []), root]);
    } else if (root.type === 'world_actor') {
      const name = String(root.fields?.NAME ?? 'Actor');
      const stem = name[0].toLowerCase() + name.slice(1).replaceAll(' ', '');
      const id = String(
        Math.max(0, ...Object.keys(files).map(Number).filter(Number.isFinite)) +
          1,
      );
      const folderId = Object.values(source.folders).find(
        folder => folder.name === 'actors',
      )?.id;
      files[id] = {
        id,
        name: `${stem}.actor`,
        language: 'actor',
        contents: JSON.stringify(
          dataOf({...root, [DATA]: {type: 'actor', name}} as Row, []),
          null,
          2,
        ),
        folderId: folderId ?? '0',
      };
    } else if (root.type === SCREEN_LOADS) {
      loads.push(root);
    } else {
      handlers.push(root);
    }
  }
  for (const [id, file] of actors) {
    const root = defined.get(id);
    files[id] = {
      ...file,
      contents: root
        ? JSON.stringify(dataOf(root, roots.get(id) ?? []), null, 2)
        : file.contents,
    };
  }
  // Where `screenFile` puts them: handlers, then what runs on load.
  const blocks = [...handlers, ...loads].map((root, at) => ({
    ...root,
    x: 20,
    y: 20 + at * 200,
  }));
  files[screenFile[0]] = {
    ...screenFile[1],
    contents: JSON.stringify(
      {
        ...changed.screen,
        blocks: {
          blocks: {languageVersion: 0, blocks},
          ...(changed.variables ? {variables: changed.variables} : {}),
        },
      },
      null,
      2,
    ),
  };
  if (mapFile && changed.map) {
    files[mapFile[0]] = {
      ...mapFile[1],
      contents: JSON.stringify(changed.map, null, 2),
    };
  }
  return {...source, files};
};

/**
 * A row of Blockly, as far as these edits have to see into one.
 *
 * A socket holds a `block` or a `shadow` — a shadow is the pre-filled number a
 * socket arrives with, and the world helpers emit those, which is why an edit
 * that only looked for `block` found nothing.
 */
interface Row {
  type?: string;
  /** A block's own id, which a local actor and a camera are named by. */
  id?: string;
  fields?: Record<string, unknown>;
  inputs?: Record<string, {block?: Row; shadow?: Row} | undefined>;
  next?: {block?: Row};
}

/** Whatever is in a socket, shadow or block. */
const inSocket = (row: Row | undefined, name: string): Row | undefined =>
  row?.inputs?.[name]?.block ?? row?.inputs?.[name]?.shadow;

/**
 * The `define actor ⟨Name⟩` among the merged roots `editing` hands over.
 *
 * Found by the name the learner reads, since a lesson has several actors and
 * each is its own file (see `editing` on how they arrive in one workspace).
 */
const actorIn = (workspace: {blocks: {blocks: Row[]}}, name: string): Row => {
  const actor = workspace.blocks.blocks.find(
    block => block.type === 'world_actor' && block.fields?.NAME === name,
  );
  if (!actor) {
    throw new Error(`no actor called ${name}`);
  }
  return actor;
};

/**
 * Chain a row directly under a definition, above whatever it already holds:
 * under an actor's, code is chained and anything else goes in its data.
 */
const under = (actor: Row, row: Row): void => {
  const held = actor as Record<string, unknown>;
  if (held[DATA] && row.type !== DRAWING_ROW && row.type !== STEP_ROW) {
    held[DATA] = place(held[DATA] as ActorData, row, 'first');
    return;
  }
  actor.next = {block: {...row, ...(actor.next ? {next: actor.next} : {})}};
};

/** Declare a property of an actor's own, as the Actor Editor does. */
const ownProperty = (actor: Row, property: ActorProperty): void => {
  const held = actor as Record<string, unknown>;
  const data = held[DATA] as ActorData;
  held[DATA] = {...data, properties: [...(data.properties ?? []), property]};
};

/** The first row of a type in a definition's chain. */
const rowOf = (actor: Row, type: string): Row => {
  for (let at = actor.next?.block; at; at = at.next?.block) {
    if (at.type === type) {
      return at;
    }
  }
  throw new Error(`no ${type} under ${String(actor.fields?.NAME)}`);
};

/**
 * Take the first row of a type out of a definition's chain, or the first
 * trait or value of that type out of an actor's data.
 */
const without = (actor: Row, type: string): void => {
  const held = actor as Record<string, unknown>;
  const data = held[DATA] as ActorData | undefined;
  if (data && type === 'world_use_trait') {
    held[DATA] = {...data, traits: (data.traits ?? []).slice(1)};
    return;
  }
  if (data && type.startsWith('world_set_')) {
    const values = data.values ?? [];
    const at = values.findIndex(one => one.setter === type);
    held[DATA] = {
      ...data,
      values: values.filter((_, index) => index !== at),
    };
    return;
  }
  let at = actor;
  while (at.next?.block) {
    if (at.next.block.type === type) {
      at.next = at.next.block.next;
      return;
    }
    at = at.next.block;
  }
};

/**
 * Add a `use trait` row to an actor that has none.
 *
 * The lesson's own instruction, carried out on the JSON: the actor's first row
 * gains a sibling. Written as a string edit because the alternative is
 * assembling a Blockly workspace by hand, which is what the fixtures do and
 * what this test is not about.
 */
const electing = (contents: string, trait: string, name: string): string => {
  const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
  under(actorIn(workspace, name), {
    type: 'world_use_trait',
    fields: {TRAIT: trait},
  });
  return JSON.stringify(workspace);
};

/** Give the Hero a speed of its own — the lesson's step two. */
const setSpeed = (contents: string): string => {
  const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
  under(actorIn(workspace, 'Hero'), {
    type: 'world_trait_step',
    fields: {PHASE: 'decide', NAME: 'go right'},
    inputs: {
      DO: {
        block: {
          type: 'world_set_Physics_VelocityProperty',
          inputs: {
            ACTOR: {block: {type: 'world_this_actor'}},
            // A vector is a FIELD, not two sockets: the block draws one little
            // pair of numbers rather than taking two values.
            VALUE: {
              block: {type: 'world_vector', fields: {VECTOR: {x: 1.5, y: 0}}},
            },
          },
        },
      },
    },
  });
  return JSON.stringify(workspace);
};

describe('the gravity lesson’s check', () => {
  const lesson = LESSONS['motion/gravity'];

  it('refuses the project the lesson starts with', async () => {
    // Nothing has elected anything, so nothing falls — which is the lesson's
    // own first line, and a check that passed here would be checking nothing.
    const {passes} = await check('motion/gravity', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the project once the lesson is done', async () => {
    const solved = editing(
      editing(lesson.source, GAME, contents =>
        electing(contents, 'Gravity#AffectedByGravityTrait', 'Hero'),
      ),
      GAME,
      contents => electing(contents, 'Gravity#ActsAsGroundTrait', 'Ground'),
    );
    const {passes, result} = await check('motion/gravity', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('accepts it done on the map, by two ticks in Enhance', async () => {
    // How the lesson is told now (specs/PILOT_PLAN.md): the Hero falls and
    // the Ground holds things up, each by a tick. What the ticks write is
    // the rows above, so the check that was there is the check there is.
    const hero = {kind: 'actor', path: 'actors/hero', name: 'Hero'} as const;
    const ground = {
      kind: 'actor',
      path: 'actors/ground',
      name: 'Ground',
    } as const;
    const solved = enhanceWith(
      enhanceWith(lesson.source, hero, {picked: ['falls'], answers: {}}),
      ground,
      {picked: ['holds-things-up'], answers: {}},
    );
    const files = projectFiles(solved);
    expect(files['actors/hero.actor']).toContain(
      'Gravity#AffectedByGravityTrait',
    );
    expect(files['actors/ground.actor']).toContain('Gravity#ActsAsGroundTrait');
    const {passes, result} = await check('motion/gravity', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a Hero that falls forever, which is half the lesson', async () => {
    // Step one of the instructions without step two: it falls, and it keeps
    // falling straight through the floor. The check has to be able to tell the
    // difference between falling and LANDING, and one sample at the end cannot.
    const half = editing(lesson.source, GAME, contents =>
      electing(contents, 'Gravity#AffectedByGravityTrait', 'Hero'),
    );
    const {passes} = await check('motion/gravity', half);
    expect(passes).toBe(false);
  });
});

describe('the first world lesson’s check', () => {
  const lesson = LESSONS['origin/first-world'];

  it('refuses a world with one actor in it', async () => {
    const {passes} = await check('origin/first-world', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a second Hero placed on the map', async () => {
    // How the lesson is told (specs/PILOT_PLAN.md): a click on the palette
    // and a click on the map, which is one more entry in the world's `map`.
    const solved = editing(lesson.source, GAME, contents => {
      const file = JSON.parse(contents) as {
        map: {actors: Array<Record<string, unknown>>};
      };
      file.map.actors.push({
        type: actorPath('hero'),
        id: 'hero-1a2b3c4d',
        properties: {positional: {position: {x: 240, y: 80}}},
      });
      return JSON.stringify(file);
    });
    const {passes, result} = await check('origin/first-world', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('accepts one added by a block, from the World view', async () => {
    // The view is never locked, and `add actor` is one of the seven blocks
    // its toolbox holds: a learner who does it there has done it.
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const world = workspace.blocks.blocks.find(
        block => block.type === SCREEN_LOADS,
      )!;
      under(world, {
        type: 'world_add_actor',
        fields: {ACTOR: actorPath('hero')},
      });
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('origin/first-world', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the speed lesson’s check', () => {
  const lesson = LESSONS['motion/speed'];

  // The one check with a workspace half, and this is why it needs one: the
  // starter ALREADY crosses the screen. What the lesson changes is how.
  it('refuses the starter, which moves by hand', async () => {
    const {passes} = await check('motion/speed', lesson.source);
    expect(passes).toBe(false);
  });

  it('refuses a Hero that has a speed and still has the handler', async () => {
    const half = editing(lesson.source, GAME, contents =>
      electing(contents, 'Physics#CanMoveTrait', 'Hero'),
    );
    const {passes} = await check('motion/speed', half);
    expect(passes).toBe(false);
  });

  it('accepts a Hero whose speed is a field on the placement', async () => {
    // How the lesson is told now (specs/INPUT_MOTION_PLAN.md): electing is a
    // row in the Hero's file, and the speed is the Hero's own, typed into
    // the map's inspector rather than set by a block.
    const elected = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      without(actorIn(workspace, 'Hero'), 'world_trait_step');
      return electing(
        JSON.stringify(workspace),
        'Physics#CanMoveTrait',
        'Hero',
      );
    });
    const solved = editing(elected, GAME, contents => {
      const file = JSON.parse(contents) as {
        map: {actors: Array<{properties: Record<string, unknown>}>};
      };
      file.map.actors[0].properties.Can_Move = {velocity: {x: 2, y: 0}};
      return JSON.stringify(file);
    });
    const {passes, result} = await check('motion/speed', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('accepts a Hero that moves because it has a speed', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      // Drop the `each frame` that shuffles it along — a row of the Hero's,
      // like every other — and elect Physics instead, with a speed to start
      // it off.
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      without(actorIn(workspace, 'Hero'), 'world_trait_step');
      return setSpeed(
        electing(JSON.stringify(workspace), 'Physics#CanMoveTrait', 'Hero'),
      );
    });
    const {passes, result} = await check('motion/speed', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the position lesson’s check', () => {
  const lesson = LESSONS['place/position'];

  it('refuses three Markers in a heap', async () => {
    const {passes} = await check('place/position', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one dragged to each corner, and one left in the middle', async () => {
    // How the lesson is told now (specs/PLACE_MEMORY_PLAN.md): a position is
    // the placement's own pair of numbers, whether it was dragged there or
    // typed. Three placements, three places.
    const places = [
      {x: 48, y: 48},
      {x: 272, y: 272},
      {x: 160, y: 160},
    ];
    const solved = editing(lesson.source, GAME, contents => {
      const file = JSON.parse(contents) as {
        map: {
          actors: Array<{properties: {positional: {position: object}}}>;
        };
      };
      file.map.actors.forEach((actor, at) => {
        actor.properties.positional.position = places[at];
      });
      return JSON.stringify(file);
    });
    const {passes, result} = await check('place/position', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the sprite lesson’s check', () => {
  const lesson = LESSONS['look/sprite'];

  it('refuses an actor that only draws itself a box', async () => {
    const {passes} = await check('look/sprite', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that draws a picture the project holds', async () => {
    // What importing does, in the two moves it makes: the file lands in
    // `sprites/`, and the actor names it.
    const withSprite = importStockSprite(
      lesson.source,
      stockSprite('player')!,
    ).source;
    const solved = editing(withSprite, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Hero'), {
        type: 'world_set_sprite',
        fields: {SPRITE: 'player.png'},
      });
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('look/sprite', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the arrow keys lesson’s check', () => {
  const lesson = LESSONS['input/arrows'];

  it('refuses a Hero that ignores the keys', async () => {
    const {passes} = await check('input/arrows', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a Hero given all four directions by a tick in Enhance', async () => {
    // How the lesson is told (specs/PILOT_PLAN.md). The tick writes the two
    // rows the lesson then goes and finds, which is why the same check holds.
    const hero = {kind: 'actor', path: 'actors/hero', name: 'Hero'} as const;
    const solved = enhanceWith(lesson.source, hero, {
      picked: ['top-down-controls'],
      answers: {},
    });
    const written = projectFiles(solved)['actors/hero.actor'];
    expect(written).toContain('Arrow Keys#MovesAcrossTrait');
    expect(written).toContain('Arrow Keys#MovesDownTrait');
    const {passes, result} = await check('input/arrows', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Step four of the lesson, left that way: the Moves Down row pulled out and
  // never snapped back. A check that stopped at "it moved" would not notice.
  it('refuses a Hero that only walks across', async () => {
    const half = editing(lesson.source, GAME, contents =>
      electing(contents, 'Arrow Keys#MovesAcrossTrait', 'Hero'),
    );
    const {passes} = await check('input/arrows', half);
    expect(passes).toBe(false);
  });

  it('accepts a Hero that walks in both directions', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      electing(
        electing(contents, 'Arrow Keys#MovesAcrossTrait', 'Hero'),
        'Arrow Keys#MovesDownTrait',
        'Hero',
      ),
    );
    const {passes, result} = await check('input/arrows', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the flier lesson’s check', () => {
  const lesson = LESSONS['platformer/flier'];

  /** The two edits the lesson asks for, and nothing else. */
  const flapping = editing(lesson.source, GAME, contents =>
    contents
      .replaceAll('Steering#ChasesTrait', 'Flapping#FlapsAndGlidesTrait')
      .replaceAll(
        'world_set_Steering_ActorToChaseProperty',
        'world_set_Flapping_ActorToHuntProperty',
      ),
  );

  it('refuses the chaser the lesson starts with', async () => {
    // The false pass, made concrete. The Bat already arrives — it is below
    // the Hero and closing — so a check that asked whether it came nearer
    // would pass the lesson before it had been done.
    const {passes} = await check('platformer/flier', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a Bat that flaps and glides', async () => {
    const {passes, result} = await check('platformer/flier', flapping);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the pads lesson’s check', () => {
  const lesson = LESSONS['platformer/pads'];

  /** The one edit the lesson asks for: the far pad, painted the near one's red. */
  const linked = editing(lesson.source, GAME, contents =>
    contents.replaceAll('#3f7fe0', '#e0484a'),
  );

  it('refuses two pads that have nothing to do with each other', async () => {
    // Everything about them works — they are pads, the Hero uses pads, the
    // key is wired. What is missing is the one thing that makes two pads one
    // place, and the check must not read "it is all plugged in" as done.
    const {passes} = await check('platformer/pads', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts two pads of a color', async () => {
    const {passes, result} = await check('platformer/pads', linked);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the walls lesson’s check', () => {
  const lesson = LESSONS['platformer/walls'];

  /** The one edit the lesson asks for: the wall, painted the plate's green. */
  const matched = editing(lesson.source, GAME, contents =>
    contents.replaceAll('#e0484a', '#3fbf6a'),
  );

  it('refuses a switch and a wall that have nothing to do with each other', async () => {
    // The plate is real and fires every time. What it is not is the wall's
    // color, and the check must not read "it is all wired up" as done.
    const {passes} = await check('platformer/walls', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a wall painted the switch’s color', async () => {
    const {passes, result} = await check('platformer/walls', matched);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the digging lesson’s check', () => {
  const lesson = LESSONS['platformer/digging'];

  /** The one edit the lesson asks for: soil that says it can be dug. */
  const diggable = editing(lesson.source, GAME, contents => {
    const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
    under(actorIn(workspace, 'Soil'), {
      type: 'world_use_trait',
      fields: {TRAIT: 'Digging#CanBeDugTrait'},
    });
    return JSON.stringify(workspace);
  });

  it('refuses a floor that has never heard of a shovel', async () => {
    // The Hero can already dig and the key is already wired, so everything is
    // plugged in and nothing happens. The check must not read that as done.
    const {passes} = await check('platformer/digging', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts soil that can be dug', async () => {
    const {passes, result} = await check('platformer/digging', diggable);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('every lesson that has a check', () => {
  // The invariant behind all of the above: a check is written as a pair, and a
  // `run` with no `passes` is a button that measures a world and then throws
  // the numbers away.
  it('has both halves of it', () => {
    for (const id of Object.keys(LESSONS) as TileId[]) {
      const {check: spec} = tile(id);
      expect(Boolean(spec.run), `${id} run`).toBe(Boolean(spec.passes));
    }
  });

  it('is written for every lesson there is', () => {
    const without = (Object.keys(LESSONS) as TileId[]).filter(
      id => !tile(id).check.run,
    );
    expect(without).toEqual([]);
  });
});

/**
 * Replace the body of the first handler root in an actor file.
 *
 * By walking the JSON rather than replacing a string: `actorFile` writes
 * pretty-printed JSON, so a compact `JSON.stringify` of the block being
 * replaced matches nothing at all — and silently, leaving the test to assert
 * against a project it never changed.
 */
const rebody = (contents: string, body: Row): string => {
  const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
  const handler = workspace.blocks.blocks.find(
    block => block.type?.startsWith('world_on_') && block.type !== SCREEN_LOADS,
  );
  if (!handler) {
    throw new Error('no handler to give a body to');
  }
  handler.next = {block: body};
  return JSON.stringify(workspace);
};

/**
 * A handler root to drop into the world, with a `print` inside it.
 *
 * The subject is `any ⟨Kind⟩` rather than `this actor`: a handler beside a
 * definition is about that definition, and one in a world has to say which
 * actor it is about (`lessons/worlds`, `anyKind`).
 */
const saying = (contents: string, hat: Row): string => {
  const workspace = JSON.parse(contents) as {
    blocks: {blocks: Row[]};
  };
  workspace.blocks.blocks.push({
    ...hat,
    x: 420,
    y: 300,
    next: {
      block: {
        type: 'world_print',
        inputs: {VALUE: {shadow: {type: 'text', fields: {TEXT: 'yes'}}}},
      },
    },
  } as Row);
  return JSON.stringify(workspace);
};

describe('the key-press lesson’s check', () => {
  const lesson = LESSONS['input/press'];

  it('refuses a Hero that hears nothing', async () => {
    const {passes} = await check('input/press', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that says a thing per press', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      saying(electing(contents, 'Input#TakesKeyboardInputTrait', 'Hero'), {
        type: 'world_on_Input_PressesEvent',
        fields: {
          FILTER0: 'space',
          SUBJECT: actorPath('hero'),
        },
      }),
    );
    const {passes, result} = await check('input/press', solved);
    expect(result.error).toBeUndefined();
    expect(result.console).toHaveLength(2);
    expect(passes).toBe(true);
  });

  it('accepts the last step of it, which hears every key and says which', () => {
    // Step five: the filter comes off and the print says what the event
    // carried. The script only ever presses space, so the count is the same
    // two — what changed is that the handler is now told which key it was.
    const anyKeyAt = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(
        electing(contents, 'Input#TakesKeyboardInputTrait', 'Hero'),
      ) as {blocks: {blocks: Row[]}};
      workspace.blocks.blocks.push({
        type: 'world_on_Input_PressesEvent',
        x: 420,
        y: 300,
        fields: {FILTER0: '', SUBJECT: actorPath('hero')},
        next: {
          block: {
            type: 'world_print',
            inputs: {VALUE: {block: {type: 'world_event_value'}}},
          },
        },
      } as unknown as Row);
      return JSON.stringify(workspace);
    });
    return check('input/press', anyKeyAt).then(({passes, result}) => {
      expect(result.console).toEqual(['space', 'space']);
      expect(passes).toBe(true);
    });
  });

  // The lesson's whole point: a handler that ran while the key was HELD would
  // say ninety things during the first stretch rather than one.
  it('refuses something that speaks every frame', async () => {
    const chatty = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Hero'), {
        type: 'world_trait_step',
        fields: {PHASE: 'decide', NAME: 'shout'},
        inputs: {
          DO: {
            block: {
              type: 'world_print',
              inputs: {VALUE: {shadow: {type: 'text', fields: {TEXT: 'yes'}}}},
            },
          },
        },
      });
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('input/press', chatty);
    expect(result.console.length).toBeGreaterThan(50);
    expect(passes).toBe(false);
  });
});

describe('the click lesson’s check', () => {
  const lesson = LESSONS['input/mouse'];

  it('refuses a Target that does not know it was clicked', async () => {
    const {passes} = await check('input/mouse', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that answers its own clicks and no others', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      saying(electing(contents, 'Mouse#CanBeClickedTrait', 'Target'), {
        // `IsClickedWith`, and the empty filter means "any button" — the block
        // is "when ⟨Target⟩ is clicked with ⟨any⟩".
        type: 'world_on_Mouse_IsClickedWithEvent',
        fields: {FILTER0: '', SUBJECT: actorPath('target')},
      }),
    );
    const {passes, result} = await check('input/mouse', solved);
    expect(result.error).toBeUndefined();
    // One, not two: the script clicks the empty space as well, and a handler
    // that answered any click anywhere would say two things.
    expect(result.console).toHaveLength(1);
    expect(passes).toBe(true);
  });
});

describe('the two-hands lesson’s check', () => {
  const lesson = LESSONS['input/two-hands'];

  it('refuses a Ship that walks sideways', async () => {
    const {passes} = await check('input/two-hands', lesson.source);
    expect(passes).toBe(false);
  });

  const SHIP = {kind: 'actor', path: 'actors/ship', name: 'Ship'} as const;
  /** The tick the lesson asks for, through the fold Enhance itself uses. */
  const driving = () =>
    enhanceWith(lesson.source, SHIP, {picked: ['drives'], answers: {}});

  it('refuses a Ship given the second reading with the first still on', async () => {
    // Step two of the lesson, seen from the check: both rules read the same
    // four keys, so holding left turns it AND walks it sideways.
    const both = driving();
    expect(projectFiles(both)['actors/ship.actor']).toContain(
      'Arrow Drive#DrivenByArrowKeysTrait',
    );
    const {passes, result} = await check('input/two-hands', both);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(false);
  });

  it('accepts it once the walking row is deleted', async () => {
    // Step three: the row that elects Moves Across comes out, by hand,
    // because Enhance only ever adds (specs/INPUT_MOTION_PLAN.md).
    const solved = editing(driving(), GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      without(actorIn(workspace, 'Ship'), 'world_use_trait');
      return JSON.stringify(workspace);
    });
    expect(projectFiles(solved)['actors/ship.actor']).not.toContain(
      'MovesAcrossTrait',
    );
    const {passes, result} = await check('input/two-hands', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('accepts one that turns and thrusts', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      electing(
        // Take the walking off first: two rules over four keys is the mistake
        // the lesson warns about, and the check has to notice it.
        contents.replace(
          'Arrow Keys#MovesAcrossTrait',
          'Arrow Drive#DrivenByArrowKeysTrait',
        ),
        'Physics#CanMoveTrait',
        'Ship',
      ),
    );
    const {passes, result} = await check('input/two-hands', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the shove lesson’s check', () => {
  const lesson = LESSONS['motion/force'];

  it('refuses a Ball that only says bang', async () => {
    const {passes} = await check('motion/force', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that is shoved and coasts', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      // `VALUE`, not `FORCE`: a single-parameter action names its socket by
      // position rather than by the parameter's own name, and the block reads
      // "apply force ⟨VALUE⟩ on ⟨ACTOR⟩". Guessed twice and dumped once — the
      // palette prints the answer (AGENTS.md), and guessing costs more than
      // reading it.
      rebody(contents, {
        type: 'world_do_Physics_ApplyForceAction',
        inputs: {
          ACTOR: {block: {type: 'world_this_actor'}},
          VALUE: {
            block: {type: 'world_vector', fields: {VECTOR: {x: 3, y: 0}}},
          },
        },
      }),
    );
    const {passes, result} = await check('motion/force', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The lesson's own distinction: a force leaves a speed behind, and a place
  // does not. Moving the Ball by place passes "it moved" and fails "it is still
  // moving", which is the half the check is really about.
  it('refuses a Ball moved by place, which stops the moment you let go', async () => {
    const byPlace = editing(lesson.source, GAME, contents =>
      rebody(contents, {
        type: 'world_set_position',
        inputs: {
          ACTOR: {block: {type: 'world_this_actor'}},
          X: {shadow: {type: 'math_number', fields: {NUM: 200}}},
          Y: {shadow: {type: 'math_number', fields: {NUM: 160}}},
        },
      }),
    );
    const {passes} = await check('motion/force', byPlace);
    expect(passes).toBe(false);
  });
});

describe('the units lesson’s check', () => {
  const lesson = LESSONS['motion/units'];

  it('refuses a Ball that is gone before you see it', async () => {
    const {passes} = await check('motion/units', lesson.source);
    expect(passes).toBe(false);
  });

  /** The Ball's own speed, which is what the lesson's inspector changes. */
  const goingAt = (across: number) =>
    editing(lesson.source, GAME, contents => {
      const file = JSON.parse(contents) as {
        map: {actors: Array<{properties: {Can_Move: {velocity: {x: number}}}}>};
      };
      file.map.actors[0].properties.Can_Move.velocity.x = across;
      return JSON.stringify(file);
    });

  it('accepts the speed that crosses the world in two seconds', async () => {
    // 320 pixels in two seconds is 160 pixels a second, and a unit is a
    // hundred pixels: 1.6.
    const solved = goingAt(1.6);
    const {passes, result} = await check('motion/units', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses an answer that is out by a factor of a hundred', async () => {
    // The mistake the lesson exists to prevent: pixels per second, written
    // into a field that is counting units.
    const {passes} = await check('motion/units', goingAt(160));
    expect(passes).toBe(false);
  });
});

describe('the drag lesson’s check', () => {
  const lesson = LESSONS['motion/drag'];

  it('refuses a Ball that drifts forever', async () => {
    const {passes} = await check('motion/drag', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that coasts to a stop', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      electing(contents, 'Drag#SlowsDownTrait', 'Ball'),
    );
    const {passes, result} = await check('motion/drag', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the tween lesson’s check', () => {
  const lesson = LESSONS['motion/tween'];

  it('refuses a Door that stays shut', async () => {
    const {passes} = await check('motion/tween', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a Door that travels', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      appendRows(workspace, [
        {
          type: 'world_play_tween_here',
          fields: {CURVE: 'linear'},
          inputs: {
            ACTOR: {
              block: {
                type: 'world_actor_kind',
                fields: {ACTOR: actorPath('door')},
              },
            },
            SECONDS: {shadow: {type: 'math_number', fields: {NUM: 1}}},
            DO: {
              block: {
                type: 'world_set_position',
                inputs: {
                  ACTOR: {block: {type: 'world_this_actor'}},
                  X: {shadow: {type: 'math_number', fields: {NUM: 256}}},
                  Y: {shadow: {type: 'math_number', fields: {NUM: 160}}},
                },
              },
            },
          },
        },
      ]);
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('motion/tween', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The lesson's own distinction, and the reason the check samples early: a
  // `set position` puts the Door there in one frame, which is a jump and not
  // an opening.
  it('refuses a Door that is simply put in the other place', async () => {
    const jumped = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const [door] = placementsOf(workspace, actorPath('door'));
      override(door, 'positional', 'position', {x: 256, y: 160});
      return JSON.stringify(workspace);
    });
    const {passes} = await check('motion/tween', jumped);
    expect(passes).toBe(false);
  });
});

/**
 * Give an actor an `each frame`, with a body.
 *
 * A ROW of the definition rather than a root beside it: on its own in a world
 * an `each frame` has no subject and generates nothing at all (domainBlocks,
 * `traitStepDefinition`) — which is a project that compiles, runs, and quietly
 * does none of the lesson.
 */
const eachFrame = (
  contents: string,
  body: Row,
  name = 'decide',
  actor = 'Ball',
): string => {
  const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
  under(actorIn(workspace, actor), {
    type: 'world_trait_step',
    fields: {PHASE: 'decide', NAME: name},
    inputs: {DO: {block: body}},
  });
  return JSON.stringify(workspace);
};

/** `set speed of ⟨this actor⟩ to nothing`. */
const HALT: Row = {
  type: 'world_set_Physics_VelocityProperty',
  inputs: {
    ACTOR: {block: {type: 'world_this_actor'}},
    VALUE: {block: {type: 'world_vector', fields: {VECTOR: {x: 0, y: 0}}}},
  },
};

/** `get position ⟨x|y⟩ of ⟨this actor⟩`, as a socket's contents. */
const myAxis = (component: 'x' | 'y') => ({
  block: {
    type: 'world_get_Space_PositionProperty',
    fields: {COMPONENT: component},
  },
});

/** `⟨a⟩ > ⟨n⟩`. */
const past = (component: 'x' | 'y', n: number) => ({
  block: {
    type: 'logic_compare',
    fields: {OP: 'GT'},
    inputs: {
      A: myAxis(component),
      B: {shadow: {type: 'math_number', fields: {NUM: n}}},
    },
  },
});

describe('the if lesson’s check', () => {
  const lesson = LESSONS['logic/if'];

  it('refuses a Ball that rolls out of the world', async () => {
    const {passes} = await check('logic/if', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that stops at the middle', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      eachFrame(contents, {
        type: 'controls_if',
        inputs: {IF0: past('x', 160), DO0: {block: HALT}},
      }),
    );
    const {passes, result} = await check('logic/if', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The false pass, written down and then tested: stopping unconditionally
  // stops it where it started, which is not the middle of anything.
  it('refuses one that never starts', async () => {
    const halted = editing(lesson.source, GAME, contents =>
      eachFrame(contents, HALT),
    );
    const {passes} = await check('logic/if', halted);
    expect(passes).toBe(false);
  });
});

describe('the collision lesson’s check', () => {
  const lesson = LESSONS['logic/collision'];

  it('refuses a Ball that rolls through the Wall', async () => {
    const {passes} = await check('logic/collision', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one stopped by a Wall that says it is solid', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      electing(contents, 'Solid Bodies#SolidTrait', 'Wall'),
    );
    const {passes, result} = await check('logic/collision', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the and-or lesson’s check', () => {
  const lesson = LESSONS['logic/and-or'];

  it('refuses one condition, which stops both Balls', async () => {
    const {passes} = await check('logic/and-or', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts two conditions joined by and', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // A row of the Ball's now, not a root: `rowOf` walks the definition's
      // chain rather than the file's roots.
      const handler = rowOf(actorIn(workspace, 'Ball'), 'world_trait_step');
      const branch = handler.inputs!.DO!.block!;
      branch.inputs!.IF0 = {
        block: {
          type: 'logic_operation',
          fields: {OP: 'AND'},
          inputs: {A: past('x', 160), B: past('y', 160)},
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('logic/and-or', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The mistake the lesson is about: `or` is true for both Balls, so both stop
  // and the high one never leaves.
  it('refuses two conditions joined by or', async () => {
    const wrong = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // A row of the Ball's now, not a root: `rowOf` walks the definition's
      // chain rather than the file's roots.
      const handler = rowOf(actorIn(workspace, 'Ball'), 'world_trait_step');
      handler.inputs!.DO!.block!.inputs!.IF0 = {
        block: {
          type: 'logic_operation',
          fields: {OP: 'OR'},
          inputs: {A: past('x', 160), B: past('y', 160)},
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes} = await check('logic/and-or', wrong);
    expect(passes).toBe(false);
  });
});

describe('the kinds lesson’s check', () => {
  const lesson = LESSONS['logic/kinds'];

  it('refuses a Ball that says the same about everything', async () => {
    const {passes, result} = await check('logic/kinds', lesson.source);
    // Two touches, one sentence: the starter's whole problem.
    expect(result.console).toHaveLength(2);
    expect(result.console[0]).toBe(result.console[1]);
    expect(passes).toBe(false);
  });

  it('accepts one handler that asks what it touched', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const handler = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Collisions_StartsTouchingEvent',
      )!;
      const says = (kind: string, words: string): Row => ({
        type: 'controls_if',
        inputs: {
          IF0: {
            block: {
              type: 'world_is_a',
              fields: {TYPE: actorPath(kind)},
              inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
            },
          },
          DO0: {
            block: {
              type: 'world_print',
              inputs: {VALUE: {shadow: {type: 'text', fields: {TEXT: words}}}},
            },
          },
        },
      });
      // ONE handler, two questions — which is the shape the lesson is about.
      handler.next = {
        block: {...says('coin', 'money'), next: {block: says('spike', 'ouch')}},
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('logic/kinds', solved);
    expect(result.error).toBeUndefined();
    expect(result.console).toEqual(['money', 'ouch']);
    expect(passes).toBe(true);
  });

  // Asking the wrong question: `is a Coin` twice says "money" for the Spike as
  // well, so both lines match and the check refuses it.
  it('refuses a handler that asks the same question twice', async () => {
    const wrong = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const handler = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Collisions_StartsTouchingEvent',
      )!;
      handler.next = {
        block: {
          type: 'controls_if',
          inputs: {
            IF0: {
              block: {
                type: 'world_is_a',
                fields: {TYPE: actorPath('coin')},
                inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
              },
            },
            DO0: {
              block: {
                type: 'world_print',
                inputs: {
                  VALUE: {shadow: {type: 'text', fields: {TEXT: 'money'}}},
                },
              },
            },
          },
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('logic/kinds', wrong);
    // One line, not two: the Spike says nothing at all.
    expect(result.console).toHaveLength(1);
    expect(passes).toBe(false);
  });
});

/** The rows the Main Screen runs as it loads, in order. */
const rowsOf = (workspace: {blocks: {blocks: Row[]}}): Row[] => {
  const rows: Row[] = [];
  let row = workspace.blocks.blocks[0].next?.block;
  while (row) {
    rows.push(row);
    row = row.next?.block;
  }
  return rows;
};

/** Rows chained after a world's own: code the Main Screen runs as it loads. */
const appendRows = (
  workspace: {blocks: {blocks: Row[]}},
  rows: readonly Row[],
): void => {
  let last: Row = workspace.blocks.blocks[0];
  while (last.next?.block) {
    last = last.next.block;
  }
  last.next = {
    block: rows.reduceRight<Row | undefined>(
      (next, row) => ({...row, ...(next ? {next: {block: next}} : {})}),
      undefined,
    ),
  };
};

/** A placement on the lesson's level, as `main.map` holds it. */
interface Placement {
  type: string;
  id: string;
  properties?: Record<string, Record<string, unknown>>;
}

/** The placements of one kind on the level, in order. */
const placementsOf = (workspace: object, kind: string): Placement[] =>
  (workspace as {map: {actors: Placement[]}}).map.actors.filter(
    one => one.type === kind,
  );

/**
 * A placement taken off the level and made in code instead: `add actor` under
 * the Main Screen's `when this screen loads`, put where it was, its body
 * `rows`.
 */
const asCode = (workspace: object, placement: Placement, rows: Row[]): void => {
  const map = (workspace as {map: {actors: Placement[]}}).map;
  map.actors = map.actors.filter(one => one !== placement);
  const {x, y} = placement.properties?.positional?.position as {
    x: number;
    y: number;
  };
  const me = {block: {type: 'world_this_actor'}};
  const number = (n: number) => ({
    shadow: {type: 'math_number', fields: {NUM: n}},
  });
  const body = [
    {
      type: 'world_set_position',
      inputs: {ACTOR: me, X: number(x), Y: number(y)},
    },
    ...rows,
  ].reduceRight<Row | undefined>(
    (next, row) => ({...row, ...(next ? {next: {block: next}} : {})}),
    undefined,
  );
  appendRows(workspace as {blocks: {blocks: Row[]}}, [
    {
      type: 'world_add_actor',
      fields: {ACTOR: placement.type},
      inputs: {DO: {block: body}},
    },
  ]);
};

/** A value the map inspector sets on a placement, under the trait it is of. */
const override = (
  placement: Placement,
  owner: string,
  id: string,
  value: unknown,
): void => {
  placement.properties = {
    ...placement.properties,
    [owner]: {...placement.properties?.[owner], [id]: value},
  };
};

// Every edit below is made through `editingGame`, so a view that changed a
// lesson on the way back would change what every check is run against.
describe.each(Object.keys(LESSONS))('the %s lesson, as one workspace', id => {
  it('is the same files when written back unedited', () => {
    const source = LESSONS[id as keyof typeof LESSONS].source;
    const parsed = (of: MultiFileSource) =>
      Object.fromEntries(
        Object.entries(of.files).map(([key, file]) => [
          key,
          {...file, contents: JSON.parse(file.contents || 'null')},
        ]),
      );
    expect(parsed(editingGame(source, contents => contents))).toEqual(
      parsed(source),
    );
  });
});

describe('the variable lesson’s check', () => {
  const lesson = LESSONS['memory/variable'];

  it('refuses a world with the numbers written out', async () => {
    const {passes} = await check('memory/variable', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a gap that has been given a name', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const gap = {id: 'gap', name: 'gap', type: 'Number'};
      const read = () => ({
        block: {type: 'variables_get_Number', fields: {VAR: gap}},
      });
      const rows = rowsOf(workspace);
      // Second Post at gap + 60, third at gap + gap + 60.
      const at = (n: number): Row => ({
        type: 'math_arithmetic',
        fields: {OP: 'ADD'},
        inputs:
          n === 1
            ? {A: read(), B: {shadow: {type: 'math_number', fields: {NUM: 60}}}}
            : {
                A: read(),
                B: {
                  block: {
                    type: 'math_arithmetic',
                    fields: {OP: 'ADD'},
                    inputs: {
                      A: read(),
                      B: {shadow: {type: 'math_number', fields: {NUM: 60}}},
                    },
                  },
                },
              },
      });
      inSocket(rows[1], 'DO')!.inputs!.X = {block: at(1)};
      inSocket(rows[2], 'DO')!.inputs!.X = {block: at(2)};
      // …and the name itself, set before anything reads it.
      workspace.blocks.blocks[0].next = {
        block: {
          type: 'variables_set_Number',
          fields: {VAR: gap},
          inputs: {VALUE: {shadow: {type: 'math_number', fields: {NUM: 100}}}},
          next: {block: rows[0]},
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('memory/variable', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Naming a value and reading it once is a longer way of writing the number,
  // which is exactly the false pass this check was written down against.
  it('refuses a name that is only read once', async () => {
    const once = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const gap = {id: 'gap', name: 'gap', type: 'Number'};
      const rows = rowsOf(workspace);
      inSocket(rows[1], 'DO')!.inputs!.X = {
        block: {type: 'variables_get_Number', fields: {VAR: gap}},
      };
      workspace.blocks.blocks[0].next = {
        block: {
          type: 'variables_set_Number',
          fields: {VAR: gap},
          inputs: {VALUE: {shadow: {type: 'math_number', fields: {NUM: 160}}}},
          next: {block: rows[0]},
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes} = await check('memory/variable', once);
    expect(passes).toBe(false);
  });
});

describe('the loop lesson’s check', () => {
  const lesson = LESSONS['memory/many'];

  it('refuses six Coins drawn as boxes', async () => {
    const {passes} = await check('memory/many', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one loop over all of them', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const coin = {id: 'c', name: 'coin', type: 'Actor'};
      const rows = rowsOf(workspace);
      rows[rows.length - 1].next = {
        block: {
          type: 'world_for_each',
          fields: {VAR: coin},
          inputs: {
            SOURCE: {block: {type: 'world_all_actors'}},
            DO: {
              block: {
                type: 'world_set_sprite',
                fields: {SPRITE: 'coin.png'},
                inputs: {
                  ACTOR: {
                    block: {type: 'variables_get_Actor', fields: {VAR: coin}},
                  },
                },
              },
            },
          },
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('memory/many', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Six blocks change all six Coins too. The shape half is what asks for the
  // loop, and it is the lesson — the outcome is identical either way.
  it('refuses six blocks that do the same thing', async () => {
    const byHand = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      for (const row of rowsOf(workspace)) {
        const place = inSocket(row, 'DO');
        if (place) {
          place.next = {
            block: {
              type: 'world_set_sprite',
              fields: {SPRITE: 'coin.png'},
            },
          };
        }
      }
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('memory/many', byHand);
    // It worked — and it is still not the lesson.
    expect(result.samples).toBeDefined();
    expect(passes).toBe(false);
  });
});

/** The chain under an `add actor`'s DO — `[set position, set text]`. */
const bodyOf = (row: Row): Row[] => {
  const body: Row[] = [];
  for (let at = inSocket(row, 'DO'); at; at = at.next?.block) {
    body.push(at);
  }
  return body;
};

/** `⟨"…"⟩ + ⟨“ value ”⟩`, which is what both these lessons draw. */
const joined = (first: string, second: object) => ({
  block: {
    type: 'text',
    fields: {TEXT: first},
    inputs: {ADD: {block: {type: 'world_as_text', inputs: {VALUE: second}}}},
  },
});

const THIS_ACTOR = {block: {type: 'world_this_actor'}};

/**
 * The SCRIPT half alone, with the workspace half skipped.
 *
 * For the two false passes below, which are false passes precisely because the
 * world does what was asked: the Labels agree, or they differ, and it is the
 * shape half that refuses. Asserting through `check` would prove only that
 * something said no.
 */
const playedOf = async (id: TileId, source: MultiFileSource) => {
  const {check: spec} = tile(id);
  const {world} = await compileProject(projectFiles(referByIds(source)));
  return playCheck(world, spec.run!);
};

/** The last sample of a count probe. */
const lastNumberOf = (samples: unknown[] | undefined): number =>
  (samples?.[samples.length - 1] ?? -1) as number;

/** The last sample of a probe, for a test that wants to read the number. */
const lastOf = (samples: unknown[] | undefined): {x: number}[] =>
  (samples?.[samples.length - 1] ?? []) as {x: number}[];

const outcomeOf = async (id: TileId, source: MultiFileSource) =>
  tile(id).check.passes!(await playedOf(id, source));

describe('the world-state lesson’s check', () => {
  const lesson = LESSONS['memory/world-state'];

  it('refuses two Labels that disagree', async () => {
    const {passes} = await check('memory/world-state', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one number both of them read', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as GameView;
      const lives = () => ({
        block: {type: 'world_get_ScreensMain_LivesProperty'},
      });
      for (const row of rowsOf(workspace)) {
        const text = bodyOf(row).find(
          block => block.type === 'world_set_ActorsLabel_TextProperty',
        );
        if (text) {
          text.inputs!.VALUE = joined('Lives: ', lives());
        }
      }
      // …and the declaration itself.
      declaring(workspace, {name: 'lives', type: 'number', value: '3'});
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('memory/world-state', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Two Labels agree the moment you type the same words into both, and that is
  // not one number — it is two copies that have not drifted apart YET.
  it('refuses the same words typed into both', async () => {
    const byHand = editing(lesson.source, GAME, contents =>
      contents.replace('Lives: 2', 'Lives: 3'),
    );
    // The world really does agree with itself…
    expect(await outcomeOf('memory/world-state', byHand)).toBe(true);
    // …and it is still two strings.
    const {passes} = await check('memory/world-state', byHand);
    expect(passes).toBe(false);
  });
});

describe('the actor-state lesson’s check', () => {
  const lesson = LESSONS['memory/actor-state'];

  /** `id of ⟨this actor⟩`, the property the solved lesson declares. */
  const ownId = () => ({
    block: {
      type: 'world_get_ActorsLamp_IdProperty',
      inputs: {ACTOR: THIS_ACTOR},
    },
  });

  /** The world with each Lamp given its own number, as the lesson says. */
  const worldWithOwnIds = (contents: string): string => {
    const workspace = JSON.parse(contents) as GameView;
    // The screen's own `id` goes: step 4 of the lesson, and nothing needs it.
    undeclaring(workspace, 'id');
    rowsOf(workspace).forEach((row, index) => {
      const [place, text] = bodyOf(row);
      place.next = {
        block: {
          type: 'world_set_ActorsLamp_IdProperty',
          inputs: {
            ACTOR: THIS_ACTOR,
            VALUE: {shadow: {type: 'math_number', fields: {NUM: index + 1}}},
          },
          next: {block: text},
        },
      };
      text.inputs!.VALUE = joined('lamp ', ownId());
    });
    return JSON.stringify(workspace);
  };

  it('refuses two Lamps reading the world’s one number', async () => {
    const {passes} = await check('memory/actor-state', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a number each Lamp holds for itself', async () => {
    const declared = editing(lesson.source, 'lamp.actor', contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      ownProperty(actorIn(workspace, 'Lamp'), {
        name: 'id',
        type: 'number',
        access: 'writable',
        value: '1',
      });
      return JSON.stringify(workspace);
    });
    const solved = editing(declared, GAME, worldWithOwnIds);
    const {passes, result} = await check('memory/actor-state', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The one that works and is still not the lesson: the text is built as each
  // Lamp is added, so setting the world's number in between makes the two
  // Labels differ. What it leaves behind is nothing — no Lamp holds a number,
  // and nothing can ask one afterwards.
  it('refuses the world’s number set twice', async () => {
    const twice = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // Between the two `add actor` rows: the first Lamp is built while the
      // number is 1, the second while it is 2.
      const rows = rowsOf(workspace);
      rows[0].next = {
        block: {
          type: 'world_set_ScreensMain_IdProperty',
          inputs: {
            VALUE: {shadow: {type: 'math_number', fields: {NUM: 2}}},
          },
          next: {block: rows[1]},
        },
      };
      return JSON.stringify(workspace);
    });
    // It worked: the two Labels really do say different things…
    expect(await outcomeOf('memory/actor-state', twice)).toBe(true);
    // …and no Lamp knows which one it is.
    const {passes} = await check('memory/actor-state', twice);
    expect(passes).toBe(false);
  });
});

describe('the score lesson’s check', () => {
  const lesson = LESSONS['memory/score'];

  it('refuses the tally the lesson starts with', async () => {
    // It counts perfectly — six clicks, six lines, one to six — and that is
    // the lesson: a tally is right and still cannot say when it is enough.
    const played = await playedOf('memory/score', lesson.source);
    expect(played.console).toEqual(['1', '2', '3', '4', '5', '6']);
    const {passes} = await check('memory/score', lesson.source);
    expect(passes).toBe(false);
  });

  /** The game with Scoring doing the counting, as the instructions say. */
  const swapped = (contents: string): string => {
    const workspace = JSON.parse(contents) as GameView;
    // The screen's `counted` goes, and Scoring's target score is set where
    // the screen's inspector sets a rule's.
    undeclaring(workspace, 'counted');
    workspace.screen.rules = [
      {
        setter: 'world_set_Scoring_TargetScoreProperty',
        type: 'number',
        value: '5',
      },
    ];
    // The click handler adds to the score and says nothing…
    const clicks = workspace.blocks.blocks.find(
      block => block.type === 'world_on_Mouse_IsPressedEvent',
    )!;
    clicks.next = {
      block: {
        type: 'world_do_Scoring_AddToTheScoreAction',
        inputs: {VALUE: {shadow: {type: 'math_number', fields: {NUM: 1}}}},
      },
    };
    // …and a second handler says the one thing worth saying.
    workspace.blocks.blocks.push({
      type: 'world_on_Scoring_TheTargetIsReachedEvent',
      x: 660,
      y: 20,
      next: {
        block: {
          type: 'world_print',
          inputs: {VALUE: {block: {type: 'world_get_Scoring_ScoreProperty'}}},
        },
      },
    } as unknown as Row);
    return JSON.stringify(workspace);
  };

  it('accepts the swap for the rule that already had it', async () => {
    const scored = importStockRule(lesson.source, stockRule('score')!).source;
    const solved = editing(scored, GAME, swapped);
    const {passes, result} = await check('memory/score', solved);
    expect(result.error).toBeUndefined();
    // Once, at five — not six times, and not at six.
    expect(result.console).toEqual(['5']);
    expect(passes).toBe(true);
  });
});

describe('the drawing lesson’s check', () => {
  const lesson = LESSONS['look/drawing'];

  it('refuses two Bars drawn the same', async () => {
    const {passes} = await check('look/drawing', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a width that reads the Bar', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // The green rectangle is the second `draw rectangle` in the drawing,
      // and its width is the number the lesson replaces.
      const drawing = rowOf(actorIn(workspace, 'Bar'), 'world_define_drawing');
      let row = inSocket(drawing, 'DO');
      const widths: Row[] = [];
      for (; row; row = row.next?.block) {
        if (row.type === 'world_draw_rectangle') {
          widths.push(row);
        }
      }
      widths[1].inputs!.WIDTH = {
        block: {
          type: 'math_arithmetic',
          fields: {OP: 'MULTIPLY'},
          inputs: {
            A: {shadow: {type: 'math_number', fields: {NUM: 96}}},
            B: {
              block: {
                type: 'world_get_ActorsBar_FractionProperty',
              },
            },
          },
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('look/drawing', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the backdrop lesson’s check', () => {
  const lesson = LESSONS['look/background'];

  it('refuses a world with a color and no picture', async () => {
    const {passes} = await check('look/background', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one set, tiled and slid on the map’s layer', async () => {
    // How the lesson is told now (specs/LOOK_PLAN.md): the three steps are
    // the map's Background controls, which write what the map gives its back
    // layer (specs/WORLD_LAYERS_PLAN.md).
    const solved = editing(lesson.source, GAME, contents => {
      const file = JSON.parse(contents) as {map: Record<string, unknown>};
      file.map.layers = [
        {
          id: 'main',
          background: {
            sprite: 'meadow.png',
            repeat: true,
            offset: {x: 40, y: 0},
          },
        },
      ];
      return JSON.stringify(file);
    });
    const {passes, result} = await check('look/background', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a backdrop set on the layer but never tiled', async () => {
    const half = editing(lesson.source, GAME, contents => {
      const file = JSON.parse(contents) as {map: Record<string, unknown>};
      file.map.layers = [
        {id: 'main', background: {sprite: 'meadow.png', offset: {x: 40, y: 0}}},
      ];
      return JSON.stringify(file);
    });
    const {passes} = await check('look/background', half);
    expect(passes).toBe(false);
  });

  it('accepts one that is set, tiled and slid', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const world = workspace.blocks.blocks[0];
      // Above the actor, which is where a learner drops them: the three blocks
      // the lesson asks for, in the order it asks for them.
      world.next = {
        block: {
          type: 'world_set_background',
          fields: {BACKGROUND: 'meadow.png'},
          next: {
            block: {
              type: 'world_set_background_repeat',
              // 'true' rather than 'tiled': the label is what a learner reads and the
              // value is what the block carries.
              fields: {REPEAT: 'true'},
              next: {
                block: {
                  type: 'world_set_background_offset',
                  inputs: {
                    OFFSET: {
                      block: {
                        type: 'world_vector',
                        fields: {VECTOR: {x: 40, y: 0}},
                      },
                    },
                  },
                  next: world.next,
                },
              },
            },
          },
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('look/background', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Each of the three on its own is not the lesson, and the check says so: a
  // backdrop that is set but not tiled is step two of four.
  it('refuses a backdrop that is only set', async () => {
    const half = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const world = workspace.blocks.blocks[0];
      world.next = {
        block: {
          type: 'world_set_background',
          fields: {BACKGROUND: 'meadow.png'},
          next: world.next,
        },
      };
      return JSON.stringify(workspace);
    });
    const {passes} = await check('look/background', half);
    expect(passes).toBe(false);
  });
});

describe('the animation lesson’s check', () => {
  const lesson = LESSONS['look/animation'];

  it('refuses a Hero wearing one picture', async () => {
    const {passes} = await check('look/animation', lesson.source);
    expect(passes).toBe(false);
  });

  it('opens its Hero in the Actor Editor, where an animation is made', () => {
    const hero = Object.values(lesson.source.files).find(
      file => file.name === 'hero.actor',
    )!;
    expect(isActorData(JSON.parse(hero.contents))).toBe(true);
  });

  it('accepts one playing a walk cycle', async () => {
    // What taking one from the library under Looks like does, in its two
    // moves: the image it reads lands in the project, and the actor keeps
    // the animation as its own Main (specs/ANIMATION_PLAN.md).
    const walk = stockAnimation('playerWalk')!;
    const imported = importStockAnimation(lesson.source, walk);
    const hero = Object.entries(imported.source.files).find(
      ([, file]) => file.name === 'hero.actor',
    )!;
    const solved = {
      ...imported.source,
      files: {
        ...imported.source.files,
        [hero[0]]: {
          ...hero[1],
          contents: JSON.stringify(
            withMainAnimation(
              JSON.parse(hero[1].contents) as ActorData,
              walk.timeline,
            ),
          ),
        },
      },
    };
    const {passes, result} = await check('look/animation', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the effect lesson’s check', () => {
  const lesson = LESSONS['look/effect'];

  it('refuses a world painted plainly', async () => {
    const {passes} = await check('look/effect', lesson.source);
    expect(passes).toBe(false);
  });

  /** What importing an effect and playing it comes to. */
  const playing = (where: 'coin' | 'both') => {
    const imported = importStockEffect(lesson.source, stockEffect('tint')!);
    return editing(imported.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Coin'), {
        type: 'world_add_effect',
        fields: {EFFECT: imported.path},
      });
      if (where === 'both') {
        const world = workspace.blocks.blocks[0];
        world.next = {
          block: {
            type: 'world_add_place_effect',
            fields: {EFFECT: imported.path, PLACE: 'world'},
            next: world.next,
          },
        };
      }
      return JSON.stringify(workspace);
    });
  };

  it('accepts one on an actor and one on the view', async () => {
    const {passes, result} = await check('look/effect', playing('both'));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Half the lesson: the actor is painted through it and the view is not.
  it('refuses an effect that is only on the actor', async () => {
    const {passes} = await check('look/effect', playing('coin'));
    expect(passes).toBe(false);
  });
});

describe('the knob lesson’s check', () => {
  const lesson = LESSONS['look/knob'];

  /** Fade's knob, as the knob blocks hold it. */
  const VISIBLE = {
    id: 'visible',
    name: 'visible',
    type: 'int',
    defaultValue: 50,
    min: 0,
    max: 100,
  };
  const knob = (type: string, value?: Row) => ({
    type,
    fields: {KNOB: 'visible', EFFECT: 'effects/fade'},
    extraState: {knob: VISIBLE},
    inputs: {
      ACTOR: {block: {type: 'world_this_actor'}},
      ...(value ? {EPARAM_0_0: {block: value}} : {}),
    },
  });
  const number = (n: number): Row => ({
    type: 'math_number',
    fields: {NUM: n},
  });

  it('refuses a Coin left at nothing', async () => {
    const {passes, result} = await check('look/knob', lesson.source);
    expect(result.error).toBeUndefined();
    expect(result.samples.coin?.[0]).toEqual([
      [{path: 'effects/fade', values: {visible: 0}}],
    ]);
    expect(passes).toBe(false);
  });

  it('accepts a knob raised each frame from what it reads', async () => {
    const raised = editing(lesson.source, GAME, contents =>
      eachFrame(
        contents,
        knob('world_set_effect_knob', {
          type: 'math_arithmetic',
          fields: {OP: 'ADD'},
          inputs: {
            A: {block: knob('world_effect_knob')},
            B: {block: number(2)},
          },
        }),
        'decide',
        'Coin',
      ),
    );
    const {passes, result} = await check('look/knob', raised);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The false pass: solid at once, and the same in every sample.
  it('refuses a knob set to 100 each frame', async () => {
    const solid = editing(lesson.source, GAME, contents =>
      eachFrame(
        contents,
        knob('world_set_effect_knob', number(100)),
        'decide',
        'Coin',
      ),
    );
    const {passes} = await check('look/knob', solid);
    expect(passes).toBe(false);
  });
});

describe('the edges lesson’s check', () => {
  const lesson = LESSONS['place/edges'];

  /** The Ball, with the traits a learner elected. */
  const electing2 = (traits: readonly string[]) =>
    editing(lesson.source, GAME, contents =>
      traits.reduce(
        (workspace, trait) => electing(workspace, trait, 'Ball'),
        contents,
      ),
    );

  it('refuses a Ball that leaves and keeps going', async () => {
    const {passes} = await check('place/edges', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one stopped across and wrapped down', async () => {
    const {passes, result} = await check(
      'place/edges',
      electing2(['Boundaries#StaysAcrossTrait', 'Screen Wrap#WrapsDownTrait']),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The false pass, and the reason the check reads two things: all four traits
  // keeps the Ball on screen, and it never wraps — it stops in the corner,
  // because on each axis the first answer to act is the only one seen.
  it('refuses all four traits at once', async () => {
    const {passes} = await check(
      'place/edges',
      electing2([
        'Boundaries#StaysAcrossTrait',
        'Boundaries#StaysDownTrait',
        'Screen Wrap#WrapsAcrossTrait',
        'Screen Wrap#WrapsDownTrait',
      ]),
    );
    expect(passes).toBe(false);
  });
});

describe('the map lesson’s check', () => {
  const lesson = LESSONS['place/map'];

  it('refuses a floor of three tiles', async () => {
    const {passes} = await check('place/map', lesson.source);
    expect(passes).toBe(false);
  });

  /** The room, painted — which is an edit to the world's main map. */
  const painted = (rows: number) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {
        map: {actors: Array<{type: string; id: string}>};
      };
      const kind = workspace.map.actors[0].type;
      const tiles = [];
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < 10; column++) {
          tiles.push({
            type: kind,
            id: `floor${row}_${column}`,
            properties: {
              positional: {
                position: {x: column * 32 + 16, y: 304 - row * 32},
              },
            },
          });
        }
      }
      workspace.map.actors = tiles;
      return JSON.stringify(workspace);
    });

  it('accepts a room painted on the grid', async () => {
    const {passes, result} = await check('place/map', painted(2));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // One row is a floor and not a room, and it is also what the starter nearly
  // has: the check asks for a second row so that "paint the walls" is part of
  // the lesson rather than an afterthought.
  it('refuses a single row', async () => {
    const {passes} = await check('place/map', painted(1));
    expect(passes).toBe(false);
  });
});

/**
 * The Game Viewport's camera, edited as the map editor edits it: its traits
 * and values live on the placement, not in blocks (`placementCameras`).
 */
const withMainCamera = (
  source: Parameters<typeof editing>[0],
  change: (camera: MainCameraSettings) => MainCameraSettings,
) =>
  editing(source, GAME, contents => {
    const view = JSON.parse(contents) as GameView;
    const game = view.screen.actors!.find(one => one.id === 'Game')!;
    const camera = (game.camera ?? {
      traits: [],
      values: [],
    }) as MainCameraSettings;
    game.camera = {...camera, ...change(camera)};
    return JSON.stringify(view);
  });

describe('the camera lesson’s check', () => {
  const lesson = LESSONS['place/camera'];

  /** Follows, onto the Hero, and Confined to the Map if asked. */
  const chasing = (confined: boolean) =>
    withMainCamera(lesson.source, () => ({
      traits: [
        'Camera Follow#FollowsTrait',
        ...(confined ? ['Camera Confined#ConfinedToTheMapTrait'] : []),
      ],
      values: [
        {
          setter: 'world_set_CameraFollow_ActorToFollowProperty',
          type: 'actor',
          value: actorPath('hero'),
        },
      ],
    }));

  it('refuses a view that never moves', async () => {
    const {passes} = await check('place/camera', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that follows and stops at the wall', async () => {
    const {passes, result} = await check('place/camera', chasing(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Following is the easy half and looks perfect for a second: the view leaves
  // the room behind the Hero and shows three screens of nothing.
  it('refuses following without confining', async () => {
    const {passes} = await check('place/camera', chasing(false));
    expect(passes).toBe(false);
  });
});

describe('the camera-feel lesson’s check', () => {
  const lesson = LESSONS['place/camera-feel'];

  /** The camera, with the traits a learner ticked and the numbers they set. */
  const tuned = (options: {ease?: boolean; deadzone?: boolean}) =>
    withMainCamera(lesson.source, camera => ({
      traits: [
        ...camera.traits,
        ...(options.ease ? ['Camera Ease#EasesTrait'] : []),
        ...(options.deadzone ? ['Camera Deadzone#HasADeadzoneTrait'] : []),
      ],
      values: [
        ...camera.values,
        ...(options.ease
          ? [
              {
                setter: 'world_set_CameraEase_SmoothnessProperty',
                type: 'number',
                value: '0.25',
              },
            ]
          : []),
        ...(options.deadzone
          ? [
              {
                setter: 'world_set_CameraDeadzone_SlackProperty',
                type: 'point',
                value: '64,32',
              },
            ]
          : []),
      ],
    }));

  it('starts where the camera lesson left off, kept on the Viewport', () => {
    // The camera is the Game Viewport's, made in its inspector.
    const screen = projectFiles(lesson.source)['screens/main.screen'];
    const game = (
      JSON.parse(screen) as {
        actors: Array<{id: string; camera?: {traits: string[]}}>;
      }
    ).actors.find(actor => actor.id === 'Game')!;
    expect(game.camera?.traits).toContain('Camera Follow#FollowsTrait');
  });

  it('refuses a view welded to the Hero', async () => {
    const {passes} = await check('place/camera-feel', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one with slack and a moment to catch up', async () => {
    const {passes, result} = await check(
      'place/camera-feel',
      tuned({ease: true, deadzone: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Each on its own answers one of the two complaints. Easing still lurches on
  // the first step; a deadzone alone still arrives with a bang.
  it('refuses easing alone', async () => {
    const {passes} = await check('place/camera-feel', tuned({ease: true}));
    expect(passes).toBe(false);
  });

  it('refuses a deadzone alone', async () => {
    const {passes} = await check('place/camera-feel', tuned({deadzone: true}));
    expect(passes).toBe(false);
  });
});

describe('the layers lesson’s check', () => {
  const lesson = LESSONS['place/layers'];

  it('refuses a score that scrolls away with the scenery', async () => {
    const {passes} = await check('place/layers', lesson.source);
    expect(passes).toBe(false);
  });

  interface MainMap {
    actors: Array<{type: string; id: string; layer?: string}>;
  }

  /**
   * The Hills on a layer of the World's that lags: the lesson's second half.
   * The layer is the Main Screen's to declare; the map places on it
   * (specs/WORLD_LAYERS_PLAN.md).
   */
  const hillsLag = (from: MultiFileSource = lesson.source) =>
    editing(
      editing(from, 'main.screen', contents => {
        const screen = JSON.parse(contents) as Record<string, unknown>;
        // Back to front: the hills behind everything.
        screen.worldLayers = [
          {id: 'layer2', name: 'Hills', depth: 2.5},
          {id: 'main'},
        ];
        return JSON.stringify(screen);
      }),
      'main.map',
      contents => {
        const map = JSON.parse(contents) as MainMap;
        map.actors = map.actors.map(actor =>
          actor.type === actorPath('hill')
            ? {...actor, layer: 'layer2'}
            : actor,
        );
        return JSON.stringify(map);
      },
    );

  /** The Score off the map and onto the Main Screen: the first half. */
  const scoreOnScreen = (from: MultiFileSource = lesson.source) =>
    editing(
      editing(from, 'main.map', contents => {
        const map = JSON.parse(contents) as MainMap;
        map.actors = map.actors.filter(
          actor => actor.type !== actorPath('score'),
        );
        return JSON.stringify(map);
      }),
      'main.screen',
      contents => {
        const screen = JSON.parse(contents) as {actors: object[]};
        screen.actors.push({
          type: actorPath('score'),
          id: 'Score',
          properties: {positional: {position: {x: 60, y: 30}}},
        });
        return JSON.stringify(screen);
      },
    );

  it('accepts a Score on the Main Screen and Hills that lag', async () => {
    const {passes, result} = await check(
      'place/layers',
      scoreOnScreen(hillsLag()),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('is a game whose Score is on the screen and whose Hills lag', async () => {
    // The check reads the files. This reads the game they build, so what the
    // check accepts is what a learner sees: the World's layers in the Main
    // Screen's order, and the Score the screen's, which no camera moves.
    const files = projectFiles(referByIds(scoreOnScreen(hillsLag())));
    const {world} = await compileProject(files);
    const layers = world.layers;
    expect(layers.map(layer => layer.id)).toEqual(['layer2', 'main']);
    expect(layers[0].depth).toBe(2.5);
    const spaces = (type: string) => [
      ...new Set(
        world
          .renderSnapshot()
          .filter(drawn => drawn.actor.type === refFor(files, type))
          .map(drawn => drawn.space ?? 'screen'),
      ),
    ];
    expect(spaces('actors/score')).toEqual(['screen']);
    expect(spaces('actors/hill')).toEqual(['world']);
  });

  it('follows a Hero who is on the map, from the Game Viewport’s camera', async () => {
    // The camera is told whom to follow as the level is built. The Hero is a
    // placement, and the map is loaded before the rows, so there is a Hero to
    // be told about (specs/MAP_BEFORE_ROWS_PLAN.md). Loaded after them, the
    // camera followed nobody and the view never moved.
    const {world} = await compileProject(projectFiles(lesson.source));
    const {samples} = playCheck(world, {
      probes: {view: {kind: 'cameras'}},
      trace: Array.from({length: 8}, () => ({
        hold: ['ArrowRight'],
        seconds: 0.5,
      })),
    });
    const at = (index: number) =>
      (
        (samples.view ?? []).at(index) as Array<{active: boolean; x: number}>
      ).find(camera => camera.active)!.x;
    expect(at(-1)).toBeGreaterThan(at(0) + 100);
  });

  it('refuses a Score on the screen with the Hills left behind', async () => {
    const {passes} = await check('place/layers', scoreOnScreen());
    expect(passes).toBe(false);
  });

  it('refuses Hills that lag with the Score left in the level', async () => {
    const {passes} = await check('place/layers', hillsLag());
    expect(passes).toBe(false);
  });

  it('refuses a layer that is declared and holds nothing', async () => {
    // The strip used and the Layer dropdown not: a lagging layer in the
    // World, and the Hills still on `main`.
    const source = editing(scoreOnScreen(hillsLag()), 'main.map', contents => {
      const map = JSON.parse(contents) as MainMap;
      map.actors = map.actors.map(actor => ({type: actor.type, id: actor.id}));
      return JSON.stringify(map);
    });
    const {passes} = await check('place/layers', source);
    expect(passes).toBe(false);
  });
});

describe('the screen lesson’s check', () => {
  // specs/SCREEN_STACK_PLAN.md, step 7.
  const lesson = LESSONS['story/screen'];

  /** The P handler with `show screen ⟨pauseMenu⟩` under its pause. */
  const shown = editing(lesson.source, 'main.screen', contents => {
    const screen = JSON.parse(contents) as {
      blocks: {blocks: {blocks: Array<Record<string, unknown>>}};
    };
    for (const root of screen.blocks.blocks.blocks) {
      if (root.type !== 'world_on_Input_IsPressedEvent') {
        continue;
      }
      root.next = {
        block: {
          type: 'world_pause_game',
          next: {
            block: {
              type: 'world_show_screen',
              fields: {SCREEN: 'screens/pauseMenu'},
            },
          },
        },
      };
    }
    return JSON.stringify(screen);
  });

  it('refuses a pause nothing shows', async () => {
    const {passes} = await check('story/screen', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the menu shown on P and taken off by Resume', async () => {
    const {passes, result} = await check('story/screen', shown);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the watch lesson’s check', () => {
  const lesson = LESSONS['story/watch'];

  /** The Main Screen's code with `when any ⟨Player⟩ is damaged` filling it. */
  const hearing = () =>
    editing(lesson.source, 'main.screen', contents => {
      const screen = JSON.parse(contents) as {
        blocks: {blocks: {blocks: object[]}};
      };
      const of = (exportName: string) => ({
        block: {
          type: `world_get_Health_${exportName}`,
          inputs: {ACTOR: {block: {type: 'world_subject_actor'}}},
        },
      });
      screen.blocks.blocks.blocks.push({
        type: 'world_on_Health_IsDamagedEvent',
        fields: {SUBJECT: 'actors/player'},
        x: 20,
        y: 400,
        next: {
          block: {
            type: 'world_set_ActorsProgressBar_FractionProperty',
            inputs: {
              ACTOR: {
                block: {type: 'world_placement', fields: {NAME: 'HealthBar'}},
              },
              VALUE: {
                block: {
                  type: 'math_arithmetic',
                  fields: {OP: 'DIVIDE'},
                  inputs: {
                    A: of('HealthProperty'),
                    B: of('MostHealthProperty'),
                  },
                },
              },
            },
          },
        },
      });
      return JSON.stringify(screen);
    });

  it('refuses a bar that never moves', async () => {
    const {passes} = await check('story/watch', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the Main Screen hearing any Player being damaged', async () => {
    const {passes, result} = await check('story/watch', hearing());
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the placement-script lesson’s check', () => {
  const lesson = LESSONS['place/script'];

  /**
   * What the sign says once both Buttons have been clicked, by playing the
   * check's script whatever its shape half thinks — which is how a near-miss
   * is shown to WORK before it is shown to be refused.
   */
  const signAfter = async (source: MultiFileSource) => {
    const {world} = await compileProject(projectFiles(referByIds(source)));
    const {samples} = playCheck(world, tile('place/script').check.run!);
    return ((samples.said ?? []).at(-1) as unknown[] | undefined)?.[0];
  };

  interface Placement {
    id: string;
    blocks?: object;
  }

  /** `when ⟨this actor⟩ is clicked: set text of ⟨the ⟨Sign⟩⟩ to ⟨words⟩`. */
  const says = (text: string) => ({
    blocks: {
      blocks: [
        {
          type: 'world_on_Mouse_IsClickedWithEvent',
          x: 20,
          y: 20,
          fields: {FILTER0: ''},
          next: {
            block: {
              type: 'world_set_ActorsLabel_TextProperty',
              inputs: {
                ACTOR: {
                  block: {type: 'world_placement', fields: {NAME: 'Sign'}},
                },
                VALUE: {shadow: {type: 'text', fields: {TEXT: text}}},
              },
            },
          },
        },
      ],
    },
  });

  /** The lesson done, with a knob for what each Button's script says. */
  const scripted = (red: string, blue: string, keepWorldHat = false) =>
    editing(lesson.source, GAME, contents => {
      const file = JSON.parse(contents) as {
        blocks: {blocks: Row[]};
        map: {actors: Placement[]};
      };
      if (!keepWorldHat) {
        file.blocks.blocks = file.blocks.blocks.filter(
          root => root.type !== 'world_on_Mouse_IsClickedWithEvent',
        );
      }
      file.map.actors = file.map.actors.map(actor =>
        actor.id === 'Red'
          ? {...actor, blocks: says(red)}
          : actor.id === 'Blue'
            ? {...actor, blocks: says(blue)}
            : actor,
      );
      return JSON.stringify(file);
    });

  it('refuses a sign that says PRESSED whichever is clicked', async () => {
    const {passes} = await check('place/script', lesson.source);
    expect(passes).toBe(false);
    // …and it does say PRESSED: the starter runs, and is wrong.
    expect(await signAfter(lesson.source)).toBe('PRESSED');
  });

  it('accepts a script on each Button', async () => {
    const {passes, result} = await check(
      'place/script',
      scripted('RED', 'BLUE'),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses two scripts that say the same thing', async () => {
    const {passes} = await check('place/script', scripted('RED', 'RED'));
    expect(passes).toBe(false);
  });

  it('refuses one handler that copies the clicked Button’s words', async () => {
    // The near-miss the tile names: it WORKS, from the world, with no script
    // anywhere — so the run passes and the shape half is what refuses it.
    const source = editing(lesson.source, GAME, contents => {
      const file = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const hat = file.blocks.blocks.find(
        root => root.type === 'world_on_Mouse_IsClickedWithEvent',
      )!;
      hat.next!.block!.inputs!.VALUE = {
        block: {
          type: 'world_get_ActorsLabel_TextProperty',
          // The Button the hat matched, which under `any ⟨Button⟩` is
          // what `this actor` means.
        },
      } as never;
      return JSON.stringify(file);
    });
    expect(await signAfter(source)).toBe('BLUE');
    const {passes} = await check('place/script', source);
    expect(passes).toBe(false);
  });
});

describe('the surfaces lesson’s check', () => {
  const lesson = LESSONS['platformer/surfaces'];

  /** The lesson done, or any part of it: one `use trait` per named actor. */
  const acting = (traits: Record<string, string>) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      for (const [actor, trait] of Object.entries(traits)) {
        under(actorIn(workspace, actor), {
          type: 'world_use_trait',
          fields: {TRAIT: trait},
        });
      }
      return JSON.stringify(workspace);
    });

  const DONE = {
    Hero: 'Surfaces#StandsOnSurfacesTrait',
    Belt: 'Surfaces#ConveysTrait',
    Sludge: 'Surfaces#SlowsTrait',
    Ice: 'Surfaces#SlipperyTrait',
  };

  it('refuses three floors that are only pictures', async () => {
    const {passes} = await check('platformer/surfaces', lesson.source);
    expect(passes).toBe(false);
  });

  it('refuses a walker with nothing to walk on', async () => {
    // The listener without the floors, which is the lesson's first step and
    // changes nothing at all — which is what its instructions say.
    const {passes} = await check(
      'platformer/surfaces',
      acting({Hero: DONE.Hero}),
    );
    expect(passes).toBe(false);
  });

  it('refuses a belt and sludge without the ice', async () => {
    // The false pass, made concrete: two thirds of the lesson makes the walk
    // longer and slower, and the check must not read that as done. Turning
    // round at the end is the part only ice refuses.
    const {passes} = await check(
      'platformer/surfaces',
      acting({Hero: DONE.Hero, Belt: DONE.Belt, Sludge: DONE.Sludge}),
    );
    expect(passes).toBe(false);
  });

  it('accepts all three floors acting', async () => {
    const {passes, result} = await check('platformer/surfaces', acting(DONE));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the enemy lesson’s check', () => {
  const lesson = LESSONS['platformer/enemies'];

  /** The Ball given a trait, whichever one. */
  const rolling = (trait: string) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Ball'), {
        type: 'world_use_trait',
        fields: {TRAIT: trait},
      });
      return JSON.stringify(workspace);
    });

  it('refuses the ball that sits there', async () => {
    const {passes} = await check('platformer/enemies', lesson.source);
    expect(passes).toBe(false);
  });

  it('refuses a patrol, which also goes back and forth', async () => {
    // The false pass written on the tile, made concrete. A patrol turns after
    // a fixed time, so its turning points slide along the corridor as the two
    // periods drift — and the check measures WHERE it turned.
    const {passes, result} = await check(
      'platformer/enemies',
      rolling('Patrol#PatrolsAcrossTrait'),
    );
    // It really did go back and forth, which is why "it reversed" would not
    // have been enough to ask.
    const xs = (result.samples.ball as {x: number}[][]).map(at => at[0].x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(30);
    expect(passes).toBe(false);
  });

  it('accepts something that turns at the wall', async () => {
    const {passes, result} = await check(
      'platformer/enemies',
      rolling('Turning#TurnsWhenItHitsSomethingTrait'),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the hunter lesson’s check', () => {
  const lesson = LESSONS['platformer/hunter'];

  /** The lesson done: Chases swapped for Prowls, and the quarry re-pointed. */
  const prowling = () =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // The trait and the setter, which the lesson names as two edits: the
      // trait is the Robot's data, and the setter is in its code, so this
      // descends.
      const robot = actorIn(workspace, 'Robot') as Record<string, unknown>;
      const data = robot[DATA] as ActorData;
      robot[DATA] = {
        ...data,
        traits: (data.traits ?? []).map(trait =>
          trait === 'Steering#ChasesTrait' ? 'Prowling#ProwlsTrait' : trait,
        ),
      };
      const swap = (row: Row | undefined) => {
        for (let at = row; at; at = at.next?.block) {
          if (at.type === 'world_set_Steering_ActorToChaseProperty') {
            at.type = 'world_set_Prowling_ActorToHuntProperty';
          }
          swap(inSocket(at, 'DO'));
        }
      };
      swap(robot as Row);
      for (const root of workspace.blocks.blocks) {
        if ((root as Record<string, unknown>)[FROM] === robot[FROM]) {
          swap(root);
        }
      }
      return JSON.stringify(workspace);
    });

  it('refuses the chaser it starts from', async () => {
    // The false pass written on the tile, and it is the starter: a chaser
    // really does come after you, and really cannot get up a ladder.
    const {passes, result} = await check('platformer/hunter', lesson.source);
    const ys = (result.samples.robot as {y: number}[][]).map(at => at[0].y);
    // It really is chasing rather than stuck: the Hero is straight above it,
    // so it rises — and stops dead against the underside of the floor she is
    // standing on, which is the whole of what a chaser can do here.
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(40);
    expect(passes).toBe(false);
  });

  it('accepts a robot that takes the ladder', async () => {
    const {passes, result} = await check('platformer/hunter', prowling());
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the ladder lesson’s check', () => {
  const lesson = LESSONS['platformer/ladders'];

  /** The two `use trait` rows the lesson asks for. */
  /**
   * `arrows` writes the blocks the sparkles write, which is where the control
   * scheme lives: `Climbs` is the mechanic and the keys are the actor's own
   * `presses`/`releases` handlers (`actors/enhance/climbArrows`). A hero given
   * the trait and nothing else can climb and is never told to, which is step 7
   * of the lesson and is not a pass.
   *
   * ROOTS, not rows under the Hero: a hat takes no previous connection, so
   * it stands beside the definition in the Hero's own file.
   */
  const climbing = (
    heroTraits: readonly string[],
    ladderTraits: string[],
    arrows = false,
  ) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      for (const trait of heroTraits) {
        under(actorIn(workspace, 'Hero'), {
          type: 'world_use_trait',
          fields: {TRAIT: trait},
        });
      }
      if (arrows) {
        workspace.blocks.blocks.push(
          // The hats are the Hero's, so they go in its file: stamped the way
          // `editing` stamps the Hero's own root, which is where it files them.
          ...(
            climbArrowsHandlers({
              kind: 'actor',
              path: 'actors/hero',
              name: 'Hero',
            }) as Row[]
          ).map(
            hat =>
              ({
                ...hat,
                [FROM]: (actorIn(workspace, 'Hero') as Record<string, unknown>)[
                  FROM
                ],
              }) as Row,
          ),
        );
      }
      for (const trait of ladderTraits) {
        under(actorIn(workspace, 'Ladder'), {
          type: 'world_use_trait',
          fields: {TRAIT: trait},
        });
      }
      return JSON.stringify(workspace);
    });

  it('refuses the picture it starts from', async () => {
    // A ladder that is only a drawing, which is the whole of the starter.
    const {passes} = await check('platformer/ladders', lesson.source);
    expect(passes).toBe(false);
  });

  it('refuses a climber with nothing to climb', async () => {
    // Half the lesson: the Hero can climb and the ladder is still a picture,
    // so `start climbing up` is refused every frame and nothing moves.
    const {passes} = await check(
      'platformer/ladders',
      climbing(['Climbing#ClimbsTrait'], [], true),
    );
    expect(passes).toBe(false);
  });

  it('accepts a ladder and somebody to climb it', async () => {
    const {passes, result} = await check(
      'platformer/ladders',
      climbing(['Climbing#ClimbsTrait'], ['Climbing#CanBeClimbedTrait'], true),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the jetpack lesson’s check', () => {
  const lesson = LESSONS['platformer/jetpack'];

  /** The Hero given the trait, and the switch on the two moments a key gives. */
  const flying = () =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Hero'), {
        type: 'world_use_trait',
        fields: {TRAIT: 'Jetpack#FliesWithAJetpackTrait'},
      });
      // The press starts it, BESIDE the jump the lesson opens with rather
      // than in place of it: with an empty tank `start flying` does nothing,
      // so the same press is still a jump and no question had to be written.
      const hat = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Input_PressesEvent',
      )!;
      const jump = hat.next!.block!;
      jump.next = {
        block: {
          type: 'world_do_Jetpack_StartFlyingAction',
          inputs: {VALUE: {block: {type: 'world_this_actor'}}},
        },
      };
      // …and the release stops it. Two moments, two blocks, and no frames
      // counted anywhere in the project.
      workspace.blocks.blocks.push({
        type: 'world_on_Input_ReleasesEvent',
        fields: {FILTER0: 'space', SUBJECT: actorPath('hero')},
        next: {
          block: {
            type: 'world_do_Jetpack_StopFlyingAction',
            inputs: {VALUE: {block: {type: 'world_this_actor'}}},
          },
        },
      } as Row);
      return JSON.stringify(workspace);
    });

  /** …and the other way of clearing the ledge, which is not the lesson. */
  const strongerJump = () =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Hero'), {
        type: 'world_set_Jumping_JumpStrengthProperty',
        inputs: {
          ACTOR: {block: {type: 'world_this_actor'}},
          VALUE: {shadow: {type: 'math_number', fields: {NUM: 12}}},
        },
      });
      return JSON.stringify(workspace);
    });

  it('refuses the jump it starts from, however long the key is held', async () => {
    // A press is a moment. Holding for a second and a fifth is one jump, and
    // one jump does not reach a ledge six tiles up.
    const {passes} = await check('platformer/jetpack', lesson.source);
    expect(passes).toBe(false);
  });

  it('refuses a jump tuned until it clears the ledge', async () => {
    // The false pass written on the tile. It gets up there and spends nothing,
    // which is why the check reads the tank as well as the height.
    const {passes, result} = await check('platformer/jetpack', strongerJump());
    expect(
      Math.min(...(result.samples.hero as {y: number}[][]).map(at => at[0].y)),
    ).toBeLessThan(120);
    expect(passes).toBe(false);
  });

  it('accepts the switch on the press and the release', async () => {
    const {passes, result} = await check('platformer/jetpack', flying());
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the jump lesson’s check', () => {
  const lesson = LESSONS['platformer/jump'];

  /** The Hero given the trait, the action, and however many jumps. */
  const jumping = (allowed?: number) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Hero'), {
        type: 'world_use_trait',
        fields: {TRAIT: 'Jumping#JumpsTrait'},
      });
      // The handler's body becomes the action — `make ⟨…⟩ jump`, whose subject
      // socket is VALUE rather than ACTOR.
      const hat = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Input_PressesEvent',
      )!;
      hat.next = {
        block: {
          type: 'world_do_Jumping_MakeJumpAction',
          inputs: {VALUE: {block: {type: 'world_this_actor'}}},
        },
      };
      if (allowed !== undefined) {
        const [hero] = placementsOf(workspace, actorPath('hero'));
        override(hero, 'Jumps', 'jumps_allowed', allowed);
      }
      return JSON.stringify(workspace);
    });

  it('refuses the hand-written jump it starts from', async () => {
    const {passes, result} = await check('platformer/jump', lesson.source);
    // It goes up, and up, and up: three presses and it is off the top.
    expect(
      Math.min(...(result.samples.hero as {y: number}[][]).map(at => at[0].y)),
    ).toBeLessThan(0);
    expect(passes).toBe(false);
  });

  it('refuses one jump, which is the lesson half done', async () => {
    const {passes} = await check('platformer/jump', jumping());
    expect(passes).toBe(false);
  });

  it('accepts two, spent and no more', async () => {
    const {passes, result} = await check('platformer/jump', jumping(2));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The other end of the same mistake: a jump with no limit answers the third
  // press too, and the Hero climbs out of the world.
  it('refuses a jump with no limit', async () => {
    const {passes} = await check('platformer/jump', jumping(99));
    expect(passes).toBe(false);
  });
});

describe('the pickups lesson’s check', () => {
  const lesson = LESSONS['platformer/pickups'];

  it('refuses a Hero that walks through them', async () => {
    const {passes} = await check('platformer/pickups', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the two abilities, one on each side', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      electing(
        electing(contents, 'Collection#CollectsTrait', 'Hero'),
        'Collection#CanBeCollectedTrait',
        'Coin',
      ),
    );
    const {passes, result} = await check('platformer/pickups', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // One side is not a pair: a Hero that collects and coins that cannot be
  // collected walks through them exactly as before.
  it('refuses only the Hero electing', async () => {
    const half = editing(lesson.source, GAME, contents =>
      electing(contents, 'Collection#CollectsTrait', 'Hero'),
    );
    const {passes} = await check('platformer/pickups', half);
    expect(passes).toBe(false);
  });
});

describe('the hazards lesson’s check', () => {
  const lesson = LESSONS['platformer/hazards'];

  it('refuses a spike that does not mind', async () => {
    const {passes} = await check('platformer/hazards', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the two abilities, one on each side', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      electing(
        electing(contents, 'Health#HasHealthTrait', 'Hero'),
        'Health#DealsDamageTrait',
        'Spike',
      ),
    );
    const {passes, result} = await check('platformer/hazards', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // A Hero that can be hurt and a Spike that hurts nobody: the pair is what
  // does it, and one half of a pair does nothing at all.
  it('refuses a Hero with health and a harmless spike', async () => {
    const half = editing(lesson.source, GAME, contents =>
      electing(contents, 'Health#HasHealthTrait', 'Hero'),
    );
    const {passes} = await check('platformer/hazards', half);
    expect(passes).toBe(false);
  });
});

describe('the level lesson’s check', () => {
  const lesson = LESSONS['platformer/level'];

  /** `when ⟨any Hero⟩ starts touching → …`, with or without the question. */
  const winning = (asking: boolean) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const win: Row = {
        type: 'world_set_ScreensMain_WonProperty',
        inputs: {
          VALUE: {block: {type: 'logic_boolean', fields: {BOOL: 'TRUE'}}},
        },
      };
      workspace.blocks.blocks.push({
        type: 'world_on_Collisions_StartsTouchingEvent',
        x: 700,
        y: 20,
        fields: {FILTER0: ''},
        next: {
          block: asking
            ? {
                type: 'controls_if',
                inputs: {
                  IF0: {
                    block: {
                      type: 'world_is_a',
                      fields: {TYPE: actorPath('flag')},
                      inputs: {ACTOR: {block: {type: 'world_object_actor'}}},
                    },
                  },
                  DO0: {block: win},
                },
              }
            : win,
        },
      } as unknown as Row);
      return JSON.stringify(workspace);
    });

  it('refuses a Flag that means nothing', async () => {
    const {passes} = await check('platformer/level', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a win that asks what it touched', async () => {
    const {passes, result} = await check('platformer/level', winning(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The false pass the tile was written against: a win on any touch is true
  // from the first Coin, which is a level you cannot lose and cannot play.
  it('refuses a win that fires on any touch', async () => {
    const {passes} = await check('platformer/level', winning(false));
    expect(passes).toBe(false);
  });
});

describe('the bounce lesson’s check', () => {
  const lesson = LESSONS['arcade/bounce'];

  /** The Wall given a bounciness, where a kind's properties are set. */
  const bouncy = (amount: number) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Wall'), {
        type: 'world_set_SolidBodies_BouncinessProperty',
        inputs: {
          ACTOR: {block: {type: 'world_this_actor'}},
          VALUE: {shadow: {type: 'math_number', fields: {NUM: amount}}},
        },
      });
      return JSON.stringify(workspace);
    });

  it('refuses a Ball that stops at the wall', async () => {
    const {passes} = await check('arcade/bounce', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a wall that gives all the speed back', async () => {
    const {passes, result} = await check('arcade/bounce', bouncy(1));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Half is a bounce and is not the lesson: every bounce is smaller than the
  // last, which is what the check measures at the two ends of the run.
  it('refuses a bounce that decays', async () => {
    const {passes} = await check('arcade/bounce', bouncy(0.5));
    expect(passes).toBe(false);
  });
});

describe('the paddle lesson’s check', () => {
  const lesson = LESSONS['arcade/paddle'];

  it('refuses a fence around the position', async () => {
    const {passes, result} = await check('arcade/paddle', lesson.source);
    // It does stop — with its middle at the wall, so half of it is outside.
    expect(lastOf(result.samples.paddle)[0].x).toBeLessThan(4);
    expect(passes).toBe(false);
  });

  it('accepts the rule that knows how wide it is', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const paddle = actorIn(workspace, 'Paddle');
      without(paddle, 'world_trait_step');
      under(paddle, {
        type: 'world_use_trait',
        fields: {TRAIT: 'Boundaries#StaysAcrossTrait'},
      });
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('arcade/paddle', solved);
    expect(result.error).toBeUndefined();
    // Forty-eight, which is half of ninety-six, and nowhere written down.
    expect(lastOf(result.samples.paddle)[0].x).toBeCloseTo(48, 0);
    expect(passes).toBe(true);
  });
});

describe('the zapping lesson’s check', () => {
  const lesson = LESSONS['arcade/zap'];

  /** The recharge in front of the spawn, and optionally a lifetime behind. */
  const armed = (lifetime?: number) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      under(actorIn(workspace, 'Ship'), {
        type: 'world_use_trait',
        fields: {TRAIT: 'Zapping#ZapsTrait'},
      });
      // The press asks to zap; the spawn moves to the `zaps` event, which is
      // the moment the rule answers yes.
      const hat = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Input_PressesEvent',
      )!;
      const spawn = hat.next!.block!;
      hat.next = {
        block: {
          type: 'world_do_Zapping_MakeZapAction',
          inputs: {VALUE: {block: {type: 'world_this_actor'}}},
        },
      };
      workspace.blocks.blocks.push({
        type: 'world_on_Zapping_ZapsEvent',
        x: 900,
        y: 20,
        fields: {SUBJECT: actorPath('ship')},
        next: {block: spawn},
      } as unknown as Row);
      if (lifetime !== undefined) {
        const ball = actorIn(workspace, 'Energy Ball');
        under(ball, {
          type: 'world_set_Expiry_LifetimeProperty',
          inputs: {
            ACTOR: {block: {type: 'world_this_actor'}},
            VALUE: {shadow: {type: 'math_number', fields: {NUM: lifetime}}},
          },
        });
        under(ball, {
          type: 'world_use_trait',
          fields: {TRAIT: 'Expiry#ExpiresTrait'},
        });
      }
      return JSON.stringify(workspace);
    });

  it('refuses one per press that never leaves', async () => {
    const {passes, result} = await check('arcade/zap', lesson.source);
    // Ten presses, ten balls, and all ten still there at the end.
    expect(lastNumberOf(result.samples.balls)).toBe(10);
    expect(passes).toBe(false);
  });

  it('refuses a recharge with nothing to clean up', async () => {
    const {passes} = await check('arcade/zap', armed());
    expect(passes).toBe(false);
  });

  it('accepts a recharge in front and a lifetime behind', async () => {
    const {passes, result} = await check('arcade/zap', armed(1));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the bricks lesson’s check', () => {
  const lesson = LESSONS['arcade/bricks'];

  /** The ending, asked where the lesson says to ask it — or on any Brick. */
  const ending = (options: {counting: boolean; where: 'frame' | 'handler'}) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const done: Row = {
        type: 'controls_if',
        inputs: {
          IF0: {
            block: options.counting
              ? {
                  type: 'logic_compare',
                  fields: {OP: 'EQ'},
                  inputs: {
                    A: {
                      block: {
                        type: 'world_count_of_kind',
                        fields: {TYPE: actorPath('brick')},
                        inputs: {LIST: {block: {type: 'world_all_actors'}}},
                      },
                    },
                    B: {shadow: {type: 'math_number', fields: {NUM: 0}}},
                  },
                }
              : {type: 'logic_boolean', fields: {BOOL: 'TRUE'}},
          },
          DO0: {
            block: {
              type: 'world_set_ScreensMain_ClearedProperty',
              inputs: {
                VALUE: {block: {type: 'logic_boolean', fields: {BOOL: 'TRUE'}}},
              },
            },
          },
        },
      };
      if (options.where === 'frame') {
        under(actorIn(workspace, 'Ball'), {
          type: 'world_trait_step',
          fields: {PHASE: 'decide', NAME: 'is it over'},
          inputs: {DO: {block: done}},
        });
      } else {
        const hat = workspace.blocks.blocks.find(
          block => block.type === 'world_on_Collisions_StartsTouchingEvent',
        )!;
        hat.next!.block!.next = {block: done};
      }
      return JSON.stringify(workspace);
    });

  it('refuses a game that never ends', async () => {
    const {passes} = await check('arcade/bricks', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the question asked each frame', async () => {
    const {passes, result} = await check(
      'arcade/bricks',
      ending({counting: true, where: 'frame'}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses an ending on any Brick going', async () => {
    const {passes} = await check(
      'arcade/bricks',
      ending({counting: false, where: 'frame'}),
    );
    expect(passes).toBe(false);
  });

  // Step 4 of the lesson, as a test: the same question in the touch handler
  // never fires, because `remove actor` takes effect at the END of the frame
  // and the Brick just removed is still in `all actors` while it is counted.
  it('refuses the count taken in the handler that removes', async () => {
    const {passes} = await check(
      'arcade/bricks',
      ending({counting: true, where: 'handler'}),
    );
    expect(passes).toBe(false);
  });
});

describe('the waves lesson’s check', () => {
  const lesson = LESSONS['arcade/waves'];

  /** The timer handler, told to shrink its own period — or to send two. */
  const harder = (how: 'sooner' | 'more') =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const hat = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Time_TimerFiresEvent',
      )!;
      const spawn = hat.next!.block!;
      spawn.next = {
        block:
          how === 'sooner'
            ? {
                type: 'world_set_Time_TimerPeriodProperty',
                inputs: {
                  ACTOR: {block: {type: 'world_this_actor'}},
                  VALUE: {
                    block: {
                      type: 'math_arithmetic',
                      fields: {OP: 'MULTIPLY'},
                      inputs: {
                        A: {
                          block: {
                            type: 'world_get_Time_TimerPeriodProperty',
                            inputs: {
                              ACTOR: {block: {type: 'world_this_actor'}},
                            },
                          },
                        },
                        B: {shadow: {type: 'math_number', fields: {NUM: 0.8}}},
                      },
                    },
                  },
                },
              }
            : // A second Rock every time, which is harder and is not this.
              (JSON.parse(JSON.stringify(spawn)) as Row),
      };
      return JSON.stringify(workspace);
    });

  it('refuses a Rock a second, forever', async () => {
    const {passes} = await check('arcade/waves', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a period that closes on itself', async () => {
    const {passes, result} = await check('arcade/waves', harder('sooner'));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses more Rocks at the same interval', async () => {
    const {passes} = await check('arcade/waves', harder('more'));
    expect(passes).toBe(false);
  });
});

describe('the words lesson’s check', () => {
  const lesson = LESSONS['story/text'];

  it('refuses a line drawn off both edges', async () => {
    const {passes} = await check('story/text', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the line moved into a Speech Box', async () => {
    // What importing does: the stock actor lands in the project, and the world
    // places it — which is the lesson's two moves.
    const withBox = importStockActor(
      lesson.source,
      stockActorById('speechBox')!,
    ).source;
    const solved = editing(withBox, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // The Label taken off the map and a Speech Box put down, saying what
      // it said.
      const [label] = placementsOf(workspace, 'actors/label');
      label.type = 'actors/speechBox';
      label.id = 'speechBox';
      override(label, 'positional', 'position', {x: 20, y: 200});
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('story/text', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the reveal lesson’s check', () => {
  const lesson = LESSONS['story/reveal'];

  /** The Box told to reveal, and optionally to answer a click. */
  const revealing = (skip: boolean) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const [box] = placementsOf(workspace, 'actors/speechBox');
      const line = String(box.properties?.Label?.text);
      const me = {block: {type: 'world_this_actor'}};
      // Said rather than set: showing a line and saying one are different
      // things, and only the second types it out.
      const said: Row = {
        type: 'world_do_ActorsSpeechBox_SayAction',
        inputs: {
          ACTOR: me,
          VALUE: {shadow: {type: 'text', fields: {TEXT: line}}},
        },
      };
      asCode(
        workspace,
        box,
        skip
          ? [
              {
                type: 'world_add_trait',
                fields: {TRAIT: 'Mouse#CanBeClickedTrait'},
                inputs: {ACTOR: me},
              },
              said,
            ]
          : [said],
      );
      if (skip) {
        workspace.blocks.blocks.push({
          type: 'world_on_Mouse_IsClickedWithEvent',
          x: 700,
          y: 20,
          fields: {FILTER0: '', SUBJECT: 'actors/speechBox'},
          next: {
            block: {
              type: 'world_do_ActorsSpeechBox_ShowAllOfItAction',
            },
          },
        } as unknown as Row);
      }
      return JSON.stringify(workspace);
    });

  it('refuses a line that is simply there', async () => {
    const {passes} = await check('story/reveal', lesson.source);
    expect(passes).toBe(false);
  });

  it('refuses a reveal a reader cannot get past', async () => {
    const {passes} = await check('story/reveal', revealing(false));
    expect(passes).toBe(false);
  });

  it('accepts one that types and can be skipped', async () => {
    const {passes, result} = await check('story/reveal', revealing(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the script lesson’s check', () => {
  const lesson = LESSONS['story/script'];
  const LINES = [
    'The rain had not stopped for three days.',
    'The road out of town was gone.',
    'Somebody was knocking.',
  ];

  it('refuses one line and a click that prints', async () => {
    const {passes} = await check('story/script', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a cursor with three lines under it', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const add = workspace.blocks.blocks[0].next!.block!;
      const body = inSocket(add, 'DO')!;
      add.inputs!.DO = {
        block: {
          type: 'world_add_trait',
          fields: {TRAIT: 'Conversation#HasAConversationTrait'},
          next: {
            block: {
              type: 'world_set_Conversation_HowManyLinesProperty',
              inputs: {
                ACTOR: {block: {type: 'world_this_actor'}},
                VALUE: {shadow: {type: 'math_number', fields: {NUM: 3}}},
              },
              next: {block: body},
            },
          },
        },
      };
      // The click moves the cursor; the cursor's event decides what a line is.
      const hat = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Mouse_IsClickedWithEvent',
      )!;
      hat.next = {
        block: {
          type: 'world_do_Conversation_MakeSayTheNextThingAction',
          inputs: {VALUE: {block: {type: 'world_this_actor'}}},
        },
      };
      const line = (n: number): Row => ({
        type: 'controls_if',
        inputs: {
          IF0: {
            block: {
              type: 'logic_compare',
              fields: {OP: 'EQ'},
              inputs: {
                A: {
                  block: {
                    type: 'world_get_Conversation_LineProperty',
                  },
                },
                B: {shadow: {type: 'math_number', fields: {NUM: n}}},
              },
            },
          },
          DO0: {
            block: {
              type: 'world_set_ActorsLabel_TextProperty',
              inputs: {
                ACTOR: {block: {type: 'world_this_actor'}},
                VALUE: {shadow: {type: 'text', fields: {TEXT: LINES[n - 1]}}},
              },
            },
          },
        },
      });
      workspace.blocks.blocks.push({
        type: 'world_on_Conversation_MovesToALineEvent',
        x: 900,
        y: 20,
        fields: {SUBJECT: 'actors/speechBox'},
        next: {
          block: [line(1), line(2), line(3)].reduceRight((next, row) => ({
            ...row,
            next: {block: next},
          })),
        },
      } as unknown as Row);
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('story/script', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the choice lesson’s check', () => {
  const lesson = LESSONS['story/choice'];

  /** The Buttons wired to the cursor, with or without a memory. */
  const branching = (remembering: boolean) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const box = () => ({
        block: {
          type: 'world_actor_kind',
          fields: {ACTOR: 'actors/speechBox'},
        },
      });
      const sendTo = (which: number): Row => ({
        type: 'world_do_Conversation_SendToLineAction',
        inputs: {
          WHO: box(),
          WHICH: {shadow: {type: 'math_number', fields: {NUM: which}}},
        },
      });
      const opened: Row = {
        type: 'world_set_ScreensMain_OpenedTheDoorProperty',
        inputs: {
          VALUE: {block: {type: 'logic_boolean', fields: {BOOL: 'TRUE'}}},
        },
      };
      workspace.blocks.blocks.push({
        type: 'world_on_Mouse_IsClickedWithEvent',
        x: 1200,
        y: 20,
        fields: {FILTER0: '', SUBJECT: 'actors/button'},
        next: {
          block: {
            type: 'controls_if',
            extraState: {elseIfCount: 0, hasElse: true},
            inputs: {
              IF0: {
                block: {
                  type: 'logic_compare',
                  fields: {OP: 'EQ'},
                  inputs: {
                    A: {
                      block: {
                        type: 'world_get_ActorsLabel_TextProperty',
                      },
                    },
                    B: {shadow: {type: 'text', fields: {TEXT: 'Open it'}}},
                  },
                },
              },
              DO0: {
                block: remembering
                  ? {...sendTo(3), next: {block: opened}}
                  : sendTo(3),
              },
              ELSE: {block: sendTo(4)},
            },
          },
        },
      } as unknown as Row);
      return JSON.stringify(workspace);
    });

  it('refuses buttons that do nothing', async () => {
    const {passes} = await check('story/choice', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts an answer the world remembers', async () => {
    const {passes, result} = await check('story/choice', branching(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Moving the story on and recording nothing reads correctly for one line and
  // has forgotten by the next scene.
  it('refuses a branch the world forgets', async () => {
    const {passes} = await check('story/choice', branching(false));
    expect(passes).toBe(false);
  });
});

describe('the scene lesson’s check', () => {
  const lesson = LESSONS['story/scene'];

  /** Staging hung off each line of the script. */
  const staged = (options: {faces: boolean; places: boolean}) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const portrait = () => ({
        block: {
          type: 'world_actor_kind',
          fields: {ACTOR: 'actors/portrait'},
        },
      });
      const lines: [string, string | undefined][] = [
        ['player.png', 'meadow.png'],
        [options.faces ? 'coin.png' : 'player.png', undefined],
        ['player.png', options.places ? 'kitchen.png' : undefined],
      ];
      const hat = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Conversation_MovesToALineEvent',
      )!;
      let branch: Row | undefined = hat.next!.block!;
      for (const [sprite, backdrop] of lines) {
        const rows: Row[] = [
          {
            type: 'world_set_ActorsImage_PictureProperty',
            inputs: {
              ACTOR: portrait(),
              VALUE: {
                shadow: {type: 'world_picture', fields: {SPRITE: sprite}},
              },
            },
          },
          {
            type: 'world_set_Appearance_OpacityProperty',
            inputs: {
              ACTOR: portrait(),
              VALUE: {shadow: {type: 'math_number', fields: {NUM: 1}}},
            },
          },
          ...(backdrop
            ? [
                {
                  type: 'world_set_background',
                  fields: {BACKGROUND: backdrop},
                },
              ]
            : []),
        ];
        let last = inSocket(branch!, 'DO0')!;
        while (last.next?.block) {
          last = last.next.block;
        }
        last.next = {
          block: rows.reduceRight((next, row) => ({
            ...row,
            next: {block: next},
          })),
        };
        branch = branch!.next?.block;
      }
      return JSON.stringify(workspace);
    });

  it('refuses two people talking in a gray room', async () => {
    const {passes} = await check('story/scene', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a face that changes and a place that does', async () => {
    const {passes, result} = await check(
      'story/scene',
      staged({faces: true, places: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // On stage wearing one face for the whole conversation is a character, not a
  // scene: both speakers look the same and the room never changes.
  it('refuses one face for every line', async () => {
    const {passes} = await check(
      'story/scene',
      staged({faces: false, places: true}),
    );
    expect(passes).toBe(false);
  });
});

describe('the crowd lesson’s check', () => {
  const lesson = LESSONS['simulation/many'];

  /** The click, made a hundred times over — moving, or standing still. */
  const hundred = (moving: boolean) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const hat = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Mouse_IsPressedEvent',
      )!;
      const add = hat.next!.block!;
      if (!moving) {
        for (
          let at = inSocket(add, 'DO');
          at?.next?.block;
          at = at.next.block
        ) {
          if (at.next.block.type === 'world_set_Physics_VelocityProperty') {
            at.next = at.next.block.next;
            break;
          }
        }
      }
      hat.next = {
        block: {
          type: 'controls_repeat_ext',
          inputs: {
            TIMES: {shadow: {type: 'math_number', fields: {NUM: 100}}},
            DO: {block: add},
          },
        },
      };
      return JSON.stringify(workspace);
    });

  it('refuses one wanderer per click', async () => {
    const {passes} = await check('simulation/many', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a hundred that are going somewhere', async () => {
    const {passes, result} = await check('simulation/many', hundred(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a hundred standing still', async () => {
    const {passes} = await check('simulation/many', hundred(false));
    expect(passes).toBe(false);
  });
});

describe('the steering lesson’s check', () => {
  const lesson = LESSONS['simulation/steering'];

  const kindOf = (id: string) => ({
    block: {type: 'world_actor_kind', fields: {ACTOR: actorPath(id)}},
  });

  /** Both traits elected and pointed at the Player — or a hand-aimed walk. */
  const aimed = (how: 'both' | 'chase' | 'byhand') =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const rows: Row[] = [];
      if (how === 'byhand') {
        // When it is made, as the Chaser's own handler.
        workspace.blocks.blocks.push({
          type: CREATED_HAT,
          [FROM]: (actorIn(workspace, 'Chaser') as Record<string, unknown>)[
            FROM
          ],
          next: {
            block: {
              type: 'world_set_Physics_VelocityProperty',
              inputs: {
                ACTOR: {block: {type: 'world_this_actor'}},
                VALUE: {
                  block: {type: 'world_vector', fields: {VECTOR: {x: 2, y: 2}}},
                },
              },
            },
          },
        } as Row);
      } else {
        under(actorIn(workspace, 'Chaser'), {
          type: 'world_use_trait',
          fields: {TRAIT: 'Steering#ChasesTrait'},
        });
        rows.push({
          type: 'world_set_Steering_ActorToChaseProperty',
          inputs: {ACTOR: kindOf('chaser'), VALUE: kindOf('player')},
        });
        if (how === 'both') {
          under(actorIn(workspace, 'Fleer'), {
            type: 'world_use_trait',
            fields: {TRAIT: 'Steering#FleesTrait'},
          });
          rows.push({
            type: 'world_set_Steering_ActorToAvoidProperty',
            inputs: {ACTOR: kindOf('fleer'), VALUE: kindOf('player')},
          });
        }
      }
      if (rows.length) {
        appendRows(workspace, rows);
      }
      return JSON.stringify(workspace);
    });

  it('refuses two actors with no opinion', async () => {
    const {passes} = await check('simulation/steering', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one that closes in and one that keeps away', async () => {
    const {passes, result} = await check('simulation/steering', aimed('both'));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Chasing without fleeing is half of it, and the Fleer sitting still is
  // "further away" only by accident — here the Player walks toward it.
  it('refuses a chaser alone', async () => {
    const {passes} = await check('simulation/steering', aimed('chase'));
    expect(passes).toBe(false);
  });

  // The false pass the tile names: a direction worked out once, which closes
  // the gap until the Player turns.
  it('refuses a chaser aimed by hand', async () => {
    const {passes} = await check('simulation/steering', aimed('byhand'));
    expect(passes).toBe(false);
  });
});

describe('the rule-property lesson’s check', () => {
  const lesson = LESSONS['making/property'];

  /** Editing the RULE, which is what this lesson is: a file, not a world. */
  const declaring = (options: {reading: boolean; setting: boolean}) => {
    const declared = editing(lesson.source, 'wind.rule', contents => {
      const workspace = JSON.parse(contents) as RuleData;
      const [trait] = workspace.traits!;
      // Declared on the trait, which is what makes it each actor's own.
      trait.properties = [
        {name: 'strength', type: 'number', access: 'writable', value: '1'},
        ...(trait.properties ?? []),
      ];
      if (options.reading) {
        const find = (node: unknown): Row | undefined => {
          if (Array.isArray(node)) {
            for (const item of node) {
              const found = find(item);
              if (found) {
                return found;
              }
            }
            return undefined;
          }
          if (typeof node !== 'object' || node === null) {
            return undefined;
          }
          if ((node as Row).type === 'world_set_position') {
            return node as Row;
          }
          for (const value of Object.values(node)) {
            const found = find(value);
            if (found) {
              return found;
            }
          }
          return undefined;
        };
        const drift = inSocket(find(workspace)!, 'X')!;
        drift.inputs!.B = {
          block: {
            type: 'math_arithmetic',
            fields: {OP: 'MULTIPLY'},
            inputs: {
              A: {shadow: {type: 'math_number', fields: {NUM: 2}}},
              B: {
                block: {
                  type: 'world_get_Wind_StrengthProperty',
                },
              },
            },
          },
        };
      }
      return JSON.stringify(workspace);
    });
    if (!options.setting) {
      return declared;
    }
    return editing(declared, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // One Leaf blown harder, from the map inspector.
      const [leaf] = placementsOf(workspace, actorPath('leaf'));
      override(leaf, 'Blown', 'strength', 3);
      return JSON.stringify(workspace);
    });
  };

  it('refuses a wind with one speed in it', async () => {
    const {passes} = await check('making/property', lesson.source);
    expect(passes).toBe(false);
  });

  // The false pass written on the tile: two new blocks in the toolbox and a
  // step still using the number that was typed there.
  it('refuses a property declared and never read', async () => {
    const {passes} = await check(
      'making/property',
      declaring({reading: false, setting: true}),
    );
    expect(passes).toBe(false);
  });

  it('accepts one wind at two speeds', async () => {
    const {passes, result} = await check(
      'making/property',
      declaring({reading: true, setting: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the grid lesson’s check', () => {
  const lesson = LESSONS['puzzle/grid'];

  /** Stepping instead of sliding, with or without walls that fill a tile. */
  const stepping = (walls: boolean) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const player = actorIn(workspace, 'Player');
      without(player, 'world_use_trait');
      without(player, 'world_use_trait');
      under(player, {
        type: 'world_use_trait',
        fields: {TRAIT: 'Grid#StepsOnTheGridTrait'},
      });
      if (walls) {
        under(actorIn(workspace, 'Wall'), {
          type: 'world_use_trait',
          fields: {TRAIT: 'Grid#FillsATileTrait'},
        });
      }
      // A hat per arrow, each asking the rule for one step.
      const keys: [string, string][] = [
        ['left arrow', 'StepLeft'],
        ['right arrow', 'StepRight'],
        ['up arrow', 'StepUp'],
        ['down arrow', 'StepDown'],
      ];
      for (const [key, action] of keys) {
        workspace.blocks.blocks.push({
          type: 'world_on_Input_PressesEvent',
          x: 900,
          y: 20,
          fields: {FILTER0: key, SUBJECT: actorPath('player')},
          next: {
            block: {
              type: `world_do_Grid_${action}Action`,
            },
          },
        } as unknown as Row);
      }
      return JSON.stringify(workspace);
    });

  it('refuses a player that slides', async () => {
    const {passes} = await check('puzzle/grid', lesson.source);
    expect(passes).toBe(false);
  });

  // Stepping without walls that fill a tile: neat squares, straight through
  // the wall and out of the world.
  it('refuses steps that go through the wall', async () => {
    const {passes} = await check('puzzle/grid', stepping(false));
    expect(passes).toBe(false);
  });

  it('accepts steps that stop at one', async () => {
    const {passes, result} = await check('puzzle/grid', stepping(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the push lesson’s check', () => {
  const lesson = LESSONS['puzzle/push'];

  it('refuses a crate that stops you dead', async () => {
    const {passes} = await check('puzzle/push', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts one word added to the Crate', async () => {
    const solved = editing(lesson.source, GAME, contents =>
      electing(contents, 'Grid#CanBePushedTrait', 'Crate'),
    );
    const {passes, result} = await check('puzzle/push', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The other way to make the Player move: take the Crate out of the way
  // entirely, which walks over it and pushes nothing.
  it('refuses a crate that no longer fills its tile', async () => {
    const walkedOver = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      without(actorIn(workspace, 'Crate'), 'world_use_trait');
      return JSON.stringify(workspace);
    });
    const {passes} = await check('puzzle/push', walkedOver);
    expect(passes).toBe(false);
  });
});

describe('the people lesson’s check', () => {
  const lesson = LESSONS['adventure/people'];

  it('refuses a name placed once', async () => {
    const {passes} = await check('adventure/people', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a name that is a relationship', async () => {
    const solved = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const [label] = placementsOf(workspace, 'actors/label');
      const me = () => ({block: {type: 'world_this_actor'}});
      // One row more than its words: the name is already over her head, and
      // a parent keeps a child where it is (specs/PARENTING.md).
      asCode(workspace, label, [
        {
          type: 'world_set_Space_ParentProperty',
          inputs: {
            ACTOR: me(),
            VALUE: {
              block: {
                type: 'world_actor_kind',
                fields: {ACTOR: actorPath('villager')},
              },
            },
          },
        },
        {
          type: 'world_set_ActorsLabel_TextProperty',
          inputs: {
            ACTOR: me(),
            VALUE: {
              shadow: {
                type: 'text',
                fields: {TEXT: String(label.properties?.Label?.text)},
              },
            },
          },
        },
      ]);
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('adventure/people', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the errand lesson’s check', () => {
  const lesson = LESSONS['adventure/errand'];

  it('refuses a bar nobody tells anything', async () => {
    const {passes} = await check('adventure/errand', lesson.source);
    expect(passes).toBe(false);
  });

  /** The fraction worked out on each pickup — divided, or counted up. */
  const reporting = (dividing: boolean) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const me = () => ({block: {type: 'world_this_actor'}});
      const held: Row = {
        type: 'world_count_of_kind',
        fields: {TYPE: actorPath('token')},
        inputs: {
          LIST: {
            block: {
              type: 'world_get_Collection_CollectedProperty',
              inputs: {ACTOR: me()},
            },
          },
        },
      };
      workspace.blocks.blocks.push({
        type: 'world_on_Collection_CollectsEvent',
        x: 900,
        y: 20,
        fields: {SUBJECT: actorPath('hero')},
        next: {
          block: {
            type: 'world_set_ActorsProgressBar_FractionProperty',
            inputs: {
              ACTOR: {
                block: {
                  type: 'world_actor_kind',
                  fields: {ACTOR: 'actors/progressBar'},
                },
              },
              VALUE: dividing
                ? {
                    block: {
                      type: 'math_arithmetic',
                      fields: {OP: 'DIVIDE'},
                      inputs: {
                        A: {block: held},
                        B: {shadow: {type: 'math_number', fields: {NUM: 4}}},
                      },
                    },
                  }
                : // A quarter added each time, which is the same for four
                  // things and wrong for any other number.
                  {block: held},
            },
          },
        },
      } as unknown as Row);
      return JSON.stringify(workspace);
    });

  it('accepts a fraction worked out from what is held', async () => {
    const {passes, result} = await check('adventure/errand', reporting(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a count where a fraction was wanted', async () => {
    const {passes} = await check('adventure/errand', reporting(false));
    expect(passes).toBe(false);
  });
});

describe('the change lesson’s check', () => {
  const lesson = LESSONS['making/change'];

  it('refuses the beat the rule shipped with', async () => {
    const {passes} = await check('making/change', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the number changed in the file', async () => {
    const solved = editing(lesson.source, 'patrol.rule', contents =>
      contents.replace('"value": "1.5"', '"value": "0.5"'),
    );
    const {passes, result} = await check('making/change', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The false pass the tile names: the same beat, set from outside. It works,
  // and it leaves the library's rule exactly as it was — which is what the
  // shape half reads.
  it('refuses the same beat set from the world', async () => {
    const fromOutside = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const [guard] = placementsOf(workspace, actorPath('guard'));
      override(guard, 'Patrols_Across', 'across_time', 0.5);
      return JSON.stringify(workspace);
    });
    const {passes} = await check('making/change', fromOutside);
    expect(passes).toBe(false);
  });
});

describe('the own-trait lesson’s check', () => {
  const lesson = LESSONS['making/trait'];

  it('refuses one ability on both of them', async () => {
    const {passes} = await check('making/trait', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a second trait in the same rule', async () => {
    const me = () => ({block: {type: 'world_this_actor'}});
    const position = (component: 'x' | 'y') => ({
      block: {
        type: 'world_get_Space_PositionProperty',
        fields: {COMPONENT: component},
        inputs: {ACTOR: me()},
      },
    });
    const declared = editing(lesson.source, 'weather.rule', contents => {
      const workspace = JSON.parse(contents) as RuleData;
      workspace.traits = [
        ...(workspace.traits ?? []),
        {
          name: 'Sinks',
          uses: ['Space#PositionalTrait'],
          steps: [
            {
              name: 'sink',
              phase: 'move',
              body: {
                type: 'world_set_position',
                inputs: {
                  ACTOR: me(),
                  X: position('x'),
                  Y: {
                    block: {
                      type: 'math_arithmetic',
                      fields: {OP: 'ADD'},
                      inputs: {
                        A: position('y'),
                        B: {shadow: {type: 'math_number', fields: {NUM: 2}}},
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      ];
      return JSON.stringify(workspace);
    });
    const solved = editing(declared, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      // The Stone elects the OTHER one, which is the whole of the change.
      const stone = actorIn(workspace, 'Stone') as Record<string, unknown>;
      const data = stone[DATA] as ActorData;
      stone[DATA] = {
        ...data,
        traits: ['Weather#SinksTrait', ...(data.traits ?? []).slice(1)],
      };
      return JSON.stringify(workspace);
    });
    const {passes, result} = await check('making/trait', solved);
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });
});

describe('the own-rule lesson’s check', () => {
  const lesson = LESSONS['making/rule'];

  it('refuses the bob written out twice', async () => {
    const {passes} = await check('making/rule', lesson.source);
    expect(passes).toBe(false);
  });

  /** The bob moved into a `.rule`, for one actor or for both. */
  const shared = (both: boolean) => {
    let step: Row | undefined;
    const world = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      for (const name of both ? ['Fish', 'Bird'] : ['Fish']) {
        const actor = actorIn(workspace, name);
        step ??= rowOf(actor, 'world_trait_step');
        without(actor, 'world_trait_step');
        under(actor, {
          type: 'world_use_trait',
          fields: {TRAIT: 'Bob#BobTrait'},
        });
      }
      return JSON.stringify(workspace);
    });
    // A rule with a trait of its name, and the step under the trait — here
    // the very step lifted out of the actor, bob and all.
    const rule = JSON.stringify({
      type: 'rule',
      name: 'Bob',
      ability: 'Bob',
      traits: [
        {
          name: 'Bob',
          steps: [
            {
              name: String(step!.fields?.NAME),
              phase: String(step!.fields?.PHASE),
              body: inSocket(step, 'DO') as Block,
            },
          ],
        },
      ],
    } satisfies RuleData);
    return {
      ...world,
      files: {
        ...world.files,
        rule: {
          id: 'rule',
          name: 'bob.rule',
          language: 'rule',
          contents: rule,
          // The FOLDER's id, which lives in `source.folders` — a folder is
          // not a file, and a `.rule` filed anywhere else is a file the
          // project holds and the generator never reads as a rule.
          folderId: Object.values(world.folders).find(
            folder => folder.name === 'rules',
          )?.id,
        },
      },
    } as typeof world;
  };

  it('accepts one rule on both of them', async () => {
    const {passes, result} = await check('making/rule', shared(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses one copy left behind', async () => {
    const {passes} = await check('making/rule', shared(false));
    expect(passes).toBe(false);
  });

  it('accepts the rule as the Rule Editor writes it', async () => {
    // `Write a new rule…` makes data: a trait of the rule's name and a step
    // under it, which the learner writes the bob into.
    const both = shared(true);
    const lifted = JSON.parse(
      (both.files.rule as {contents: string}).contents,
    ) as RuleData;
    const body = lifted.traits![0].steps![0].body!;
    const seeded = JSON.parse(
      (seedFor('rule', 'Bob') as {contents: string}).contents,
    ) as RuleData;
    const written: RuleData = {
      ...seeded,
      traits: [
        {
          name: 'Bob',
          steps: [
            {
              name: 'do something',
              phase: 'move',
              body,
            },
          ],
        },
      ],
    };
    const {passes} = await check('making/rule', {
      ...both,
      files: {
        ...both.files,
        rule: {...both.files.rule, contents: JSON.stringify(written)},
      },
    });
    expect(passes).toBe(true);
  });
});

describe('the Making lessons’ own rules', () => {
  it('are data, as the Rule Editor writes them', () => {
    for (const [id, name] of [
      ['making/property', 'wind.rule'],
      ['making/trait', 'weather.rule'],
      ['making/block', 'bobbing.rule'],
    ] as const) {
      const file = Object.values(LESSONS[id].source.files).find(
        one => one.name === name,
      )!;
      expect(isRuleData(JSON.parse(file.contents)), id).toBe(true);
    }
  });
});

describe('the big-world lesson’s check', () => {
  const lesson = LESSONS['adventure/world'];

  /** The camera, the backdrop, or both — which is the lesson. */
  const assembled = (options: {camera: boolean; sky: boolean}) => {
    const sky = options.sky
      ? editing(lesson.source, GAME, contents => {
          const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
          appendRows(workspace, [
            {type: 'world_set_background', fields: {BACKGROUND: 'meadow.png'}},
            {type: 'world_set_background_repeat', fields: {REPEAT: 'true'}},
          ]);
          return JSON.stringify(workspace);
        })
      : lesson.source;
    // The camera as the map editor makes it: the main camera's, on the map.
    return options.camera
      ? withMainCamera(sky, () => ({
          traits: [
            'Camera Follow#FollowsTrait',
            'Camera Confined#ConfinedToTheMapTrait',
          ],
          values: [
            {
              setter: 'world_set_CameraFollow_ActorToFollowProperty',
              type: 'actor',
              value: actorPath('walker'),
            },
          ],
        }))
      : sky;
  };

  it('refuses a window that never moves', async () => {
    const {passes} = await check('adventure/world', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a camera and something behind it', async () => {
    const {passes, result} = await check(
      'adventure/world',
      assembled({camera: true, sky: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The camera alone is the Place lesson over again: a strip of floor, seen
  // from a window that moves.
  it('refuses a camera with nothing behind it', async () => {
    const {passes} = await check(
      'adventure/world',
      assembled({camera: true, sky: false}),
    );
    expect(passes).toBe(false);
  });
});

describe('the read lesson’s check', () => {
  const lesson = LESSONS['making/read'];

  /** The answer written into the Main Screen's own property. */
  const answering = (answer: string) =>
    editing(lesson.source, GAME, contents => {
      const view = JSON.parse(contents) as GameView;
      undeclaring(view, 'how hard it pulls');
      declaring(view, {
        name: 'how hard it pulls',
        type: 'number',
        value: answer,
      });
      return JSON.stringify(view);
    });

  it('refuses a world that has not looked', async () => {
    const {passes} = await check('making/read', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the number the rule actually holds', async () => {
    const {passes, result} = await check('making/read', answering('9'));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a plausible guess', async () => {
    const {passes} = await check('making/read', answering('10'));
    expect(passes).toBe(false);
  });

  // The answer is read out of the rule, so editing the rule — which is step
  // four of the lesson — moves the right answer with it.
  it('follows the rule when the rule is changed', async () => {
    const changed = editing(answering('4'), 'gravity.rule', contents =>
      contents.replace(
        /("name": "amount of gravity",[^}]*"value": ")[^"]*/,
        '$14',
      ),
    );
    const {passes} = await check('making/read', changed);
    expect(passes).toBe(true);
  });

  it('follows the rule when the Rule Editor changes it', async () => {
    // What the Rule Editor writes: the rule as data, the value in its
    // property rather than a block's field.
    const changed = editing(answering('4'), 'gravity.rule', contents =>
      JSON.stringify(
        setPropertyDefault(
          ruleDataOf(contents)!,
          null,
          'amount of gravity',
          '4',
        ),
      ),
    );
    const {passes} = await check('making/read', changed);
    expect(passes).toBe(true);
  });
});

describe('the own-block lesson’s check', () => {
  const lesson = LESSONS['making/block'];

  /** The sum given a name, with a parameter or without one. */
  const named = (withParameter: boolean) =>
    editing(lesson.source, 'bobbing.rule', contents => {
      const workspace = JSON.parse(contents) as RuleData;
      const wave = (amount: Row): Row => ({
        type: 'math_arithmetic',
        fields: {OP: 'MULTIPLY'},
        inputs: {
          A: {
            block: {
              type: 'math_single',
              fields: {OP: 'SIN'},
              inputs: {
                NUM: {
                  block: {
                    type: 'math_arithmetic',
                    fields: {OP: 'MULTIPLY'},
                    inputs: {
                      A: {block: {type: 'world_time'}},
                      B: {shadow: {type: 'math_number', fields: {NUM: 6}}},
                    },
                  },
                },
              },
            },
          },
          B: {block: amount},
        },
      });
      const parameter: Row = {
        type: 'variables_get_Number',
        fields: {VAR: {id: 'Bobbing_amount', name: 'amount'}},
      };
      workspace.members = [
        ...(workspace.members ?? []),
        {
          id: 'block-0',
          kind: 'block',
          description: 'A wave, by however much.',
          returns: 'number',
          parts: [
            {kind: 'label', text: withParameter ? 'bob by' : 'a bob'},
            ...(withParameter
              ? [
                  {
                    kind: 'param',
                    type: 'number',
                    var: 'Bobbing_amount',
                    name: 'amount',
                  },
                ]
              : []),
          ],
          body: {
            type: 'world_return',
            inputs: {
              VALUE: {
                block: wave(
                  withParameter
                    ? parameter
                    : {type: 'math_number', fields: {NUM: 1}},
                ),
              },
            },
          },
        } as ActorMember,
      ];
      // …and both steps say it instead of spelling it out.
      const call = (amount: number): Row => ({
        type: withParameter
          ? 'world_query_Bobbing_BobByQuery'
          : 'world_query_Bobbing_ABobQuery',
        ...(withParameter
          ? {
              inputs: {
                VALUE: {shadow: {type: 'math_number', fields: {NUM: amount}}},
              },
            }
          : {}),
      });
      (workspace.traits ?? []).forEach((trait, index) => {
        const body = trait.steps![0].body as Row;
        inSocket(body, 'Y')!.inputs!.B = {block: call(index === 0 ? 1 : 4)};
      });
      return JSON.stringify(workspace);
    });

  it('refuses the same sum written out twice', async () => {
    const {passes} = await check('making/block', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a name with the part that varies as a parameter', async () => {
    const {passes, result} = await check('making/block', named(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // The tile's false pass: a name with nothing to say, which makes both of
  // them bob identically because the number that differed has nowhere to go.
  it('refuses a block with no parameters', async () => {
    const {passes} = await check('making/block', named(false));
    expect(passes).toBe(false);
  });
});

describe('the moving-ground lesson’s check', () => {
  const lesson = LESSONS['platformer/ground'];

  /** The pair, or half of it — which is the lesson. */
  const carrying = (who: 'both' | 'platform' | 'hero') =>
    editing(lesson.source, GAME, contents => {
      let workspace = contents;
      if (who !== 'hero') {
        workspace = electing(workspace, 'Carrying#CarriesTrait', 'Platform');
      }
      if (who !== 'platform') {
        workspace = electing(workspace, 'Carrying#RidesTrait', 'Hero');
      }
      return workspace;
    });

  it('refuses a platform that slides out from under them', async () => {
    const {passes} = await check('platformer/ground', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the pair, one on each side', async () => {
    const {passes, result} = await check('platformer/ground', carrying('both'));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a platform that carries nobody', async () => {
    const {passes} = await check('platformer/ground', carrying('platform'));
    expect(passes).toBe(false);
  });

  it('refuses a rider standing on a floor that never said it moves', async () => {
    const {passes} = await check('platformer/ground', carrying('hero'));
    expect(passes).toBe(false);
  });
});

describe('the goal lesson’s check', () => {
  const lesson = LESSONS['puzzle/goal'];

  /** Counting the crates on marks, with or without the leaving half. */
  const counting = (options: {down: boolean; win: boolean}) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const scoring = (by: number): Row => ({
        type: 'world_do_Scoring_AddToTheScoreAction',
        inputs: {
          VALUE: {shadow: {type: 'math_number', fields: {NUM: by}}},
        },
      });
      /** The hat, listening for one kind of touch: `⟨any Crate⟩ … ⟨Mark⟩`. */
      const touching = (event: string, by: number): Row =>
        ({
          type: `world_on_Collisions_${event}Event`,
          x: 1400,
          y: by > 0 ? 20 : 220,
          // The KIND, on the hat. It is the same guard the learner would
          // otherwise write with `if ⟨object actor⟩ is a ⟨Mark⟩`, and it is
          // three blocks shorter.
          fields: {FILTER0: actorPath('mark'), SUBJECT: actorPath('crate')},
          next: {block: scoring(by)},
        }) as unknown as Row;

      workspace.blocks.blocks.push(touching('StartsTouching', 1));
      if (options.down) {
        workspace.blocks.blocks.push(touching('StopsTouching', -1));
      }
      if (options.win) {
        workspace.blocks.blocks.push({
          type: 'world_on_Scoring_TheTargetIsReachedEvent',
          x: 1400,
          y: 420,
          next: {block: {type: 'world_do_Goals_WinTheGameAction'}},
        } as unknown as Row);
      }
      return JSON.stringify(workspace);
    });

  it('refuses a puzzle that can be solved and never finishes', async () => {
    const {passes} = await check('puzzle/goal', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a count that goes both ways, ending the game', async () => {
    const {passes, result} = await check(
      'puzzle/goal',
      counting({down: true, win: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  // Counting arrivals only reaches two at the same moment in THIS solution, so
  // the run cannot tell it apart — the shape half is what does, and it is the
  // half the lesson is about: leaving is a moment too.
  it('refuses a count that only ever goes up', async () => {
    const {passes} = await check(
      'puzzle/goal',
      counting({down: false, win: true}),
    );
    expect(passes).toBe(false);
  });

  it('refuses a count that ends nothing', async () => {
    const {passes} = await check(
      'puzzle/goal',
      counting({down: true, win: false}),
    );
    expect(passes).toBe(false);
  });
});
describe('the undo lesson’s check', () => {
  const lesson = LESSONS['puzzle/undo'];
  const REMEMBERS = 'History#RemembersWhereItWasTrait';

  /** The lesson done, with a knob for each of the two ways to half-do it. */
  const undoing = (options: {crate: boolean; before: boolean}) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const remembers = (name: string) =>
        under(actorIn(workspace, name), {
          type: 'world_use_trait',
          fields: {TRAIT: REMEMBERS, SUBJECT: 'actors/door'},
        });
      remembers('Player');
      if (options.crate) {
        remembers('Crate');
      }
      // `remember this move` goes into both key handlers — above the step if
      // the lesson was read, below it if it was not.
      for (const hat of workspace.blocks.blocks) {
        if (hat.type !== 'world_on_Input_PressesEvent') {
          continue;
        }
        const remember: Row = {type: 'world_do_History_RememberThisMoveAction'};
        const step = hat.next!.block;
        hat.next = options.before
          ? {block: {...remember, next: {block: step}}}
          : {block: {...step, next: {block: remember}}};
      }
      workspace.blocks.blocks.push({
        type: 'world_on_Input_PressesEvent',
        x: 1400,
        y: 20,
        fields: {FILTER0: 'z', SUBJECT: actorPath('player')},
        next: {block: {type: 'world_do_History_TakeBackAMoveAction'}},
      } as unknown as Row);
      return JSON.stringify(workspace);
    });

  it('refuses a puzzle nothing can be taken back in', async () => {
    const {passes} = await check('puzzle/undo', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a history that puts everything back', async () => {
    const {passes, result} = await check(
      'puzzle/undo',
      undoing({crate: true, before: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses an undo that only moves the player', async () => {
    // The Crate is the puzzle. A player who walks home alone has undone
    // nothing, and this is the near-miss the check reads both actors for.
    const {passes} = await check(
      'puzzle/undo',
      undoing({crate: false, before: true}),
    );
    expect(passes).toBe(false);
  });

  it('is not fooled either way by a Grid step, which is booked and not taken', async () => {
    // Remembering BELOW the step ought to be the classic mistake — the tape
    // would hold where things are rather than where they were, and every undo
    // would land a move short. It is not a mistake here, and the reason is
    // worth writing down: `step right` books a step and returns, and the
    // actor's position does not change until the `move` phase later in the
    // frame. So the handler sees the same board either way.
    //
    // The lesson still says above, because a game whose moves happen the
    // instant they are asked for would be broken by below — and because the
    // tape is a record of where things WERE, which is what reading it in that
    // order says.
    const {passes} = await check(
      'puzzle/undo',
      undoing({crate: true, before: false}),
    );
    expect(passes).toBe(true);
  });
});

describe('the turns lesson’s check', () => {
  const lesson = LESSONS['puzzle/turns'];

  /**
   * The lesson done: the Enemy takes turns instead of keeping time, and the
   * project says a turn happened — on the move given, or on the key asked for.
   */
  const takingTurns = (options: {onTheStep: boolean}) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const enemy = actorIn(workspace, 'Enemy');
      // Both `use trait` rows go — Grid's is put back below, Time's is what
      // the lesson takes away — along with the period nothing reads any more.
      without(enemy, 'world_use_trait');
      without(enemy, 'world_use_trait');
      without(enemy, 'world_set_Time_TimerPeriodProperty');
      under(enemy, {
        type: 'world_use_trait',
        fields: {TRAIT: 'Grid#StepsOnTheGridTrait'},
      });
      under(enemy, {
        type: 'world_use_trait',
        fields: {TRAIT: 'Turns#TakesATurnTrait'},
      });
      // The same handler, on a different hat: the Enemy still steps right, it
      // no longer decides when.
      const timer = workspace.blocks.blocks.find(
        block => block.type === 'world_on_Time_TimerFiresEvent',
      )!;
      timer.type = 'world_on_Turns_TakesItsTurnEvent';
      workspace.blocks.blocks.push({
        type: options.onTheStep
          ? 'world_on_Grid_FinishesAStepEvent'
          : 'world_on_Input_PressesEvent',
        x: 1400,
        y: 20,
        fields: {
          ...(options.onTheStep ? {} : {FILTER0: 'right arrow'}),
          SUBJECT: actorPath('player'),
        },
        next: {block: {type: 'world_do_Turns_EndTheTurnAction'}},
      } as unknown as Row);
      return JSON.stringify(workspace);
    });

  it('refuses an enemy that keeps its own time', async () => {
    const {passes} = await check('puzzle/turns', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts an enemy that moves when the player has moved', async () => {
    const {passes, result} = await check(
      'puzzle/turns',
      takingTurns({onTheStep: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a turn ended by the key rather than by the move', async () => {
    // The last press is into a wall. Grid refuses the step, the Player does
    // not move, and a game that counted the press has let the Enemy have a
    // turn nobody paid for.
    const {passes} = await check(
      'puzzle/turns',
      takingTurns({onTheStep: false}),
    );
    expect(passes).toBe(false);
  });
});

describe('the neighborhood lesson’s check', () => {
  const lesson = LESSONS['simulation/neighbors'];

  /** The lesson done: the second loop asks for the Dots near the Walker. */
  const looking = (reach: number) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const step = rowOf(actorIn(workspace, 'Walker'), 'world_trait_step');
      const second = step.inputs!.DO!.block!.next!.block!;
      second.inputs!.SOURCE = {
        block: {
          type: 'world_actors_within',
          inputs: {
            SOURCE: {
              block: {
                type: 'world_actor_kind',
                fields: {ACTOR: actorPath('dot')},
              },
            },
            DISTANCE: {shadow: {type: 'math_number', fields: {NUM: reach}}},
            OF: {block: {type: 'world_this_actor'}},
          },
        },
      };
      return JSON.stringify(workspace);
    });

  it('refuses a world where every Dot is lit', async () => {
    const {passes} = await check('simulation/neighbors', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts the ones within eighty', async () => {
    const {passes, result} = await check('simulation/neighbors', looking(80));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a neighborhood the size of the world', async () => {
    // The block, used, and still wrong: a radius that reaches the far corner
    // lights all twenty-five. The radius is what the check reads.
    const {passes} = await check('simulation/neighbors', looking(400));
    expect(passes).toBe(false);
  });

  it('refuses a neighborhood too small to hold anything', async () => {
    const {passes} = await check('simulation/neighbors', looking(5));
    expect(passes).toBe(false);
  });
});

describe('the flocking lesson’s check', () => {
  const lesson = LESSONS['simulation/emergent'];
  /** Statements, one under the next. */
  const chained = (rows: Row[]): Row =>
    rows.reduceRight(
      (next: Row | undefined, row) =>
        next ? {...row, next: {block: next}} : row,
      undefined as Row | undefined,
    )!;
  const boid = (name: string) => ({
    type: 'variables_get_Actor',
    fields: {VAR: {id: name, name, type: 'Actor'}},
  });
  const me = () => ({type: 'world_this_actor'});
  const velocity = (who: object) => ({
    type: 'world_get_Physics_VelocityProperty',
    inputs: {ACTOR: {block: who}},
  });
  const times = (pull: object, weight: number) => ({
    type: 'world_vector_math',
    fields: {OP: 'MULTIPLY'},
    inputs: {
      A: {block: pull},
      B: {block: {type: 'math_number', fields: {NUM: weight}}},
    },
  });
  /** `set velocity of ⟨this actor⟩ to ⟨velocity⟩ + ⟨pull⟩ × ⟨weight⟩`. */
  const nudge = (pull: object, weight: number): Row => ({
    type: 'world_set_Physics_VelocityProperty',
    inputs: {
      ACTOR: {block: me()},
      VALUE: {
        block: {
          type: 'world_vector_math',
          fields: {OP: 'ADD'},
          inputs: {A: {block: velocity(me())}, B: {block: times(pull, weight)}},
        },
      },
    },
  });
  /** Go the same way as it: steer toward the difference in velocities. */
  const alignment = () =>
    nudge(
      {
        type: 'world_vector_math',
        fields: {OP: 'SUBTRACT'},
        inputs: {
          A: {block: velocity(boid('other'))},
          B: {block: velocity(me())},
        },
      },
      0.05,
    );
  /** Stay with it: a one-pixel step toward it, a hundredth at a time. */
  const cohesion = () =>
    nudge(
      {
        type: 'world_query_Steering_FromTowardOverQuery',
        inputs: {
          HERE: {block: me()},
          THERE: {block: boid('other')},
          GAPBETWEEN: {
            block: {
              type: 'world_query_Steering_DistanceFromToQuery',
              inputs: {A: {block: me()}, B: {block: boid('other')}},
            },
          },
        },
      },
      0.01,
    );

  /**
   * The lesson done, with knobs for the two ways to be wrong: leaving one of
   * the three rules out, and starting the Boids off already agreeing.
   */
  const flocking = (options: {rules: Row[]; aligned?: boolean}) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const step = rowOf(actorIn(workspace, 'Boid'), 'world_trait_step');
      const second = step.inputs!.DO!.block!.next!.block!;
      if (options.rules.length) {
        second.inputs!.DO = {block: chained(options.rules)};
      }
      if (options.aligned) {
        // Every Boid launched the same way, from the map inspector.
        for (const boid of placementsOf(workspace, actorPath('boid'))) {
          override(boid, 'Can_Move', 'velocity', {x: 0.6, y: 0});
        }
      }
      return JSON.stringify(workspace);
    });

  it('refuses twelve Boids that only keep apart', async () => {
    const {passes} = await check('simulation/emergent', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts all three rules', async () => {
    const {passes, result} = await check(
      'simulation/emergent',
      flocking({rules: [alignment(), cohesion()]}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses keeping apart and staying together without going the same way', async () => {
    // The one the lesson ends on: take alignment out and the flock half-forms
    // and comes apart again. It is also the closest thing to a false pass here
    // — cohesion alone pulls headings together for a while.
    const {passes} = await check(
      'simulation/emergent',
      flocking({rules: [cohesion()]}),
    );
    expect(passes).toBe(false);
  });

  it('refuses a flock that was one to begin with', async () => {
    // Twelve Boids all launched the same way agree at every sample and were
    // never made to. The check reads the change, not the value.
    const {passes} = await check(
      'simulation/emergent',
      flocking({rules: [alignment(), cohesion()], aligned: true}),
    );
    expect(passes).toBe(false);
  });
});

describe('the dials lesson’s check', () => {
  const lesson = LESSONS['simulation/dials'];

  /** The lesson done: a dial declared, and — if `read` — the 30 replaced. */
  const dialled = (read: boolean) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as GameView;
      declaring(workspace, {name: 'too close', type: 'number', value: '30'});
      if (read) {
        const step = rowOf(actorIn(workspace, 'Boid'), 'world_trait_step');
        const crowding = step.inputs!.DO!.block!;
        crowding.inputs!.SOURCE!.block!.inputs!.DISTANCE = {
          block: {type: 'world_get_ScreensMain_TooCloseProperty'},
        };
      }
      return JSON.stringify(workspace);
    });

  it('refuses a flock with its numbers typed in', async () => {
    const {passes} = await check('simulation/dials', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a dial that is read where the number was', async () => {
    const {passes, result} = await check('simulation/dials', dialled(true));
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a dial nothing reads', async () => {
    // The near-miss the lesson is about: the property is there, the editor
    // shows it, turning it does nothing at all, and the flock flocks on.
    const {passes} = await check('simulation/dials', dialled(false));
    expect(passes).toBe(false);
  });
});

describe('the key lesson’s check', () => {
  const lesson = LESSONS['adventure/keys'];
  const eventActor = () => ({block: {type: 'world_object_actor'}});
  const thisActor = () => ({block: {type: 'world_this_actor'}});
  /** The kind, as its dropdown holds it: a world's own actor by its id. */
  const KEY = actorPath('key');

  /** The lesson done, with a knob for the key that is never spent. */
  const carrying = (options: {spend: boolean}) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const open: Row = {
        type: 'world_remove_actor',
        inputs: {ACTOR: thisActor()},
      };
      workspace.blocks.blocks.push(
        {
          // Collecting is picking it up off the floor; taking is having it.
          type: 'world_on_Collection_CollectsEvent',
          x: 1400,
          y: 20,
          fields: {SUBJECT: actorPath('player')},
          next: {
            block: {
              type: 'world_do_Inventory_TakesAction',
              inputs: {
                ACTOR: thisActor(),
                VALUE: {block: {type: 'world_object_actor'}},
              },
            },
          },
        } as unknown as Row,
        {
          type: 'world_on_Collisions_StartsTouchingEvent',
          x: 1400,
          y: 220,
          // The door listens for a Player, on the hat: a Crate rolling into it
          // is not somebody arriving with a key.
          fields: {FILTER0: actorPath('player'), SUBJECT: actorPath('door')},
          next: {
            block: {
              type: 'controls_if',
              inputs: {
                IF0: {
                  block: {
                    type: 'world_query_Inventory_HasAQuery',
                    // The kind is a FIELD, like `is a`'s: a dropdown of the
                    // project's actors rather than a socket for a word.
                    fields: {WHAT: KEY},
                    inputs: {ACTOR: eventActor()},
                  },
                },
                DO0: {
                  block: options.spend
                    ? {
                        type: 'world_do_Inventory_SpendsAAction',
                        fields: {VALUE: KEY},
                        inputs: {ACTOR: eventActor()},
                        next: {block: open},
                      }
                    : open,
                },
              },
            },
          },
        } as unknown as Row,
      );
      return JSON.stringify(workspace);
    });

  it('refuses two doors that never open', async () => {
    const {passes} = await check('adventure/keys', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts a key that opens one door and is gone', async () => {
    const {passes, result} = await check(
      'adventure/keys',
      carrying({spend: true}),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('lets the bag be counted with the blocks everything else counts with', async () => {
    // Why Inventory has no `has how many`: `how many ⟨Key⟩ in ⟨things of
    // ⟨Player⟩⟩` says it already, in the block a learner meets counting bricks.
    // A rule that answered it again would be a private vocabulary beside the
    // public one — and a claim like that is exactly the sort that rots quietly,
    // so it is run rather than asserted.
    const counting = editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      workspace.blocks.blocks.push({
        type: 'world_on_Collection_CollectsEvent',
        x: 1400,
        y: 20,
        fields: {SUBJECT: actorPath('player')},
        next: {
          block: {
            type: 'world_do_Inventory_TakesAction',
            inputs: {ACTOR: thisActor(), VALUE: eventActor()},
            next: {
              block: {
                type: 'world_print',
                inputs: {
                  VALUE: {
                    block: {
                      type: 'world_count_of_kind',
                      fields: {TYPE: KEY},
                      inputs: {
                        LIST: {
                          block: {
                            type: 'world_get_Inventory_ThingsProperty',
                            inputs: {ACTOR: thisActor()},
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      } as unknown as Row);
      return JSON.stringify(workspace);
    });

    const {result} = await check('adventure/keys', counting);

    expect(result.error).toBeUndefined();
    expect(result.console).toEqual(['1']);
  });

  it('refuses a key that is never spent', async () => {
    // It opens both doors, which is the whole reason there are two: a bag that
    // only fills up is Collection's record under another name.
    const {passes} = await check('adventure/keys', carrying({spend: false}));
    expect(passes).toBe(false);
  });
});

describe('the two-rooms lesson’s check', () => {
  const lesson = LESSONS['adventure/rooms'];

  /** The door's handler, with knobs for the two ways to get it wrong. */
  const doorway = (body: Row) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      workspace.blocks.blocks.push({
        type: 'world_on_Collisions_StartsTouchingEvent',
        x: 1400,
        y: 20,
        fields: {FILTER0: ''},
        next: {block: body},
      } as unknown as Row);
      return JSON.stringify(workspace);
    });
  /** `load map ⟨room2⟩`, which replaces the World's map. */
  const intoTheWorld = (): Row =>
    ({
      type: 'world_load_map',
      inputs: {
        MAP: {shadow: {type: 'world_map_name', fields: {MAP: 'maps/room2'}}},
      },
    }) as unknown as Row;

  it('refuses a door that does nothing', async () => {
    const {passes} = await check('adventure/rooms', lesson.source);
    expect(passes).toBe(false);
  });

  it('accepts loading the other room into the World', async () => {
    const {passes, result} = await check(
      'adventure/rooms',
      doorway(intoTheWorld()),
    );
    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('refuses a teleport within one room', async () => {
    // The near-miss the tile has always named: the Player is suddenly at the
    // doorway and the world is the same world. What the check reads is which
    // map is loaded, so a Door still standing is the answer.
    const {passes} = await check(
      'adventure/rooms',
      doorway({
        type: 'world_set_position',
        inputs: {
          ACTOR: {block: {type: 'world_object_actor'}},
          X: {shadow: {type: 'math_number', fields: {NUM: 48}}},
          Y: {shadow: {type: 'math_number', fields: {NUM: 176}}},
        },
      }),
    );
    expect(passes).toBe(false);
  });
});

describe('the list lesson’s check', () => {
  const lesson = LESSONS['memory/lists'];
  const ERRAND = ['BREAD', 'MILK', 'JAM'];
  const list = {id: 'things', name: 'things', type: 'List'};
  const item = {id: 'thing', name: 'thing', type: 'String'};

  /** The lesson done: the words in a list, and one loop that makes the notes. */
  const walking = (words: string[]) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const world = workspace.blocks.blocks.find(
        block => block.type === SCREEN_LOADS,
      )!;
      // The stack that is kept, with the loop's word where the typed one was.
      const kept = world.next!.block!;
      const said = inSocket(kept, 'DO')!;
      said.inputs!.VALUE = {
        block: {type: 'variables_get_String', fields: {VAR: item}},
      };
      // Two of the three stacks go; the third is wrapped in the loop.
      world.next = {
        block: {
          type: 'variables_set_List',
          fields: {VAR: list},
          inputs: {
            VALUE: {
              block: {
                type: 'lists_create_with',
                extraState: {itemCount: words.length},
                inputs: Object.fromEntries(
                  words.map((text, at) => [
                    `ADD${at}`,
                    {block: {type: 'text', fields: {TEXT: text}}},
                  ]),
                ),
              },
            },
          },
          next: {
            block: {
              type: 'world_for_each_word',
              fields: {VAR: item},
              inputs: {
                LIST: {
                  block: {type: 'variables_get_List', fields: {VAR: list}},
                },
                DO: {block: {...kept, next: undefined}},
              },
            },
          },
        },
      } as never;
      return JSON.stringify(workspace);
    });

  it('refuses three stacks that each remember one thing', async () => {
    const {passes} = await check('memory/lists', lesson.source);
    expect(passes).toBe(false);

    // …while the notes say exactly the right words, which is the whole reason
    // the shape half is there: what the lesson is about is the list, and the
    // starter's picture is already the picture the lesson ends with. Played
    // directly, because the shape half refuses this project before it runs.
    const {world} = await compileProject(projectFiles(lesson.source));
    const result = playCheck(world, tile('memory/lists').check.run!);

    expect((result.samples.said as string[][])[0]).toEqual(ERRAND);
  });

  it('accepts a list and one loop', async () => {
    const {passes, result} = await check('memory/lists', walking(ERRAND));

    expect(result.error).toBeUndefined();
    expect(passes).toBe(true);
  });

  it('accepts a fourth thing nobody touched the loop for', async () => {
    // Step three, and the point of the lesson: the loop does not grow.
    const {passes, result} = await check(
      'memory/lists',
      walking([...ERRAND, 'EGGS']),
    );

    const said = (result.samples.said as string[][])[0];
    expect(said).toEqual([...ERRAND, 'EGGS']);
    expect(passes).toBe(true);
  });

  it('refuses a list said in the wrong order', async () => {
    // "In the order they were put in" is half the claim: a list is a sequence,
    // and three words that come out shuffled are a different idea.
    const {passes} = await check(
      'memory/lists',
      walking(['MILK', 'JAM', 'BREAD']),
    );

    expect(passes).toBe(false);
  });
});

describe('the form lesson’s check', () => {
  const lesson = LESSONS['story/form'];

  /**
   * The lesson done: a `tab order` on each field, reading DOWN THE SCREEN.
   *
   * The fields were added top, bottom, middle — the order somebody thought of
   * them — so the numbers do not run down the file. That mismatch is the whole
   * of what the lesson is about, and writing it out here is the only way to be
   * sure the check can tell the two apart.
   */
  const ordered = (numbers: readonly number[]) =>
    editing(lesson.source, GAME, contents => {
      const workspace = JSON.parse(contents) as {blocks: {blocks: Row[]}};
      const world = workspace.blocks.blocks.find(
        block => block.type === SCREEN_LOADS,
      )!;
      let row: Row | undefined = world.next?.block;
      let at = 0;
      while (row) {
        // The FIELDS only. The three prompts beside them are Labels: they hold
        // no keyboard, the tab order does not know they exist, and a number on
        // one would be a property nothing reads.
        if (row.fields?.ACTOR !== 'actors/textInput') {
          row = row.next?.block;
          continue;
        }
        // Onto the end of the `add actor` body, after the position — which is
        // where a learner dragging one would put it.
        let last = row.inputs!.DO!.block!;
        while (last.next?.block) {
          last = last.next.block;
        }
        last.next = {
          block: {
            type: 'world_set_TabNavigation_TabOrderProperty',
            inputs: {
              ACTOR: {block: {type: 'world_this_actor'}},
              VALUE: {
                block: {type: 'math_number', fields: {NUM: numbers[at]}},
              },
            },
          },
        } as never;
        at += 1;
        row = row.next?.block;
      }
      return JSON.stringify(workspace);
    });

  it('refuses a form nobody has put in order', async () => {
    // The starter tabs from the name straight to the bottom field, because
    // that is the order the world adds them in.
    const {passes, result} = await check('story/form', lesson.source);
    expect(passes).toBe(false);

    // …and it got that far: the click and the typing worked, so what the check
    // is refusing is the ORDER and not a form that never heard anything.
    const said = result.samples.said as string[][];
    expect(said[said.length - 1]).toEqual(['one', 'two', '']);
  });

  it('accepts the fields numbered down the screen', async () => {
    // Added top, bottom, middle; numbered 1, 3, 2 to read down the screen.
    const {passes} = await check('story/form', ordered([1, 3, 2]));

    expect(passes).toBe(true);
  });

  it('refuses numbers that follow the file rather than the screen', async () => {
    // The mistake the lesson is written against: numbering the rows 1, 2, 3 in
    // the order they appear, which changes nothing at all.
    const {passes} = await check('story/form', ordered([1, 2, 3]));

    expect(passes).toBe(false);
  });
});
