function promptText(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

/**
 * The student's system prompt, written by the prompt blocks in layers. The
 * lines come out in a fixed order however the blocks ran:
 *
 *   <set system prompt text>
 *   PERSONA: ...
 *   CONTEXT: <label> <value>
 *   FORMAT: ...
 *   CONSTRAINT: ...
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
    this.context.set(promptText(label), promptText(value));
  }

  /** A rule already added is not added twice. */
  addConstraint(text: unknown): void {
    const rule = promptText(text);
    if (rule && !this.constraints.includes(rule)) {
      this.constraints.push(rule);
    }
  }

  get text(): string {
    const lines: string[] = [];
    if (this.systemPrompt) {
      lines.push(this.systemPrompt);
    }
    if (this.persona) {
      lines.push(`PERSONA: ${this.persona}`);
    }
    this.context.forEach((value, label) =>
      lines.push(`CONTEXT: ${label} ${value}`.trim())
    );
    if (this.format) {
      lines.push(`FORMAT: ${this.format}`);
    }
    this.constraints.forEach(rule => lines.push(`CONSTRAINT: ${rule}`));
    return lines.join('\n');
  }
}
