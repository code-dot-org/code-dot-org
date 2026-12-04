// A trait track's key is the engine's own name for the property, so every
// one offered to the starter's Player is a property the running
// Player has (specs/ANIMATION_EDITOR_PLAN.md, step 3).

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {DEFAULT_PROJECT} from '../../../constants';
import {parseTrack} from '../../../engine/core/keyframes';
import {refFor} from '../../../runtime/fileIds';
import {projectFiles} from '../../../runtime/projectFiles';
import {actorDataOf} from '../../actorData';
import {actorTraitChoices} from '../actorEdits';
import {animationTracks} from '../animationTracks';

describe('the trait tracks an actor is offered', () => {
  it('each name a property the running actor has', async () => {
    const files = projectFiles(DEFAULT_PROJECT.source);
    const data = actorDataOf(files['actors/player.actor'])!;
    const choices = actorTraitChoices(files);
    const offered = animationTracks({
      effects: [],
      traits: (data.traits ?? []).flatMap(value =>
        choices.filter(choice => choice.value === value),
      ),
    }).filter(track => track.group === 'Traits');
    expect(offered.length).toBeGreaterThan(3);

    const {world} = await compileProject(files);
    const playerRef = refFor(files, 'actors/player');
    const player = [...world.actors].find(actor => actor.type === playerRef)!;
    const missing = offered.filter(track => {
      const ref = parseTrack(track.property);
      return ref.kind !== 'trait' || !world.propertyOn(player, ref.key);
    });
    expect(missing.map(track => track.name)).toEqual([]);
  });
});
