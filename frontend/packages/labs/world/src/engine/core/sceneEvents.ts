// The World's own event for its scene, which no rule owns: `when a scene loads`.

import type {GameEvent} from './types';

/**
 * Raised each time the World loads a scene by its id: the first at the start,
 * and every `load scene`, `load the next scene` and `reload the current scene`.
 * Queued like every event, so its handlers find the scene's actors placed. The
 * scene's id is its value.
 */
export const WorldSceneLoadsEvent: GameEvent = {
  id: 'world:sceneLoads',
  name: 'a scene loads',
  ownerId: 'world',
};
