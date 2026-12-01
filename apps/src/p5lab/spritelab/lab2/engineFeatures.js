import PlatformFeature from './platform/PlatformFeature';

/**
 * A feature is a part of the lab that original Sprite Lab does not have, kept
 * in its own folder. SpriteLab2Engine reaches a feature only through the
 * hooks below. Every hook is optional.
 *
 * Called on every feature:
 * - initForLevel(levelProperties): the level is known.
 * - startRun(library): a run begins with a new library. The place to add
 *   block commands and to wrap the library's functions.
 * - beforePaint(): this frame's behaviors and events have run, and the
 *   sprites are about to be painted.
 * - setPlayerObserver(observer): the audio's observer of the player, or
 *   null when no audio is listening.
 * - destroy(): the engine is going away.
 *
 * Questions, where the first feature to return something other than
 * undefined answers:
 * - ownsHelperLibrary(name): true for a helper library name that turns the
 *   feature on and loads no library.
 * - spritesTouch(sprite, target): whether the two touch, for "when touches".
 *   With no answer the stock overlap test decides.
 * - backgroundDim(): how much to dim the background, from 0 to 1.
 * - gravity(): the scene's gravity, in px/frame², negative for upward.
 * - solids(): {walls, bodies}, the boxes the weather lands on.
 * - airborne(sprite): whether the sprite is off its footing.
 * - atEdge(sprite, direction): whether the sprite stands over a drop on that
 *   side, 1 for right and -1 for left.
 * - burstOrigins(): a Map from sprite to the {x, y} its burst starts from,
 *   for sprites that burst from somewhere other than where they are.
 * - visibleWorld(): {x, y, width, height}, the part of the world on screen.
 *
 * A feature is constructed with the engine. It may use the engine's
 * `library`, `p5Wrapper` and captureFrameIfDue, and may call the engine's
 * onPlayerProgress and onControlsChange, which the view sets.
 */
export const createEngineFeatures = engine => [new PlatformFeature(engine)];
