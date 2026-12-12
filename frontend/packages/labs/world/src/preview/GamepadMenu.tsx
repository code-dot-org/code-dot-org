// The preview header's gamepad button: a menu of how the gamepad under the
// preview is laid out, each drawn as a small picture of where its parts sit,
// and a way to hide it.

import {
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
} from '@mui/material';
import {useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {GAMEPAD_CHOICES, type GamepadChoice} from './gamepadChoice';

/** A layout in miniature: the arrows (a cross, or a circle) on one side. */
const Picture = ({choice}: {choice: GamepadChoice}) => {
  if (choice === 'hidden') {
    // In a box the pictures' size, so every label starts at one edge.
    return (
      <span
        style={{
          display: 'inline-flex',
          width: 44,
          height: 22,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <FontAwesomeV6Icon iconName="eye-slash" iconStyle="solid" />
      </span>
    );
  }
  const [arrows, side] = choice.split('-');
  const near = side === 'left' ? 11 : 33;
  const far = side === 'left' ? 33 : 11;
  return (
    <svg width={44} height={22} viewBox="0 0 44 22" aria-hidden>
      <rect
        x={0.5}
        y={0.5}
        width={43}
        height={21}
        rx={4}
        fill="none"
        stroke="currentColor"
        opacity={0.4}
      />
      {arrows === 'dpad' ? (
        <path
          d={`M${near - 2} 5h4v4h4v4h-4v4h-4v-4h-4v-4h4z`}
          fill="currentColor"
        />
      ) : (
        <circle cx={near} cy={11} r={6} fill="currentColor" />
      )}
      <circle cx={far - 3} cy={13} r={2.5} fill="currentColor" />
      <circle cx={far + 3} cy={8} r={2.5} fill="currentColor" />
    </svg>
  );
};

export interface GamepadMenuProps {
  choice: GamepadChoice;
  onChoose: (choice: GamepadChoice) => void;
}

export const GamepadMenu = ({choice, onChoose}: GamepadMenuProps) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title="Gamepad">
        <IconButton
          size="small"
          aria-label="Gamepad"
          aria-haspopup="menu"
          aria-expanded={anchor !== null}
          onClick={event => setAnchor(event.currentTarget)}
        >
          <FontAwesomeV6Icon iconName="gamepad" iconStyle="solid" />
        </IconButton>
      </Tooltip>
      {anchor && (
        <Menu
          open
          anchorEl={anchor}
          onClose={() => setAnchor(null)}
          MenuListProps={{'aria-label': 'Gamepad'}}
        >
          {GAMEPAD_CHOICES.map(one => (
            <MenuItem
              key={one.value}
              role="menuitemradio"
              aria-checked={one.value === choice}
              selected={one.value === choice}
              onClick={() => {
                onChoose(one.value);
                setAnchor(null);
              }}
            >
              <ListItemIcon>
                <Picture choice={one.value} />
              </ListItemIcon>
              <ListItemText sx={{ml: 2}}>{one.label}</ListItemText>
            </MenuItem>
          ))}
        </Menu>
      )}
    </>
  );
};
