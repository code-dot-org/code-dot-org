// Standing a kind's demo game up, playing it and filming it. Shared by the
// test that says what happened in it and the recorder that films it, so a
// preview cannot go on showing what the game no longer does.

import {compileProject} from '../../__tests__/support/compileProject';
import {actorDemoFrame} from '../../actors/demos/record/stage';
import type {ActorDemo} from '../../actors/demos/types';
import {WORLD_SPACE_ID, type World} from '../../engine';
import type {GameKind} from '../../gameKind';
import type {Cell} from '../../rules/demos/record/strip';
import {DEMO_FPS} from '../../rules/demos/types';
import {projectFiles} from '../../runtime/projectFiles';

import {OPENING_DEMOS, openingDemoSource} from './openingDemos';

/** The filming the actor recorder does, at full size and of the level alone. */
const FILM = {shrink: 1, cast: [], seconds: 0} as unknown as ActorDemo;

export interface PlayedOpening {
  world: World;
  frames: Cell[][];
}

/** Compile the kind's demo game and play its script through. */
export async function playOpeningDemo(kind: GameKind): Promise<PlayedOpening> {
  const demo = OPENING_DEMOS[kind];
  const {world} = await compileProject(projectFiles(openingDemoSource(kind)));
  const frames: Cell[][] = [];
  const ticks = Math.round(demo.seconds * 60);
  const every = Math.round(60 / DEMO_FPS);
  for (let tick = 0; tick < ticks; tick++) {
    world.setInput(demo.keys(tick / 60));
    if (tick % every === 0) {
      frames.push(
        actorDemoFrame(
          kind,
          world,
          FILM,
          tick / 60,
          state => state.space === WORLD_SPACE_ID,
        ),
      );
    }
    world.tick(1 / 60);
  }
  return {world, frames};
}
