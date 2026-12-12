// The palette a stage swatch opens (specs/CHANNELS_PLAN.md): each channel by
// its swatch and its name, the one a placement is on checked.

import {ListItemIcon, ListItemText, Menu, MenuItem} from '@mui/material';

import {
  CHANNEL_PALETTE,
  symbolIsDark,
  symbolPoints,
  type Channel,
} from './channels';

/** A channel's swatch as a picture: its color, and its symbol inside. */
export const ChannelSwatch = ({
  channel,
  size = 16,
}: {
  channel: Channel;
  size?: number;
}) => {
  const half = size / 2;
  const points = symbolPoints(channel.symbol, half * 0.7)
    .map(([x, y]) => `${half + x},${half + y}`)
    .join(' ');
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <rect
        x={0.5}
        y={0.5}
        width={size - 1}
        height={size - 1}
        fill={channel.color}
        stroke="#ffffff"
      />
      <polygon
        points={points}
        fill={symbolIsDark(channel.color) ? '#1a1a1a' : '#ffffff'}
      />
    </svg>
  );
};

export interface ChannelMenuProps {
  /** Where it opens, in the page's pixels. */
  at: {left: number; top: number};
  /** The channel the placement is on, as a color. */
  current: string;
  onChoose: (color: string) => void;
  onClose: () => void;
}

export const ChannelMenu = ({
  at,
  current,
  onChoose,
  onClose,
}: ChannelMenuProps) => (
  <Menu
    open
    anchorReference="anchorPosition"
    anchorPosition={at}
    onClose={onClose}
    MenuListProps={{'aria-label': 'Channel'}}
  >
    {CHANNEL_PALETTE.map(channel => (
      <MenuItem
        key={channel.color}
        selected={channel.color === current.toLowerCase()}
        aria-checked={channel.color === current.toLowerCase()}
        role="menuitemradio"
        onClick={() => {
          onChoose(channel.color);
          onClose();
        }}
      >
        <ListItemIcon>
          <ChannelSwatch channel={channel} />
        </ListItemIcon>
        <ListItemText>{channel.name}</ListItemText>
      </MenuItem>
    ))}
  </Menu>
);
