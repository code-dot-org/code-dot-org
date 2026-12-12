// A placement's channel (specs/CHANNELS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {DEFAULT_CHANNEL} from '../../engine/rules/channels';
import type {ActorSchema} from '../../runtime/messages';
import {
  CHANNEL_PALETTE,
  channelMates,
  channelNamed,
  channelOf,
  channelSaid,
  hasChannel,
  swatchSpot,
  symbolIsDark,
  symbolPoints,
} from '../channels';
import type {Placement} from '../sceneModel';

const onChannel = (color = DEFAULT_CHANNEL): ActorSchema => [
  {
    trait: 'onAChannel',
    traitName: 'On a Channel',
    props: [
      {
        ownerId: 'onAChannel',
        propId: 'channel',
        name: 'channel',
        type: 'color',
        default: color,
      },
    ],
  },
];

const placed = (id: string, type: string, channel?: string): Placement => ({
  id,
  type,
  properties: channel ? {onAChannel: {channel}} : {},
});

describe('a channel', () => {
  it('is named, and has a symbol, for every color on the palette', () => {
    expect(CHANNEL_PALETTE[0].color).toBe(DEFAULT_CHANNEL);
    expect(new Set(CHANNEL_PALETTE.map(one => one.symbol)).size).toBe(
      CHANNEL_PALETTE.length,
    );
    expect(channelNamed('#0072B2')?.name).toBe('Blue');
    expect(channelSaid('#123456')).toBe('#123456');
  });

  it('is the placement’s own, else its kind’s, and nothing off a channel', () => {
    expect(hasChannel(onChannel())).toBe(true);
    expect(hasChannel([])).toBe(false);
    expect(channelOf(placed('a', 'lever'), onChannel())).toBe(DEFAULT_CHANNEL);
    expect(channelOf(placed('a', 'lever', '#0072B2'), onChannel())).toBe(
      '#0072b2',
    );
    expect(channelOf(placed('a', 'coin'), [])).toBeUndefined();
  });

  it('links a placement to the others on its channel, of other kinds', () => {
    const schemas = {lever: onChannel(), door: onChannel(), coin: []};
    const lever = placed('lever1', 'lever');
    const actors = [
      lever,
      placed('lever2', 'lever'),
      placed('door1', 'door'),
      placed('door2', 'door', '#0072b2'),
      placed('coin1', 'coin'),
    ];

    expect(channelMates(lever, actors, schemas)).toEqual(['door1']);
  });

  it('puts its swatch under the box, the same size at every zoom', () => {
    const spot = swatchSpot({left: 0, right: 32, bottom: 32}, 2);
    expect(spot.x).toBe(16);
    expect(spot.half).toBe(3.5);
    expect(spot.y).toBeGreaterThan(32);
  });

  it('draws each symbol inside its swatch, dark on a light color', () => {
    for (const one of CHANNEL_PALETTE) {
      for (const [x, y] of symbolPoints(one.symbol, 5)) {
        expect(Math.hypot(x, y)).toBeLessThanOrEqual(5.5);
      }
    }
    expect(symbolIsDark('#f0e442')).toBe(true);
    expect(symbolIsDark('#0072b2')).toBe(false);
  });
});
