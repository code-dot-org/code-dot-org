import setOutputFormat from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/setOutputFormat';

describe('spritelab2_setOutputFormat', () => {
  it('sets the format to the plugged-in text', () => {
    const javascript = {valueToCode: () => "'one short sentence'"};
    expect(setOutputFormat.generator({} as never, javascript as never)).toBe(
      "setOutputFormat('one short sentence');\n"
    );
  });

  it('falls back to an empty format when none is plugged in', () => {
    const javascript = {valueToCode: () => ''};
    expect(setOutputFormat.generator({} as never, javascript as never)).toBe(
      "setOutputFormat('');\n"
    );
  });
});
