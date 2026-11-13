// The generated JavaScript laid out for reading, and coloured.

import {render} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {formatGenerated} from '../formatCode';
import {highlightJavaScript} from '../highlightCode';

const GENERATED = `var key;

import * as WorldLab from 'world-lab';

import {JumpsTrait as Jumping_JumpsTrait} from "rules/jump";


const actor = new WorldLab.ActorBuilder({id: "Player", name: "Player"});
actor.on(Input_PressesEvent, (world, actor, eventValue) => {
  if (eventValue !== "space") return;
world.act(Jumping_MakeJumpAction, actor);
});
export default actor;
`;

describe('the generated code, formatted', () => {
  it('indents a handler’s body, and keeps the imports together', async () => {
    const code = await formatGenerated(GENERATED);
    expect(code).toContain('  world.act(Jumping_MakeJumpAction, actor);\n');
    // …one after another at the top, above Blockly's own declarations.
    expect(
      code.startsWith(
        "import * as WorldLab from 'world-lab';\nimport {JumpsTrait",
      ),
    ).toBe(true);
    expect(code).toContain('var key;');
    // The repository's own settings: single quotes, no spaces in braces.
    expect(code).toContain("{id: 'Player', name: 'Player'}");
  });

  it('is left as it was when it will not parse', async () => {
    expect(await formatGenerated('actor.on(')).toBe('actor.on(');
  });
});

describe('the generated code, coloured', () => {
  it('marks each token with what it is, and keeps every character', () => {
    const code = "const actor = 'Player'; // who\n";
    const {container} = render(<pre>{highlightJavaScript(code)}</pre>);
    expect(container.textContent).toBe(code);
    expect(container.querySelector('.tok-keyword')?.textContent).toBe('const');
    expect(container.querySelector('.tok-string')?.textContent).toBe(
      "'Player'",
    );
    expect(container.querySelector('.tok-comment')?.textContent).toBe('// who');
  });
});
