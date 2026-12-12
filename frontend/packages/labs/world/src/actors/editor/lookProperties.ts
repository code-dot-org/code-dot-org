// The appearance trait's properties an actor starts with and an animation
// moves: one list, for the panel's Look group, an animation's Look tracks
// and a timeline's lane names (specs/ANIMATION_EDITOR_PLAN.md, step 11).

import {parseVectorText} from '../../sceneEditor/worldProperties';
import type {ActorData} from '../actorData';

import {valueText} from './actorEdits';

export interface LookProperty {
  /** The track that moves it, which is the engine's id for it. */
  track: string;
  label: string;
  /** The block type that sets it. */
  setter: string;
  /** The panel's field for it (`ValueField`). */
  type: 'number' | 'point';
  /** What an actor that sets none has, as a field's text. */
  default: string;
  /** How a number is shown and typed. The file and a key hold the number. */
  unit?: 'percent' | 'degrees';
  min?: number;
  max?: number;
}

export const LOOK_PROPERTIES: readonly LookProperty[] = [
  {
    track: 'opacity',
    label: 'Opacity',
    setter: 'world_set_Appearance_OpacityProperty',
    type: 'number',
    default: '1',
    unit: 'percent',
    min: 0,
    max: 1,
  },
  {
    track: 'drawnOffset',
    label: 'Drawn offset',
    setter: 'world_set_Appearance_DrawnOffsetProperty',
    type: 'point',
    default: '0,0',
  },
  {
    track: 'drawnScale',
    label: 'Drawn scale',
    setter: 'world_set_Appearance_DrawnScaleProperty',
    type: 'number',
    default: '1',
    unit: 'percent',
  },
  {
    track: 'drawnTurn',
    label: 'Drawn turn',
    setter: 'world_set_Appearance_DrawnTurnProperty',
    type: 'number',
    default: '0',
    unit: 'degrees',
  },
];

/** What a Look track is called on its lane; the picture's is not a property. */
export const LOOK_TRACK_NAMES: Readonly<Record<string, string>> = {
  sprite: 'Picture',
  ...Object.fromEntries(LOOK_PROPERTIES.map(one => [one.track, one.label])),
};

/** What follows a number's name: `%`, `°`. */
export const unitMark = (unit: 'percent' | 'degrees' | undefined): string =>
  unit === 'percent' ? '%' : unit === 'degrees' ? '°' : '';

/** A name with its unit: `Opacity (%)`. */
export const withUnit = (
  label: string,
  unit: 'percent' | 'degrees' | undefined,
): string => (unitMark(unit) ? `${label} (${unitMark(unit)})` : label);

/** What a number is multiplied by to be shown: 100 for a percent. */
export const unitScale = (unit: 'percent' | 'degrees' | undefined): number =>
  unit === 'percent' ? 100 : 1;

/** A held number as its field shows it, to the hundredth of what is shown. */
export const shownNumber = (
  value: number,
  unit: 'percent' | 'degrees' | undefined,
): string => String(Math.round(value * unitScale(unit) * 100) / 100);

/** What the actor starts a Look property at, as the file's text. */
export const lookText = (data: ActorData, property: LookProperty): string =>
  valueText(
    (data.values ?? []).find(value => value.setter === property.setter),
  ) ?? property.default;

/** What the actor starts each Look property at, by track, as a key holds it. */
export const lookStarts = (
  data: ActorData | undefined,
): Record<string, unknown> =>
  Object.fromEntries(
    LOOK_PROPERTIES.map(property => {
      const text = data ? lookText(data, property) : property.default;
      const held =
        property.type === 'point'
          ? (parseVectorText(text) ?? parseVectorText(property.default))
          : Number.isFinite(Number(text))
            ? Number(text)
            : Number(property.default);
      return [property.track, held];
    }),
  );
