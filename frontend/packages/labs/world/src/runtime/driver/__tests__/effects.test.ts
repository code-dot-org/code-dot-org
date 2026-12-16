// The driver's effect bookkeeping: which effects are attached to a Game Object
// and which are taken off, as the actor's list changes frame to frame.
//
// Phaser and the shader compiler are mocked away. What matters here is the
// difference the reconciler computes — attaching twice would stack a second
// filter on the object, and forgetting to detach would leave a removed effect
// on screen forever. Whether the resulting GLSL draws anything is a question
// only a browser can answer, and is checked there.

import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {AppliedEffectSpec} from 'world-lab';

vi.mock('../../../effect/compiler', () => ({
  compileEffect: vi.fn((document: {name?: string}) => {
    if (document.name === 'Broken') {
      throw new Error('Nothing is connected to the Output yet.');
    }
    return {fragmentSource: '// glsl', parameters: []};
  }),
}));

vi.mock('../../../effect/runtime', () => ({
  applyPadding: vi.fn(),
  registerEffect: vi.fn((_phaser, _scene, name: string) => ({
    renderNodeName: `EffectShader.${name}`,
    version: 0,
  })),
  applyEffectToActor: vi.fn(() => ({
    remove: vi.fn(),
    reattach: vi.fn(),
    setValues: vi.fn(),
    controller: {uniformValues: null},
  })),
  applyEffectToWorld: vi.fn(() => ({
    remove: vi.fn(),
    reattach: vi.fn(),
    setValues: vi.fn(),
    controller: {uniformValues: null},
  })),
  updateEffect: vi.fn(),
  buildUniformValues: vi.fn(() => new Map([['uParam', 1]])),
  pictureKeysOf: vi.fn(() => []),
}));

const {
  registerEffect,
  applyEffectToActor,
  applyEffectToWorld,
  updateEffect,
  buildUniformValues,
} = await import('../../../effect/runtime');
const {EffectRegistry} = await import('../effects');
const {compileEffect} = await import('../../../effect/compiler');

/**
 * An applied effect. Documents are shared by name, because that is how they
 * really arrive: a `.effect` is an ES module import, so ten actors wearing one
 * effect all hold the *same* document object. The registry compares documents
 * by identity, so a fixture minting a fresh object per call would look like an
 * edit on every frame.
 */
const documents = new Map<string, object>();
const spec = (path: string, name = 'Ripple'): AppliedEffectSpec => {
  if (!documents.has(name)) {
    documents.set(name, {name});
  }
  return {path, document: documents.get(name)} as unknown as AppliedEffectSpec;
};

/** The same, with knob settings — what a block computes and can recompute. */
const tuned = (
  path: string,
  values: Record<string, number>,
  name = 'Ripple',
): AppliedEffectSpec => ({...spec(path, name), values}) as AppliedEffectSpec;

const scene = {} as Phaser.Scene;
const phaser = {} as never;
const gameObject = () => ({}) as never;
const camera = () => ({}) as never;

/** The `remove` of the nth `applyEffectToActor` call. */
const removeOf = (call: number) =>
  vi.mocked(applyEffectToActor).mock.results[call].value.remove;

describe('EffectRegistry.reconcile', () => {
  let errors: string[];
  let registry: InstanceType<typeof EffectRegistry>;

  beforeEach(() => {
    vi.mocked(registerEffect).mockClear();
    vi.mocked(applyEffectToActor).mockClear();
    vi.mocked(applyEffectToWorld).mockClear();
    vi.mocked(updateEffect).mockClear();
    vi.mocked(buildUniformValues).mockClear();
    errors = [];
    registry = new EffectRegistry(phaser, message => errors.push(message));
  });

  it('pushes changed values onto an effect already attached', () => {
    // The reported bug. `remove effect Tint` then `add effect Tint` with a
    // random color, in one handler, never shows the driver an empty list — so
    // the only evidence anything happened is the values. Keyed on the path
    // alone, this was a no-op and the first color stayed on screen forever.
    const object = gameObject();
    registry.reconcile(scene, object, [tuned('effects/ripple', {a: 0.1})]);
    const applied = vi.mocked(applyEffectToActor).mock.results[0].value;

    registry.reconcile(scene, object, [tuned('effects/ripple', {a: 0.9})]);

    expect(applied.setValues).toHaveBeenCalledWith({a: 0.9});
    // Retuned in place, not re-attached: a second filter would stack.
    expect(applyEffectToActor).toHaveBeenCalledTimes(1);
    expect(applied.remove).not.toHaveBeenCalled();
  });

  it('leaves an unchanged effect alone, frame after frame', () => {
    // The common case, and it must stay cheap: values that have not moved must
    // not rewrite uniforms sixty times a second.
    const object = gameObject();
    const values = {a: 0.1};
    registry.reconcile(scene, object, [tuned('effects/ripple', values)]);
    const applied = vi.mocked(applyEffectToActor).mock.results[0].value;

    registry.reconcile(scene, object, [tuned('effects/ripple', {...values})]);
    registry.reconcile(scene, object, [tuned('effects/ripple', {...values})]);

    expect(applied.setValues).not.toHaveBeenCalled();
  });

  it('pushes changed values onto a world effect too', () => {
    // Which is where the bug was actually seen — `add effect … to the world`.
    const view = camera();
    registry.reconcileCamera(scene, view, [
      tuned('effects/underwater', {a: 1}),
    ]);
    const applied = vi.mocked(applyEffectToWorld).mock.results[0].value;

    registry.reconcileCamera(scene, view, [
      tuned('effects/underwater', {a: 2}),
    ]);

    expect(applied.setValues).toHaveBeenCalledWith({a: 2});
    expect(applyEffectToWorld).toHaveBeenCalledTimes(1);
  });

  it('attaches an effect the actor has gained', () => {
    const object = gameObject();

    registry.reconcile(scene, object, [spec('effects/ripple')]);

    expect(applyEffectToActor).toHaveBeenCalledTimes(1);
  });

  it('does not attach the same effect twice across frames', () => {
    // The reason the registry tracks what is live: Phaser would happily stack a
    // second filter, and the actor would ripple twice as hard every frame.
    const object = gameObject();
    const effects = [spec('effects/ripple')];

    registry.reconcile(scene, object, effects);
    registry.reconcile(scene, object, effects);
    registry.reconcile(scene, object, effects);

    expect(applyEffectToActor).toHaveBeenCalledTimes(1);
  });

  it('detaches an effect the actor has lost', () => {
    const object = gameObject();
    registry.reconcile(scene, object, [spec('effects/ripple')]);

    registry.reconcile(scene, object, []);

    expect(removeOf(0)).toHaveBeenCalledTimes(1);
  });

  it('re-attaches after a removal', () => {
    const object = gameObject();
    const effects = [spec('effects/ripple')];

    registry.reconcile(scene, object, effects);
    registry.reconcile(scene, object, []);
    registry.reconcile(scene, object, effects);

    expect(applyEffectToActor).toHaveBeenCalledTimes(2);
  });

  it('keeps one effect while removing another', () => {
    const object = gameObject();
    registry.reconcile(scene, object, [
      spec('effects/ripple'),
      spec('effects/glow'),
    ]);

    registry.reconcile(scene, object, [spec('effects/ripple')]);

    // The glow (second attach) goes; the ripple stays attached, not re-added.
    expect(removeOf(1)).toHaveBeenCalledTimes(1);
    expect(removeOf(0)).not.toHaveBeenCalled();
    expect(applyEffectToActor).toHaveBeenCalledTimes(2);
  });

  it('puts attached filters in the order of a reordered list', () => {
    const object = gameObject();
    registry.reconcile(scene, object, [
      spec('effects/ripple'),
      spec('effects/glow'),
    ]);
    const reattachOf = (call: number) =>
      vi.mocked(applyEffectToActor).mock.results[call].value.reattach;
    const moved: string[] = [];
    reattachOf(0).mockImplementation(() => moved.push('ripple'));
    reattachOf(1).mockImplementation(() => moved.push('glow'));

    registry.reconcile(scene, object, [
      spec('effects/glow'),
      spec('effects/ripple'),
    ]);
    expect(moved).toEqual(['glow', 'ripple']);

    registry.reconcile(scene, object, [
      spec('effects/glow'),
      spec('effects/ripple'),
    ]);
    expect(moved).toHaveLength(2);
    expect(applyEffectToActor).toHaveBeenCalledTimes(2);
  });

  it('does nothing for an actor with no effects and none attached', () => {
    // The overwhelmingly common case, every frame, for every actor.
    registry.reconcile(scene, gameObject(), []);

    expect(registerEffect).not.toHaveBeenCalled();
    expect(applyEffectToActor).not.toHaveBeenCalled();
  });

  it('compiles and registers one render node per effect, not per actor', () => {
    // Twenty actors wearing one ripple should upload one shader program.
    registry.reconcile(scene, gameObject(), [spec('effects/ripple')]);
    registry.reconcile(scene, gameObject(), [spec('effects/ripple')]);

    expect(registerEffect).toHaveBeenCalledTimes(1);
    expect(applyEffectToActor).toHaveBeenCalledTimes(2);
  });

  it('tracks objects independently', () => {
    const first = gameObject();
    const second = gameObject();
    registry.reconcile(scene, first, [spec('effects/ripple')]);
    registry.reconcile(scene, second, [spec('effects/ripple')]);

    registry.reconcile(scene, first, []);

    expect(removeOf(0)).toHaveBeenCalledTimes(1);
    expect(removeOf(1)).not.toHaveBeenCalled();
  });

  it('reports a graph that will not compile, and draws the actor anyway', () => {
    registry.reconcile(scene, gameObject(), [spec('effects/bad', 'Broken')]);

    expect(errors).toEqual([
      'effects/bad.effect: Nothing is connected to the Output yet.',
    ]);
    expect(applyEffectToActor).not.toHaveBeenCalled();
  });

  it('reports a broken effect once, not once per frame', () => {
    // Called every frame for every actor wearing it; without the failure being
    // remembered the console would fill with the same sentence.
    const effects = [spec('effects/bad', 'Broken')];
    const object = gameObject();

    registry.reconcile(scene, object, effects);
    registry.reconcile(scene, object, effects);
    registry.reconcile(scene, gameObject(), effects);

    expect(errors).toHaveLength(1);
  });

  describe('the camera', () => {
    const camera = () => ({}) as never;

    it('attaches a viewport effect to the camera, not to an object', () => {
      // An actor's effect filters its own pixels; a world's filters everything
      // the camera drew. Different call, same bookkeeping.
      registry.reconcileCamera(scene, camera(), [spec('effects/underwater')]);

      expect(applyEffectToWorld).toHaveBeenCalledTimes(1);
      expect(applyEffectToActor).not.toHaveBeenCalled();
    });

    it('does not re-attach across frames', () => {
      const view = camera();
      const effects = [spec('effects/underwater')];

      registry.reconcileCamera(scene, view, effects);
      registry.reconcileCamera(scene, view, effects);

      expect(applyEffectToWorld).toHaveBeenCalledTimes(1);
    });

    it('detaches one the world has dropped', () => {
      const view = camera();
      registry.reconcileCamera(scene, view, [spec('effects/underwater')]);

      registry.reconcileCamera(scene, view, []);

      expect(
        vi.mocked(applyEffectToWorld).mock.results[0].value.remove,
      ).toHaveBeenCalledTimes(1);
    });

    it('shares the compiled shader with an actor using the same effect', () => {
      // Keyed by path, so one program serves both surfaces.
      registry.reconcileCamera(scene, camera(), [spec('effects/ripple')]);
      registry.reconcile(scene, gameObject(), [spec('effects/ripple')]);

      expect(registerEffect).toHaveBeenCalledTimes(1);
    });
  });

  describe('a live shader swap', () => {
    /** The same effect at the same path, carrying a different graph object. */
    const edited = (path: string) =>
      ({
        path,
        document: {name: 'Ripple', edited: true},
      }) as unknown as AppliedEffectSpec;

    it('swaps the shader when the graph changed, without re-registering', () => {
      // Phaser throws if a render node name is registered twice, so an edit has
      // to replace the program on the node that is already there.
      const object = gameObject();
      registry.reconcile(scene, object, [spec('effects/ripple')]);

      registry.reconcile(scene, object, [edited('effects/ripple')]);

      expect(updateEffect).toHaveBeenCalledTimes(1);
      expect(registerEffect).toHaveBeenCalledTimes(1);
    });

    it('does not detach and re-attach the filter', () => {
      // The point of swapping in place: the filter keeps drawing, so the game
      // never blinks.
      const object = gameObject();
      registry.reconcile(scene, object, [spec('effects/ripple')]);

      registry.reconcile(scene, object, [edited('effects/ripple')]);

      expect(applyEffectToActor).toHaveBeenCalledTimes(1);
      expect(removeOf(0)).not.toHaveBeenCalled();
    });

    it('rebuilds the uniform values of every attached filter', () => {
      // A new graph may declare different parameters; the old value map is
      // keyed for the old ones.
      const first = gameObject();
      const second = gameObject();
      registry.reconcile(scene, first, [spec('effects/ripple')]);
      registry.reconcile(scene, second, [spec('effects/ripple')]);

      registry.reconcile(scene, first, [edited('effects/ripple')]);

      expect(buildUniformValues).toHaveBeenCalledTimes(2);
    });

    it('rebuilds each filter from its own settings, not the editor’s', () => {
      // Two actors wearing one effect at different settings; the edit arrives
      // through one of them.
      const first = gameObject();
      const second = gameObject();
      registry.reconcile(scene, first, [
        tuned('effects/ripple', {strength: 1}),
      ]);
      registry.reconcile(scene, second, [
        tuned('effects/ripple', {strength: 9}),
      ]);
      vi.mocked(buildUniformValues).mockClear();

      registry.reconcile(scene, first, [
        {...edited('effects/ripple'), values: {strength: 1}},
      ]);

      expect(
        vi.mocked(buildUniformValues).mock.calls.map(([, values]) => values),
      ).toEqual([{strength: 1}, {strength: 9}]);
    });

    it('forgets a filter once it is detached', () => {
      const first = gameObject();
      const second = gameObject();
      registry.reconcile(scene, first, [spec('effects/ripple')]);
      registry.reconcile(scene, second, [spec('effects/ripple')]);
      registry.reconcile(scene, second, []);
      vi.mocked(buildUniformValues).mockClear();

      registry.reconcile(scene, first, [edited('effects/ripple')]);

      expect(buildUniformValues).toHaveBeenCalledTimes(1);
    });

    it('does nothing when the graph object is unchanged', () => {
      // Compared by identity: the engine replaces the whole spec on an edit, so
      // the same object means the same graph, every frame, for free.
      const object = gameObject();
      const effects = [spec('effects/ripple')];

      registry.reconcile(scene, object, effects);
      registry.reconcile(scene, object, effects);

      expect(updateEffect).not.toHaveBeenCalled();
    });

    it('keeps the previous shader when the new graph will not compile', () => {
      // Half-finished edits are normal while authoring; blanking the effect
      // would punish the learner for one, and the editor already shows them
      // the error.
      const object = gameObject();
      registry.reconcile(scene, object, [spec('effects/ripple')]);

      registry.reconcile(scene, object, [spec('effects/ripple', 'Broken')]);

      expect(updateEffect).not.toHaveBeenCalled();
      expect(removeOf(0)).not.toHaveBeenCalled();
      expect(errors).toHaveLength(1);
    });

    it('reports again if a repaired effect breaks a second time', () => {
      const object = gameObject();
      registry.reconcile(scene, object, [spec('effects/ripple', 'Broken')]);
      expect(errors).toHaveLength(1);

      // Repaired…
      registry.reconcile(scene, object, [edited('effects/ripple')]);
      // …then broken again. Without clearing the remembered failure this
      // second break would be swallowed.
      registry.reconcile(scene, object, [spec('effects/ripple', 'Broken')]);

      expect(errors).toHaveLength(2);
    });
  });

  describe('for a viewer who asks for less motion', () => {
    let clock: number;
    const doc = (motion?: string) => ({motion}) as never;
    const spec = (path: string, motion?: string, plays = 0) => ({
      path,
      document: doc(motion),
      plays,
    });

    beforeEach(() => {
      clock = 0;
      registry = new EffectRegistry(
        phaser,
        message => errors.push(message),
        () => true,
        () => clock,
      );
    });

    it('does not draw an effect that moves, and draws one that does not', () => {
      const object = gameObject();
      registry.reconcile(scene, object, [
        spec('effects/rain', 'moves'),
        spec('effects/glow'),
      ]);
      expect(applyEffectToActor).toHaveBeenCalledTimes(1);
    });

    it('draws a transition’s calmer form in its place', () => {
      const calmer = {name: 'Iris Close, calmer'};
      registry.reconcile(scene, gameObject(), [
        {path: 'stock/effects/irisClose', document: {calmer} as never},
      ]);
      expect(vi.mocked(compileEffect)).toHaveBeenLastCalledWith(calmer);
    });

    it('draws a flash at most once a second', () => {
      const one = gameObject();
      const other = gameObject();
      registry.reconcile(scene, one, [spec('effects/flash', 'flashes', 1)]);
      clock = 300;
      registry.reconcile(scene, other, [spec('effects/flash', 'flashes', 1)]);
      expect(applyEffectToActor).toHaveBeenCalledTimes(1);
      // The same play is not let through later for having waited.
      clock = 1500;
      registry.reconcile(scene, other, [spec('effects/flash', 'flashes', 1)]);
      expect(applyEffectToActor).toHaveBeenCalledTimes(1);
      registry.reconcile(scene, other, [spec('effects/flash', 'flashes', 2)]);
      expect(applyEffectToActor).toHaveBeenCalledTimes(2);
    });
  });
});
