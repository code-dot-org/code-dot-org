/**
 * Codemod: move `SimpleDropdown` consumers off the `MuiSimpleDropdown` and
 * `MuiSimpleDropdownProps` names onto `SimpleDropdown` and
 * `SimpleDropdownProps`.
 *
 * The `Mui` names were the MUI wrapper's while the DSCO SimpleDropdown shipped
 * beside it. The DSCO source is deleted and the wrapper ships under the plain
 * names only, so a plain name or the subpath's default already resolves to it
 * and is left alone. Only imports and `jest.mock`, `vi.mock` and `doMock`
 * factories are rewritten. Idempotent. The menu family's specifiers
 * (`MuiActionDropdown`, `CheckboxDropdown`, ...) are left alone. Enzyme string
 * selectors and module shapes it cannot rewrite are reported per file for hand
 * work.
 *
 * Import shapes, for '@code-dot-org/component-library/dropdown', its
 * 'simpleDropdown' subpath, and the package's own '@/dropdown' and
 * '@/dropdown/simpleDropdown':
 *   {MuiSimpleDropdown as SimpleDropdown} -> {SimpleDropdown}
 *   {MuiSimpleDropdown as L}              -> {SimpleDropdown as L}
 *   {MuiSimpleDropdown}                   -> {SimpleDropdown}, with the file's references renamed
 * and the same for `MuiSimpleDropdownProps`. An unaliased name keeps its local
 * name (`{SimpleDropdown as MuiSimpleDropdown}`, reported) when the plain name
 * is already in the file, a nested scope rebinds the `Mui` one, or the file
 * exports it (`export {MuiSimpleDropdown}`). `import type`
 * and inline `type` modifiers are kept. See
 * src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md.
 *
 *   cd frontend/packages/component-library
 *   TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/simpleDropdown-to-mui.ts \
 *     --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register [--dry --print] <paths...>
 */

import type {
  API,
  ASTPath,
  CallExpression,
  Collection,
  FileInfo,
  ImportDeclaration,
  JSCodeshift,
  ObjectExpression,
} from 'jscodeshift';

const SOURCES = new Set([
  '@code-dot-org/component-library/dropdown',
  '@/dropdown',
  '@code-dot-org/component-library/dropdown/simpleDropdown',
  '@/dropdown/simpleDropdown',
]);

const RENAMES: Record<string, string> = {
  MuiSimpleDropdown: 'SimpleDropdown',
  MuiSimpleDropdownProps: 'SimpleDropdownProps',
};

const MOCK_KEYS: Record<string, string> = {
  MuiSimpleDropdown: 'SimpleDropdown',
};

const DISPLAY_NAMES: Record<string, string> = {
  MuiSimpleDropdown: 'SimpleDropdown',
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
type Node = {type?: string; [key: string]: unknown};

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

const isSource = (source: string | undefined): source is string =>
  !!source && SOURCES.has(source);

// Where an identifier names a property, attribute or import, not a binding.
function isReference(path: ASTPath): boolean {
  const node = path.value;
  const parent = path.parent?.value as Node | undefined;
  if (!parent) return false;
  switch (parent.type) {
    case 'MemberExpression':
    case 'OptionalMemberExpression':
      return parent.object === node || !!parent.computed;
    case 'Property':
    case 'ObjectProperty':
    case 'ClassProperty':
    case 'ClassPrivateProperty':
    case 'MethodDefinition':
    case 'ClassMethod':
    case 'ObjectMethod':
    case 'TSPropertySignature':
    case 'TSMethodSignature':
      return parent.key !== node || !!parent.computed;
    case 'JSXMemberExpression':
      return parent.object === node;
    case 'TSQualifiedName':
      return parent.left === node;
    case 'JSXAttribute':
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
    case 'ExportSpecifier':
      return false;
    default:
      return true;
  }
}

function identifiersNamed(j: JSCodeshift, root: Collection, name?: string) {
  const filter = name === undefined ? undefined : {name};
  return [
    ...root.find(j.Identifier, filter).paths(),
    ...root.find(j.JSXIdentifier, filter).paths(),
  ] as ASTPath[];
}

// Renames the module-level `from` binding's references to `to`, or returns false and renames nothing.
function renameBinding(
  j: JSCodeshift,
  root: Collection,
  from: string,
  to: string,
  namesBefore: Set<string>,
): boolean {
  if (namesBefore.has(to)) return false;
  // `export {Mui}` publishes the name; renaming it would change the module's exports.
  const exported = root
    .find(j.ExportNamedDeclaration, {source: null})
    .some(path =>
      (path.value.specifiers ?? []).some(
        spec => nameOf((spec as {local?: unknown}).local) === from,
      ),
    );
  if (exported) return false;
  const references = identifiersNamed(j, root, from).filter(isReference);
  const program = root.find(j.Program).paths()[0]?.scope;
  const shadowed = references.some(path => {
    const parent = path.parent?.value as Node;
    // `{Mui}` shorthand would need its key kept; leave the file to a person.
    if (parent?.shorthand) return true;
    const scope = (path as {scope?: {lookup(name: string): unknown}}).scope;
    const owner = scope?.lookup(from);
    return !!owner && owner !== program;
  });
  if (shadowed) return false;
  references.forEach(path => {
    (path.value as {name: string}).name = to;
  });
  return true;
}

// A new node, not an edited one: recast patches a shorthand specifier's shared source span and drops the alias.
function specifier(j: JSCodeshift, imported: string, local: string) {
  return imported === local
    ? j.importSpecifier(j.identifier(imported))
    : j.importSpecifier(j.identifier(imported), j.identifier(local));
}

function transformer(file: FileInfo, api: API) {
  // tsx rejects `<T>x` casts, which are valid in .ts files.
  const j = api.jscodeshift.withParser(/\.ts$/.test(file.path) ? 'ts' : 'tsx');
  const root = j(file.source);
  const report = (node: Located, message: string) =>
    api.report(`line ${node.loc?.start.line ?? '?'}: ${message}`);
  const sourceOf = (node: unknown) =>
    j(node as Parameters<typeof j>[0]).toSource();
  let changed = false;

  // Enzyme matches a string selector against the display name, which is SimpleDropdown again.
  root.find(j.CallExpression).forEach(path => {
    const {callee, arguments: args} = path.value;
    if (callee.type !== 'MemberExpression') return;
    const method = nameOf(callee.property);
    const selector = stringOf(args[0]);
    if (
      method &&
      ENZYME_SELECTOR_METHODS.has(method) &&
      selector &&
      selector in DISPLAY_NAMES
    ) {
      report(
        path.value,
        `.${method}('${selector}') matches a display name that no longer exists; pass the imported component.`,
      );
    }
  });

  // Every name in the file as written, so a rename to a plain name cannot capture one.
  const namesBefore = new Set(
    identifiersNamed(j, root).map(path => (path.value as {name: string}).name),
  );

  // Transform 1: named imports, values and types, from the entry point, the subpath and the package alias.
  const unaliased: {decl: ImportDeclaration; local: string}[] = [];
  root
    .find(j.ImportDeclaration)
    .filter(path => isSource(stringOf(path.value.source)))
    .forEach(path => {
      const decl = path.value;
      if (
        (decl.specifiers ?? []).some(s => s.type === 'ImportNamespaceSpecifier')
      ) {
        report(decl, 'namespace import; check it for Mui members by hand.');
        return;
      }
      decl.specifiers = (decl.specifiers ?? []).map(spec => {
        const imported =
          spec.type === 'ImportSpecifier' ? nameOf(spec.imported) : undefined;
        if (!imported || !(imported in RENAMES)) return spec;
        const local = spec.local?.name ?? imported;
        const next = specifier(j, RENAMES[imported], local);
        Object.assign(next, {
          importKind: (spec as {importKind?: string}).importKind,
          comments: (spec as {comments?: unknown[]}).comments,
        });
        if (local === imported) unaliased.push({decl, local});
        changed = true;
        return next;
      });
    });

  // A `Mui` local name follows its import to the plain name where nothing else binds it.
  unaliased.forEach(({decl, local}) => {
    const plain = RENAMES[local];
    if (!renameBinding(j, root, local, plain, namesBefore)) {
      report(
        decl,
        `kept the local name ${local}; rename its references to ${plain} by hand, but if the file exports ${local}, alias the export instead so its importers keep working.`,
      );
      return;
    }
    decl.specifiers = (decl.specifiers ?? []).map(spec => {
      if (
        spec.type !== 'ImportSpecifier' ||
        nameOf(spec.imported) !== plain ||
        spec.local?.name !== local
      ) {
        return spec;
      }
      const next = specifier(j, plain, plain);
      Object.assign(next, {
        importKind: (spec as {importKind?: string}).importKind,
        comments: (spec as {comments?: unknown[]}).comments,
      });
      return next;
    });
  });

  // Transform 2: jest.mock, jest.doMock, vi.mock and vi.doMock factories that return an object literal.
  root
    .find(j.CallExpression, {callee: {type: 'MemberExpression'}})
    .filter((path: ASTPath<CallExpression>) => {
      const callee = path.value.callee as {
        object?: {type?: string; name?: string};
        property?: {type?: string; name?: string};
      };
      return (
        callee.object?.type === 'Identifier' &&
        ['jest', 'vi'].includes(callee.object.name ?? '') &&
        callee.property?.type === 'Identifier' &&
        ['mock', 'doMock'].includes(callee.property.name ?? '')
      );
    })
    .forEach((path: ASTPath<CallExpression>) => {
      const [moduleName, factory] = path.value.arguments;
      if (!isSource(stringOf(moduleName)) || !factory) return;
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
          returned =
            returns.length === 1 && returns[0].type === 'ReturnStatement'
              ? returns[0].argument
              : undefined;
        }
      }
      if ((returned as {type?: string})?.type !== 'ObjectExpression') {
        report(
          path.value,
          'Mock factory does not return an object literal; move its Mui keys by hand.',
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
        const isValue = (p: Property) =>
          p.type === 'ObjectProperty' || p.type === 'Property';
        if (!existing && isValue(property)) {
          Object.assign(property, {key: j.identifier(plain), shorthand: false});
          properties.push(property);
          changed = true;
        } else if (
          existing &&
          isValue(property) &&
          isValue(existing) &&
          sourceOf((property as {value: unknown}).value) ===
            sourceOf((existing as {value: unknown}).value)
        ) {
          // The plain key already holds the same value; the Mui key goes.
          changed = true;
        } else {
          report(
            property,
            `Mock key '${key}' is a method or differs from its '${plain}' key; merge them by hand.`,
          );
          properties.push(property);
        }
      }
      object.properties = properties;
    });

  // Report only: shapes the transforms above do not reach.
  for (const type of [j.ExportNamedDeclaration, j.ExportAllDeclaration]) {
    root
      .find(type)
      .filter(path => isSource(stringOf(path.value.source)))
      .forEach(path =>
        report(path.value, 're-export; check it for Mui names by hand.'),
      );
  }
  root
    .find(j.CallExpression)
    .filter(path => {
      const {callee, arguments: args} = path.value;
      const loads =
        callee.type === 'Import' ||
        (callee.type === 'Identifier' && callee.name === 'require');
      return loads && isSource(stringOf(args[0]));
    })
    .forEach(path =>
      report(
        path.value,
        'require() or import() of a dropdown entry point; check it for Mui names by hand.',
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
