import clearMemory from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/clearMemory';

describe('spritelab2_clearMemory', () => {
  it('clears the memory', () => {
    expect(clearMemory.generator({} as never, {} as never)).toBe(
      'clearMemory();\n'
    );
  });
});
