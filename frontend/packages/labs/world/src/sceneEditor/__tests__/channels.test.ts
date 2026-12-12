// A placement's channel (specs/CHANNELS_PLAN.md).

import {describe, expect, it} from 'vitest';

import {DEFAULT_CHANNEL} from '../../engine/rules/channels';
import type {ActorSchema} from '../../runtime/messages';
import {
  CHANNEL_PALETTE,
  channelLinks,
  channelNamed,
  channelOf,
  channelRole,
  edgeToward,
  channelSaid,
  hasChannel,
  swatchSpot,
  symbolIsDark,
  symbolPoints,
} from '../channels';
import type {Placement} from '../sceneModel';

/** A kind on a channel, wearing the role markers named. */
const onChannel = (
  color = DEFAULT_CHANNEL,
  roles: ReadonlyArray<'sends' | 'listens'> = [],
): ActorSchema => [
  ...roles.map(role => ({
    trait: role === 'sends' ? 'sendsOnItsChannel' : 'listensOnItsChannel',
    traitName: role,
    props: [],
  })),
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

  it('carries one way or both, as its markers say, and both by default', () => {
    expect(channelRole(onChannel(DEFAULT_CHANNEL, ['sends']))).toEqual({
      sends: true,
      listens: false,
    });
    expect(channelRole(onChannel(DEFAULT_CHANNEL, ['listens']))).toEqual({
      sends: false,
      listens: true,
    });
    expect(channelRole(onChannel())).toEqual({sends: true, listens: true});
  });

  it('runs a line from what sends to what listens, on one channel', () => {
    const schemas = {
      lever: onChannel(DEFAULT_CHANNEL, ['sends']),
      door: onChannel(DEFAULT_CHANNEL, ['listens']),
      pad: onChannel(DEFAULT_CHANNEL, ['sends', 'listens']),
      coin: [],
    };
    const lever = placed('lever1', 'lever');
    const door = placed('door1', 'door');
    const pad = placed('pad1', 'pad');
    const actors = [
      lever,
      placed('lever2', 'lever'),
      door,
      placed('door2', 'door', '#0072b2'),
      pad,
      placed('pad2', 'pad'),
      placed('coin1', 'coin'),
    ];

    // Not to the other lever, which only sends too.
    expect(channelLinks(lever, actors, schemas)).toEqual([
      {id: 'door1', toIt: true, fromIt: false},
      {id: 'pad1', toIt: true, fromIt: false},
      {id: 'pad2', toIt: true, fromIt: false},
    ]);
    // A door hears the levers, and hears from the pads; not the other door.
    expect(channelLinks(door, actors, schemas).map(one => one.id)).toEqual([
      'lever1',
      'lever2',
      'pad1',
      'pad2',
    ]);
    // A pad to the other pad, both ways.
    expect(channelLinks(pad, actors, schemas)).toContainEqual({
      id: 'pad2',
      toIt: true,
      fromIt: true,
    });
  });

  it('puts an arrowhead where the line meets the box, not at its middle', () => {
    const box = {left: 100, top: 0, right: 132, bottom: 32};
    expect(edgeToward({x: 0, y: 16}, box)).toEqual({x: 100, y: 16});
    expect(edgeToward({x: 116, y: -100}, box)).toEqual({x: 116, y: 0});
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
