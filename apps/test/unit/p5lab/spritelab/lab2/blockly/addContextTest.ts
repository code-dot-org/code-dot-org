import addContext from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/addContext';

describe('spritelab2_addContext', () => {
  const block = {getFieldValue: () => 'score'};

  it('pairs the label field with the plugged-in value', () => {
    const javascript = {valueToCode: () => 'score'};
    expect(addContext.generator(block as never, javascript as never)).toBe(
      'addContext("score", score);\n'
    );
  });

  it('falls back to an empty value when none is plugged in', () => {
    const javascript = {valueToCode: () => ''};
    expect(addContext.generator(block as never, javascript as never)).toBe(
      'addContext("score", \'\');\n'
    );
  });

  it('escapes a label that would otherwise break the generated code', () => {
    const quoted = {getFieldValue: () => 'the "score"'};
    const javascript = {valueToCode: () => '1'};
    expect(addContext.generator(quoted as never, javascript as never)).toBe(
      'addContext("the \\"score\\"", 1);\n'
    );
  });
});
