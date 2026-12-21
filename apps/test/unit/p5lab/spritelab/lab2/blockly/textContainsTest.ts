import textContains from '@cdo/apps/p5lab/spritelab/lab2/blockly/blockDefinitions/textContains';

// The block's runtime half is interpreted ES5 source, so the tests run the
// shipped string.
const contains = new Function(
  `${textContains.helperCode}\nreturn textContains;`
)() as (text: unknown, part: unknown) => boolean;

describe('spritelab2_textContains', () => {
  it('calls textContains with both plugged-in texts', () => {
    const javascript = {
      valueToCode: (_block: unknown, name: string) =>
        name === 'TEXT' ? "'a book'" : "'book'",
    };
    expect(textContains.generator({} as never, javascript as never)).toEqual([
      "textContains('a book', 'book')",
      expect.any(Number),
    ]);
  });

  it('falls back to empty text for an empty socket', () => {
    const javascript = {valueToCode: () => ''};
    expect(textContains.generator({} as never, javascript as never)).toEqual([
      "textContains('', '')",
      expect.any(Number),
    ]);
  });

  it('finds the text wherever it sits', () => {
    expect(contains('I want a book', 'book')).toBe(true);
    expect(contains('book club', 'book')).toBe(true);
    expect(contains('I want a map', 'book')).toBe(false);
  });

  it('matches capital letters exactly', () => {
    expect(contains('a Book', 'book')).toBe(false);
  });

  it('finds empty text in anything, including empty text', () => {
    expect(contains('anything', '')).toBe(true);
    expect(contains('', '')).toBe(true);
  });

  it('treats a missing value as empty text', () => {
    expect(contains(undefined, 'book')).toBe(false);
    expect(contains(null, '')).toBe(true);
  });

  it('compares numbers as the text they print as', () => {
    expect(contains(12345, 234)).toBe(true);
  });
});
