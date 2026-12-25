import category from '@cdo/apps/blockly/blockDefinitions/category';
import custom_category from '@cdo/apps/blockly/blockDefinitions/custom_category';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';

import addConstraint from './addConstraint';
import addContext from './addContext';
import askAi from './askAi';
import askAiWithChoices from './askAiWithChoices';
import beginsBehavior from './beginsBehavior';
import burst from './burst';
import clearMemory from './clearMemory';
import {clickedSprite, touchedSprite} from './eventSprites';
import goToScene from './goToScene';
import makePlatformBlocks from './makePlatformBlocks';
import makePlatformPlayer from './makePlatformPlayer';
import makeSpriteAtGrid from './makeSpriteAtGrid';
import makeSpriteAtPosition from './makeSpriteAtPosition';
import movingLeft from './movingLeft';
import movingWithArrowKeys from './movingWithArrowKeys';
import patrollingLeftRight from './patrollingLeftRight';
import placeholder from './placeholder';
import playMusic from './playMusic';
import playSound from './playSound';
import playSoundEffect from './playSoundEffect';
import restartScene from './restartScene';
import setAsPlatformPlayer from './setAsPlatformPlayer';
import setAsPlatformPlayer2 from './setAsPlatformPlayer2';
import setCameraZoom from './setCameraZoom';
import setOutputFormat from './setOutputFormat';
import setPersona from './setPersona';
import setPlatformGravityDirection from './setPlatformGravityDirection';
import setPlatformJumpHeight from './setPlatformJumpHeight';
import setSystemPrompt from './setSystemPrompt';
import setWeather from './setWeather';
import showTitle from './showTitle';
import spriteSayValue from './spriteSayValue';
import textContains from './textContains';
import thePlayer from './thePlayer';
import thePlayer2 from './thePlayer2';
import turnOnMemory from './turnOnMemory';
import whenPlayer from './whenPlayer';
import whenRun from './whenRun';

// Lab-owned blocks, defined client-side rather than in the DB block pool. A
// block whose runtime half is interpreted code exports it as helperCode.
const labBlockDefinitions: {
  definition: BlockJson;
  generator: GeneratorFunction;
  helperCode?: string;
}[] = [
  goToScene,
  playMusic,
  playSound,
  playSoundEffect,
  whenRun,
  whenPlayer,
  restartScene,
  movingLeft,
  movingWithArrowKeys,
  patrollingLeftRight,
  beginsBehavior,
  makePlatformPlayer,
  makeSpriteAtGrid,
  makeSpriteAtPosition,
  makePlatformBlocks,
  setPlatformJumpHeight,
  setPlatformGravityDirection,
  setAsPlatformPlayer,
  setAsPlatformPlayer2,
  setCameraZoom,
  setWeather,
  burst,
  showTitle,
  spriteSayValue,
  textContains,
  thePlayer,
  thePlayer2,
  touchedSprite,
  clickedSprite,
  askAi,
  askAiWithChoices,
  setSystemPrompt,
  setPersona,
  addContext,
  setOutputFormat,
  addConstraint,
  turnOnMemory,
  clearMemory,
  placeholder,
  // Toolbox edit mode's category marker blocks.
  category,
  custom_category,
];

export default labBlockDefinitions;

// The interpreted runtime half, prepended to user code by the engine (shaped
// like level sharedBlocks entries — P5Lab reads .helperCode off each).
export const SPRITELAB2_HELPER_CODE = labBlockDefinitions
  .filter(({helperCode}) => helperCode)
  .map(({helperCode}) => ({helperCode}));
