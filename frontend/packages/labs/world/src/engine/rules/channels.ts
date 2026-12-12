// A channel: a color that links actors (specs/CHANNELS_PLAN.md).
//
// A lever and the doors it works, or the pads of one teleport network, share
// a channel and nothing else; no actor names another. A FOUNDATION RULE, as
// a box is, so the scene editor can draw a channel's swatch and lines by
// this fixed id without knowing which rules a project holds.

import {RuleBuilder} from '../builders/RuleBuilder';

export const CHANNELS = {
  rule: 'channels',
  trait: 'onAChannel',
  channel: 'channel',
} as const;

/** The channel a new actor is on, so a first lever and door work unset. */
export const DEFAULT_CHANNEL = '#d55e00';

const rule = new RuleBuilder({
  id: CHANNELS.rule,
  name: 'Channels',
  ability: 'On a Channel',
});

export const OnAChannelTrait = rule.addTrait({
  id: CHANNELS.trait,
  name: 'On a Channel',
  description:
    'Is linked to every other actor whose channel is the same color: a switch and its doors, or the pads of one network.',
});

export const ChannelProperty = OnAChannelTrait.addProperty(
  CHANNELS.channel,
  'color',
  DEFAULT_CHANNEL,
  {name: 'channel'},
);

export const ChannelsRule = rule.build();
