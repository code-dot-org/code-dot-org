// The generated JavaScript laid out for reading.
//
// What the generator writes is what the compiler runs, and it is not laid out:
// a handler's body starts at the left margin, and every import stands apart
// from the next. Formatting it for the panel alone leaves what runs untouched.
//
// Prettier, as the repository formats its own code, with the same settings
// (`@code-dot-org/lint-config/prettier`). Loaded the first time the panel
// formats anything, so a learner who never opens it never downloads it.

/** The repository's own settings, less its package.json plugin. */
const OPTIONS = {
  parser: 'babel',
  singleQuote: true,
  bracketSpacing: false,
  arrowParens: 'avoid',
} as const;

/**
 * The module's imports gathered into one block at its top. The generator
 * writes each as a definition of its own, a blank line apart, and Blockly's
 * variable declarations come before them; an import is hoisted, so where it
 * is written changes nothing about what runs.
 */
export function gatherImports(code: string): string {
  const lines = code.split('\n');
  const imports = lines.filter(line => /^import .*;$/.test(line));
  if (!imports.length) {
    return code;
  }
  const rest = lines.filter(line => !/^import .*;$/.test(line));
  return `${imports.join('\n')}\n\n${rest.join('\n')}`;
}

/** The code formatted, or as it was when it will not parse. */
export async function formatGenerated(code: string): Promise<string> {
  try {
    const [prettier, babel, estree] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/babel'),
      import('prettier/plugins/estree'),
    ]);
    return await prettier.format(gatherImports(code), {
      ...OPTIONS,
      plugins: [babel.default ?? babel, estree.default ?? estree],
    });
  } catch {
    return code;
  }
}
