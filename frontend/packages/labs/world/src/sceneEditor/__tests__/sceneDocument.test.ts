// A scene's file as the scene editor reads and writes it (`sceneFileDocument`).

import {describe, expect, it} from 'vitest';

import {sceneFileDocument} from '../sceneDocument';

describe('sceneFileDocument', () => {
  it('names the scene’s module', () => {
    expect(sceneFileDocument.modulePath('scenes/level1.scene')).toBe(
      'scenes/level1',
    );
  });
});
