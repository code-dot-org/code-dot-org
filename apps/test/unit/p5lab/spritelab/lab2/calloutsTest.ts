import {
  activeCallout,
  calloutHolds,
  calloutSelector,
  clickedCallout,
  LevelCallout,
  resolveCallout,
  usedBlockTypes,
} from '@cdo/apps/p5lab/spritelab/lab2/callouts';

const state = {done: new Set([0]), tab: 'Images' as const};

describe('callouts', () => {
  it('holds while the done, not-done and tab conditions all hold', () => {
    const toCode: LevelCallout = {
      target: 'code-tab',
      when: {done: [0], notDone: [1], tabNot: 'Code'},
    };
    expect(calloutHolds(toCode, state)).toBe(true);
    expect(calloutHolds(toCode, {...state, done: new Set([0, 1])})).toBe(false);
    expect(calloutHolds(toCode, {...state, done: new Set()})).toBe(false);
    expect(calloutHolds(toCode, {...state, tab: 'Code'})).toBe(false);
    expect(calloutHolds({target: 'world-tab'}, state)).toBe(true);
  });

  it('holds while the named block is not in the code', () => {
    const toBlock: LevelCallout = {
      target: 'toolbox-block',
      block: 'play_sound',
      when: {blockNot: 'play_sound'},
    };
    expect(calloutHolds(toBlock, state)).toBe(true);
    expect(
      calloutHolds(toBlock, {...state, blocks: new Set(['other_block'])})
    ).toBe(true);
    expect(
      calloutHolds(toBlock, {...state, blocks: new Set(['play_sound'])})
    ).toBe(false);
  });

  it('collects the enabled block types in a scene source', () => {
    expect(
      usedBlockTypes({
        blocks: {
          blocks: [
            {
              type: 'when_run',
              next: {block: {type: 'play_sound'}},
              inputs: {A: {block: {type: 'number'}}},
            },
            {type: 'premade', disabledReasons: ['locked']},
          ],
        },
      })
    ).toEqual(new Set(['when_run', 'play_sound', 'number']));
    expect(usedBlockTypes(undefined)).toEqual(new Set());
  });

  it('holds while the editor is not on the named scene', () => {
    const toScene: LevelCallout = {
      target: 'scene-menu',
      when: {sceneNot: 'second-scene'},
    };
    expect(calloutHolds(toScene, state)).toBe(true);
    expect(calloutHolds(toScene, {...state, scene: 'scene-1'})).toBe(true);
    expect(calloutHolds(toScene, {...state, scene: 'second-scene'})).toBe(
      false
    );
  });

  it('shows the first callout that holds', () => {
    const callouts: LevelCallout[] = [
      {target: 'code-tab', when: {done: [1]}},
      {target: 'world-tab', when: {done: [0]}},
    ];
    expect(activeCallout(callouts, state)?.target).toBe('world-tab');
    expect(
      activeCallout(callouts, {...state, done: new Set()})
    ).toBeUndefined();
    expect(activeCallout(undefined, state)).toBeUndefined();
  });

  it('names the switch button for each tab', () => {
    expect(calloutSelector({target: 'code-tab'})).toBe('#editor-switch-code');
    expect(calloutSelector({target: 'world-tab'})).toBe('#editor-switch-world');
    expect(calloutSelector({target: 'images-tab'})).toBe(
      '#editor-switch-images'
    );
  });

  it('names the scene menu button and a scene entry in the open menu', () => {
    expect(calloutSelector({target: 'scene-menu'})).toBe(
      '#scene-dropdown-dropdown-button'
    );
    expect(
      calloutSelector({target: 'scene-option', scene: 'second-scene'})
    ).toBe('#scene-option-second-scene');
  });

  it('names the Continue button', () => {
    expect(calloutSelector({target: 'continue-button'})).toBe(
      '#instructions-continue-button'
    );
  });

  it('warns of a scene entry callout that names no scene', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    calloutSelector({target: 'scene-option'});
    expect(warn).toHaveBeenCalledWith('scene-option callout names no scene');
    warn.mockRestore();
  });
});

describe('resolveCallout', () => {
  it('resolves a chrome target to its selector, fallback included', () => {
    expect(
      resolveCallout(
        {
          target: 'scene-option',
          scene: 'second-scene',
          fallback: {target: 'scene-menu', direction: 'left'},
        },
        'Images'
      )
    ).toEqual({
      selector: '#scene-option-second-scene',
      direction: undefined,
      fallback: {
        selector: '#scene-dropdown-dropdown-button',
        direction: 'left',
      },
    });
  });

  it('points a block callout at the Code tab while another tab is open', () => {
    expect(
      resolveCallout({target: 'toolbox-block', block: 'play_sound'}, 'Images')
    ).toEqual({selector: '#editor-switch-code'});
  });

  it('looks a block up per poll on the Code tab, pointing left', () => {
    for (const target of ['toolbox-block', 'workspace-block'] as const) {
      const spot = resolveCallout({target, block: 'play_sound'}, 'Code');
      expect(typeof spot.selector).toBe('function');
      expect(spot.direction).toBe('left');
      expect(spot.fallback).toBeUndefined();
    }
  });

  it('warns of a block callout that names no block', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    resolveCallout({target: 'toolbox-block'}, 'Code');
    expect(warn).toHaveBeenCalledWith('toolbox-block callout names no block');
    warn.mockRestore();
  });

  it('resolves a block fallback with the same per-poll lookup', () => {
    const callout: LevelCallout = {
      target: 'workspace-block',
      block: 'play_sound',
      fallback: {target: 'toolbox-block', block: 'play_sound'},
    };
    const onCode = resolveCallout(callout, 'Code');
    expect(typeof onCode.fallback?.selector).toBe('function');
    expect(onCode.fallback?.direction).toBe('left');
    // Off the Code tab the whole arrow is at the Code tab's button.
    expect(resolveCallout(callout, 'Images')).toEqual({
      selector: '#editor-switch-code',
    });
  });
});

describe('clickedCallout', () => {
  it('maps a target name to its selector', () => {
    expect(clickedCallout('code-tab', 'Images')).toEqual({
      selector: '#editor-switch-code',
    });
    expect(clickedCallout('continue-button', 'Images')).toEqual({
      selector: '#instructions-continue-button',
    });
  });

  it('points at a scene entry, with the closed menu as fallback', () => {
    expect(clickedCallout('scene-option:second-scene', 'Images')).toEqual({
      selector: '#scene-option-second-scene',
      fallback: {selector: '#scene-dropdown-dropdown-button'},
    });
  });

  it('looks a block up per poll on the Code tab, warning while it is absent', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    for (const id of ['toolbox:play_sound', 'workspace:play_sound']) {
      const spot = clickedCallout(id, 'Code');
      expect(typeof spot?.selector).toBe('function');
      expect(spot?.direction).toBe('left');
      // No fallback: an arrow at the Code tab the student is on says nothing.
      expect(spot?.fallback).toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        `clickable callout block is not on the page: ${id}`
      );
    }
    warn.mockRestore();
  });

  it('points a block id at the Code tab while another tab is open', () => {
    expect(clickedCallout('toolbox:play_sound', 'Images')).toEqual({
      selector: '#editor-switch-code',
    });
  });

  it('warns of an id it does not know and of a missing argument', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(clickedCallout('lightbulb', 'Code')).toBeUndefined();
    expect(clickedCallout('toolbox', 'Code')).toBeUndefined();
    expect(clickedCallout('scene-option', 'Code')).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
