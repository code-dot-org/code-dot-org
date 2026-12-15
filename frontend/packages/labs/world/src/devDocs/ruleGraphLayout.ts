// Where each stock rule sits in the reference page's dependency graph.
//
// Columns by depth, a rule to the right of everything it needs; within a
// column, rows ordered so a rule sits near what it needs and what needs it,
// which keeps the edges between columns from crossing more than they must.

export interface GraphNode {
  readonly id: string;
  readonly column: number;
  readonly row: number;
}

export interface GraphLayout {
  readonly nodes: ReadonlyMap<string, GraphNode>;
  readonly columns: number;
  /** The most rows any one column has. */
  readonly rows: number;
}

/** Sweeps of reordering, each one way and back. Four settles fifty rules. */
const SWEEPS = 4;

export function layoutRuleGraph(
  requires: Readonly<Record<string, readonly string[]>>,
): GraphLayout {
  const ids = Object.keys(requires).sort();
  const known = new Set(ids);
  const needs = (id: string) =>
    (requires[id] ?? []).filter(other => known.has(other) && other !== id);

  // Longest path from a rule needing nothing. A cycle, which a shelf should
  // never have, is cut where it is found rather than looping.
  const depth = new Map<string, number>();
  const visiting = new Set<string>();
  const depthOf = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) {
      return known;
    }
    if (visiting.has(id)) {
      return 0;
    }
    visiting.add(id);
    const deepest = Math.max(-1, ...needs(id).map(depthOf));
    visiting.delete(id);
    depth.set(id, deepest + 1);
    return deepest + 1;
  };
  ids.forEach(depthOf);

  const columnCount = Math.max(0, ...depth.values()) + 1;
  const columns: string[][] = Array.from({length: columnCount}, () => []);
  for (const id of ids) {
    columns[depth.get(id) ?? 0].push(id);
  }

  const neededBy = new Map<string, string[]>(ids.map(id => [id, []]));
  for (const id of ids) {
    for (const other of needs(id)) {
      neededBy.get(other)?.push(id);
    }
  }
  const rowOf = new Map<string, number>();
  const number = () =>
    columns.forEach(column => column.forEach((id, row) => rowOf.set(id, row)));
  number();
  /** The mean row of `of`, or where it already is when there are none. */
  const center = (id: string, of: readonly string[]) =>
    of.length
      ? of.reduce((sum, other) => sum + (rowOf.get(other) ?? 0), 0) / of.length
      : (rowOf.get(id) ?? 0);
  const order = (column: string[], by: (id: string) => readonly string[]) => {
    const at = new Map(column.map(id => [id, center(id, by(id))]));
    column.sort((a, b) => at.get(a)! - at.get(b)! || a.localeCompare(b));
  };
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    for (let at = 1; at < columnCount; at++) {
      order(columns[at], needs);
      number();
    }
    for (let at = columnCount - 2; at >= 0; at--) {
      order(columns[at], id => neededBy.get(id) ?? []);
      number();
    }
  }

  const nodes = new Map<string, GraphNode>();
  columns.forEach((column, at) =>
    column.forEach((id, row) => nodes.set(id, {id, column: at, row})),
  );
  return {
    nodes,
    columns: columnCount,
    rows: Math.max(0, ...columns.map(column => column.length)),
  };
}

/** Everything `id` needs, directly or through what it needs. */
export function allRequired(
  id: string,
  requires: Readonly<Record<string, readonly string[]>>,
): Set<string> {
  const all = new Set<string>();
  const visit = (one: string) => {
    for (const other of requires[one] ?? []) {
      if (!all.has(other) && other !== id) {
        all.add(other);
        visit(other);
      }
    }
  };
  visit(id);
  return all;
}
