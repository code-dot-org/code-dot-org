import turnOnMemory from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/turnOnMemory';

describe('spritelab2_turnOnMemory', () => {
  it('passes the message count along as a number', () => {
    const block = {getFieldValue: () => '4'};
    expect(turnOnMemory.generator(block as never, {} as never)).toBe(
      'turnOnMemory(4);\n'
    );
  });
});
