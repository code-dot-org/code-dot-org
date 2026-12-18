import {act, renderHook} from '@testing-library/react-hooks';

import {usePlayProgress} from '@cdo/apps/p5lab/spritelab/lab2/views/useObjectives';

const NEEDS = {touch: false, move: true};

describe('usePlayProgress', () => {
  it('measures a run from its first report, and starts over on the next run', () => {
    const view = renderHook(
      (props: {playing: boolean}) => usePlayProgress(props.playing, NEEDS),
      {initialProps: {playing: true}}
    );
    const report = (x: number, height: number) =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          image: 'hero',
          touching: [],
          height,
          x,
          speed: 15,
          nudge: 0,
        });
      });
    report(100, 0.2);
    report(115, 0.2);
    report(130, 0.2);
    expect(view.result.current.runtime.farthest).toBe(30);
    expect(view.result.current.runtime.risen).toBe(0);
    report(120, 0.35);
    expect(view.result.current.runtime.farthest).toBe(30);
    expect(view.result.current.runtime.risen).toBeCloseTo(0.15);
    view.rerender({playing: false});
    view.rerender({playing: true});
    report(500, 0.2);
    report(510, 0.2);
    expect(view.result.current.runtime.farthest).toBe(30);
  });

  it('measures a jump from the lowest point, not from where the run began in the air', () => {
    const view = renderHook(() => usePlayProgress(true, NEEDS));
    const report = (x: number, height: number) =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          image: 'hero',
          touching: [],
          height,
          x,
          speed: 15,
          nudge: 0,
        });
      });
    report(100, 0.3);
    report(100, 0);
    report(100, 0.12);
    expect(view.result.current.runtime.risen).toBeCloseTo(0.12);
  });

  it('starts over after a teleport instead of counting it as a run', () => {
    const view = renderHook(() => usePlayProgress(true, NEEDS));
    const report = (x: number, height: number) =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          image: 'hero',
          touching: [],
          height,
          x,
          speed: 15,
          nudge: 0,
        });
      });
    report(100, 0.1);
    report(400, 0.4);
    expect(view.result.current.runtime.farthest).toBe(0);
    expect(view.result.current.runtime.risen).toBe(0);
    report(415, 0.4);
    expect(view.result.current.runtime.farthest).toBe(15);
  });

  it('counts a step the physics made longer to clear a wall overhead', () => {
    const view = renderHook(() => usePlayProgress(true, NEEDS));
    const report = (x: number, nudge: number) =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          touching: [],
          height: 0.2,
          x,
          speed: 5,
          nudge,
        });
      });
    report(100, 0);
    report(112, 7);
    expect(view.result.current.runtime.farthest).toBe(12);
  });

  it('drops the preview before Play, so the fall and respawn are not a jump', () => {
    const view = renderHook(
      (props: {playing: boolean}) =>
        usePlayProgress(props.playing, {...NEEDS, touch: true}),
      {initialProps: {playing: false}}
    );
    const report = (x: number, height: number) =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          image: 'hero',
          touching: ['star'],
          height,
          x,
          speed: 15,
          nudge: 0,
        });
      });
    report(100, 0.4);
    report(100, 0.2);
    expect(view.result.current.runtime.touched.size).toBe(0);
    view.rerender({playing: true});
    report(100, 0.4);
    report(100, 0.2);
    expect(view.result.current.runtime.risen).toBe(0);
    expect(view.result.current.runtime.touched.has('star')).toBe(true);
  });

  it('counts a touch for the player and for the sprite it touched', () => {
    const view = renderHook(() =>
      usePlayProgress(true, {touch: true, move: false})
    );
    const report = (touching: string[]) =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          image: 'friend',
          touching,
          height: 0,
          x: 100,
          speed: 15,
        });
      });
    report([]);
    expect(view.result.current.runtime.touched.size).toBe(0);
    report(['hero']);
    expect([...view.result.current.runtime.touched].sort()).toEqual([
      'friend',
      'hero',
    ]);
  });

  it('counts a touch for the player only when it touches a character', () => {
    const view = renderHook(() =>
      usePlayProgress(true, {touch: true, move: false}, new Set(['gem']))
    );
    const report = (touching: string[]) =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          image: 'friend',
          touching,
          height: 0,
          x: 100,
          speed: 15,
        });
      });
    report(['gem']);
    expect([...view.result.current.runtime.touched]).toEqual(['gem']);
    report(['gem', 'hero']);
    expect([...view.result.current.runtime.touched].sort()).toEqual([
      'friend',
      'gem',
      'hero',
    ]);
  });

  it('reads which images are objects as of each touch', () => {
    const view = renderHook(
      (props: {objects: string[]}) =>
        usePlayProgress(
          true,
          {touch: true, move: false},
          new Set(props.objects)
        ),
      {initialProps: {objects: ['gem']}}
    );
    const touchGem = () =>
      act(() => {
        view.result.current.onPlayerProgress?.({
          image: 'friend',
          touching: ['gem'],
          height: 0,
          x: 100,
          speed: 15,
        });
      });
    touchGem();
    expect(view.result.current.runtime.touched.has('friend')).toBe(false);
    view.rerender({objects: []});
    touchGem();
    expect(view.result.current.runtime.touched.has('friend')).toBe(true);
  });

  it('asks the engine for reports only when the checklist reads them', () => {
    const none = renderHook(() =>
      usePlayProgress(true, {...NEEDS, move: false})
    );
    expect(none.result.current.onPlayerProgress).toBeNull();
  });
});
