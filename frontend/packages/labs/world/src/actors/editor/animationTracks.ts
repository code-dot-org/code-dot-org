// What an animation of this actor may move: the tracks the panel offers
// (specs/ANIMATION_EDITOR_PLAN.md, steps 3 and 11).
//
// Three groups. The LOOK is the drawing: its picture, where it is drawn
// against the actor, how big, turned how far, how solid. An EFFECT the actor
// has may be switched on and off, and each of its number knobs turned. A
// TRAIT the actor has may have its number, vector and on/off properties
// moved. Each says what kind of value it holds and what a first key there
// starts as, which is the property's own value where nothing has moved it.

import type {EffectParameter} from '../../effect/model/types';
import {
  effectTrack,
  knobTrack,
  parseTrack,
  traitTrack,
} from '../../engine/core/keyframes';
import {parseVectorText} from '../../sceneEditor/worldProperties';

import type {TraitChoice} from './actorEdits';
import {LOOK_PROPERTIES, lookStarts} from './lookProperties';

/** The kinds of value a track's field edits. */
export type TrackValueType = 'number' | 'vector' | 'boolean' | 'picture';

export interface AnimationTrack {
  /** The track's key in the timeline: `opacity`, `effect:…`, `trait:…`. */
  property: string;
  /** What it is called where it stands alone: `Has Health: amount`. */
  name: string;
  /** What its field is called under its owner, as the panel's is: `Amount`. */
  label: string;
  /** The effect or trait it is a part of; none for the look. */
  owner?: string;
  group: 'Look' | 'Effects' | 'Traits';
  type: TrackValueType;
  /** The panel's control for it, where a number or vector has one of its own. */
  field?: 'angle' | 'vector' | 'point';
  /** What a first key holds: the property with nothing moving it. */
  rest: unknown;
  /** A number's bounds, where it has them: a knob's. */
  min?: number;
  max?: number;
  /** A number that is whole: a knob of type `int`. */
  whole?: boolean;
  /**
   * How a number is shown and typed: a share of one as a percent, or an
   * angle, which is in degrees already. The timeline holds the number.
   */
  unit?: 'percent' | 'degrees';
}

/** The Look tracks, each starting at `starts`' value for it. */
const lookTracks = (starts: Record<string, unknown>): AnimationTrack[] =>
  LOOK_PROPERTIES.map(property => ({
    property: property.track,
    name: property.label,
    label: property.label,
    group: 'Look' as const,
    type: property.type === 'point' ? ('vector' as const) : ('number' as const),
    ...(property.type === 'point' ? {field: 'point' as const} : {}),
    rest: starts[property.track],
    ...(property.min !== undefined ? {min: property.min} : {}),
    ...(property.max !== undefined ? {max: property.max} : {}),
    ...(property.unit ? {unit: property.unit} : {}),
  }));

/** The trait property types an animation can move, and how each is edited. */
const TRAIT_TYPES: Record<string, TrackValueType> = {
  number: 'number',
  angle: 'number',
  boolean: 'boolean',
  vector: 'vector',
  point: 'vector',
};

/** A trait property's default, from the text a field shows it as. */
const restOf = (type: TrackValueType, text: string): unknown => {
  if (type === 'boolean') {
    return text === 'true';
  }
  if (type === 'vector') {
    return parseVectorText(text) ?? {x: 0, y: 0};
  }
  const number = Number(text);
  return Number.isFinite(number) ? number : 0;
};

export interface TrackSources {
  /** The project's pictures an actor may wear; none for a drawn actor. */
  pictures?: readonly string[];
  /** The actor's effects: each one's path, name and declared knobs. */
  effects: ReadonlyArray<{
    path: string;
    name: string;
    parameters: readonly EffectParameter[];
  }>;
  /** The traits the actor has, with the properties a value means something for. */
  traits: readonly TraitChoice[];
  /** What the actor starts each Look property at (`lookStarts`). */
  look?: Record<string, unknown>;
}

/** Every track an animation of this actor may have, in the order listed. */
export function animationTracks({
  pictures,
  effects,
  traits,
  look = lookStarts(undefined),
}: TrackSources): AnimationTrack[] {
  return [
    ...(pictures?.length
      ? [
          {
            property: 'sprite',
            name: 'Picture',
            label: 'Picture',
            group: 'Look' as const,
            type: 'picture' as const,
            rest: pictures[0],
          },
        ]
      : []),
    ...lookTracks(look),
    ...effects.flatMap(effect => [
      {
        property: effectTrack(effect.path),
        name: effect.name,
        label: 'Enabled',
        owner: effect.name,
        group: 'Effects' as const,
        type: 'boolean' as const,
        rest: true,
      },
      ...effect.parameters
        .filter(
          parameter =>
            parameter.type === 'float' ||
            parameter.type === 'int' ||
            parameter.type === 'angle',
        )
        .map(parameter => ({
          property: knobTrack(effect.path, parameter.id),
          name: `${effect.name}: ${parameter.name}`,
          label: capitalize(parameter.name),
          owner: effect.name,
          group: 'Effects' as const,
          type: 'number' as const,
          rest: Number(parameter.defaultValue) || 0,
          ...(parameter.min !== undefined ? {min: parameter.min} : {}),
          ...(parameter.max !== undefined ? {max: parameter.max} : {}),
          ...(parameter.type === 'int' ? {whole: true} : {}),
          ...(parameter.type === 'angle'
            ? {unit: 'degrees' as const, field: 'angle' as const}
            : {}),
        })),
    ]),
    ...traits.flatMap(trait =>
      trait.properties.flatMap(property => {
        const type = TRAIT_TYPES[property.type];
        return type && property.key
          ? [
              {
                property: traitTrack(...splitKey(property.key)),
                name: `${trait.name}: ${property.name}`,
                label: capitalize(property.name),
                owner: trait.name,
                group: 'Traits' as const,
                type,
                rest: restOf(type, property.default),
                ...(property.type === 'angle'
                  ? {unit: 'degrees' as const, field: 'angle' as const}
                  : {}),
                ...(property.type === 'vector' || property.type === 'point'
                  ? {field: property.type as 'vector' | 'point'}
                  : {}),
              },
            ]
          : [];
      }),
    ),
  ];
}

const capitalize = (text: string) =>
  text ? text[0].toUpperCase() + text.slice(1) : text;

/** A trait property's key, `<trait id>.<property id>`, as its two halves. */
export const splitKey = (key: string): [string, string] => {
  const at = key.indexOf('.');
  return [key.slice(0, at), key.slice(at + 1)];
};

/**
 * A track the catalogue does not offer, as much as its name says: one whose
 * effect or trait the actor has since lost. Shown, so that it can be removed.
 */
export function strayTrack(property: string): AnimationTrack {
  const ref = parseTrack(property);
  const name =
    ref.kind === 'effect'
      ? ref.path
      : ref.kind === 'knob'
        ? `${ref.path}: ${ref.param}`
        : ref.kind === 'trait'
          ? ref.key
          : property;
  return {
    property,
    name,
    label: name,
    group:
      ref.kind === 'trait'
        ? 'Traits'
        : ref.kind === 'look'
          ? 'Look'
          : 'Effects',
    type: ref.kind === 'effect' ? 'boolean' : 'number',
    rest: ref.kind === 'effect' ? true : 0,
  };
}
