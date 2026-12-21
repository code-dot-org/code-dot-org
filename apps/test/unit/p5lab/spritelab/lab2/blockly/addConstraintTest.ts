import addConstraint from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/addConstraint';

describe('spritelab2_addConstraint', () => {
  it('adds the plugged-in rule', () => {
    const javascript = {valueToCode: () => "'Never mention cats.'"};
    expect(addConstraint.generator({} as never, javascript as never)).toBe(
      "addConstraint('Never mention cats.');\n"
    );
  });

  it('falls back to an empty rule when none is plugged in', () => {
    const javascript = {valueToCode: () => ''};
    expect(addConstraint.generator({} as never, javascript as never)).toBe(
      "addConstraint('');\n"
    );
  });
});
