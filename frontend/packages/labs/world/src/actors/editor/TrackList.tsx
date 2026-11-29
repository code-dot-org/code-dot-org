// An animation's tracks, each with its value at the playhead, and the way
// to add one (specs/ANIMATION_EDITOR_PLAN.md, step 3).
//
// A track is one property the animation moves. Its row holds the value at
// the playhead — a key's as it was set; one worked out between two keys, or
// held from the last, in italics with which it is under it — and changing it
// writes a key there. The field is the one the panel edits the same property
// with (`ValueField`), under the effect or trait it is a part of. Add track offers what this actor's animations may
// move, in three groups (`animationTracks`); a track is removed with every
// key it has.
//
// A number or a vector moves between its keys, so a key of one says more
// (step 5): how it is left for the next key, and, for the first, whether it
// is the property as it is when the animation starts. That is what makes a
// fade a fade from wherever the actor is.
//
// Only the tracks the animation HAS are listed. A property it does not
// move is the actor's own, and a row of fields for every one of them said
// otherwise.

import {
  Button,
  Divider,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Typography,
} from '@mui/material';
import type {ChangeEvent} from 'react';
import {useState} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {spriteOf} from '../../appearance/paintTimeline';
import {alignedStep} from '../../blockly/fields/FieldSlider';
import {
  isKeyAt,
  keyAt,
  valueAt,
  type Ease,
  type Timeline,
} from '../../engine/core/keyframes';
import fields from '../../formFields.module.css';
import {IconAction} from '../../mapEditor/IconAction';
import {parseVectorText, vectorText} from '../../mapEditor/worldProperties';

import styles from './actorEditor.module.css';
import {strayTrack, type AnimationTrack} from './animationTracks';
import {ValueField} from './ValueField';

export interface TrackListProps {
  timeline: Timeline;
  /** Where the playhead is, in seconds. */
  time: number;
  /** Every track this actor's animations may have (`animationTracks`). */
  available: readonly AnimationTrack[];
  /** The project's pictures an actor may wear, for a Picture track. */
  pictures?: readonly string[];
  /** Set `property` to `value` at the playhead: a key there. */
  onSet: (property: string, value: unknown) => void;
  /** Take a track away, with every key it has. */
  onRemove: (property: string) => void;
  /** Leave `property`'s key at the playhead for the next one by `ease`. */
  onEase: (property: string, ease: Ease) => void;
  /** Start `property` from what it is when the animation plays, or not. */
  onFromCurrent: (property: string, current: boolean) => void;
  isReadOnly: boolean;
}

const KINDS = {Look: 'Look', Effects: 'Effect', Traits: 'Trait'} as const;

/** What a track is offered under: the look, or the effect or trait it is of. */
const heading = (track: AnimationTrack) =>
  track.owner ? `${KINDS[track.group]}: ${track.owner}` : 'Look';

/** What a track's number is multiplied by to be shown: 100 for a percent. */
const per = (track: AnimationTrack): number =>
  track.unit === 'percent' ? 100 : 1;

/** How a key is left for the next, as a tween's curve is worded. */
const EASE_NAMES: Array<{value: Ease; text: string}> = [
  {value: 'linear', text: 'steadily'},
  {value: 'ease-in', text: 'starting slowly'},
  {value: 'ease-out', text: 'ending slowly'},
  {value: 'ease-in-out', text: 'slow at both ends'},
  {value: 'hold', text: 'all at once, at the next key'},
];

export const TrackList = ({
  timeline,
  time,
  available,
  pictures = [],
  onSet,
  onRemove,
  onEase,
  onFromCurrent,
  isReadOnly,
}: TrackListProps) => {
  const [addAt, setAddAt] = useState<HTMLElement | null>(null);
  // Counts what was typed and not kept, so its field shows the value again.
  const [refused, setRefused] = useState(0);

  const has = Object.keys(timeline.tracks);
  // In the order offered, then any the actor can no longer be offered.
  const rows: AnimationTrack[] = [
    ...available.filter(track => has.includes(track.property)),
    ...has
      .filter(property => !available.some(one => one.property === property))
      .map(strayTrack),
  ];
  const offered = available.filter(track => !has.includes(track.property));
  // The panel's own groups: each effect and each trait, under its name.
  const sections = [...new Set(offered.map(heading))].map(
    name => [name, offered.filter(track => heading(track) === name)] as const,
  );
  const at = (property: string) =>
    valueAt(timeline.tracks[property] ?? [], time);
  /**
   * What to say of a value not keyed here: that it is worked out between
   * two keys, or held from the last one, or that the animation has not
   * reached its first key.
   */
  const unkeyed = (property: string) => {
    const track = timeline.tracks[property] ?? [];
    if (isKeyAt(track, time)) {
      return undefined;
    }
    if (at(property) === undefined) {
      return 'Before its first key';
    }
    return track.some(key => key.at > time)
      ? 'Between keys'
      : 'Held from the last key';
  };

  /** The track's first key, where the playhead is on it and it says "as it is". */
  const fromCurrent = (property: string) => {
    const track = timeline.tracks[property] ?? [];
    return Boolean(track[0]?.current && keyAt(track, time) === track[0]);
  };

  /** A number as its field shows it: in its unit, to two places. */
  const numberText = (track: AnimationTrack, value: unknown) =>
    typeof value === 'number'
      ? String(Math.round(value * per(track) * 100) / 100)
      : '';
  const vectorOf = (track: AnimationTrack, value: unknown) => {
    const held = (value ?? track.rest) as {x: number; y: number};
    return vectorText({
      x: Math.round(held.x * 100) / 100,
      y: Math.round(held.y * 100) / 100,
    });
  };

  /** What was typed for a number, as the timeline holds it, or nothing. */
  const typedNumber = (track: AnimationTrack, text: string) => {
    if (text.trim() === '') {
      return undefined;
    }
    let value = Number(text) / per(track);
    if (!Number.isFinite(value)) {
      return undefined;
    }
    value = Math.max(track.min ?? -Infinity, value);
    value = Math.min(track.max ?? Infinity, value);
    return track.whole ? Math.round(value) : value;
  };

  const field = (track: AnimationTrack) => {
    // The first key says "as it is": what the actor starts with is shown.
    const current = fromCurrent(track.property);
    const value = current ? track.rest : at(track.property);
    const name = `track-${track.property}`;
    const locked = isReadOnly || current;
    if (track.type === 'picture') {
      const picture = spriteOf(value);
      const held = picture
        ? picture.cell
          ? `${picture.file}@${picture.cell.x},${picture.cell.y}`
          : picture.file
        : '';
      return (
        <SimpleDropdown
          name={name}
          labelText={track.label}
          size="s"
          disabled={isReadOnly}
          selectedValue={held}
          items={[
            ...(picture ? [] : [{value: '', text: '(as it is)'}]),
            ...pictures.map(file => ({value: file, text: file})),
            // One cell of a strip, which a whole picture is not.
            ...(picture?.cell
              ? [{value: held, text: `${picture.file} (one frame)`}]
              : []),
          ]}
          onChange={(event: ChangeEvent<HTMLSelectElement>) => {
            if (event.target.value && event.target.value !== held) {
              onSet(track.property, event.target.value);
            }
          }}
        />
      );
    }
    if (track.type === 'boolean') {
      return (
        <ValueField
          name={name}
          label={track.label}
          type="boolean"
          value={String(value === true)}
          isReadOnly={locked}
          onValue={text => onSet(track.property, text === 'true')}
        />
      );
    }
    if (track.type === 'vector') {
      return (
        <ValueField
          // Drawn anew when what was typed is not kept.
          key={`${name}-${refused}`}
          name={name}
          label={track.label}
          type={track.field === 'vector' ? 'vector' : 'point'}
          value={vectorOf(track, value)}
          isReadOnly={locked}
          onValue={text => {
            const next = parseVectorText(text);
            if (next) {
              onSet(track.property, next);
            } else {
              setRefused(count => count + 1);
            }
          }}
        />
      );
    }
    const unit =
      track.unit === 'percent' ? '%' : track.unit === 'degrees' ? '°' : '';
    const bounded = track.min !== undefined && track.max !== undefined;
    return (
      <ValueField
        key={`${name}-${refused}`}
        name={name}
        // The dial says its own degrees.
        label={
          unit && track.field !== 'angle'
            ? `${track.label} (${unit})`
            : track.label
        }
        type={track.field === 'angle' ? 'angle' : 'number'}
        value={
          track.field === 'angle' && value === undefined
            ? '0'
            : numberText(track, value)
        }
        range={
          bounded
            ? {
                min: track.min! * per(track),
                max: track.max! * per(track),
                step:
                  track.whole || track.unit === 'percent'
                    ? 1
                    : alignedStep(track.min!, track.max!),
              }
            : undefined
        }
        isReadOnly={locked}
        onValue={text => {
          const next = typedNumber(track, text);
          if (next === undefined) {
            setRefused(count => count + 1);
          } else if (next !== value) {
            onSet(track.property, next);
          }
        }}
      />
    );
  };

  /** What a moving track's key at the playhead says besides its value. */
  const keyed = (track: AnimationTrack) => {
    const keys = timeline.tracks[track.property] ?? [];
    const key = keyAt(keys, time);
    if (!key || (track.type !== 'number' && track.type !== 'vector')) {
      return null;
    }
    const last = key === keys[keys.length - 1];
    return (
      <>
        {key === keys[0] && (
          <Checkbox
            name={`track-${track.property}-current`}
            label={`Start ${track.label} from wherever it is`}
            checked={Boolean(key.current)}
            disabled={isReadOnly}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onFromCurrent(track.property, event.target.checked)
            }
          />
        )}
        {!last && (
          <SimpleDropdown
            name={`track-${track.property}-ease`}
            labelText={`From here ${track.label} moves`}
            size="s"
            disabled={isReadOnly}
            selectedValue={key.ease ?? 'linear'}
            items={EASE_NAMES}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onEase(track.property, event.target.value as Ease)
            }
          />
        )}
      </>
    );
  };

  return (
    <section
      className={`${styles.tracks} ${fields.narrow}`}
      aria-label={`Tracks at ${Math.round(time * 10) / 10} seconds`}
    >
      {rows.length === 0 && (
        <Typography variant="body3" component="p" className={styles.note}>
          This animation moves nothing yet. Add a track for each thing it should
          change, then set its value at different times.
        </Typography>
      )}
      <ul className={styles.trackRows}>
        {rows.map(track => {
          const note = fromCurrent(track.property)
            ? `Starts from wherever it is. Shown is what ${track.owner ?? 'the actor'} starts with.`
            : unkeyed(track.property);
          const value = at(track.property);
          const noteId = `track-${track.property}-note`;
          return (
            <li key={track.property} className={styles.trackRow}>
              <div
                className={`${styles.trackField} ${
                  unkeyed(track.property) ? styles.interpolated : ''
                }`}
                role="group"
                aria-label={track.name}
                aria-describedby={note ? noteId : undefined}
              >
                {track.owner && (
                  <Typography
                    variant="body4"
                    component="p"
                    className={styles.trackOwner}
                  >
                    {track.owner}
                  </Typography>
                )}
                {field(track)}
                {note && (
                  <Typography
                    id={noteId}
                    variant="body4"
                    component="p"
                    className={styles.note}
                  >
                    {note}
                  </Typography>
                )}
                {keyed(track)}
              </div>
              {!isReadOnly && (
                <div className={styles.trackActs}>
                  <IconAction
                    label={`Key ${track.name} here`}
                    icon="diamond"
                    // A key here already says its value.
                    disabled={!unkeyed(track.property)}
                    onClick={() => onSet(track.property, value ?? track.rest)}
                  />
                  <IconAction
                    label={`Remove the ${track.name} track`}
                    icon="trash"
                    onClick={() => onRemove(track.property)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!isReadOnly && (
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          aria-haspopup="menu"
          aria-expanded={addAt !== null}
          disabled={offered.length === 0}
          startIcon={<FontAwesomeV6Icon iconName="plus" iconStyle="solid" />}
          onClick={event => setAddAt(event.currentTarget)}
        >
          Add track
        </Button>
      )}
      {addAt && (
        <Menu open anchorEl={addAt} onClose={() => setAddAt(null)}>
          {sections.flatMap(([heading, group], index) => [
            ...(index > 0 ? [<Divider key={`${heading}-rule`} />] : []),
            <ListSubheader key={heading}>{heading}</ListSubheader>,
            ...group.map(track => (
              <MenuItem
                key={track.property}
                aria-label={track.name}
                onClick={() => {
                  setAddAt(null);
                  onSet(track.property, track.rest);
                }}
              >
                <ListItemText>{track.label}</ListItemText>
              </MenuItem>
            )),
          ])}
        </Menu>
      )}
    </section>
  );
};

export default TrackList;
