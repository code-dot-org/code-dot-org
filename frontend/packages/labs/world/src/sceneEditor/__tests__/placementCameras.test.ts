// A Viewport's camera as scene data (`sceneModel`), and the set-up the compiler
// makes of it (`blockly/placementCameras`).

import {describe, expect, it} from 'vitest';

import {
  CAMERA_SETTINGS_ID,
  effectRows,
  PLACEMENT_EFFECTS_ID,
  withCameraSettings,
  withPlacementEffectRows,
} from '../../blockly/placementCameras';
import {screenSetupRows} from '../../blockly/screenData';
import {
  parseScene,
  withSceneEffects,
  withPlacementEffects,
  withPlacementCameraRotation,
  withPlacementCameraZoom,
  withPlacementCameraTrait,
  withPlacementCameraValue,
  type SceneDoc,
} from '../sceneModel';

const SCENE: SceneDoc = {
  size: {width: 10, height: 10},
  tile: {width: 32, height: 32},
  actors: [{type: 'actors/viewport', id: 'Mini'}],
} as unknown as SceneDoc;
const mini = (doc: SceneDoc) => doc.actors.find(actor => actor.id === 'Mini')!;
const FOLLOW = 'world_set_CameraFollow_ActorToFollowProperty';

describe('a Viewport’s camera in the scene', () => {
  it('says nothing until something is set on it', () => {
    expect(mini(SCENE).camera).toBeUndefined();
  });

  it('elects traits and sets values, and following nobody takes one away', () => {
    const follows = withPlacementCameraTrait(
      SCENE,
      'Mini',
      'Camera Follow#FollowsTrait',
      true,
    );
    const aimed = withPlacementCameraValue(follows, 'Mini', {
      setter: FOLLOW,
      type: 'actor',
      value: 'actors/pilot',
    });
    expect(mini(aimed).camera).toMatchObject({
      traits: ['Camera Follow#FollowsTrait'],
      values: [{setter: FOLLOW, value: 'actors/pilot'}],
    });
    const nobody = withPlacementCameraValue(aimed, 'Mini', {
      setter: FOLLOW,
      type: 'actor',
      value: '',
    });
    expect(mini(nobody).camera!.values).toEqual([]);
    const unelected = withPlacementCameraTrait(
      nobody,
      'Mini',
      'Camera Follow#FollowsTrait',
      false,
    );
    expect(mini(unelected).camera!.traits).toEqual([]);
  });
});

describe('a camera’s zoom', () => {
  it('is kept with the camera, and 1 is kept as nothing', () => {
    const wide = withPlacementCameraZoom(SCENE, 'Mini', 0.5);
    expect(mini(wide).camera!.zoom).toBe(0.5);
    const back = withPlacementCameraZoom(wide, 'Mini', 1);
    expect(mini(back).camera).not.toHaveProperty('zoom');
  });
});

describe('a camera’s rotation', () => {
  it('is kept with the camera, and 0 is kept as nothing', () => {
    const turned = withPlacementCameraRotation(SCENE, 'Mini', 90);
    expect(mini(turned).camera!.rotation).toBe(90);
    const back = withPlacementCameraRotation(turned, 'Mini', 0);
    expect(mini(back).camera).not.toHaveProperty('rotation');
  });
});

describe('the rows the compiler makes of it', () => {
  it('is one stack of `set` rows on `this camera`, beside the placement’s own', () => {
    const mine = {
      blocks: {
        blocks: [{type: 'world_on_Space_CreatedEvent', x: 20, y: 20}],
      },
    };
    const camera = {
      traits: ['Camera Follow#FollowsTrait'],
      values: [{setter: FOLLOW, type: 'actor', value: 'actors/pilot'}],
    };
    const made = withCameraSettings(mine, camera) as {
      blocks: {blocks: Array<{type: string; id?: string}>};
    };
    const [settings, theirs] = made.blocks.blocks;
    expect(settings).toMatchObject({type: FOLLOW, id: CAMERA_SETTINGS_ID});
    expect(JSON.stringify(settings)).toContain('world_this_camera');
    expect(theirs.type).toBe('world_on_Space_CreatedEvent');
  });

  it('leaves a placement whose camera sets nothing as it was', () => {
    const state = {blocks: {blocks: []}};
    const bare = {traits: [], values: []};
    expect(withCameraSettings(state, undefined)).toBe(state);
    expect(withCameraSettings(state, bare)).toBe(state);
    expect(withCameraSettings(undefined, undefined)).toBeUndefined();
  });
});

describe('a placement’s own effects', () => {
  const tint = {effect: 'effects/tint', on: true};
  const ripple = {effect: 'effects/ripple', on: false};

  it('are kept on the placement, and none is kept as nothing', () => {
    const worn = withPlacementEffects(SCENE, 'Mini', [tint]);
    expect(mini(worn).effects).toEqual([tint]);
    expect(mini(withPlacementEffects(worn, 'Mini', []))).not.toHaveProperty(
      'effects',
    );
  });

  it('compile to one stack of `add effect` rows, the ones switched on', () => {
    const made = withPlacementEffectRows(undefined, [tint, ripple]) as {
      blocks: {blocks: Array<{type: string; id?: string; next?: unknown}>};
    };
    const [stack] = made.blocks.blocks;
    expect(stack).toMatchObject({
      type: 'world_add_effect',
      id: PLACEMENT_EFFECTS_ID,
      fields: {EFFECT: 'effects/tint'},
    });
    expect(stack.next).toBeUndefined();
    expect(withPlacementEffectRows(undefined, [ripple])).toBeUndefined();
  });
});

describe('a scene’s or screen’s own effects', () => {
  const tint = {effect: 'effects/tint', on: true};

  it('are kept on the page, and none is kept as nothing', () => {
    const worn = withSceneEffects(SCENE, [tint]);
    expect(worn.effects).toEqual([tint]);
    expect(withSceneEffects(worn, [])).not.toHaveProperty('effects');
  });

  it('are read back from the file, as a page left and opened again is', () => {
    const worn = withSceneEffects(SCENE, [tint]);
    expect(parseScene(JSON.stringify(worn)).effects).toEqual([tint]);
  });

  it('compile to rows on the world or on the screen', () => {
    expect(effectRows([tint], 'world')).toMatchObject({
      type: 'world_add_place_effect',
      fields: {EFFECT: 'effects/tint', PLACE: 'world'},
    });
    expect(screenSetupRows({effects: [tint]})).toMatchObject({
      type: 'world_add_place_effect',
      fields: {EFFECT: 'effects/tint', PLACE: 'screen'},
    });
    // …and about this actor for a placement.
    expect(effectRows([tint])).toMatchObject({
      type: 'world_add_effect',
      fields: {EFFECT: 'effects/tint'},
    });
  });

  it('compile to background rows when set to the background alone', () => {
    const sky = {...tint, background: true as const};
    expect(effectRows([tint, sky], 'world')).toMatchObject({
      fields: {PLACE: 'world'},
      next: {block: {fields: {PLACE: 'background'}}},
    });
    // A screen has no layers, so the flag says nothing there.
    expect(screenSetupRows({effects: [sky]})).toMatchObject({
      fields: {PLACE: 'screen'},
    });
    expect(
      parseScene(JSON.stringify(withSceneEffects(SCENE, [sky]))).effects,
    ).toEqual([sky]);
  });

  it('compile a scene’s effects on a layer to rows that name it, after its own', () => {
    const sky = {...tint, background: true as const};
    const off = {...tint, on: false};
    const stack = effectRows([tint], 'world', [
      {id: 'fog', effects: [tint, sky, off]},
    ]);
    expect(stack).toMatchObject({
      fields: {PLACE: 'world'},
      next: {
        block: {
          type: 'world_add_place_effect',
          fields: {PLACE: 'layer:fog'},
          next: {block: {fields: {PLACE: 'background:fog'}}},
        },
      },
    });
    expect(stack!.next!.block!.next!.block!.next).toBeUndefined();
    // …and none on is no stack.
    expect(
      effectRows([], 'world', [{id: 'fog', effects: [off]}]),
    ).toBeUndefined();
  });
});
