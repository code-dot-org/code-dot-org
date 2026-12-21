import setPersona from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/setPersona';

describe('spritelab2_setPersona', () => {
  it('sets the persona to the plugged-in text', () => {
    const javascript = {valueToCode: () => "'a grumpy wizard'"};
    expect(setPersona.generator({} as never, javascript as never)).toBe(
      "setPersona('a grumpy wizard');\n"
    );
  });

  it('falls back to an empty persona when none is plugged in', () => {
    const javascript = {valueToCode: () => ''};
    expect(setPersona.generator({} as never, javascript as never)).toBe(
      "setPersona('');\n"
    );
  });
});
