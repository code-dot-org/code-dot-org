// One animation, opened for editing on the Animations tab: its timeline, its
// tracks at the playhead, and the blocks that play it
// (specs/ANIMATION_EDITOR_PLAN.md, steps 2, 3 and 9).
//
// The playhead is the tab's, which the preview above it is drawn at. The
// chosen key is kept here, and is forgotten with the animation.

import {Typography} from '@mui/material';
import {useState} from 'react';

import {parseTrack, type Timeline} from '../../engine/core/keyframes';
import type {ActorData} from '../actorData';

import styles from './actorEditor.module.css';
import {
  moveAnimationKey,
  removeAnimationKey,
  removeAnimationTrack,
  setAnimationFromCurrent,
  setAnimationKey,
  setAnimationKeyEase,
  setAnimationLength,
} from './actorEdits';
import {AnimationBlocks} from './AnimationBlocks';
import type {AnimationTrack} from './animationTracks';
import {TimelineStrip} from './TimelineStrip';
import {TrackList} from './TrackList';

export interface AnimationTimelineProps {
  data: ActorData;
  /** The animation's name. */
  name: string;
  timeline: Timeline;
  /** Where the playhead is, in seconds. */
  time: number;
  onTime: (t: number) => void;
  /** Every track this actor's animations may have (`animationTracks`). */
  tracks: readonly AnimationTrack[];
  /** The project's pictures an actor may wear; none for a drawn actor. */
  pictures?: readonly string[];
  /** What an effect is called, by its path. */
  effectNamed: (path: string) => string;
  onEdit: (data: ActorData) => void;
  /** Open the dialog that adds pictures from a sheet; absent, none is offered. */
  onAddFrames?: () => void;
  isReadOnly: boolean;
}

export const AnimationTimeline = ({
  data,
  name,
  timeline,
  time,
  onTime,
  tracks,
  pictures,
  effectNamed,
  onEdit,
  onAddFrames,
  isReadOnly,
}: AnimationTimelineProps) => {
  const [selectedKey, setSelectedKey] = useState<
    {property: string; at: number} | undefined
  >();
  const trackOf = (property: string) =>
    tracks.find(track => track.property === property);
  return (
    <>
      <TimelineStrip
        name={name}
        timeline={timeline}
        time={time}
        onTime={onTime}
        nameOf={property => {
          const ref = parseTrack(property);
          return (
            trackOf(property)?.name ??
            // An effect the actor has since lost.
            (ref.kind === 'effect' ? effectNamed(ref.path) : undefined)
          );
        }}
        laneOf={property => {
          const track = trackOf(property);
          // An effect's own lane says which effect.
          return track?.type === 'boolean' && track.owner
            ? track.owner
            : track?.label;
        }}
        selectedKey={selectedKey}
        onSelectKey={setSelectedKey}
        onMoveKey={
          isReadOnly
            ? undefined
            : (property, from, to) => {
                onEdit(moveAnimationKey(data, name, property, from, to));
                setSelectedKey({property, at: to});
              }
        }
        onDeleteKey={
          isReadOnly
            ? undefined
            : (property, at) => {
                onEdit(removeAnimationKey(data, name, property, at));
                setSelectedKey(undefined);
              }
        }
        onAddFrames={isReadOnly ? undefined : onAddFrames}
        onLength={
          isReadOnly
            ? undefined
            : length => onEdit(setAnimationLength(data, name, length))
        }
      />
      <TrackList
        timeline={timeline}
        time={time}
        available={tracks}
        pictures={pictures}
        onSet={(property, value) =>
          onEdit(setAnimationKey(data, name, property, time, value))
        }
        onEase={(property, ease) =>
          onEdit(setAnimationKeyEase(data, name, property, time, ease))
        }
        onFromCurrent={(property, current) =>
          onEdit(setAnimationFromCurrent(data, name, property, current))
        }
        onRemove={property => {
          onEdit(removeAnimationTrack(data, name, property));
          setSelectedKey(undefined);
        }}
        isReadOnly={isReadOnly}
      />
      {Object.keys(timeline.tracks).some(
        track => parseTrack(track).kind === 'trait',
      ) && (
        // The preview sets the property and runs no rule.
        <Typography variant="body3" className={styles.note}>
          A trait’s value is set here, but its rule does not run. Run the game
          to see what the rule does with it.
        </Typography>
      )}
      <AnimationBlocks name={name} loop={Boolean(timeline.loop)} />
    </>
  );
};

export default AnimationTimeline;
