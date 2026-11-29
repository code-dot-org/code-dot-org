// The Look group of the Actor Editor's panel: how solid the actor is drawn,
// and where its picture is against it (specs/ANIMATION_EDITOR_PLAN.md,
// step 11).
//
// These are the appearance trait's properties, which every drawn actor has
// and no rule of the project declares, so the panel's list of traits does
// not hold them. Each field is what the actor starts with, and each is what
// an animation's Look track moves (`TrackLink`).

import {Typography} from '@mui/material';

import type {ActorData} from '../actorData';

import styles from './actorEditor.module.css';
import {setValue, valueText, type TraitProperty} from './actorEdits';
import {TrackLink} from './TrackLink';
import {ValueField} from './ValueField';

interface LookProperty extends TraitProperty {
  /** The track that moves it (`animationTracks`). */
  track: string;
  label: string;
  /** Shown and typed as a percent of one. */
  percent?: boolean;
  /** A percent's bounds, where it has them. */
  bounded?: boolean;
}

export const LOOK_PROPERTIES: readonly LookProperty[] = [
  {
    setter: 'world_set_Appearance_OpacityProperty',
    name: 'opacity',
    type: 'number',
    default: '1',
    track: 'opacity',
    label: 'Opacity (%)',
    percent: true,
    bounded: true,
  },
  {
    setter: 'world_set_Appearance_DrawnOffsetProperty',
    name: 'drawn offset',
    type: 'point',
    default: '0,0',
    track: 'drawnOffset',
    label: 'Drawn offset',
  },
  {
    setter: 'world_set_Appearance_DrawnScaleProperty',
    name: 'drawn scale',
    type: 'number',
    default: '1',
    track: 'drawnScale',
    label: 'Drawn scale (%)',
    percent: true,
  },
  {
    setter: 'world_set_Appearance_DrawnTurnProperty',
    name: 'drawn turn',
    type: 'number',
    default: '0',
    track: 'drawnTurn',
    label: 'Drawn turn (°)',
  },
];

/** What the actor starts a Look property at, as its field's text. */
export const lookText = (data: ActorData, property: TraitProperty): string =>
  valueText(
    (data.values ?? []).find(value => value.setter === property.setter),
  ) ?? property.default;

const times = (text: string, by: number): string => {
  const number = Number(text);
  // To the hundredth of a percent, so 0.07 is 7 and not 7.000000000000001.
  return Number.isFinite(number) && text.trim() !== ''
    ? String(Math.round(number * by * 1e6) / 1e6)
    : text;
};

export interface LookGroupProps {
  data: ActorData;
  onEdit: (data: ActorData) => void;
  isReadOnly: boolean;
  /** The actor wears a picture, which an animation may change. */
  hasPicture: boolean;
}

export const LookGroup = ({
  data,
  onEdit,
  isReadOnly,
  hasPicture,
}: LookGroupProps) => (
  <>
    <Typography variant="body3" component="p" className={styles.note}>
      How the actor is drawn. The drawn offset, scale and turn move its picture
      and leave the actor where it is, at its own size.
    </Typography>
    {hasPicture && (
      <div className={styles.property}>
        <Typography variant="body3" component="p">
          <strong>Picture</strong>
        </Typography>
        <Typography variant="body4" component="p" className={styles.note}>
          Chosen on the Look tab.
        </Typography>
        <TrackLink property="sprite" label="Picture" mainIsOwn />
      </div>
    )}
    {LOOK_PROPERTIES.map(property => (
      <div key={property.setter} className={styles.property}>
        <ValueField
          name={`look-${property.track}`}
          label={property.label}
          type={property.type}
          value={
            property.percent
              ? times(lookText(data, property), 100)
              : lookText(data, property)
          }
          range={property.bounded ? {min: 0, max: 100, step: 1} : undefined}
          isReadOnly={isReadOnly}
          onValue={text =>
            onEdit(
              setValue(
                data,
                property,
                property.percent ? times(text, 0.01) : text,
              ),
            )
          }
        />
        <TrackLink
          property={property.track}
          label={property.label.replace(/ \(.*\)$/, '')}
        />
      </div>
    ))}
  </>
);
