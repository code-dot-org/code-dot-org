// Kart: a racer seen from behind, the track tipped back into the distance.
//
// Here as an EXPERIMENT in drawing a layer in perspective with nothing but a
// layer effect. The track is an ordinary top-down map on the Track layer, at
// depth 8, so the view takes in eight times as much of it as it would at the
// game's own scale. The Perspective effect on that layer then reads each row
// of the screen from further up the track the nearer the row is to the
// horizon, and from wider across it: the road narrows toward the top.
//
// What it shows, in order of how easy it is to miss:
//
//   the driver    on the track is invisible (opacity 0). It is what moves,
//                 collects and collides, on the track's layer, among the
//                 track's actors
//   the kart      is a picture on the Main Screen, over the Viewport, so it
//                 never scrolls; the camera follows the driver, so the
//                 driver is always under it
//   the count     is a Label on the Main Screen, which the driver writes its
//                 coins on each time it collects one
//   the sky       is a wide picture on a layer behind the track, placed by
//                 the map; `Is a Sky` (sky.rule) holds it level and slides
//                 it as the driver turns
//   the horizon   is where the effect runs out of track to read: past the
//                 drawn layer it reads nothing, and the sky shows through
//
//   turning       is the camera's: it follows the driver and turns with
//                 it, so the way the driver faces is up the screen

import {actorDocument} from '../actors/actorDocument';
import {STOCK_SPRITES} from '../appearance/stock';
import {stack, starterSprites, type ProjectSpec} from '../constants';
import {
  edge,
  emptyEffectDocument,
  serializeEffectDocument,
} from '../effect/model';
import {
  GHOST_PORT,
  INPUT_TEXTURE_NODE_ID,
  INPUT_UV_NODE_ID,
  OUTPUT_NODE_ID,
  parameterNodeId,
} from '../effect/model/constants';
import type {EffectDocument} from '../effect/model/types';
import {brightnessContrastEffect} from '../effect/stock/brightnessContrast';
import {referenceToStock} from '../rules/ruleReference';
import {floorRule} from '../rules/stock/floor';
import {skyRule} from '../rules/stock/sky';
import {TILE_SIZE, VIEWPORT_TILES} from '../runtime/viewport';

import {me, vector} from './flappy';

/** The layer the track is on, as the World states it. */
export const TRACK_LAYER = 'track';
/** The layer behind the track, which shows above the horizon. */
export const SKY_LAYER = 'sky';
/** How far away the track is drawn, so the view holds more of it to tip back. */
export const TRACK_DEPTH = 8;

/** The circuit: a square ring of road round an island, posts on both edges. */
export const TRACK_SIZE = 40;
const INNER = 9;
const START = {column: 20, row: TRACK_SIZE - 5};

const at = (index: number) => index * TILE_SIZE + TILE_SIZE / 2;

const place = (type: string, id: string, column: number, row: number) => ({
  type,
  id,
  layer: TRACK_LAYER,
  properties: {positional: {position: {x: at(column), y: at(row)}}},
});

/** Posts every other tile round the square from `from` to `to`, inclusive. */
const ring = (prefix: string, from: number, to: number) =>
  Array.from({length: to - from + 1}, (_unused, index) => from + index)
    .filter(index => (index - from) % 2 === 0)
    .flatMap(index => [
      place('actors/wall', `${prefix}T${index}`, index, from),
      place('actors/wall', `${prefix}B${index}`, index, to),
      ...(index !== from && index !== to
        ? [
            place('actors/wall', `${prefix}L${index}`, from, index),
            place('actors/wall', `${prefix}R${index}`, to, index),
          ]
        : []),
    ]);

/** The middle of the road, all the way round, clockwise from the start. */
const lane = (() => {
  const mid = Math.round((INNER - 1) / 2);
  const far = TRACK_SIZE - 1 - mid;
  const cells: Array<[number, number]> = [];
  for (let column = START.column; column < far; column++)
    cells.push([column, far]);
  for (let row = far; row > mid; row--) cells.push([far, row]);
  for (let column = far; column > mid; column--) cells.push([column, mid]);
  for (let row = mid; row < far; row++) cells.push([mid, row]);
  for (let column = mid; column < START.column; column++)
    cells.push([column, far]);
  return cells;
})();

const coins = lane
  .filter((_cell, index) => index % 6 === 3)
  .map(([column, row], index) =>
    place('actors/coin', `Coin${index}`, column, row),
  );
const spikes = lane
  .filter((_cell, index) => index % 23 === 17)
  .map(([column, row], index) =>
    place('actors/spike', `Spike${index}`, column + 2, row + 2),
  );

export const KART_ACTORS = [
  // The map's own sky: another map places another, or none.
  {...place('actors/sky', 'Sky', START.column, START.row), layer: SKY_LAYER},
  place('actors/driver', 'Driver', START.column, START.row),
  ...ring('Out', 0, TRACK_SIZE - 1),
  ...ring('In', INNER, TRACK_SIZE - 1 - INNER),
  ...coins,
  ...spikes,
];

const KART_MAP = JSON.stringify(
  {
    type: 'map',
    size: {width: TRACK_SIZE, height: TRACK_SIZE},
    tile: {width: TILE_SIZE, height: TILE_SIZE},
    // The sky's near hills: what shows where the track stops short of the sky.
    backgroundColor: '#548470',
    layers: [
      {
        id: TRACK_LAYER,
        background: {sprite: 'road.png', repeat: true},
        effects: [{effect: 'effects/perspective', on: true}],
      },
    ],
    actors: KART_ACTORS,
  },
  null,
  2,
);

/**
 * Each screen row read from further up the track, and wider across it, the
 * nearer it is to the horizon.
 *
 * With `t` how far a row is from the horizon to the bottom, 0 to 1, a row is
 * `w = 1 / t` times as far away as the bottom row. It reads the track at
 *
 *     x = 0.5 + (u − 0.5) × w × spread
 *     y = base − (w − 1) × reach
 *
 * Above the horizon `t` is held at a small number, so `w` is large and the
 * read lands off the drawn layer, which is nothing: the sky.
 */
export const perspectiveEffect: EffectDocument = {
  ...emptyEffectDocument('Perspective'),
  description:
    'Tips the picture back into the distance, as a floor seen from just above it.',
  testTexture: 'checker',
  parameters: [
    {
      id: 'horizon',
      name: 'horizon',
      type: 'float',
      defaultValue: 0.3,
      min: 0,
      max: 0.9,
      description: 'How far down the screen the horizon is, 0 the top.',
    },
    {
      id: 'spread',
      name: 'spread',
      type: 'float',
      defaultValue: 0.1,
      min: 0.01,
      max: 2,
      description:
        'How much of the picture the bottom row reads across. Smaller is nearer.',
    },
    {
      id: 'reach',
      name: 'reach',
      type: 'float',
      defaultValue: 0.125,
      min: 0.01,
      max: 2,
      description: 'How far up the picture each step into the distance reads.',
    },
    {
      id: 'base',
      name: 'base',
      type: 'float',
      defaultValue: 0.56,
      min: 0,
      max: 1,
      description:
        'Where in the picture the bottom row reads, 0 the top. The middle is what the camera looks at.',
    },
  ],
  nodes: [
    {
      id: 'haze',
      type: 'smoothstep',
      position: {x: 1500, y: 450},
      params: {edge0: 4.95, edge1: 5},
      note: 'Whether a row is past the far edge: a line across the view, drawn before the track itself runs out.',
    },
    {
      id: 'clear',
      type: 'subtract',
      position: {x: 1650, y: 450},
      params: {a: 1},
    },
    {
      id: 'fade',
      type: 'multiply',
      position: {x: 1650, y: 150},
      note: 'Rows past the far edge are nothing, so the track ends in a level line and not at its own ragged edge.',
    },
    {
      id: 'split-uv',
      type: 'split',
      position: {x: -400, y: 60},
      note: 'Across and down the screen, each 0 to 1.',
    },
    {
      id: 'down',
      type: 'subtract',
      position: {x: -200, y: 60},
      params: {a: 1},
      note: 'Down the screen from the top: UV counts up from the bottom.',
    },
    {
      id: 'below',
      type: 'subtract',
      position: {x: -200, y: 160},
      note: 'How far below the horizon this row is.',
    },
    {
      id: 'span',
      type: 'subtract',
      position: {x: -200, y: 260},
      params: {a: 1},
      note: 'How far the horizon is from the bottom.',
    },
    {
      id: 'toward',
      type: 'divide',
      position: {x: 0, y: 200},
      note: 't: 0 at the horizon, 1 at the bottom.',
    },
    {
      id: 'floor',
      type: 'maximum',
      position: {x: 200, y: 200},
      params: {b: 0.02},
      note: 'Above the horizon, as far as it goes.',
    },
    {
      id: 'distance',
      type: 'divide',
      position: {x: 400, y: 200},
      params: {a: 1},
      note: 'w: how many times further away than the bottom row.',
    },
    {
      id: 'across',
      type: 'subtract',
      position: {x: 0, y: 0},
      params: {b: 0.5},
      note: 'Across, from the middle.',
    },
    {
      id: 'widen',
      type: 'multiply',
      position: {x: 600, y: 0},
      note: 'Further rows take in more across.',
    },
    {
      id: 'scaleAcross',
      type: 'multiply',
      position: {x: 800, y: 0},
    },
    {
      id: 'readX',
      type: 'add',
      position: {x: 1000, y: 0},
      params: {b: 0.5},
    },
    {
      id: 'beyond',
      type: 'subtract',
      position: {x: 600, y: 300},
      params: {b: 1},
      note: 'How much further than the bottom row.',
    },
    {
      id: 'ahead',
      type: 'multiply',
      position: {x: 800, y: 300},
    },
    {
      id: 'readY',
      type: 'subtract',
      position: {x: 1000, y: 300},
      note: 'Further rows read further up the picture.',
    },
    {
      id: 'up',
      type: 'subtract',
      position: {x: 1100, y: 300},
      params: {a: 1},
      note: 'Back to counting up from the bottom, as the picture is read.',
    },
    {
      id: 'readAt',
      type: 'combine2',
      position: {x: 1200, y: 150},
    },
    {
      id: 'sample',
      type: 'sample',
      position: {x: 1400, y: 150},
      settings: {wrap: 'clear'},
      note: 'Past the drawn layer is nothing, which is where the sky shows.',
    },
  ],
  edges: [
    edge(
      {node: INPUT_UV_NODE_ID, port: GHOST_PORT},
      {node: 'split-uv', port: 'in'},
    ),
    edge({node: 'split-uv', port: 'y'}, {node: 'down', port: 'b'}),
    edge({node: 'down', port: 'out'}, {node: 'below', port: 'a'}),
    edge(
      {node: parameterNodeId('horizon'), port: GHOST_PORT},
      {node: 'below', port: 'b'},
    ),
    edge(
      {node: parameterNodeId('horizon'), port: GHOST_PORT},
      {node: 'span', port: 'b'},
    ),
    edge({node: 'below', port: 'out'}, {node: 'toward', port: 'a'}),
    edge({node: 'span', port: 'out'}, {node: 'toward', port: 'b'}),
    edge({node: 'toward', port: 'out'}, {node: 'floor', port: 'a'}),
    edge({node: 'floor', port: 'out'}, {node: 'distance', port: 'b'}),
    edge({node: 'split-uv', port: 'x'}, {node: 'across', port: 'a'}),
    edge({node: 'across', port: 'out'}, {node: 'widen', port: 'a'}),
    edge({node: 'distance', port: 'out'}, {node: 'widen', port: 'b'}),
    edge({node: 'widen', port: 'out'}, {node: 'scaleAcross', port: 'a'}),
    edge(
      {node: parameterNodeId('spread'), port: GHOST_PORT},
      {node: 'scaleAcross', port: 'b'},
    ),
    edge({node: 'scaleAcross', port: 'out'}, {node: 'readX', port: 'a'}),
    edge({node: 'distance', port: 'out'}, {node: 'beyond', port: 'a'}),
    edge({node: 'beyond', port: 'out'}, {node: 'ahead', port: 'a'}),
    edge(
      {node: parameterNodeId('reach'), port: GHOST_PORT},
      {node: 'ahead', port: 'b'},
    ),
    edge(
      {node: parameterNodeId('base'), port: GHOST_PORT},
      {node: 'readY', port: 'a'},
    ),
    edge({node: 'ahead', port: 'out'}, {node: 'readY', port: 'b'}),
    edge({node: 'readX', port: 'out'}, {node: 'readAt', port: 'x'}),
    edge({node: 'readY', port: 'out'}, {node: 'up', port: 'b'}),
    edge({node: 'up', port: 'out'}, {node: 'readAt', port: 'y'}),
    edge(
      {node: INPUT_TEXTURE_NODE_ID, port: GHOST_PORT},
      {node: 'sample', port: 'texture'},
    ),
    edge({node: 'readAt', port: 'out'}, {node: 'sample', port: 'uv'}),
    edge({node: 'distance', port: 'out'}, {node: 'haze', port: 'x'}),
    edge({node: 'haze', port: 'out'}, {node: 'clear', port: 'b'}),
    edge({node: 'sample', port: 'color'}, {node: 'fade', port: 'a'}),
    edge({node: 'clear', port: 'out'}, {node: 'fade', port: 'b'}),
    edge({node: 'fade', port: 'out'}, {node: OUTPUT_NODE_ID, port: GHOST_PORT}),
  ],
};

const say = (text: string) => ({
  type: 'world_print',
  inputs: {VALUE: {shadow: {type: 'text', fields: {TEXT: text}}}},
});

/** The layer the standing pictures are on, in front of the track. */
export const STANDING_LAYER = 'standing';

/** The name a thing on the track gives the picture it makes. */
const PICTURE_VAR = {id: 'kart_picture', name: 'picture', type: 'Actor'};
const picture = () => ({
  block: {type: 'variables_get_Actor', fields: {VAR: PICTURE_VAR}},
});

/**
 * `when created → add actor ⟨kind⟩ as ⟨picture⟩`: on the Standing layer,
 * standing for this actor, seen from the Driver.
 */
const standsUpAs = (kind: string) => ({
  type: 'world_on_Space_CreatedEvent',
  next: {
    block: {
      type: 'world_add_actor',
      fields: {ACTOR: kind, NAMED: 'named', VAR: PICTURE_VAR},
      extraState: {named: true},
      inputs: {
        DO: {
          block: stack([
            {
              type: 'world_move_to_layer',
              inputs: {
                ACTOR: picture(),
                LAYER: {block: {type: 'text', fields: {TEXT: 'Standing'}}},
              },
            },
            {
              type: 'world_set_Floor_StandsForProperty',
              inputs: {ACTOR: picture(), VALUE: me()},
            },
            {
              type: 'world_set_Floor_SeenFromProperty',
              inputs: {
                ACTOR: picture(),
                VALUE: {
                  block: {
                    type: 'world_actor_kind',
                    fields: {ACTOR: 'actors/driver'},
                  },
                },
              },
            },
          ]),
        },
      },
    },
  },
});

/** Not drawn on the track: its picture, standing, is what is seen. */
const UNSEEN = {
  setter: 'world_set_Appearance_OpacityProperty',
  type: 'number',
  value: 0,
} as const;

/** Drawn on the track, tipped back with it: a wall reads better flat. */
const WALL_ACTOR = actorDocument({name: 'Wall', sprite: 'wall.png'});

const COIN_ACTOR = actorDocument({
  name: 'Coin',
  sprite: 'coin.png',
  traits: ['Collection#CanBeCollectedTrait'],
  values: [UNSEEN],
  variables: [PICTURE_VAR],
  code: [standsUpAs('actors/coinPicture')],
});

const SPIKE_ACTOR = actorDocument({
  name: 'Spike',
  sprite: 'spike.png',
  traits: ['Collisions#CanCollideTrait'],
  values: [UNSEEN],
  variables: [PICTURE_VAR],
  code: [standsUpAs('actors/spikePicture')],
});

/** Level over the top of the view, sliding as the Driver turns. */
const SKY_ACTOR = actorDocument({
  name: 'Sky',
  sprite: 'skyline.png',
  traits: ['Sky#IsASkyTrait'],
  values: [
    // To the track's far edge, five times as far as the bottom row: 0.3 + 0.7 / 5.
    {setter: 'world_set_Sky_ReachesProperty', type: 'number', value: 0.445},
  ],
  code: [
    {
      type: 'world_on_Space_CreatedEvent',
      next: {
        block: {
          type: 'world_set_Sky_SeenFromProperty',
          inputs: {
            ACTOR: me(),
            VALUE: {
              block: {
                type: 'world_actor_kind',
                fields: {ACTOR: 'actors/driver'},
              },
            },
          },
        },
      },
    },
  ],
});

/** A picture of something on the track, stood up where the floor shows it. */
const standing = (name: string, sprite: string) =>
  actorDocument({name, sprite, traits: ['Floor#StandsOnAFloorTrait']});

type Row = Record<string, unknown>;

const kind = (path: string) => ({
  block: {type: 'world_actor_kind', fields: {ACTOR: path}},
});
const num = (value: number) => ({
  block: {type: 'math_number', fields: {NUM: value}},
});
const keyHeld = (key: string) => ({
  block: {type: 'world_is_key_down', fields: {KEY: key}},
});
/** `if … do … else if … do … else …`, as Blockly's own block holds it. */
const choose = (branches: Array<[Row, Row]>, otherwise: Row): Row => ({
  type: 'controls_if',
  extraState: {elseIfCount: branches.length - 1, hasElse: true},
  inputs: {
    ...Object.fromEntries(
      branches.flatMap(([test, body], index) => [
        [`IF${index}`, test],
        [`DO${index}`, {block: body}],
      ]),
    ),
    ELSE: {block: otherwise},
  },
});

/** One pose of the kart: 0 hard left, 2 straight, 4 hard right. */
const pose = (cell: number) => ({
  type: 'world_set_sprite',
  fields: {SPRITE: `kartBack.png#${cell}`},
  inputs: {ACTOR: me()},
});

const driverIs = (property: string) => ({
  block: {
    type: `world_get_KartDrive_${property}Property`,
    inputs: {ACTOR: kind('actors/driver')},
  },
});

/** A pose by whether the Driver is drifting: further over when it is. */
const lean = (drifting: number, steering: number): Row =>
  choose([[driverIs('Drifting'), pose(drifting)]], pose(steering));

const BRIGHTNESS = brightnessContrastEffect.parameters.find(
  knob => knob.id === 'brightness',
)!;

const wobble = () => ({
  block: {type: 'world_get_ActorsKart_WobbleProperty', inputs: {ACTOR: me()}},
});
const lift = () => ({
  block: {type: 'world_get_Floor_LiftProperty', inputs: {ACTOR: me()}},
});
const lessEachFrame = (amount: Row, perSecond: number) => ({
  block: {
    type: 'math_constrain',
    inputs: {
      VALUE: {
        block: {
          type: 'math_arithmetic',
          fields: {OP: 'MINUS'},
          inputs: {
            A: amount,
            B: {
              block: {
                type: 'math_arithmetic',
                fields: {OP: 'MULTIPLY'},
                inputs: {
                  A: num(perSecond),
                  B: {block: {type: 'world_step_delta'}},
                },
              },
            },
          },
        },
      },
      LOW: num(0),
      HIGH: num(100),
    },
  },
});

/**
 * What is seen of the Driver: a picture standing where the Driver is on the
 * track. Its reactions are its own blocks.
 */
const KART_ACTOR = actorDocument({
  name: 'Kart',
  animations: {
    Main: {
      loop: true,
      tracks: {
        sprite: [
          {
            at: 0,
            value: {
              sprite: 'kartBack.png',
              cell: {x: 64, y: 0, width: 32, height: 32},
            },
          },
        ],
      },
    },
  },
  traits: ['Floor#StandsOnAFloorTrait'],
  properties: [
    // Seconds left of shaking its head after a spike.
    {name: 'wobble', type: 'number', access: 'writable', value: '0'},
  ],
  values: [
    {setter: 'world_set_Floor_SizeProperty', type: 'number', value: 1.5},
  ],
  effects: [
    {
      effect: 'effects/brightnessContrast',
      on: true,
      row: {
        type: 'world_add_effect',
        fields: {EFFECT: 'effects/brightnessContrast'},
        extraState: {params: brightnessContrastEffect.parameters},
        // Brightness 0 and contrast 100 leave the picture as it is.
        inputs: {EPARAM_0_0: num(0), EPARAM_1_0: num(100)},
      },
    },
  ],
  steps: [
    {
      name: 'lean, hop, wobble and glow',
      phase: 'react',
      body: stack([
        // Thrown side to side for as long as it wobbles; else into the turn.
        choose(
          [
            [
              {
                block: {
                  type: 'logic_compare',
                  fields: {OP: 'GT'},
                  inputs: {A: wobble(), B: num(0)},
                },
              },
              choose(
                [
                  [
                    {
                      block: {
                        type: 'logic_compare',
                        fields: {OP: 'LT'},
                        inputs: {
                          A: {
                            block: {
                              type: 'math_modulo',
                              inputs: {DIVIDEND: wobble(), DIVISOR: num(0.2)},
                            },
                          },
                          B: num(0.1),
                        },
                      },
                    },
                    pose(0),
                  ],
                ],
                pose(4),
              ),
            ],
            [keyHeld('left arrow'), lean(0, 1)],
            [keyHeld('right arrow'), lean(4, 3)],
          ],
          pose(2),
        ),
        {
          type: 'world_set_ActorsKart_WobbleProperty',
          inputs: {ACTOR: me(), VALUE: lessEachFrame(wobble(), 1)},
        },
        // A hop comes back down.
        {
          type: 'world_set_Floor_LiftProperty',
          inputs: {ACTOR: me(), VALUE: lessEachFrame(lift(), 40)},
        },
        // Brighter the more boost the drift has charged.
        {
          type: 'world_set_effect_knob',
          fields: {KNOB: 'brightness', EFFECT: 'effects/brightnessContrast'},
          extraState: {knob: BRIGHTNESS},
          inputs: {
            ACTOR: me(),
            EPARAM_0_0: {
              block: {
                type: 'math_arithmetic',
                fields: {OP: 'MULTIPLY'},
                inputs: {A: driverIs('Charge'), B: num(60)},
              },
            },
          },
        },
      ]) as Row,
    },
  ],
});

const DRIVER_ACTOR = actorDocument({
  name: 'Driver',
  sprite: 'ship.png',
  traits: [
    'Kart Drive#DrivesLikeAKartTrait',
    'Input#TakesKeyboardInputTrait',
    'Collection#CollectsTrait',
  ],
  values: [
    // Its picture, the Kart, is what is seen; this is what drives.
    UNSEEN,
    // Facing along the bottom straight, clockwise round the island.
    {setter: 'world_set_Space_RotationProperty', type: 'number', value: 90},
  ],
  variables: [PICTURE_VAR],
  code: [
    standsUpAs('actors/kart'),
    {
      type: 'world_on_KartDrive_StartsDriftingEvent',
      next: {
        block: {
          type: 'world_set_Floor_LiftProperty',
          inputs: {ACTOR: kind('actors/kart'), VALUE: num(8)},
        },
      },
    },
    // The score: how many coins it holds, written on the screen's Label.
    {
      type: 'world_on_Collection_CollectsEvent',
      next: {
        block: {
          type: 'world_set_ActorsLabel_TextProperty',
          inputs: {
            ACTOR: kind('actors/label'),
            VALUE: {
              block: {
                type: 'text',
                fields: {TEXT: 'COINS '},
                inputs: {
                  ADD: {
                    block: {
                      type: 'world_as_text',
                      inputs: {
                        VALUE: {
                          block: {
                            type: 'world_count_of_kind',
                            fields: {TYPE: 'actors/coin'},
                            inputs: {
                              LIST: {
                                block: {
                                  type: 'world_get_Collection_CollectedProperty',
                                  inputs: {ACTOR: me()},
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    {
      type: 'world_on_Collisions_StartsTouchingEvent',
      fields: {FILTER0: 'actors/spike'},
      next: {
        block: stack([
          say('Bonk!'),
          {
            type: 'world_set_Physics_VelocityProperty',
            inputs: {ACTOR: me(), VALUE: vector(0, 0)},
          },
          {
            type: 'world_set_ActorsKart_WobbleProperty',
            inputs: {ACTOR: kind('actors/kart'), VALUE: num(0.8)},
          },
        ]),
      },
    },
  ],
});

/** The screen, in pixels. */
const SCREEN = VIEWPORT_TILES * TILE_SIZE;

/**
 * The Main Screen: the Viewport docked to all of it, its camera following
 * the driver and turning with it; and over it, in a corner, the coin count.
 */
const KART_SCREEN = JSON.stringify(
  {
    type: 'map',
    name: 'Kart',
    size: {width: VIEWPORT_TILES, height: VIEWPORT_TILES},
    tile: {width: TILE_SIZE, height: TILE_SIZE},
    worldMap: 'maps/track',
    worldLayers: [
      {id: SKY_LAYER, name: 'Sky'},
      {id: TRACK_LAYER, name: 'Track', depth: TRACK_DEPTH},
      {id: 'main'},
      {id: STANDING_LAYER, name: 'Standing', order: 'view'},
    ],
    layout: {dock: 'Game'},
    actors: [
      {
        type: 'actors/viewport',
        id: 'Game',
        properties: {
          positional: {position: {x: SCREEN / 2, y: SCREEN / 2}},
          Label: {text: ''},
          hasABox: {width: SCREEN, height: SCREEN},
        },
        camera: {
          traits: ['Camera Follow#FollowsTrait'],
          values: [
            {
              setter: 'world_set_CameraFollow_ActorToFollowProperty',
              type: 'actor',
              value: 'actors/driver',
            },
            {
              setter: 'world_set_CameraFollow_TurnsWithTheActorProperty',
              type: 'boolean',
              value: 'true',
            },
          ],
        },
      },
      {
        type: 'actors/label',
        id: 'Score',
        properties: {
          positional: {position: {x: TILE_SIZE * 1.5, y: TILE_SIZE / 2}},
          Label: {text: 'COINS 0'},
        },
      },
    ],
  },
  null,
  2,
);

const rule = (name: string) => ({
  name: `${name}.rule`,
  language: 'rule',
  contents: referenceToStock(name),
  folderId: 'rules',
});

/** A road to tile under the track, from the stock drawings. */
const road = STOCK_SPRITES.find(entry => entry.id === 'ice');

export const KART_SPEC: ProjectSpec = {
  folders: [
    'rules',
    'screens',
    'actors',
    'sprites',
    'backgrounds',
    'maps',
    'effects',
  ],
  files: {
    main: {
      name: 'main.screen',
      language: 'screen',
      contents: KART_SCREEN,
      folderId: 'screens',
      active: true,
      open: true,
    },
    driver: {
      name: 'driver.actor',
      language: 'actor',
      contents: DRIVER_ACTOR,
      folderId: 'actors',
    },
    kart: {
      name: 'kart.actor',
      language: 'actor',
      contents: KART_ACTOR,
      folderId: 'actors',
    },
    wall: {
      name: 'wall.actor',
      language: 'actor',
      contents: WALL_ACTOR,
      folderId: 'actors',
    },
    coin: {
      name: 'coin.actor',
      language: 'actor',
      contents: COIN_ACTOR,
      folderId: 'actors',
    },
    spike: {
      name: 'spike.actor',
      language: 'actor',
      contents: SPIKE_ACTOR,
      folderId: 'actors',
    },
    sky: {
      name: 'sky.actor',
      language: 'actor',
      contents: SKY_ACTOR,
      folderId: 'actors',
    },
    coinPicture: {
      name: 'coinPicture.actor',
      language: 'actor',
      contents: standing('Coin Picture', 'coin.png'),
      folderId: 'actors',
    },
    spikePicture: {
      name: 'spikePicture.actor',
      language: 'actor',
      contents: standing('Spike Picture', 'spike.png'),
      folderId: 'actors',
    },
    track: {
      name: 'track.map',
      language: 'map',
      contents: KART_MAP,
      folderId: 'maps',
    },
    perspective: {
      name: 'perspective.effect',
      language: 'effect',
      contents: serializeEffectDocument(perspectiveEffect),
      folderId: 'effects',
    },
    road: {
      name: 'road.png',
      language: 'png',
      contents: '',
      folderId: 'backgrounds',
      url: road?.dataUrl,
    },
    motionRuleFile: rule('motion'),
    collisionsRuleFile: rule('collisions'),
    driveRuleFile: rule('drive'),
    // The project's own, not the library's: it is Perspective's other half.
    floorRuleFile: {
      name: 'floor.rule',
      language: 'rule',
      contents: floorRule,
      folderId: 'rules',
    },
    // …and so is this: what keeps the sky level under a camera that turns.
    skyRuleFile: {
      name: 'sky.rule',
      language: 'rule',
      contents: skyRule,
      folderId: 'rules',
    },
    kartRuleFile: rule('kart'),
    inputRuleFile: rule('input'),
    collectRuleFile: rule('collect'),
    cameraRuleFile: rule('camera'),
    cameraFollowRuleFile: rule('cameraFollow'),
    brightnessContrast: {
      name: 'brightnessContrast.effect',
      language: 'effect',
      contents: serializeEffectDocument(brightnessContrastEffect),
      folderId: 'effects',
    },
    ...starterSprites(['ship', 'wall', 'coin', 'spike', 'kartBack', 'skyline']),
  },
  open: ['main'],
};
