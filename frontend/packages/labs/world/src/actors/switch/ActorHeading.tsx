// The head of the Actor Editor: the mode, then the actor's name, drawn as a
// dropdown that opens the actor picker, and beside it the actions on it
// (specs/SHELL_PLAN.md, "Modes"). The Screen/Map toolbar's head, for an
// actor (`mapEditor/PlaceHeading`).

import {Button, IconButton, ListItemText, Menu, MenuItem} from '@mui/material';
import {useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {requestFileAct} from '../../files/fileActs';
import {ModeSwitcher} from '../../layout/ModeSwitcher';
import {requestActorDelete} from '../actorDelete';

import styles from './actorHeading.module.css';
import {ActorSwitcher} from './ActorSwitcher';

export interface ActorHeadingProps {
  fileId: string;
  /** What the actor is called, as its definition says. */
  name: string;
  /** Its module path (`actors/player`), which Delete asks after. */
  modulePath: string;
  isReadOnly: boolean;
}

export const ActorHeading = ({
  fileId,
  name,
  modulePath,
  isReadOnly,
}: ActorHeadingProps) => {
  const [switching, setSwitching] = useState(false);
  const [actionsAt, setActionsAt] = useState<HTMLElement | null>(null);

  return (
    <div className={styles.heading}>
      <ModeSwitcher isReadOnly={isReadOnly} />
      <Button
        variant="text"
        size="small"
        className={styles.name}
        endIcon={<FontAwesomeV6Icon iconName="caret-down" iconStyle="solid" />}
        aria-haspopup="dialog"
        // Where focus comes back to when the actor does (`useTrailFocus`).
        data-trail-home
        onClick={() => setSwitching(true)}
      >
        {name}
      </Button>
      {!isReadOnly && (
        <>
          <IconButton
            size="small"
            aria-label="Actor actions"
            aria-haspopup="menu"
            onClick={event => setActionsAt(event.currentTarget)}
          >
            <FontAwesomeV6Icon iconName="ellipsis" iconStyle="solid" />
          </IconButton>
          <Menu
            open={Boolean(actionsAt)}
            anchorEl={actionsAt}
            onClose={() => setActionsAt(null)}
          >
            <MenuItem
              onClick={() => {
                setActionsAt(null);
                void requestFileAct({act: 'rename', fileId});
              }}
            >
              <ListItemText>Rename</ListItemText>
            </MenuItem>
            {/* The file menus ask first, saying where it is used. */}
            <MenuItem
              onClick={() => {
                setActionsAt(null);
                void requestActorDelete(modulePath);
              }}
            >
              <ListItemText>Delete</ListItemText>
            </MenuItem>
          </Menu>
        </>
      )}
      {switching && (
        <ActorSwitcher
          currentId={fileId}
          onClose={() => setSwitching(false)}
          isReadOnly={isReadOnly}
        />
      )}
    </div>
  );
};
