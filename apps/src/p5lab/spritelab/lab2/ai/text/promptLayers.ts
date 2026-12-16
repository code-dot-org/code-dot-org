function promptText(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

export interface StudentPrompt {
  // The student's own words, then PERSONA, FORMAT and CONSTRAINT lines.
  instructions?: string;
  // One `label = value` line per fact, in the order the labels arrived. A
  // line missing either label or value gets skipped.
  facts?: string;
  // The format the student asked for.
  format?: string;
}

/**
 * The student's prompt, written by the prompt blocks in layers. The lines
 * are in a fixed order:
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

  addContext(label: unknown, value: unknown): void {
    // We replace the value for an existing label.
    this.context.set(promptText(label).trim(), promptText(value).trim());
  }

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

    const facts: string[] = [];
    this.context.forEach((value, label) => {
      if (label && value) {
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
