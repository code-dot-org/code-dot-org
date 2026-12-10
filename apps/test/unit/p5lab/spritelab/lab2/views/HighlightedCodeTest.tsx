import {render, screen} from '@testing-library/react';
import React from 'react';

import HighlightedCode from '@cdo/apps/p5lab/spritelab/lab2/views/HighlightedCode';

const CODE = `// Start here.
makeSprite("hero", 3);
if (true) {
  say('hi');
}
`;

describe('HighlightedCode', () => {
  it('keeps every character of the code', () => {
    const {container} = render(<HighlightedCode code={CODE} />);
    expect(container.textContent).toBe(CODE);
  });

  it('gives keywords, strings, numbers, booleans and comments their tok- classes', () => {
    render(<HighlightedCode code={CODE} />);
    const classOf = (text: string) => screen.getByText(text).className;
    expect(classOf('if')).toBe('tok-keyword');
    expect(classOf('"hero"')).toBe('tok-string');
    expect(classOf("'hi'")).toBe('tok-string');
    expect(classOf('3')).toBe('tok-number');
    expect(classOf('true')).toBe('tok-bool');
    expect(classOf('// Start here.')).toBe('tok-comment');
  });

  it('shows code that does not parse', () => {
    const broken = 'makeSprite("hero';
    const {container} = render(<HighlightedCode code={broken} />);
    expect(container.textContent).toBe(broken);
  });
});
