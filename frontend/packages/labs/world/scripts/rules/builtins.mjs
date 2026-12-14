// The engine foundation's members, as the blocks that read them.
//
// Space and Appearance are not authored rules — `WorldBuilder` seeds them, so
// there is no `.mjs` here to import their declarations from. Their block types
// follow the same derivation as everyone's (`world_get_<RuleSlug>_<Export>`),
// so this is the one place a stock rule's source names one by hand.

const value = block => ({block});

/** `get position <x|y> of <subject>` — a point, so it reports one axis. */
export const position = {
  axis: (which, subject) => ({
    type: 'world_get_Space_PositionProperty',
    fields: {COMPONENT: which},
    inputs: {ACTOR: value(subject)},
  }),
};
position.x = subject => position.axis('x', subject);
position.y = subject => position.axis('y', subject);

/** `set position of <subject> x <…> y <…>` — the spatial setter, not a getter. */
export const setPosition = (subject, x, y) => ({
  type: 'world_set_position',
  inputs: {ACTOR: value(subject), X: value(x), Y: value(y)},
});

/** Physics' velocity — a whole vector, so its getter reports one. */
export const velocity = {
  of: subject => ({
    type: 'world_get_Physics_VelocityProperty',
    inputs: {ACTOR: value(subject)},
  }),
  set: (subject, v) => ({
    type: 'world_set_Physics_VelocityProperty',
    inputs: {ACTOR: value(subject), VALUE: value(v)},
  }),
};

/**
 * Which way an actor is turned, in degrees — the foundation's own, beside
 * position and scale. Zero is however the drawing was drawn.
 */
export const rotation = {
  of: subject => ({
    type: 'world_get_Space_RotationProperty',
    inputs: {ACTOR: value(subject)},
  }),
  set: (subject, degrees) => ({
    type: 'world_set_Space_RotationProperty',
    inputs: {ACTOR: value(subject), VALUE: value(degrees)},
  }),
};

/** What a `use trait` names, for the foundation's own. */
export const CanMove = 'Physics#CanMoveTrait';

/** What a `use trait` names, for Space's own. */
export const Positional = 'Space#PositionalTrait';

/** Space's own measurements of an actor, both points. */
const spacePoint = exportName => {
  const self = {
    axis: (which, subject) => ({
      type: `world_get_Space_${exportName}Property`,
      fields: {COMPONENT: which},
      inputs: {ACTOR: value(subject)},
    }),
  };
  self.x = subject => self.axis('x', subject);
  self.y = subject => self.axis('y', subject);
  return self;
};

/** How big the actor's picture is, before scaling. */
export const intrinsicSize = spacePoint('IntrinsicSize');
/** How much bigger or smaller it is drawn than that. */
export const scale = spacePoint('Scale');

/** `set scale of <subject> x <…> y <…>`. */
export const setScale = (subject, x, y) => ({
  type: 'world_set_Space_ScaleProperty',
  inputs: {ACTOR: value(subject), X: value(x), Y: value(y)},
});

/** What a `use trait` names, for Appearance's own. */
export const Appearance = 'Appearance#AppearanceTrait';

/** Where the picture is drawn against the actor's position, a point. */
export const drawnOffset = {
  axis: (which, subject) => ({
    type: 'world_get_Appearance_DrawnOffsetProperty',
    fields: {COMPONENT: which},
    inputs: {ACTOR: value(subject)},
  }),
  x: subject => drawnOffset.axis('x', subject),
  y: subject => drawnOffset.axis('y', subject),
};

/** `set drawn offset of <subject> x <…> y <…>`. */
export const setDrawnOffset = (subject, x, y) => ({
  type: 'world_set_Appearance_DrawnOffsetProperty',
  inputs: {ACTOR: value(subject), X: value(x), Y: value(y)},
});

/** `set opacity of <subject> to <…>`: 0 is unseen, 1 is solid. */
export const setOpacity = (subject, amount) => ({
  type: 'world_set_Appearance_OpacityProperty',
  inputs: {ACTOR: value(subject), VALUE: value(amount)},
});

/** `layer of <subject>` — the name of the layer it is on. */
export const layerOf = subject => ({
  type: 'world_layer_of',
  inputs: {ACTOR: value(subject)},
});

/** `move <subject> to layer <layer>` — the layer as any words. */
export const moveToLayer = (subject, layer) => ({
  type: 'world_move_to_layer',
  inputs: {ACTOR: value(subject), LAYER: value(layer)},
});

/** What a `use trait` names, for the channel every linked actor is on. */
export const OnAChannel = 'Channels#OnAChannelTrait';
/** …and which way it carries: a switch sends, a wall listens, a pad both. */
export const SendsOnItsChannel = 'Channels#SendsOnItsChannelTrait';
export const ListensOnItsChannel = 'Channels#ListensOnItsChannelTrait';

/** `channel of <subject>` — the color that links it (specs/CHANNELS_PLAN.md). */
export const channel = {
  of: subject => ({
    type: 'world_get_Channels_ChannelProperty',
    inputs: {ACTOR: value(subject)},
  }),
};
