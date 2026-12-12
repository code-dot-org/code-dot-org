// The head of a mode's page: the mode, then the page's name, drawn as a
// dropdown that opens its mode's picker, and beside it the actions on it
// (specs/SHELL_PLAN.md, "Modes"). The actor's, the rule's and the effect's;
// the Screen/Scene toolbar has its own (`sceneEditor/PlaceHeading`).

import {Button, IconButton, ListItemText, Menu, MenuItem} from '@mui/material';
import {useState, type ReactNode} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {ModeSwitcher} from './ModeSwitcher';
import styles from './pageHeading.module.css';

export interface PageAction {
  label: string;
  onClick: () => void;
}

export interface PageHeadingProps {
  name: string;
  /** The mode's picker, drawn while open. */
  picker: (onClose: () => void) => ReactNode;
  /** What the ⋯ button is called: "Actor actions". */
  actionsLabel: string;
  actions: readonly PageAction[];
  isReadOnly: boolean;
}

export const PageHeading = ({
  name,
  picker,
  actionsLabel,
  actions,
  isReadOnly,
}: PageHeadingProps) => {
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
        // Where focus comes back to when the page does (`useTrailFocus`).
        data-trail-home
        onClick={() => setSwitching(true)}
      >
        {name}
      </Button>
      {!isReadOnly && actions.length > 0 && (
        <>
          <IconButton
            size="small"
            aria-label={actionsLabel}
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
            {actions.map(action => (
              <MenuItem
                key={action.label}
                onClick={() => {
                  setActionsAt(null);
                  action.onClick();
                }}
              >
                <ListItemText>{action.label}</ListItemText>
              </MenuItem>
            ))}
          </Menu>
        </>
      )}
      {switching && picker(() => setSwitching(false))}
    </div>
  );
};
