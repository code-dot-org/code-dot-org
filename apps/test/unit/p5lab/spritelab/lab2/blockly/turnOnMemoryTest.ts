import turnOnMemory from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/turnOnMemory';

describe('spritelab2_turnOnMemory', () => {
  it('passes the exchange count along as a number', () => {
    const block = {getFieldValue: () => '2'};
    expect(turnOnMemory.generator(block as never, {} as never)).toBe(
      'turnOnMemory(2);\n'
    );
  });
});
