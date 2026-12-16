import spriteSayValue from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/spriteSayValue';

// The block's runtime half is interpreted ES5 source, so the tests run the
// shipped string against a stubbed spriteSay.
function sayWith(speech: unknown): unknown {
  let said: unknown;
  new Function(
    'spriteSay',
    `${spriteSayValue.helperCode}\nreturn spriteSayValue;`
  )((_sprite: unknown, text: unknown) => {
    said = text;
  })({}, speech);
  return said;
}

describe('spritelab2_spriteSayValue', () => {
  it('calls spriteSayValue with the sprite and the plugged-in speech', () => {
    const javascript = {
      valueToCode: (_block: unknown, name: string) =>
        name === 'SPRITE' ? "{costume: 'cat'}" : 'answer',
    };
    expect(spriteSayValue.generator({} as never, javascript as never)).toBe(
      "spriteSayValue({costume: 'cat'}, answer);\n"
    );
  });

  it('falls back to any sprite and empty speech for empty sockets', () => {
    const javascript = {valueToCode: () => ''};
    expect(spriteSayValue.generator({} as never, javascript as never)).toBe(
      "spriteSayValue({}, '');\n"
    );
  });

  it('says a value as the text it prints as', () => {
    expect(sayWith('hello')).toBe('hello');
    expect(sayWith(42)).toBe('42');
  });

  it('says nothing rather than "undefined" for a variable never set', () => {
    expect(sayWith(undefined)).toBe('');
    expect(sayWith(null)).toBe('');
  });
});
