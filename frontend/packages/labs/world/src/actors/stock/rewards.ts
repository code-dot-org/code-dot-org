// Stock actors a quest pays (specs/QUESTS_PLAN.md): each a second look for
// something the library already has, with the same traits as the first.

import {actorDocument} from '../actorDocument';

import {teleportPadCode} from './teleportPad';

export const SILVER_KEY_SPRITE = 'silverKey';
export const GATE_SPRITE = 'gate';
export const SLIME_SPRITE = 'slime';
export const BEETLE_SPRITE = 'beetle';
export const STONE_PLATE_SPRITE = 'stonePlate';
export const FORCE_FIELD_SPRITE = 'forceField';
export const PORTAL_SPRITE = 'portal';
export const RUNE_PAD_SPRITE = 'runePad';
export const STAR_SPRITE = 'star';

const wearing = (name: string, sprite: string, traits: string[]) =>
  actorDocument({name, traits, sprite: `${sprite}.png`});

export const silverKeyActor = wearing('Silver Key', SILVER_KEY_SPRITE, [
  'Collection#CanBeCollectedTrait',
  'Inventory#CanBeCarriedTrait',
]);
export const gateActor = wearing('Gate', GATE_SPRITE, [
  'Solid#SolidTrait',
  'Collisions#CanCollideTrait',
]);
export const slimeActor = wearing('Slime', SLIME_SPRITE, [
  'Collisions#CanBeStompedTrait',
]);
export const beetleActor = wearing('Beetle', BEETLE_SPRITE, [
  'Collisions#CanBeStompedTrait',
]);
export const stonePlateActor = wearing('Stone Plate', STONE_PLATE_SPRITE, [
  'Switches#IsASwitchTrait',
]);
export const forceFieldActor = wearing('Force Field', FORCE_FIELD_SPRITE, [
  'Switches#IsASwitchedWallTrait',
]);
export const starActor = wearing('Star', STAR_SPRITE, [
  'Collection#CanBeCollectedTrait',
]);

const pad = (name: string, sprite: string) =>
  actorDocument({
    name,
    traits: ['Teleport#IsATeleportPadTrait'],
    sprite: `${sprite}.png`,
    code: teleportPadCode(),
  });

export const portalActor = pad('Portal', PORTAL_SPRITE);
export const runePadActor = pad('Rune Pad', RUNE_PAD_SPRITE);
