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
import {setValue} from './actorEdits';
import {LOOK_PROPERTIES, lookText, unitScale, withUnit} from './lookProperties';
import {TrackLink} from './TrackLink';
import {ValueField} from './ValueField';

/** A field's text by `by`, to a millionth: 0.07 by 100 is 7. */
const times = (text: string, by: number): string => {
  const number = Number(text);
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
    {LOOK_PROPERTIES.map(property => {
      const by = unitScale(property.unit);
      return (
        <div key={property.setter} className={styles.property}>
          <ValueField
            name={`look-${property.track}`}
            label={withUnit(property.label, property.unit)}
            type={property.type}
            value={times(lookText(data, property), by)}
            range={
              property.min !== undefined && property.max !== undefined
                ? {min: property.min * by, max: property.max * by, step: 1}
                : undefined
            }
            isReadOnly={isReadOnly}
            onValue={text =>
              onEdit(
                setValue(
                  data,
                  {...property, name: property.label},
                  times(text, 1 / by),
                ),
              )
            }
          />
          <TrackLink property={property.track} label={property.label} />
        </div>
      );
    })}
  </>
);
