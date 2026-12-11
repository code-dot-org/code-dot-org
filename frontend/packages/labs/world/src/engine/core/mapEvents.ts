// The World's own event for its map, which no rule owns: `when a map loads`.

import type {GameEvent} from './types';

/**
 * Raised each time the World loads a map by its id: the first at the start,
 * and every `load map`, `load the next map` and `reload the current map`.
 * Queued like every event, so its handlers find the map's actors placed. The
 * map's id is its value.
 */
export const WorldMapLoadsEvent: GameEvent = {
  id: 'world:mapLoads',
  name: 'a map loads',
  ownerId: 'world',
};
