// "Ladder" — a way up that is not a jump: something a climber goes up and
// down, and stands on top of. The picture tiles vertically, so a column of
// ladders is one ladder (`appearance/stock`).
//
// BOTH TRAITS, as the jetpack lesson's ladder wears them: Can Be Climbed is
// the ladder, and Acts as Ground is its top, without which a climber at the
// top of the column would fall back down it.

import {actorDocument} from '../actorDocument';

/** The picture, and so the sprite the import must bring. */
export const LADDER_SPRITE = 'ladder';

export const ladderActor = actorDocument({
  name: 'Ladder',
  traits: ['Climbing#CanBeClimbedTrait', 'Gravity#ActsAsGroundTrait'],
  sprite: `${LADDER_SPRITE}.png`,
});
