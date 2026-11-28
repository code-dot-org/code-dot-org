// An animation's tracks, each with its value at the playhead, and the way
// to add one (specs/ANIMATION_EDITOR_PLAN.md, step 3).
//
// A track is one property the animation moves. Its row holds the value at
// the playhead — a key's as it was set; one worked out between two keys, or
// held from the last, in italics with which it is under it — and changing it
// writes a key there. Add track offers what this actor's animations may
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
import type {ChangeEvent, KeyboardEvent} from 'react';
import {useState} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import TextField from '@code-dot-org/component-library/textField';

import {spriteOf} from '../../appearance/paintTimeline';
import {
  isKeyAt,
  keyAt,
  valueAt,
  type Ease,
  type Timeline,
} from '../../engine/core/keyframes';
import fields from '../../formFields.module.css';
import {IconAction} from '../../mapEditor/IconAction';

import styles from './actorEditor.module.css';
import {strayTrack, type AnimationTrack} from './animationTracks';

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

/** What a number field shows for a value: itself, rounded, or nothing. */
const shown = (value: number | undefined) =>
  value === undefined ? '' : String(Math.round(value * 100) / 100);

const GROUPS = ['Look', 'Effects', 'Traits'] as const;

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
  // What is being typed, committed on Enter or on leaving the field.
  const [draft, setDraft] = useState<Record<string, string>>({});
  const blurOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      (event.target as HTMLInputElement).blur();
    }
  };

  const has = Object.keys(timeline.tracks);
  // In the order offered, then any the actor can no longer be offered.
  const rows: AnimationTrack[] = [
    ...available.filter(track => has.includes(track.property)),
    ...has
      .filter(property => !available.some(one => one.property === property))
      .map(strayTrack),
  ];
  const offered = available.filter(track => !has.includes(track.property));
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

  const number = (
    track: AnimationTrack,
    id: string,
    label: string,
    held: number | undefined,
    commit: (value: number) => void,
  ) => (
    <TextField
      key={id}
      name={`track-${id}`}
      label={label}
      inputType="number"
      size="s"
      className={unkeyed(track.property) ? styles.interpolated : undefined}
      helperMessage={unkeyed(track.property)}
      value={
        fromCurrent(track.property)
          ? ''
          : (draft[id] ?? shown(held === undefined ? held : held * per(track)))
      }
      disabled={isReadOnly || fromCurrent(track.property)}
      onChange={(event: ChangeEvent<HTMLInputElement>) =>
        setDraft(was => ({...was, [id]: event.target.value}))
      }
      onBlur={() => {
        const typed = draft[id];
        setDraft(was => {
          const rest = {...was};
          delete rest[id];
          return rest;
        });
        if (typed === undefined || typed.trim() === '') {
          return;
        }
        let value = Number(typed) / per(track);
        if (!Number.isFinite(value)) {
          return;
        }
        value = Math.max(track.min ?? -Infinity, value);
        value = Math.min(track.max ?? Infinity, value);
        if (track.whole) {
          value = Math.round(value);
        }
        if (value !== held) {
          commit(value);
        }
      }}
      onKeyDown={blurOnEnter}
    />
  );

  const field = (track: AnimationTrack) => {
    const value = at(track.property);
    if (track.type === 'boolean') {
      return (
        <Checkbox
          name={`track-${track.property}`}
          label={`${track.name} on`}
          checked={value === true}
          disabled={isReadOnly}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            onSet(track.property, event.target.checked)
          }
        />
      );
    }
    if (track.type === 'picture') {
      const picture = spriteOf(value);
      const held = picture
        ? picture.cell
          ? `${picture.file}@${picture.cell.x},${picture.cell.y}`
          : picture.file
        : '';
      return (
        <SimpleDropdown
          name={`track-${track.property}`}
          labelText={track.name}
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
    if (track.type === 'vector') {
      const held = value as {x: number; y: number} | undefined;
      const rest = track.rest as {x: number; y: number};
      return (
        <div className={styles.momentPair}>
          {number(track, `${track.property}-x`, `${track.name} X`, held?.x, x =>
            onSet(track.property, {x, y: held?.y ?? rest.y}),
          )}
          {number(track, `${track.property}-y`, `${track.name} Y`, held?.y, y =>
            onSet(track.property, {x: held?.x ?? rest.x, y}),
          )}
        </div>
      );
    }
    const unit =
      track.unit === 'percent' ? '%' : track.unit === 'degrees' ? '°' : '';
    return number(
      track,
      track.property,
      track.min !== undefined && track.max !== undefined
        ? `${track.name} (${track.min * per(track)} to ${
            track.max * per(track)
          }${unit})`
        : unit
          ? `${track.name} (${unit})`
          : track.name,
      value as number | undefined,
      next => onSet(track.property, next),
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
            label={`Start ${track.name} from wherever it is`}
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
            labelText={`From here ${track.name} moves`}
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
          const note = unkeyed(track.property);
          const value = at(track.property);
          return (
            <li key={track.property} className={styles.trackRow}>
              <div className={styles.trackField}>
                {field(track)}
                {keyed(track)}
                {/* A number's own field says this under it. */}
                {note && track.type !== 'number' && track.type !== 'vector' && (
                  <Typography
                    variant="body4"
                    component="p"
                    className={styles.note}
                  >
                    {note}
                  </Typography>
                )}
              </div>
              {!isReadOnly && (
                <div className={styles.trackActs}>
                  <IconAction
                    label={`Key ${track.name} here`}
                    icon="diamond"
                    // A key here already says its value.
                    disabled={!note}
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
          {GROUPS.filter(group =>
            offered.some(track => track.group === group),
          ).flatMap((group, index) => [
            ...(index > 0 ? [<Divider key={`${group}-rule`} />] : []),
            <ListSubheader key={group}>{group}</ListSubheader>,
            ...offered
              .filter(track => track.group === group)
              .map(track => (
                <MenuItem
                  key={track.property}
                  onClick={() => {
                    setAddAt(null);
                    onSet(track.property, track.rest);
                  }}
                >
                  <ListItemText>{track.name}</ListItemText>
                </MenuItem>
              )),
          ])}
        </Menu>
      )}
    </section>
  );
};

export default TrackList;
