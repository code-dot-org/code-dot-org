// A starter level's scenes: the project's scenes as a row of pictures under
// the stage (specs/STARTER_MODE_PLAN.md). The switcher's job, with no menu.
//
// Left to right in the project's order, which is the order `start the next
// scene` goes by (`sceneOrder`). A scene is dragged to a new place, or moved
// one place by the two buttons under the scene on the stage.

import {Button, IconButton, Typography} from '@mui/material';
import {useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import type {Place} from './PlaceSwitcher';
import styles from './sceneEditor.module.css';

export interface SceneStripProps {
  scenes: readonly Place[];
  /** The scene on the stage. */
  currentId: string;
  onOpen: (fileId: string) => void;
  onNew: () => void;
  /** Put a scene at this place in the order. Absent, the order is fixed. */
  onMove?: (fileId: string, to: number) => void;
  isReadOnly: boolean;
}

export const SceneStrip = ({
  scenes,
  currentId,
  onOpen,
  onNew,
  onMove,
  isReadOnly,
}: SceneStripProps) => {
  const [dragging, setDragging] = useState<string>();
  const [over, setOver] = useState<string>();
  const [said, setSaid] = useState('');
  const movable = !isReadOnly && !!onMove && scenes.length > 1;

  const move = (fileId: string, to: number) => {
    const scene = scenes.find(one => one.fileId === fileId);
    if (!scene || to < 0 || to >= scenes.length) {
      return;
    }
    onMove?.(fileId, to);
    setSaid(`${scene.name} is now scene ${to + 1} of ${scenes.length}.`);
  };

  return (
    <nav className={styles.sceneStrip} aria-label="Scenes">
      <ul className={styles.scenes}>
        {scenes.map((scene, at) => {
          const current = scene.fileId === currentId;
          return (
            // Dragging is the pointer's way; the two buttons are the keyboard's.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <li
              key={scene.fileId}
              className={
                over === scene.fileId && dragging !== scene.fileId
                  ? styles.sceneOver
                  : undefined
              }
              draggable={movable}
              onDragStart={event => {
                setDragging(scene.fileId);
                event.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => {
                setDragging(undefined);
                setOver(undefined);
              }}
              onDragOver={event => {
                if (dragging) {
                  event.preventDefault();
                  setOver(scene.fileId);
                }
              }}
              onDrop={event => {
                event.preventDefault();
                if (dragging && dragging !== scene.fileId) {
                  move(dragging, at);
                }
                setDragging(undefined);
                setOver(undefined);
              }}
            >
              <button
                type="button"
                className={
                  current
                    ? `${styles.scene} ${styles.sceneCurrent}`
                    : styles.scene
                }
                aria-current={current ? 'page' : undefined}
                onClick={() => {
                  if (!current) {
                    onOpen(scene.fileId);
                  }
                }}
              >
                <span className={styles.scenePicture}>
                  {scene.picture && (
                    <img src={scene.picture} alt="" draggable={false} />
                  )}
                </span>
                <Typography variant="body4" component="span">
                  {scene.name}
                </Typography>
              </button>
              {current && movable && (
                <span className={styles.sceneMoves}>
                  <IconButton
                    size="small"
                    aria-label={`Move ${scene.name} earlier`}
                    disabled={at === 0}
                    onClick={() => move(scene.fileId, at - 1)}
                  >
                    <FontAwesomeV6Icon
                      iconName="chevron-left"
                      iconStyle="solid"
                    />
                  </IconButton>
                  <IconButton
                    size="small"
                    aria-label={`Move ${scene.name} later`}
                    disabled={at === scenes.length - 1}
                    onClick={() => move(scene.fileId, at + 1)}
                  >
                    <FontAwesomeV6Icon
                      iconName="chevron-right"
                      iconStyle="solid"
                    />
                  </IconButton>
                </span>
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
          startIcon={<FontAwesomeV6Icon iconName="plus" iconStyle="solid" />}
          onClick={onNew}
        >
          New scene
        </Button>
      )}
      <span className={styles.sceneSaid} role="status">
        {said}
      </span>
    </nav>
  );
};
