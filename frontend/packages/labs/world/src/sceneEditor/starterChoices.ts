// What a starter level offers in place of grips and an inspector: a few
// choices about the selected placement (specs/STARTER_MODE_PLAN.md).
//
// Each choice writes a property the full inspector shows, at a value it
// could have typed. A placement holding a value no choice names reads as
// nothing picked.

import {VIEWPORT_TILES} from '../engine/core/viewport';

import {normalizeRotation} from './rotatedResize';
import {
  propValue,
  transformOf,
  withProperty,
  type Placement,
  type Vec,
} from './sceneModel';

export type StarterSize = 'small' | 'medium' | 'big';
export type StarterFacing = 'left' | 'right';

/** How many times its kind's own size each is drawn at. */
export const STARTER_SIZES: Readonly<Record<StarterSize, number>> = {
  small: 0.5,
  medium: 1,
  big: 2,
};

const ONE: Vec = {x: 1, y: 1};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Which size a placement is, against its kind's scale; undefined for none. */
export const starterSizeOf = (
  actor: Placement,
  kindScale: Vec = ONE,
): StarterSize | undefined => {
  const {scale} = transformOf(actor, kindScale);
  const wide = Math.abs(scale.x) / (Math.abs(kindScale.x) || 1);
  const tall = Math.abs(scale.y) / (Math.abs(kindScale.y) || 1);
  if (!near(wide, tall)) {
    return undefined;
  }
  return (Object.keys(STARTER_SIZES) as StarterSize[]).find(size =>
    near(STARTER_SIZES[size], wide),
  );
};

/** Right is as the kind was drawn; left is that, mirrored. */
export const starterFacingOf = (
  actor: Placement,
  kindScale: Vec = ONE,
): StarterFacing => {
  const {scale} = transformOf(actor, kindScale);
  return Math.sign(scale.x) === Math.sign(kindScale.x || 1) ? 'right' : 'left';
};

/** A copy at `size`, keeping which way it faces and stands. */
export const withStarterSize = (
  actor: Placement,
  size: StarterSize,
  kindScale: Vec = ONE,
): Placement => {
  const {scale} = transformOf(actor, kindScale);
  const by = STARTER_SIZES[size];
  return withProperty(actor, 'positional', 'scale', {
    x: (Math.sign(scale.x) || 1) * Math.abs(kindScale.x || 1) * by,
    y: (Math.sign(scale.y) || 1) * Math.abs(kindScale.y || 1) * by,
  });
};

/** A copy facing `facing`, at the size it was. */
export const withStarterFacing = (
  actor: Placement,
  facing: StarterFacing,
  kindScale: Vec = ONE,
): Placement => {
  if (starterFacingOf(actor, kindScale) === facing) {
    return actor;
  }
  const {scale} = transformOf(actor, kindScale);
  return withProperty(actor, 'positional', 'scale', {
    x: -scale.x,
    y: scale.y,
  });
};

/** A copy a quarter turn on, clockwise, from the nearest quarter. */
export const withQuarterTurn = (actor: Placement): Placement => {
  const was = Number(propValue(actor, 'positional', 'rotation')) || 0;
  return withProperty(
    actor,
    'positional',
    'rotation',
    normalizeRotation(Math.round(was / 90) * 90 + 90),
  );
};

export type StarterSceneSize = 'small' | 'medium' | 'large';

/** Tiles across and down each is: one screen, and two and three across. */
export const STARTER_SCENE_SIZES: Readonly<Record<StarterSceneSize, number>> = {
  small: VIEWPORT_TILES,
  medium: VIEWPORT_TILES * 2,
  large: VIEWPORT_TILES * 3,
};

/** Which size a scene is; undefined for one that is not square at one of them. */
export function starterSceneSizeOf(size: {
  width: number;
  height: number;
}): StarterSceneSize | undefined {
  return (Object.keys(STARTER_SCENE_SIZES) as StarterSceneSize[]).find(
    name =>
      size.width === STARTER_SCENE_SIZES[name] &&
      size.height === STARTER_SCENE_SIZES[name],
  );
}
