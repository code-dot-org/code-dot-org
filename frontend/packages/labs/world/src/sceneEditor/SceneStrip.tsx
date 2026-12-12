// A starter level's scenes: the project's scenes as a row of pictures under
// the stage (specs/STARTER_MODE_PLAN.md). The switcher's job, with no menu.
//
// In name order, as the switcher lists them. `start the next scene` goes by
// id; an order a learner sets is not built.

import {Button, Typography} from '@mui/material';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import type {Place} from './PlaceSwitcher';
import styles from './sceneEditor.module.css';

export interface SceneStripProps {
  scenes: readonly Place[];
  /** The scene on the stage. */
  currentId: string;
  onOpen: (fileId: string) => void;
  onNew: () => void;
  isReadOnly: boolean;
}

export const SceneStrip = ({
  scenes,
  currentId,
  onOpen,
  onNew,
  isReadOnly,
}: SceneStripProps) => (
  <nav className={styles.sceneStrip} aria-label="Scenes">
    <ul className={styles.scenes}>
      {scenes.map(scene => {
        const current = scene.fileId === currentId;
        return (
          <li key={scene.fileId}>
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
                {scene.picture && <img src={scene.picture} alt="" />}
              </span>
              <Typography variant="body4" component="span">
                {scene.name}
              </Typography>
            </button>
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
  </nav>
);
