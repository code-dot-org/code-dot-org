// Compiles prompt templates kept in Langfuse. Langfuse's own variables have
// no conditionals, so templates mark optional blocks with [[ ]] sections:
// Langfuse's editor rejects any {{ }} that is not a bare name.

export type PromptVariables = {[name: string]: string};

/** A template that cannot be compiled: a bad tag, or a missing variable. */
export class PromptTemplateError extends Error {
  constructor(message: string) {
    super(message);
    // Under the ES5 build target the instance would keep Error's prototype.
    Object.setPrototypeOf(this, new.target.prototype);
    this.name = 'PromptTemplateError';
  }
}

type Node =
  | string
  | {variable: string}
  | {section: string; inverted: boolean; children: Node[]};

interface Tag {
  kind: '' | '#' | '^' | '/';
  name: string;
  from: number;
  to: number;
}

const TAG = /\{\{(.*?)\}\}|\[\[(.*?)\]\]/g;
// Names as Langfuse's editor accepts them: a letter, then letters and underscores.
const VARIABLE_BODY = /^\s*([A-Za-z][A-Za-z_]*)\s*$/;
const SECTION_BODY = /^\s*([#^/])\s*([A-Za-z][A-Za-z_]*)\s*$/;

/**
 * Compiles a template:
 *
 * - `{{name}}` inserts the value.
 * - `[[#name]]…[[/name]]` keeps its body when the value is non-empty.
 * - `[[^name]]…[[/name]]` keeps its body when the value is empty.
 *
 * Sections nest when their names differ. A line holding only a section tag
 * is removed with its newline. Values are inserted as-is and never scanned
 * for tags. Throws PromptTemplateError on any tag it does not know, an
 * unbalanced section, or a variable not in `variables`.
 */
export function compilePrompt(
  template: string,
  variables: PromptVariables
): string {
  return render(parse(template), variables);
}

function parse(template: string): Node[] {
  const root: Node[] = [];
  const open: {name: string; children: Node[]}[] = [{name: '', children: root}];
  let position = 0;
  for (const tag of scanTags(template)) {
    const {children} = open[open.length - 1];
    if (tag.from > position) children.push(template.slice(position, tag.from));
    position = tag.to;
    if (tag.kind === '') {
      children.push({variable: tag.name});
    } else if (tag.kind === '/') {
      if (open.length === 1 || open[open.length - 1].name !== tag.name) {
        throw new PromptTemplateError(`unexpected [[/${tag.name}]]`);
      }
      open.pop();
    } else {
      if (open.some(section => section.name === tag.name)) {
        throw new PromptTemplateError(
          `[[${tag.kind}${tag.name}]] nests itself`
        );
      }
      const section: Node = {
        section: tag.name,
        inverted: tag.kind === '^',
        children: [],
      };
      children.push(section);
      open.push({name: tag.name, children: section.children});
    }
  }
  if (open.length > 1) {
    throw new PromptTemplateError(
      `[[#${open[open.length - 1].name}]] is never closed`
    );
  }
  if (template.length > position) root.push(template.slice(position));
  return root;
}

function scanTags(template: string): Tag[] {
  return Array.from(template.matchAll(TAG), match => {
    const isSection = match[2] !== undefined;
    const body = isSection
      ? SECTION_BODY.exec(match[2])
      : VARIABLE_BODY.exec(match[1]);
    if (!body) throw new PromptTemplateError(`unknown tag ${match[0]}`);
    const kind = (isSection ? body[1] : '') as Tag['kind'];
    const name = isSection ? body[2] : body[1];
    let from = match.index ?? 0;
    let to = from + match[0].length;
    if (kind !== '') {
      const lineStart = template.lastIndexOf('\n', from - 1) + 1;
      const newline = template.indexOf('\n', to);
      const lineEnd = newline === -1 ? template.length : newline;
      const standalone =
        !template.slice(lineStart, from).trim() &&
        !template.slice(to, lineEnd).trim();
      if (standalone) {
        from = lineStart;
        to = newline === -1 ? lineEnd : newline + 1;
      }
    }
    return {kind, name, from, to};
  });
}

function render(nodes: Node[], variables: PromptVariables): string {
  return nodes
    .map(node => {
      if (typeof node === 'string') return node;
      if ('variable' in node) return valueOf(node.variable, variables);
      const shown = valueOf(node.section, variables) !== '';
      return shown !== node.inverted ? render(node.children, variables) : '';
    })
    .join('');
}

function valueOf(name: string, variables: PromptVariables): string {
  if (!Object.prototype.hasOwnProperty.call(variables, name)) {
    throw new PromptTemplateError(`no value for {{${name}}}`);
  }
  return variables[name];
}
