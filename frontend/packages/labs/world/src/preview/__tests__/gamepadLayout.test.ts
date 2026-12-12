// Which buttons the gamepad under the preview shows.

import {describe, expect, it} from 'vitest';

import {platformerControlsEnhancement} from '../../actors/enhance/platformerControls';
import {worksLeversEnhancement} from '../../actors/enhance/switches';
import {topDownControlsEnhancement} from '../../actors/enhance/topDownControls';
import {importStockActor} from '../../actors/importStockActor';
import {stockActorById} from '../../actors/stock';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {MAIN_SCREEN_PATH} from '../../mainWorld';
import {projectFiles} from '../../runtime/projectFiles';
import {gamepadLayout, keyLabel, stickDirection} from '../gamepadLayout';

const COIN = {kind: 'actor' as const, path: 'actors/coin', name: 'Coin'};
const withCoin = () =>
  importStockActor(EMPTY_APP_PROJECT, stockActorById('coin')!).source;

describe('the gamepad', () => {
  it('is not shown for a game that reads no keys', () => {
    expect(gamepadLayout(projectFiles(withCoin()))).toBeUndefined();
  });

  it('lights the arrows a platformer walks with, and offers Jump on space', () => {
    const files = projectFiles(
      platformerControlsEnhancement.apply(withCoin(), COIN),
    );
    expect(gamepadLayout(files)).toEqual({
      dpad: {up: false, down: false, left: true, right: true},
      jump: 'space',
    });
  });

  it('lights all four for a game seen from above, and offers Action on E', () => {
    let source = topDownControlsEnhancement.apply(withCoin(), COIN);
    source = worksLeversEnhancement.apply(source, COIN);
    expect(gamepadLayout(projectFiles(source))).toEqual({
      dpad: {up: true, down: true, left: true, right: true},
      action: 'e',
    });
  });

  it('presses whichever key the game binds', () => {
    const files = projectFiles(
      platformerControlsEnhancement.apply(withCoin(), COIN),
    );
    const screen = `${MAIN_SCREEN_PATH}.screen`;
    const data = JSON.parse(files[screen]);
    data.rules = [
      ...(data.rules ?? []),
      {setter: 'world_set_Input_JumpKeyProperty', value: 'w'},
    ];
    files[screen] = JSON.stringify(data);

    expect(gamepadLayout(files)?.jump).toBe('w');
  });

  it('says a key as the keyboard labels it', () => {
    expect(keyLabel('space')).toBe('Space');
    expect(keyLabel('e')).toBe('E');
  });
});

describe('a joystick', () => {
  const all = {up: true, down: true, left: true, right: true};
  const across = {up: false, down: false, left: true, right: true};

  it('holds nothing in its middle', () => {
    expect(stickDirection(3, 2, 34, all)).toBeUndefined();
  });

  it('holds the arrow whose quarter it is dragged into', () => {
    expect(stickDirection(30, 10, 34, all)).toBe('right');
    expect(stickDirection(10, -30, 34, all)).toBe('up');
    expect(stickDirection(-20, 25, 34, all)).toBe('down');
  });

  it('holds only arrows the game reads: up and left is left, up is nothing', () => {
    expect(stickDirection(-20, -25, 34, across)).toBe('left');
    expect(stickDirection(0, -30, 34, across)).toBeUndefined();
  });
});
