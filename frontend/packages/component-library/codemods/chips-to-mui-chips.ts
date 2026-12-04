/**
 * Codemod: move `@code-dot-org/component-library/chips` consumers off the
 * `MuiChips` / `MuiChipsProps` names onto `Chips` / `ChipsProps`.
 *
 * The `Mui` names were the MUI wrapper's while the DSCO chips shipped beside
 * it. The DSCO source is deleted and the wrapper ships under the plain names
 * only, so only imports and `jest.mock` factories are rewritten; local names,
 * JSX and references stay as written. Default imports already resolve to the
 * wrapper and are left alone. Idempotent. Enzyme string selectors and module
 * shapes it cannot rewrite are reported per file for hand work. See
 * codemods/README.md.
 *
 *   cd frontend/packages/component-library
 *   TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/chips-to-mui-chips.ts \
 *     --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register [--dry --print] <paths...>
 */

import type {
  API,
  ASTPath,
  CallExpression,
  FileInfo,
  ImportDeclaration,
  JSCodeshift,
  ObjectExpression,
} from 'jscodeshift';

const SOURCE = '@code-dot-org/component-library/chips';

const RENAMES: Record<string, string> = {
  MuiChips: 'Chips',
  MuiChipsProps: 'ChipsProps',
};

const MOCK_KEYS: Record<string, string> = {
  MuiChips: 'Chips',
};

const MOCKERS = new Set(['jest.mock', 'jest.doMock', 'vi.mock', 'vi.doMock']);

const DISPLAY_NAMES: Record<string, string> = {
  MuiChips: 'Chips',
};

// Enzyme wrapper methods that take a selector as their first argument.
const ENZYME_SELECTOR_METHODS = new Set([
  'find',
  'filter',
  'closest',
  'children',
  'parents',
  'exists',
  'is',
  'not',
  'some',
  'every',
]);

type Located = {loc?: {start: {line: number}} | null};
type Property = ObjectExpression['properties'][number];

const stringOf = (node: unknown): string | undefined => {
  const n = node as {type?: string; value?: unknown};
  return (n?.type === 'StringLiteral' || n?.type === 'Literal') &&
    typeof n.value === 'string'
    ? n.value
    : undefined;
};

const nameOf = (node: unknown): string | undefined => {
  const n = node as {type?: string; name?: string};
  return n?.type === 'Identifier' ? n.name : stringOf(node);
};

const keyOf = (property: Property): string | undefined => {
  const {key, computed} = property as {key?: unknown; computed?: boolean};
  return computed ? undefined : nameOf(key);
};

const sharedIdentifier = (property: Property): string | undefined => {
  if (property.type !== 'ObjectProperty' && property.type !== 'Property') {
    return undefined;
  }
  const value = property.value as {type?: string; name?: string};
  return value.type === 'Identifier' ? value.name : undefined;
};

// A new node, not an edited one: recast patches a shorthand specifier's shared source span and drops the alias.
function renameSpecifiers(j: JSCodeshift, decl: ImportDeclaration): boolean {
  let renamed = false;
  decl.specifiers = (decl.specifiers ?? []).map(spec => {
    const imported =
      spec.type === 'ImportSpecifier' ? nameOf(spec.imported) : undefined;
    if (!imported || !(imported in RENAMES)) return spec;
    const next = j.importSpecifier(
      j.identifier(RENAMES[imported]),
      j.identifier(spec.local?.name ?? imported),
    );
    Object.assign(next, {
      importKind: (spec as {importKind?: string}).importKind,
      comments: (spec as {comments?: unknown[]}).comments,
    });
    renamed = true;
    return next;
  });
  return renamed;
}

function transformer(file: FileInfo, api: API) {
  // tsx rejects `<T>x` casts, which are valid in .ts files.
  const j = api.jscodeshift.withParser(/\.ts$/.test(file.path) ? 'ts' : 'tsx');
  const root = j(file.source);
  const report = (node: Located, message: string) =>
    api.report(`line ${node.loc?.start.line ?? '?'}: ${message}`);
  let changed = false;

  // The built wrapper is minified and has no display name, so a string selector naming it matches nothing.
  const reportSelector = (node: CallExpression) => {
    const {callee, arguments: args} = node;
    if (
      callee.type !== 'MemberExpression' &&
      callee.type !== 'OptionalMemberExpression'
    ) {
      return;
    }
    const method = nameOf(callee.property);
    const selector = stringOf(args[0]);
    const stale = Object.keys(DISPLAY_NAMES).find(name =>
      new RegExp(`(^|[\\s>+~,(])${name}(?![\\w-])`).test(selector ?? ''),
    );
    if (method && ENZYME_SELECTOR_METHODS.has(method) && stale) {
      report(
        node,
        `.${method}('${selector}') matches no display name; pass the imported ${DISPLAY_NAMES[stale]} component instead.`,
      );
    }
  };
  // Also visits optional calls (`w?.find(...)`): ast-types makes them CallExpression subtypes.
  root.find(j.CallExpression).forEach(path => reportSelector(path.value));

  // Transform 1: named imports from the entry point, values and types.
  root.find(j.ImportDeclaration, {source: {value: SOURCE}}).forEach(path => {
    const decl = path.value;
    if (
      (decl.specifiers ?? []).some(s => s.type === 'ImportNamespaceSpecifier')
    ) {
      report(decl, 'namespace import; check it for Mui members by hand.');
      return;
    }
    if (renameSpecifiers(j, decl)) changed = true;
  });

  // Transform 2: jest.mock, jest.doMock, vi.mock and vi.doMock factories that return an object literal.
  const mockerOf = ({callee}: CallExpression) =>
    callee.type === 'MemberExpression'
      ? `${nameOf(callee.object)}.${nameOf(callee.property)}`
      : '';
  root
    .find(j.CallExpression)
    .filter(path => MOCKERS.has(mockerOf(path.value)))
    .forEach((path: ASTPath<CallExpression>) => {
      const mocker = mockerOf(path.value);
      const [moduleName, factory] = path.value.arguments;
      if (stringOf(moduleName) !== SOURCE || !factory) return;
      let returned: unknown;
      if (
        factory.type === 'ArrowFunctionExpression' ||
        factory.type === 'FunctionExpression'
      ) {
        returned = factory.body;
        if (factory.body.type === 'BlockStatement') {
          const returns = factory.body.body.filter(
            statement => statement.type === 'ReturnStatement',
          );
          // A return inside a branch would go unpatched; a nested function's returns are its own.
          const allReturns = j(factory.body)
            .find(j.ReturnStatement)
            .filter(path => {
              for (let up = path.parent; up; up = up.parent) {
                if (j.Function.check(up.value)) return false;
              }
              return true;
            })
            .size();
          returned =
            returns.length === 1 &&
            allReturns === 1 &&
            returns[0].type === 'ReturnStatement'
              ? returns[0].argument
              : undefined;
        }
      }
      if ((returned as {type?: string})?.type !== 'ObjectExpression') {
        report(
          path.value,
          `${mocker} factory does not return one object literal; move its Mui keys by hand.`,
        );
        return;
      }
      const object = returned as ObjectExpression;
      const byKey = new Map<string, Property>();
      object.properties.forEach(property => {
        const key = keyOf(property);
        if (key) byKey.set(key, property);
      });
      const properties: Property[] = [];
      for (const property of object.properties) {
        const key = keyOf(property);
        if (!key || !(key in MOCK_KEYS)) {
          properties.push(property);
          continue;
        }
        const plain = MOCK_KEYS[key];
        const existing = byKey.get(plain);
        if (!existing) {
          Object.assign(property, {key: j.identifier(plain), shorthand: false});
          properties.push(property);
          changed = true;
        } else if (
          sharedIdentifier(property) &&
          sharedIdentifier(property) === sharedIdentifier(existing)
        ) {
          // Both keys name one binding, so they are one mock; two equal-looking calls are not.
          changed = true;
        } else {
          report(
            property,
            `${mocker} key '${key}' and its '${plain}' key are not one shared identifier; merge them by hand.`,
          );
          properties.push(property);
        }
      }
      object.properties = properties;
    });

  // Report only: shapes the transforms above do not reach.
  root
    .find(j.ExportNamedDeclaration)
    .filter(
      path =>
        stringOf(path.value.source) === SOURCE &&
        (path.value.specifiers ?? []).some(
          spec => (nameOf(spec.local) ?? '') in RENAMES,
        ),
    )
    .forEach(path =>
      report(
        path.value,
        're-export of a Mui name; point it at the plain name by hand.',
      ),
    );
  root
    .find(j.CallExpression)
    .filter(path => {
      const {callee, arguments: args} = path.value;
      const loads =
        callee.type === 'Import' ||
        (callee.type === 'Identifier' && callee.name === 'require');
      return loads && stringOf(args[0]) === SOURCE;
    })
    .forEach(path =>
      report(
        path.value,
        'require() or import() of the entry point; check it for Mui members by hand.',
      ),
    );

  return changed
    ? root.toSource({
        quote: 'single',
        objectCurlySpacing: false,
        trailingComma: true,
        lineTerminator: '\n',
      })
    : file.source;
}

export default transformer;
