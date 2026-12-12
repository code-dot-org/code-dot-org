// The stock scenes: interface arrangements a project imports whole.
//
// A stock actor is one control; a stock scene is several of them arranged —
// a pause menu, a title screen, a dialog — which is what a learner reaches
// for (specs/UI_ACTORS.md, "The second axis"). Each is a `.scene` file plus the
// actors it places, and importing one walks that list the way importing an
// actor walks its rules (`scenes/importStockScene`).
//
// …and the world EVENTS it raises, which the import declares in the project's
// world, because a scene names the world's events and declares none of its own
// (specs/SCENE_EVENTS_PLAN.md).

import type {RaisedEvent} from '../declareEvents';

import {confirmScene} from './confirm';
import {pauseMenuScene} from './pauseMenu';

export interface StockScene {
  /** File stem this is imported as — `pauseMenu` becomes `scenes/pauseMenu.scene`. */
  id: string;
  name: string;
  /** One line on what it is, for the import dialog. */
  description: string;
  /** The stock actors the scene places, brought with it. */
  actors: readonly string[];
  /**
   * The world events it raises, which the import declares in the world.
   *
   * Said here as well as by the `emit` blocks inside the scene, because a
   * declaration needs the event's SIGNATURE — `a tab is chosen` carries a
   * value — and an `emit` block does not carry one. Two genuinely different
   * artifacts, so a test holds them in step (`stockScenes.test`), the way one
   * holds `actors` against what the scene places.
   */
  raises?: readonly RaisedEvent[];
  /** The `.scene` JSON, copied verbatim on import. */
  contents: string;
  /**
   * A SCREEN the game shows over what is there, rather than a scene: imported
   * into `screens/` as a `.screen` (specs/SCREEN_STACK_PLAN.md, step 5).
   */
  screen?: boolean;
}

export const STOCK_SCENES: readonly StockScene[] = [
  {
    id: 'pauseMenu',
    name: 'Pause Menu',
    description:
      'A screen that says PAUSED with a Resume and a Quit button. Show it when a key is pressed and “pause the game”; Resume goes back, and Quit says “quit” for the game to decide what that means.',
    actors: ['panel', 'label', 'button'],
    raises: [{name: 'quit'}],
    contents: pauseMenuScene,
    screen: true,
  },
  {
    id: 'confirm',
    name: 'Are You Sure?',
    description:
      'A question with two answers, over whatever is behind it. It covers what it is asking about, so nothing under it can be clicked while it is up, and it says “yes” or “no” for the project to act on.',
    actors: ['panel', 'label', 'button'],
    raises: [{name: 'yes'}, {name: 'no'}],
    contents: confirmScene,
    screen: true,
  },
];

export const stockSceneById = (id: string): StockScene | undefined =>
  STOCK_SCENES.find(scene => scene.id === id);
