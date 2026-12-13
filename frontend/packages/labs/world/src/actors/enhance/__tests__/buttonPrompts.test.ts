// The game's button prompts: the ability that turns them off, and the names
// the driver reads them by, which fail silently if wrong.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {MAIN_SCREEN_PATH} from '../../../mainWorld';
import {INPUT_SETTINGS} from '../../../runtime/driver/actionPrompts';
import {projectFiles} from '../../../runtime/projectFiles';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {hidesButtonPromptsEnhancement as hides} from '../buttonPrompts';
import {worksLeversEnhancement} from '../switches';

const GAME = {kind: 'game' as const, path: MAIN_SCREEN_PATH, name: 'The game'};
const PLAYER = {kind: 'actor' as const, path: 'actors/player', name: 'Player'};

const withPlayer = () =>
  importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!).source;

const settings = async (source: typeof EMPTY_APP_PROJECT) => {
  const {world} = await compileProject(projectFiles(source));
  return {
    key: world.ruleValue(INPUT_SETTINGS.rule, INPUT_SETTINGS.actionKey),
    shows: world.ruleValue(INPUT_SETTINGS.rule, INPUT_SETTINGS.showsPrompts),
  };
};

describe('hiding the button prompts', () => {
  it('is offered only to a game with something to prompt for', () => {
    expect(hides.offered!(withPlayer(), GAME)).toBe(false);
    const levers = worksLeversEnhancement.apply(withPlayer(), PLAYER);
    expect(hides.offered!(levers, GAME)).toBe(true);
  });

  it('reads the key and the setting the driver asks for, on until hidden', async () => {
    const levers = worksLeversEnhancement.apply(withPlayer(), PLAYER);
    expect(await settings(levers)).toEqual({key: 'e', shows: true});

    const hidden = hides.apply(levers, GAME);
    expect(hides.applied(hidden, GAME)).toBe(true);
    expect(await settings(hidden)).toEqual({key: 'e', shows: false});

    const shown = hides.remove!(hidden, GAME);
    expect(hides.applied(shown, GAME)).toBe(false);
    expect((await settings(shown)).shows).toBe(true);
  });
});
