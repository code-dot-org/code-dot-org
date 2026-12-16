function promptText(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

/**
 * What the student's prompt blocks said, split by what the model should do
 * with it: directions to follow, and facts about the game to draw on.
 */
export interface StudentPrompt {
  /** The student's own words, then PERSONA, FORMAT and CONSTRAINT lines. */
  instructions?: string;
  /**
   * One `label = value` line per fact, in the order the labels arrived. A
   * label whose value is empty states nothing, and is left out.
   */
  facts?: string;
  /**
   * The shape the student asked for, repeated from the FORMAT line so the
   * answer's own markup can be left alone when they asked for some.
   */
  format?: string;
}

/**
 * The student's prompt, written by the prompt blocks in layers. The lines
 * come out in a fixed order however the blocks ran:
 *
 *   instructions: <set system prompt text>
 *                 PERSONA: ...
 *                 FORMAT: ...
 *                 CONSTRAINT: ...
 *   facts:        <label> = <value>
 */
export class PromptLayers {
  private systemPrompt = '';
  private persona = '';
  private format = '';
  private readonly context = new Map<string, string>();
  private readonly constraints: string[] = [];

  setSystemPrompt(text: unknown): void {
    this.systemPrompt = promptText(text);
  }

  setPersona(text: unknown): void {
    this.persona = promptText(text);
  }

  setOutputFormat(text: unknown): void {
    this.format = promptText(text);
  }

  /** A label used again keeps its place and takes the new value. */
  addContext(label: unknown, value: unknown): void {
    this.context.set(promptText(label).trim(), promptText(value).trim());
  }

  /** A rule already added is not added twice. */
  addConstraint(text: unknown): void {
    const rule = promptText(text);
    if (rule && !this.constraints.includes(rule)) {
      this.constraints.push(rule);
    }
  }

  get prompt(): StudentPrompt {
    const instructions: string[] = [];
    if (this.systemPrompt) {
      instructions.push(this.systemPrompt);
    }
    if (this.persona) {
      instructions.push(`PERSONA: ${this.persona}`);
    }
    if (this.format) {
      instructions.push(`FORMAT: ${this.format}`);
    }
    this.constraints.forEach(rule => instructions.push(`CONSTRAINT: ${rule}`));

    // A label with nothing against it states no fact.
    const facts: string[] = [];
    this.context.forEach((value, label) => {
      if (value) {
        facts.push(`${label} = ${value}`);
      }
    });

    return {
      instructions: instructions.join('\n'),
      facts: facts.join('\n'),
      format: this.format,
    };
  }
}
