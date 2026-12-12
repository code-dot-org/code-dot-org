// A placement's channel: the color that links it to every other placement on
// the same one (specs/CHANNELS_PLAN.md). The one value a starter level keeps
// per placement, shown under each placement on the stage as a swatch.

import {CHANNELS, DEFAULT_CHANNEL} from '../engine/rules/channels';
import type {ActorSchema} from '../runtime/messages';

import {propValue, type Placement} from './sceneModel';

/** What tells one channel from another without its color (WCAG 1.4.1). */
export type ChannelSymbol =
  | 'triangle'
  | 'circle'
  | 'star'
  | 'square'
  | 'diamond'
  | 'heart';

export interface Channel {
  /** What it is called aloud, and in a list. */
  name: string;
  /** `#rrggbb`, lowercase, as a placement stores it. */
  color: string;
  symbol: ChannelSymbol;
}

/** The simple lab's palette, from Okabe and Ito's; the first is the default. */
export const CHANNEL_PALETTE: readonly Channel[] = [
  {name: 'Red', color: DEFAULT_CHANNEL, symbol: 'triangle'},
  {name: 'Blue', color: '#0072b2', symbol: 'circle'},
  {name: 'Yellow', color: '#f0e442', symbol: 'star'},
  {name: 'Green', color: '#009e73', symbol: 'square'},
  {name: 'Sky', color: '#56b4e9', symbol: 'diamond'},
  {name: 'Pink', color: '#cc79a7', symbol: 'heart'},
];

/** The palette's channel of that color, if it is one. */
export const channelNamed = (color: string): Channel | undefined =>
  CHANNEL_PALETTE.find(one => one.color === color.toLowerCase());

/** How a channel is said: its name, or its hex for a color off the palette. */
export const channelSaid = (color: string): string =>
  channelNamed(color)?.name ?? color.toLowerCase();

/** Whether a kind is on a channel: it wears On a Channel, by any trait. */
export const hasChannel = (schema: ActorSchema | undefined): boolean =>
  (schema ?? []).some(group => group.trait === CHANNELS.trait);

/** The placement's channel: its own, else its kind's; none off a channel. */
export function channelOf(
  actor: Placement,
  schema: ActorSchema | undefined,
): string | undefined {
  const prop = (schema ?? [])
    .flatMap(group => group.props)
    .find(
      one => one.ownerId === CHANNELS.trait && one.propId === CHANNELS.channel,
    );
  if (!prop) {
    return undefined;
  }
  const own = propValue(actor, CHANNELS.trait, CHANNELS.channel);
  const color = typeof own === 'string' && own ? own : prop.default;
  return typeof color === 'string' ? color.toLowerCase() : undefined;
}

/** Which way a kind carries on its channel: sends, listens, or both. */
export interface ChannelRole {
  sends: boolean;
  listens: boolean;
}

/**
 * A kind's role, from the marker traits it wears (`engine/rules/channels`).
 * One that declares neither is taken as both, so a rule that uses a channel
 * without saying which way is never left without lines.
 */
export function channelRole(schema: ActorSchema | undefined): ChannelRole {
  const traits = new Set((schema ?? []).map(group => group.trait));
  const sends = traits.has(CHANNELS.sends);
  const listens = traits.has(CHANNELS.listens);
  return sends || listens ? {sends, listens} : {sends: true, listens: true};
}

/** One placement a line runs to, and which ends of it are arrowheads. */
export interface ChannelLink {
  id: string;
  /** It listens to the placement asked about: an arrowhead at its end. */
  toIt: boolean;
  /** …and the placement asked about listens to it: one at the near end. */
  fromIt: boolean;
}

/**
 * The placements on `actor`'s channel a line runs to: each that listens to
 * what it sends, or sends to what it hears. A lever to its walls, a wall to
 * its levers, a pad to every other pad; not a lever to a lever.
 */
export function channelLinks(
  actor: Placement,
  actors: readonly Placement[],
  schemas: Readonly<Record<string, ActorSchema>>,
): ChannelLink[] {
  const mine = channelOf(actor, schemas[actor.type]);
  if (!mine) {
    return [];
  }
  const me = channelRole(schemas[actor.type]);
  return actors.flatMap(other => {
    if (
      other === actor ||
      !other.id ||
      other.id === actor.id ||
      channelOf(other, schemas[other.type]) !== mine
    ) {
      return [];
    }
    const them = channelRole(schemas[other.type]);
    const toIt = me.sends && them.listens;
    const fromIt = them.sends && me.listens;
    return toIt || fromIt ? [{id: other.id, toIt, fromIt}] : [];
  });
}

/** A point on the unit circle, `turns` of the way round from straight up. */
const around = (turns: number, radius: number): [number, number] => [
  Math.sin(turns * 2 * Math.PI) * radius,
  -Math.cos(turns * 2 * Math.PI) * radius,
];

/**
 * A symbol's outline as points about its middle, `r` from it at most. A
 * circle and a heart are drawn as many-sided shapes, so every symbol is one
 * polygon to fill.
 */
export function symbolPoints(
  symbol: ChannelSymbol,
  r: number,
): Array<[number, number]> {
  switch (symbol) {
    case 'triangle':
      return [0, 1, 2].map(at => around(at / 3, r));
    case 'square': {
      const side = r * 0.7;
      return [
        [-side, -side],
        [side, -side],
        [side, side],
        [-side, side],
      ];
    }
    case 'diamond':
      return [0, 1, 2, 3].map(at => around(at / 4, r));
    case 'star':
      return Array.from({length: 10}, (_, at) =>
        around(at / 10, at % 2 ? r * 0.45 : r),
      );
    case 'circle':
      return Array.from({length: 20}, (_, at) => around(at / 20, r * 0.85));
    case 'heart':
      return Array.from({length: 24}, (_, at) => {
        const t = (at / 24) * 2 * Math.PI;
        const x = 16 * Math.sin(t) ** 3;
        const y =
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t);
        return [(x / 17) * r, (-y / 17) * r + r * 0.1];
      });
  }
}

/** A swatch's width, in screen pixels, at every zoom. */
export const SWATCH_PX = 14;

/** Where a placement's swatch is: centered under its box, `half` across. */
export function swatchSpot(
  bounds: {left: number; right: number; bottom: number},
  scale: number,
): {x: number; y: number; half: number} {
  const half = SWATCH_PX / 2 / scale;
  return {
    x: (bounds.left + bounds.right) / 2,
    y: bounds.bottom + 3 / scale + half,
    half,
  };
}

/** Whether a symbol on this color reads better dark than light. */
export const symbolIsDark = (color: string): boolean => {
  const hex = color.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(at => parseInt(hex.slice(at, at + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
};

/**
 * Where a line from `from` to the middle of `box` first meets the box: the
 * place an arrowhead goes, so the actor's own picture does not cover it.
 */
export function edgeToward(
  from: {x: number; y: number},
  box: {left: number; top: number; right: number; bottom: number},
): {x: number; y: number} {
  const to = {x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2};
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const entry = (d: number, near: number, far: number, start: number) =>
    d === 0 ? 0 : ((d > 0 ? near : far) - start) / d;
  const t = Math.min(
    1,
    Math.max(
      0,
      entry(dx, box.left, box.right, from.x),
      entry(dy, box.top, box.bottom, from.y),
    ),
  );
  return {x: from.x + dx * t, y: from.y + dy * t};
}
