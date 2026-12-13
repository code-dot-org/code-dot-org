// The Actor Palette: the project's actors down the side of the scene editor,
// under a Game tab and an Interface tab (SIMPLE_INTERFACE.md, "Actor
// Palette"; specs/SHELL_PLAN.md, step 2).
//
// A press takes an actor as the brush, and a second press on it puts it
// down. The actor in hand is drawn with its two acts under it, Open and
// Delete, inside one ring. Add New Actor is fixed at the foot.
//
// An actor for an interface may also be DRAGGED out, which places one where
// it is let go — docked, on a Screen, if it is let go in a dock zone — and
// does not take it as the brush. A HUD bar is placed once, not painted.

import {Button, Tooltip} from '@mui/material';
import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';

import {
  isUnder,
  type ActorPurpose,
  type PaletteTab,
} from '../actors/actorPurpose';
import {DEFAULT_BACKDROP_COLOR} from '../engine';

import styles from './actorPalette.module.css';
import {
  WithheldNote,
  useWithheldPopover,
  useWithheldSentence,
} from './WithheldNote';

export interface PaletteActor {
  /** What the actor is called: "Player". */
  name: string;
  /** Its module path, which a placement names: `actors/player`. */
  path: string;
  /** Its picture, once the sandbox has drawn one. */
  picture?: string;
  purpose: ActorPurpose;
}

export interface ActorPaletteProps {
  actors: readonly PaletteActor[];
  /** The tab it opens on: Interface for a Screen, Game for a Scene. */
  startTab: PaletteTab;
  /** Only `startTab`'s actors, with no way to the other: a Screen's. */
  fixedTab?: boolean;
  /** The actor in hand, by path, or nothing. */
  selected: string | null;
  onSelect: (path: string | null) => void;
  onOpen: (path: string) => void;
  onDelete: (path: string) => void;
  /** Add New Actor, asked with the tab it is under (specs/PURPOSE_PLAN.md). */
  onNew: (purpose: PaletteTab) => void;
  /** Whether a lesson withholds Add New Actor (`WithheldNote`). */
  newWithheld: boolean;
  /** A read-only project offers neither Delete nor Add New Actor. */
  isReadOnly: boolean;
  /**
   * A drag out of an interface actor's tile began, and ended. The stage is
   * told which kind is coming through these, since a drag says what it
   * carries only when it is dropped.
   */
  onDragOut?: (path: string | null) => void;
  /**
   * A tile was taken by Enter or Space rather than a press, so the stage,
   * where the keyboard places it, is the next thing wanted.
   */
  onTakenByKey?: () => void;
  /** Focus goes to this tile each time a new object is given. */
  focusTile?: {path: string} | null;
  /** Kept, not unmounted, while Properties has the column: the tab stays. */
  hidden?: boolean;
  /**
   * The pages, ahead of the actors: the World and the Scene, or the Screen.
   * Picking one shows its properties and effects in the column.
   */
  pages?: ReadonlyArray<{id: string; name: string; icon: string}>;
  onPage?: (id: string) => void;
  /** Tiles only: no Open, Delete or Add New Actor (`starterMode`). */
  bare?: boolean;
  /** What stands at the foot when bare: a starter level's card. */
  foot?: ReactNode;
  /**
   * What each kind is waiting for another to be able to do, by path, said
   * as its warning's name: "nothing can use it yet" (specs/EXPECTS_PLAN.md).
   */
  waiting?: ReadonlyMap<string, string>;
  /** Its warning was pressed: ask who can. */
  onWaiting?: (path: string) => void;
}

export const ActorPalette = ({
  actors,
  startTab,
  fixedTab = false,
  selected,
  onSelect,
  onOpen,
  onDelete,
  onNew,
  newWithheld,
  isReadOnly,
  onDragOut,
  onTakenByKey,
  waiting,
  onWaiting,
  focusTile,
  hidden,
  pages = [],
  onPage,
  bare = false,
  foot,
}: ActorPaletteProps) => {
  const [tab, setTab] = useState<PaletteTab>(startTab);
  const withheldSentence = useWithheldSentence();
  const {explain, popover} = useWithheldPopover();
  const shown = actors.filter(actor => isUnder(actor.purpose, tab));
  /** The actor in hand, whichever tab it is under. */
  const inHandActor = actors.find(actor => actor.path === selected);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (focusTile) {
      listRef.current
        ?.querySelector<HTMLElement>(
          `[data-path="${CSS.escape(focusTile.path)}"]`,
        )
        ?.focus();
    }
  }, [focusTile]);

  const newButton = (
    <Button
      variant="outlined"
      color="secondary"
      size="small"
      fullWidth
      data-callout="scene.newActor"
      // Its own name, which a tooltip with a string title would replace.
      aria-label="Add New Actor"
      startIcon={
        <FontAwesomeV6Icon
          iconName={newWithheld ? 'lock' : 'plus'}
          iconStyle="solid"
        />
      }
      // Focusable when withheld, so a keyboard can reach it and hear
      // why (`WithheldNote`).
      {...(newWithheld
        ? {
            className: styles.withheld,
            'aria-disabled': true,
            'aria-describedby': 'withheld-scene-new-actor',
            onClick: explain('scene-new-actor'),
          }
        : {onClick: () => onNew(tab)})}
    >
      <span className={newWithheld ? styles.dimmed : undefined}>
        Add New Actor
      </span>
    </Button>
  );

  return (
    <div
      className={styles.palette}
      data-callout="scene.palette"
      hidden={hidden}
    >
      {!fixedTab && (
        <div className={styles.tabs}>
          <SegmentedButtons
            size="xs"
            selectedButtonValue={tab}
            onChange={value => setTab(value as PaletteTab)}
            buttons={[
              {value: 'game', label: 'Game'},
              {value: 'interface', label: 'Interface'},
            ]}
          />
        </div>
      )}
      {pages.length > 0 && (
        <ul className={`${styles.actors} ${styles.pages}`} aria-label="Pages">
          {pages.map(page => (
            <li key={page.id} className={styles.cell}>
              <button
                type="button"
                className={styles.actor}
                onClick={() => onPage?.(page.id)}
              >
                <span className={styles.thumb}>
                  <FontAwesomeV6Icon iconName={page.icon} iconStyle="solid" />
                </span>
                <span className={styles.name}>{page.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul
        ref={listRef}
        className={styles.actors}
        aria-label={`${label(tab)} actors`}
      >
        {shown.map(actor => {
          const inHand = actor.path === selected;
          return (
            <li
              key={actor.path}
              className={
                inHand ? `${styles.cell} ${styles.inHand}` : styles.cell
              }
            >
              <button
                type="button"
                className={styles.actor}
                onClick={event => {
                  onSelect(inHand ? null : actor.path);
                  // A click from a key has no pointer, so no count.
                  if (!inHand && event.detail === 0) {
                    onTakenByKey?.();
                  }
                }}
                onKeyDown={event => {
                  if (event.key === 'Escape' && selected) {
                    event.preventDefault();
                    onSelect(null);
                  }
                }}
                {...(onDragOut &&
                !isReadOnly &&
                isUnder(actor.purpose, 'interface')
                  ? {
                      draggable: true,
                      onDragStart: (event: DragEvent<HTMLButtonElement>) => {
                        event.dataTransfer.effectAllowed = 'copy';
                        event.dataTransfer.setData('text/plain', actor.name);
                        const picture =
                          event.currentTarget.querySelector('img');
                        if (picture) {
                          event.dataTransfer.setDragImage(picture, 16, 16);
                        }
                        onDragOut(actor.path);
                      },
                      onDragEnd: () => onDragOut(null),
                    }
                  : {})}
                aria-pressed={inHand}
                data-callout={`scene.palette:${actor.name}`}
                data-path={actor.path}
              >
                {/* The picker's own ground behind a transparent picture, as
                    the strip had: a white Label on nothing is an empty
                    cell. */}
                <span
                  className={styles.thumb}
                  style={{background: DEFAULT_BACKDROP_COLOR}}
                >
                  {actor.picture && <img src={actor.picture} alt="" />}
                </span>
                <span className={styles.name}>{actor.name}</span>
              </button>
              {waiting?.has(actor.path) && (
                <button
                  type="button"
                  className={styles.waiting}
                  aria-label={`${actor.name}: ${waiting.get(actor.path)}`}
                  title={waiting.get(actor.path)}
                  disabled={isReadOnly || !onWaiting}
                  onClick={() => onWaiting?.(actor.path)}
                >
                  <FontAwesomeV6Icon
                    iconName="triangle-exclamation"
                    iconStyle="solid"
                  />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {bare && foot}
      {!bare && (inHandActor || !isReadOnly) && (
        <div className={styles.foot}>
          {/* What can be done with the actor in hand, by name, here rather
              than in its tile, so a tile is the same size held or not. */}
          {inHandActor && (
            <div className={styles.acts}>
              <Button
                variant="outlined"
                color="secondary"
                size="small"
                fullWidth
                startIcon={
                  <FontAwesomeV6Icon
                    iconName="up-right-from-square"
                    iconStyle="solid"
                  />
                }
                onClick={() => onOpen(inHandActor.path)}
              >
                Open {inHandActor.name}
              </Button>
              {!isReadOnly && (
                <Button
                  variant="outlined"
                  color="secondary"
                  size="small"
                  fullWidth
                  startIcon={
                    <FontAwesomeV6Icon iconName="trash" iconStyle="solid" />
                  }
                  onClick={() => onDelete(inHandActor.path)}
                >
                  Delete {inHandActor.name}
                </Button>
              )}
            </div>
          )}
          {isReadOnly ? null : newWithheld ? (
            <Tooltip title={withheldSentence('scene-new-actor')}>
              {newButton}
            </Tooltip>
          ) : (
            newButton
          )}
          {!isReadOnly && newWithheld && (
            <WithheldNote
              affordance="scene-new-actor"
              id="withheld-scene-new-actor"
            />
          )}
          {popover}
        </div>
      )}
    </div>
  );
};

const label = (tab: PaletteTab) => (tab === 'game' ? 'Game' : 'Interface');
