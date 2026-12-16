import {
  CURATED_POOL,
  filterToSupportedSharedBlocks,
} from '@cdo/apps/p5lab/spritelab/lab2/blockly/toolbox/supportedSharedBlocks';

const fromCuratedPool = (...types: string[]) =>
  Object.fromEntries(types.map(type => [type, CURATED_POOL]));

describe('filterToSupportedSharedBlocks', () => {
  it('keeps supported blocks in pool order', () => {
    expect(
      filterToSupportedSharedBlocks(
        {
          Sprites: [
            'gamelab_spriteSay',
            'gamelab_glideTo',
            'gamelab_moveForward',
          ],
        },
        fromCuratedPool(
          'gamelab_spriteSay',
          'gamelab_glideTo',
          'gamelab_moveForward'
        )
      )
    ).toEqual({Sprites: ['gamelab_spriteSay', 'gamelab_moveForward']});
  });

  it('drops a category whose blocks are all unsupported', () => {
    expect(
      filterToSupportedSharedBlocks(
        {
          Experimental: ['gamelab_setupScoreboard', 'gamelab_startFollowing'],
          Events: ['gamelab_atTime'],
        },
        fromCuratedPool(
          'gamelab_setupScoreboard',
          'gamelab_startFollowing',
          'gamelab_atTime'
        )
      )
    ).toEqual({Events: ['gamelab_atTime']});
  });

  it('keeps every block from another pool', () => {
    expect(
      filterToSupportedSharedBlocks(
        {Sprites: ['GameDev_setVelocity', 'GameDev_gravity']},
        {GameDev_setVelocity: 'GameDev', GameDev_gravity: 'GameDev'}
      )
    ).toEqual({Sprites: ['GameDev_setVelocity', 'GameDev_gravity']});
  });

  it('filters the curated pool only, within one category', () => {
    expect(
      filterToSupportedSharedBlocks(
        {
          Sprites: [
            'gamelab_glideTo',
            'gamelab_moveForward',
            'GameDev_setVelocity',
          ],
        },
        {
          gamelab_glideTo: CURATED_POOL,
          gamelab_moveForward: CURATED_POOL,
          GameDev_setVelocity: 'GameDev',
        }
      )
    ).toEqual({Sprites: ['gamelab_moveForward', 'GameDev_setVelocity']});
  });

  it('keeps a block whose pool is unknown', () => {
    expect(
      filterToSupportedSharedBlocks(
        {Sprites: ['gamelab_glideTo', 'mystery_block']},
        fromCuratedPool('gamelab_glideTo')
      )
    ).toEqual({Sprites: ['mystery_block']});
  });
});
