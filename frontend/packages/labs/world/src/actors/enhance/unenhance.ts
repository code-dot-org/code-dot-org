// Taking an enhancement away from an actor, or from the game.
//
// An enhancement is a patch (`Enhancement.apply`) and says nothing of how to
// undo itself. This undoes any of them the same way: it asks what the
// enhancement WRITES, by applying it to a copy of the actor with nothing in
// it, and takes exactly that out of the real one.
//
// WHAT ANOTHER ENHANCEMENT ALSO WROTE IS KEPT. Walking and jumping elects
// the trait Falls elects. Taking Falls from an actor that still walks and
// jumps must leave that trait, so what every other enhancement the actor
// has would write is worked out the same way and held back.
//
// A HANDLER SOMEBODY HAS CHANGED IS KEPT. A root is taken out only where it
// is, block for block, what the enhancement writes. One edited since is the
// learner's now.
//
// THE FILES IT BROUGHT STAY: the rules, and an actor such as the Speech
// Bubble. A rule nobody elects does nothing, and another actor may use them.
//
// THE GAME'S ARE TAKEN FROM ITS SCREEN the same way, where what is written
// is a placement, the region it is docked in, a handler and a camera's aim.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {referByIds} from '../../files/referByIds';
import {refAt} from '../../runtime/projectFiles';
import type {ActorData} from '../actorData';

import {actorAt, editActor} from './actorPatch';
import {
  enhancementById,
  enhancementsFor,
  type Enhancement,
  type EnhanceTarget,
} from './enhancements';
import {rootsOf, type BlockJson} from './patch';
import {
  codeOf,
  editScreen,
  screenAt,
  withoutDocked,
  type ScreenData,
} from './screenPatch';

/** A block as written, without where and under what id a workspace keeps it. */
const shape = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(shape);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== 'id' && key !== 'x' && key !== 'y')
        .map(([key, held]) => [key, shape(held)]),
    );
  }
  return value;
};
const said = (value: unknown): string => JSON.stringify(shape(value));

/** What one or more enhancements write into an actor. */
interface Written {
  traits: Set<string>;
  properties: Set<string>;
  roots: Set<string>;
  variables: Set<string>;
  values: Set<string>;
  members: Set<string>;
}

const nothing = (): Written => ({
  traits: new Set(),
  properties: new Set(),
  roots: new Set(),
  variables: new Set(),
  values: new Set(),
  members: new Set(),
});

const variableId = (variable: unknown): string =>
  String((variable as {id?: unknown})?.id ?? '');

/**
 * Every answer an enhancement may have been given, and none. Each as the
 * choice names it, a path, and as a saved project holds it, an id.
 */
const answersOf = (
  one: Enhancement,
  source: MultiFileSource,
  target: EnhanceTarget,
): Array<string | undefined> => [
  undefined,
  ...new Set(
    (one.asks?.options(source, target) ?? []).flatMap(choice => [
      choice.value,
      refAt(source, choice.value),
    ]),
  ),
];

/** Adds to `into` what `one` writes into the actor, told each answer it may be. */
const noteWritten = (
  into: Written,
  one: Enhancement,
  source: MultiFileSource,
  target: EnhanceTarget,
) => {
  // The actor with nothing in it but what it is.
  const blank = editActor(source, target, data => ({
    type: data.type,
    name: data.name,
    ...(data.for ? {for: data.for} : {}),
    ...(data.actsLike ? {actsLike: data.actsLike} : {}),
  }));
  for (const answer of answersOf(one, source, target)) {
    let made: ActorData | undefined;
    try {
      made = actorAt(referByIds(one.apply(blank, target, answer)), target);
    } catch {
      // One that cannot be applied unanswered writes nothing unanswered.
      continue;
    }
    made?.traits?.forEach(trait => into.traits.add(trait));
    made?.properties?.forEach(property => into.properties.add(property.name));
    rootsOf(made).forEach(root => into.roots.add(said(root)));
    made?.blocks?.variables?.forEach(variable =>
      into.variables.add(variableId(variable)),
    );
    made?.values?.forEach(value => into.values.add(said(value)));
    made?.members?.forEach(member => into.members.add(said(member)));
  }
};

/** Whether everything `part` writes is something `whole` writes too. */
const within = (part: Written, whole: Written) =>
  (Object.keys(part) as (keyof Written)[]).every(key =>
    [...part[key]].every(one => whole[key].has(one)),
  );

/** What is in `all` and not in `kept`. */
const less = (all: Set<string>, kept: Set<string>) =>
  new Set([...all].filter(one => !kept.has(one)));

/**
 * The project with enhancement `id` taken from `target`, or as it was where
 * the actor has not got it.
 */
export const withoutEnhancement = (
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
): MultiFileSource => {
  const one = enhancementById(id);
  if (!one || !hasEnhancement(source, target, one)) {
    return source;
  }
  if (one.requiredBy?.(source, target)) {
    return source;
  }
  if (one.remove) {
    return one.remove(source, target);
  }
  if (target.kind === 'game') {
    return withoutGameEnhancement(source, target, one);
  }
  const written = nothing();
  noteWritten(written, one, source, target);
  const kept = nothing();
  for (const other of enhancementsFor(target)) {
    if (other.id !== id && hasEnhancement(source, target, other)) {
      // One wholly inside this one is indistinguishable from part of it.
      const its = nothing();
      noteWritten(its, other, source, target);
      if (!within(its, written)) {
        noteWritten(kept, other, source, target);
      }
    }
  }
  const gone = {
    traits: less(written.traits, kept.traits),
    properties: less(written.properties, kept.properties),
    roots: less(written.roots, kept.roots),
    variables: less(written.variables, kept.variables),
    values: less(written.values, kept.values),
    members: less(written.members, kept.members),
  };
  return editActor(source, target, data => {
    const roots = rootsOf(data).filter(root => !gone.roots.has(said(root)));
    // A variable a root still left names stays declared.
    const left = JSON.stringify(roots);
    const variables = data.blocks?.variables?.filter(
      variable =>
        !gone.variables.has(variableId(variable)) ||
        left.includes(JSON.stringify(variableId(variable))),
    );
    return {
      ...data,
      ...(data.traits
        ? {traits: data.traits.filter(trait => !gone.traits.has(trait))}
        : {}),
      ...(data.properties
        ? {
            properties: data.properties.filter(
              property => !gone.properties.has(property.name),
            ),
          }
        : {}),
      ...(data.values
        ? {values: data.values.filter(value => !gone.values.has(said(value)))}
        : {}),
      ...(data.members
        ? {
            members: data.members.filter(
              member => !gone.members.has(said(member)),
            ),
          }
        : {}),
      ...(data.blocks
        ? {
            blocks: {
              ...data.blocks,
              ...(variables ? {variables} : {}),
              blocks: {
                languageVersion: 0,
                ...data.blocks.blocks,
                blocks: roots as BlockJson[],
              },
            },
          }
        : {}),
    };
  });
};

/** `held` without the key `key`. */
const omit = <T extends object>(held: T, key: keyof T): T => {
  const rest = {...held};
  delete rest[key];
  return rest;
};

/** What one or more enhancements write into the game's screen. */
interface WrittenOnScreen {
  /** The kinds placed, as a placement names one. */
  placed: Set<string>;
  roots: Set<string>;
  variables: Set<string>;
  /** What the Viewports' cameras elect, and the values set on them. */
  cameraTraits: Set<string>;
  cameraValues: Set<string>;
}

const nothingOnScreen = (): WrittenOnScreen => ({
  placed: new Set(),
  roots: new Set(),
  variables: new Set(),
  cameraTraits: new Set(),
  cameraValues: new Set(),
});

/** Adds to `into` what `one` writes on the screen, told each answer it may be. */
const noteWrittenOnScreen = (
  into: WrittenOnScreen,
  one: Enhancement,
  source: MultiFileSource,
  target: EnhanceTarget,
) => {
  const viewport = refAt(source, 'actors/viewport');
  // The screen with nothing on it but the game: its Viewports, as placed.
  const blank = editScreen(source, target, screen => {
    const views = (screen.actors ?? [])
      .filter(actor => actor.type === viewport)
      .map(view => omit(view, 'camera'));
    return {
      ...omit(screen, 'blocks'),
      actors: views,
      ...(views[0]?.id ? {layout: {dock: views[0].id}} : {}),
    };
  });
  const before = new Set(
    (screenAt(blank, target)?.actors ?? []).map(actor => actor.type),
  );
  for (const answer of answersOf(one, source, target)) {
    let made: ScreenData | undefined;
    try {
      made = screenAt(referByIds(one.apply(blank, target, answer)), target);
    } catch {
      continue;
    }
    for (const actor of made?.actors ?? []) {
      if (actor.type && !before.has(actor.type)) {
        into.placed.add(actor.type);
      }
      actor.camera?.traits?.forEach(trait => into.cameraTraits.add(trait));
      actor.camera?.values?.forEach(value =>
        into.cameraValues.add(String(value.setter)),
      );
    }
    rootsOf(codeOf(made)).forEach(root => into.roots.add(said(root)));
    made?.blocks?.variables?.forEach(variable =>
      into.variables.add(variableId(variable)),
    );
  }
};

/** The project with `one` taken from the game's screen. */
const withoutGameEnhancement = (
  source: MultiFileSource,
  target: EnhanceTarget,
  one: Enhancement,
): MultiFileSource => {
  const written = nothingOnScreen();
  noteWrittenOnScreen(written, one, source, target);
  const kept = nothingOnScreen();
  for (const other of enhancementsFor(target)) {
    if (other.id !== one.id && hasEnhancement(source, target, other)) {
      noteWrittenOnScreen(kept, other, source, target);
    }
  }
  const gone = {
    placed: less(written.placed, kept.placed),
    roots: less(written.roots, kept.roots),
    variables: less(written.variables, kept.variables),
    cameraTraits: less(written.cameraTraits, kept.cameraTraits),
    cameraValues: less(written.cameraValues, kept.cameraValues),
  };
  return editScreen(source, target, screen => {
    const leaving = new Set(
      (screen.actors ?? [])
        .filter(actor => actor.type && gone.placed.has(actor.type))
        .map(actor => String(actor.id)),
    );
    const actors = (screen.actors ?? [])
      .filter(actor => !leaving.has(String(actor.id)))
      .map(actor => {
        if (!actor.camera) {
          return actor;
        }
        const traits = (actor.camera.traits ?? []).filter(
          trait => !gone.cameraTraits.has(trait),
        );
        const values = (actor.camera.values ?? []).filter(
          value => !gone.cameraValues.has(String(value.setter)),
        );
        // A camera left with nothing is no camera.
        return traits.length || values.length
          ? {...actor, camera: {...actor.camera, traits, values}}
          : omit(actor, 'camera');
      });
    const roots = rootsOf(codeOf(screen)).filter(
      root => !gone.roots.has(said(root)),
    );
    const left = JSON.stringify(roots);
    const variables = screen.blocks?.variables?.filter(
      variable =>
        !gone.variables.has(variableId(variable)) ||
        left.includes(JSON.stringify(variableId(variable))),
    );
    const layout = withoutDocked(screen.layout, leaving);
    return {
      ...omit(screen, 'layout'),
      ...(layout ? {layout} : {}),
      actors,
      ...(screen.blocks
        ? {
            blocks: {
              ...screen.blocks,
              ...(variables ? {variables} : {}),
              blocks: {
                languageVersion: 0,
                ...screen.blocks.blocks,
                blocks: roots as BlockJson[],
              },
            },
          }
        : {}),
    };
  });
};

/** Whether the actor has an enhancement, told any answer it may have been. */
export const hasEnhancement = (
  source: MultiFileSource,
  target: EnhanceTarget,
  one: Enhancement,
): boolean =>
  answersOf(one, source, target).some(answer => {
    try {
      return one.applied(source, target, answer);
    } catch {
      return false;
    }
  });
