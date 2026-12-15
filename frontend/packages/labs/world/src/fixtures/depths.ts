// Depths: a platformer with a level behind the level, and a door between them.
//
// Here for a LAYER'S DEPTH (specs/LAYER_DEPTH_PLAN.md). The scene has two layers:
// the default one, where the player starts, and Back, at depth 2, which is
// drawn half size about the middle of the view and scrolls half as fast. Each
// has its own floor, and a door at the same place. Pressing up at a door moves
// the player onto the other layer.
//
// What it shows, in order of how easy it is to miss:
//
//   the camera    follows the player whatever layer it is on, so the player
//                 stays where it was on screen as it goes through, and the
//                 level it left grows or shrinks around it
//   collisions    are within a layer: the player stands on the floor of the
//                 layer it is on and walks through everything on the other
//   the coins     are all on Back, up a staircase the front has not got,
//                 so the door is the only way to them
//
// The doors are one kind. Which way one sends you is the layer you are on,
// since you only ever touch the door on your own layer.

import {actorDocument} from '../actors/actorDocument';
import {groundActor} from '../actors/stock/ground';
import {stack, starterSprites, type ProjectSpec} from '../constants';
import {referenceToStock} from '../rules/ruleReference';
import {TILE_SIZE, VIEWPORT_TILES} from '../runtime/viewport';

import {me, number} from './flappy';

/** The layer behind the level, as the World states it. */
export const BACK_LAYER = 'layer1';
/** How far behind: twice as far as the game, so half the size and speed. */
export const BACK_DEPTH = 2;

/** How many tiles across and down the level is: four screens, and a bit taller. */
export const SCENE_COLUMNS = 40;
export const SCENE_ROWS = 12;
/** The column both doors stand in, well inside the camera's reach. */
export const DOOR_COLUMN = 20;
const FLOOR_ROW = SCENE_ROWS - 1;

const at = (index: number) => index * TILE_SIZE + TILE_SIZE / 2;

const place = (
  type: string,
  id: string,
  column: number,
  row: number,
  layer?: string,
) => ({
  type,
  id,
  ...(layer ? {layer} : {}),
  properties: {positional: {position: {x: at(column), y: at(row)}}},
});

/** A run of ground tiles along a row. */
const ledge = (
  prefix: string,
  row: number,
  from: number,
  to: number,
  layer?: string,
) =>
  Array.from({length: to - from + 1}, (_unused, index) =>
    place(
      'actors/ground',
      `${prefix}${from + index}`,
      from + index,
      row,
      layer,
    ),
  );

/** A floor the width of the scene, and a wall two high at each end. */
const floorAndWalls = (prefix: string, layer?: string) => [
  ...ledge(`${prefix}Floor`, FLOOR_ROW, 0, SCENE_COLUMNS - 1, layer),
  ...ledge(`${prefix}WallL`, FLOOR_ROW - 1, 0, 0, layer),
  ...ledge(`${prefix}WallL2`, FLOOR_ROW - 2, 0, 0, layer),
  ...ledge(
    `${prefix}WallR`,
    FLOOR_ROW - 1,
    SCENE_COLUMNS - 1,
    SCENE_COLUMNS - 1,
    layer,
  ),
  ...ledge(
    `${prefix}WallR2`,
    FLOOR_ROW - 2,
    SCENE_COLUMNS - 1,
    SCENE_COLUMNS - 1,
    layer,
  ),
];

/** Everything the level places, front first, as the scene lists it. */
export const DEPTHS_ACTORS = [
  place('actors/player', 'Player', 14, FLOOR_ROW - 1),
  ...floorAndWalls('Front'),
  ...ledge('FrontLedgeA', 8, 8, 11),
  ...ledge('FrontLedgeB', 8, 28, 31),
  place('actors/door', 'FrontDoor', DOOR_COLUMN, FLOOR_ROW - 1),
  // Behind: the same floor, a staircase up, and the coins at its top.
  ...floorAndWalls('Back', BACK_LAYER),
  ...ledge('BackStepA', 9, 23, 25, BACK_LAYER),
  ...ledge('BackStepB', 7, 27, 29, BACK_LAYER),
  ...ledge('BackStepC', 5, 31, 34, BACK_LAYER),
  place('actors/door', 'BackDoor', DOOR_COLUMN, FLOOR_ROW - 1, BACK_LAYER),
  place('actors/coin', 'Coin0', 24, 8, BACK_LAYER),
  place('actors/coin', 'Coin1', 28, 6, BACK_LAYER),
  place('actors/coin', 'Coin2', 33, 4, BACK_LAYER),
];

const DEPTHS_SCENE = JSON.stringify(
  {
    type: 'scene',
    size: {width: SCENE_COLUMNS, height: SCENE_ROWS},
    tile: {width: TILE_SIZE, height: TILE_SIZE},
    actors: DEPTHS_ACTORS,
  },
  null,
  2,
);

const contactsOfMe = () => ({
  block: {type: 'world_get_Collisions_ContactsProperty', inputs: {ACTOR: me()}},
});

/** A LAYER socket's shadow, choosing the layer with this id. */
const layerNamed = (id: string) => ({
  shadow: {type: 'world_layer', fields: {LAYER: id}},
});

/** `move ⟨this actor⟩ to layer ⟨layer⟩`. */
const moveMeTo = (layer: string) => ({
  type: 'world_move_to_layer',
  inputs: {ACTOR: me(), LAYER: layerNamed(layer)},
});

const PLAYER_ACTOR = actorDocument({
  name: 'Player',
  sprite: 'player.png',
  traits: [
    'Gravity#AffectedByGravityTrait',
    'Jumping#JumpsTrait',
    'Arrow Keys#MovesAcrossTrait',
    'Input#TakesKeyboardInputTrait',
    'Collection#CollectsTrait',
  ],
  code: [
    {
      type: 'world_on_Input_PressesEvent',
      fields: {FILTER0: 'space'},
      next: {
        block: {
          type: 'world_do_Jumping_MakeJumpAction',
          inputs: {VALUE: me()},
        },
      },
    },
    // Through a door: up while touching one moves the player to the other
    // layer. Only the door on its own layer can be touching it, so which
    // layer it is on now says which way it goes.
    {
      type: 'world_on_Input_PressesEvent',
      fields: {FILTER0: 'up arrow'},
      next: {
        block: stack([
          {
            type: 'controls_if',
            inputs: {
              IF0: {
                block: {
                  type: 'logic_compare',
                  fields: {OP: 'GT'},
                  inputs: {
                    A: {
                      block: {
                        type: 'world_count_of_kind',
                        fields: {TYPE: 'actors/door'},
                        inputs: {LIST: contactsOfMe()},
                      },
                    },
                    B: number(0),
                  },
                },
              },
              DO0: {
                block: {
                  type: 'controls_if',
                  extraState: {hasElse: true},
                  inputs: {
                    IF0: {
                      block: {
                        type: 'world_is_in_layer',
                        inputs: {ACTOR: me(), LAYER: layerNamed('main')},
                      },
                    },
                    DO0: {block: moveMeTo(BACK_LAYER)},
                    ELSE: {block: moveMeTo('main')},
                  },
                },
              },
            },
          },
        ]),
      },
    },
  ],
});

const DOOR_ACTOR = actorDocument({
  name: 'Door',
  sprite: 'door.png',
  traits: ['Collisions#CanCollideTrait'],
});

const COIN_ACTOR = actorDocument({
  name: 'Coin',
  sprite: 'coin.png',
  traits: ['Collection#CanBeCollectedTrait'],
});

/** The screen, in pixels. */
const SCREEN = VIEWPORT_TILES * TILE_SIZE;

/**
 * The Main Screen: one Viewport docked to the whole screen, its camera
 * following the player and kept inside the level; and the World's layers,
 * Back behind the default.
 */
const DEPTHS_SCREEN = JSON.stringify(
  {
    type: 'scene',
    name: 'Depths',
    size: {width: VIEWPORT_TILES, height: VIEWPORT_TILES},
    tile: {width: TILE_SIZE, height: TILE_SIZE},
    worldScene: 'scenes/main',
    worldLayers: [
      {id: BACK_LAYER, name: 'Back', depth: BACK_DEPTH},
      {id: 'main'},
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
          traits: [
            'Camera Follow#FollowsTrait',
            'Camera Confined#ConfinedToTheSceneTrait',
          ],
          values: [
            {
              setter: 'world_set_CameraFollow_ActorToFollowProperty',
              type: 'actor',
              value: 'actors/player',
            },
          ],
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

export const DEPTHS_SPEC: ProjectSpec = {
  folders: [
    'rules',
    'screens',
    'actors',
    'sprites',
    'backgrounds',
    'scenes',
    'effects',
  ],
  files: {
    main: {
      name: 'main.screen',
      language: 'screen',
      contents: DEPTHS_SCREEN,
      folderId: 'screens',
      active: true,
      open: true,
    },
    player: {
      name: 'player.actor',
      language: 'actor',
      contents: PLAYER_ACTOR,
      folderId: 'actors',
    },
    ground: {
      name: 'ground.actor',
      language: 'actor',
      contents: groundActor,
      folderId: 'actors',
    },
    door: {
      name: 'door.actor',
      language: 'actor',
      contents: DOOR_ACTOR,
      folderId: 'actors',
    },
    coin: {
      name: 'coin.actor',
      language: 'actor',
      contents: COIN_ACTOR,
      folderId: 'actors',
    },
    depthsScene: {
      name: 'main.scene',
      language: 'scene',
      contents: DEPTHS_SCENE,
      folderId: 'scenes',
    },
    motionRuleFile: rule('motion'),
    collisionsRuleFile: rule('collisions'),
    isSolidRuleFile: rule('isSolid'),
    solidRuleFile: rule('solid'),
    gravityRuleFile: rule('gravity'),
    jumpRuleFile: rule('jump'),
    arrowsRuleFile: rule('arrows'),
    inputRuleFile: rule('input'),
    collectRuleFile: rule('collect'),
    cameraRuleFile: rule('camera'),
    cameraFollowRuleFile: rule('cameraFollow'),
    cameraConfinedRuleFile: rule('cameraConfined'),
    ...starterSprites(['player', 'ground', 'door', 'coin']),
  },
  open: ['main'],
};
