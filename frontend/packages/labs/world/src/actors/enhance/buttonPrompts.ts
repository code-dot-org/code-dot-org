// The game's button prompts (specs/ACTION_PROMPTS.md): the action key shown
// over a lever or a pad when the player could use it. On unless the game says
// otherwise, so the ability is the one that turns them off.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {gamepadLayout} from '../../preview/gamepadLayout';
import {projectFiles} from '../../runtime/projectFiles';

import type {Enhancement, EnhanceTarget} from './enhancements';
import {editScreen, screenAt} from './screenPatch';

const SETTER = 'world_set_Input_ShowsButtonPromptsProperty';

const without = (source: MultiFileSource, target: EnhanceTarget) =>
  editScreen(source, target, screen =>
    screen.rules?.some(one => one.setter === SETTER)
      ? {...screen, rules: screen.rules.filter(one => one.setter !== SETTER)}
      : screen,
  );

export const hidesButtonPromptsEnhancement: Enhancement = {
  id: 'hides-button-prompts',
  subject: 'game',
  name: 'Hides button prompts',
  brings: [],
  description:
    'Shows no key over a lever or a pad when the player could use it. The gamepad still lights its button.',
  // Only in a game with something to prompt for.
  offered: source => Boolean(gamepadLayout(projectFiles(source))?.action),
  applied: (source, target) =>
    Boolean(
      screenAt(source, target)?.rules?.some(
        one => one.setter === SETTER && one.value === 'false',
      ),
    ),
  apply: (source, target) =>
    editScreen(without(source, target), target, screen => ({
      ...screen,
      rules: [
        ...(screen.rules ?? []),
        {setter: SETTER, type: 'boolean', value: 'false'},
      ],
    })),
  remove: without,
};
