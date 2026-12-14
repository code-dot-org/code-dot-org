// Only the GamelabJr pool is filtered: it predates this lab and most of its
// blocks have no lab2 equivalent, so its supported blocks are listed here.
// Every other pool is offered in full.

export const CURATED_POOL = 'GamelabJr';

export const SUPPORTED_SHARED_BLOCK_TYPES: ReadonlySet<string> = new Set([
  'gamelab_setBackground',
  'gamelab_setBackgroundImageAs',
  'gamelab_setForegroundEffect',
  'gamelab_setPrompt',
  'gamelab_setPromptWithChoices',

  'gamelab_allSpritesWithAnimation',
  'gamelab_destroy',
  'gamelab_makeBurst',
  'gamelab_makeNewSpriteAnon',
  'gamelab_makeSpritesGrid',
  'gamelab_moveBackward',
  'gamelab_moveForward',
  'gamelab_moveInDirection',
  'gamelab_setProp',
  'gamelab_spriteSay',
  'gamelab_spriteSayTime',

  'gamelab_location_picker',

  'gamelab_atTime',
  'gamelab_checkTouching',
  'gamelab_everyInterval',
  'gamelab_spriteClicked',
  'gamelab_whenPromptAnswered',

  'gamelab_addBehaviorSimple',

  'gamelab_hideVariable',
  'gamelab_showVariable',
]);

/** The category map with the curated pool's unsupported blocks removed; an
    empty category is dropped. A type whose pool is unknown counts as the
    curated pool's, so an unexpected name cannot widen the toolbox. */
export function filterToSupportedSharedBlocks(
  blocksByCategory: {[category: string]: string[]},
  poolByType: {[type: string]: string}
): {[category: string]: string[]} {
  const isOffered = (type: string) =>
    (poolByType[type] ?? CURATED_POOL) !== CURATED_POOL ||
    SUPPORTED_SHARED_BLOCK_TYPES.has(type);
  return Object.fromEntries(
    Object.entries(blocksByCategory)
      .map(([category, types]): [string, string[]] => [
        category,
        types.filter(isOffered),
      ])
      .filter(([, types]) => types.length > 0)
  );
}
