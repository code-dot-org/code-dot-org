import {blockTypesIn} from '@cdo/apps/p5lab/spritelab/lab2/blockCatalog';
import {getCompleteToolboxDefinition} from '@cdo/apps/p5lab/spritelab/lab2/blockly/toolbox/completeToolbox';
import {
  CURATED_POOL,
  SUPPORTED_SHARED_BLOCK_TYPES,
} from '@cdo/apps/p5lab/spritelab/lab2/blockly/toolbox/supportedSharedBlocks';
import {applyToolboxAdditions} from '@cdo/apps/p5lab/spritelab/lab2/blockly/toolbox/toolboxAdditions';
import {ToolboxInfo} from '@cdo/apps/p5lab/spritelab/lab2/blockly/toolbox/types';

// The supported half of the curated pool, as installCustomBlocks would
// report it.
const POOL = {Pool: [...SUPPORTED_SHARED_BLOCK_TYPES]};

const fromCuratedPool = (...types: string[]) =>
  Object.fromEntries(types.map(type => [type, CURATED_POOL]));

const POOL_POOLS = fromCuratedPool(...SUPPORTED_SHARED_BLOCK_TYPES);

function offeredTypes(forToolboxEditing: boolean): Set<string> {
  return new Set(
    blockTypesIn(
      getCompleteToolboxDefinition(POOL, POOL_POOLS, forToolboxEditing).contents
    )
  );
}

describe('getCompleteToolboxDefinition', () => {
  // Platform and Story are injected rather than authored, so nothing else
  // keeps their blocks in the complete toolbox.
  it('offers every block the injected categories use', () => {
    const bare: ToolboxInfo = {
      kind: 'categoryToolbox',
      contents: [{kind: 'category', name: 'Sprites', contents: []}],
    };
    const injected = blockTypesIn(applyToolboxAdditions(bare).contents);
    expect(injected.length).toBeGreaterThan(0);

    const offered = offeredTypes(false);
    expect(injected.filter(type => !offered.has(type))).toEqual([]);
  });

  it("ends the start mode Variables flyout with the pool's blocks", () => {
    const variables = getCompleteToolboxDefinition(
      {Variables: ['gamelab_showVariable', 'gamelab_hideVariable']},
      fromCuratedPool('gamelab_showVariable', 'gamelab_hideVariable'),
      false
    ).contents.find(entry => 'custom' in entry && entry.custom === 'VARIABLE');

    expect(variables).toMatchObject({
      contents: [
        {kind: 'block', type: 'gamelab_showVariable'},
        {kind: 'block', type: 'gamelab_hideVariable'},
      ],
    });
  });

  it('leaves unsupported blocks of the curated pool out', () => {
    const offered = getCompleteToolboxDefinition(
      {Experimental: ['gamelab_setupScoreboard'], ...POOL},
      {...POOL_POOLS, ...fromCuratedPool('gamelab_setupScoreboard')},
      false
    );
    expect(blockTypesIn(offered.contents)).not.toContain(
      'gamelab_setupScoreboard'
    );
  });

  it('offers another pool in full', () => {
    const offered = getCompleteToolboxDefinition(
      {Sprites: ['GameDev_setVelocity'], ...POOL},
      {...POOL_POOLS, GameDev_setVelocity: 'GameDev'},
      false
    );
    expect(blockTypesIn(offered.contents)).toContain('GameDev_setVelocity');
  });
});
