import spriteSayValue from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/spriteSayValue';

function generate(spriteCode: string, speechCode: string): string {
  const javascript = {
    valueToCode: (_block: unknown, name: string) =>
      name === 'SPRITE' ? spriteCode : speechCode,
  };
  return spriteSayValue.generator({} as never, javascript as never) as string;
}

// The generated code is interpreted ES5, so the tests run it with a stubbed
// spriteSay and whatever else the speech expression names.
function say(
  speechCode: string,
  globals: Record<string, unknown> = {}
): unknown {
  let said: unknown;
  const names = Object.keys(globals);
  new Function('spriteSay', ...names, generate('{}', speechCode))(
    (_sprite: unknown, text: unknown) => {
      said = text;
    },
    ...names.map(name => globals[name])
  );
  return said;
}

describe('spritelab2_spriteSayValue', () => {
  it('says the sprite and the speech plugged in', () => {
    expect(generate("{costume: 'cat'}", 'answer')).toBe(
      "spriteSay({costume: 'cat'}, [answer].join(''));\n"
    );
  });

  it('falls back to any sprite and empty speech for empty sockets', () => {
    const javascript = {valueToCode: () => ''};
    expect(spriteSayValue.generator({} as never, javascript as never)).toBe(
      "spriteSay({}, [''].join(''));\n"
    );
  });

  it('says a value as the text it prints as', () => {
    expect(say("'hello'")).toBe('hello');
    expect(say('42')).toBe('42');
    expect(say('0')).toBe('0');
  });

  it('says nothing rather than "undefined" for a variable never set', () => {
    expect(say('undefined')).toBe('');
    expect(say('null')).toBe('');
  });

  it('reads the speech socket once', () => {
    let calls = 0;
    expect(say('next()', {next: () => ++calls})).toBe('1');
    expect(calls).toBe(1);
  });
});
