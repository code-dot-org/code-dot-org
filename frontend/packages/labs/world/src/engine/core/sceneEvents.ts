// The World's own event for its scene, which no rule owns: `when a scene starts`.

import type {GameEvent} from './types';

/**
 * Raised each time the World loads a scene by its id: the first at the start,
 * and every `start scene`, `start the next scene` and `restart the current scene`.
 * Queued like every event, so its handlers find the scene's actors placed. The
 * scene's id is its value.
 */
export const SceneStartsEvent: GameEvent = {
  id: 'world:sceneLoads',
  name: 'a scene loads',
  ownerId: 'world',
};
