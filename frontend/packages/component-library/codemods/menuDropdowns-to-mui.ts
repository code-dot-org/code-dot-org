/**
 * Codemod: move `CustomDropdown`, `ActionDropdown`, `CheckboxDropdown` and
 * `IconDropdown` consumers onto their Mui wrappers.
 *
 * The wrappers take the legacy props unchanged, so only imports and
 * `jest.mock`, `vi.mock` and `doMock` factories are rewritten; local names,
 * JSX and references such as `find(ActionDropdown)` stay as written.
 * Idempotent. `SimpleDropdown`, `MuiSimpleDropdown` and `dropdownColors` are
 * left alone. Enzyme string selectors and module shapes it cannot rewrite are
 * reported per file for hand work.
 *
 * Import shapes, for '@code-dot-org/component-library/dropdown' (D) and its
 * '/actionDropdown', '/checkboxDropdown' and '/iconDropdown' subpaths (S), and
 * the package's own '@/dropdown…' forms, with X one of the four:
 *   import {X} from D                 -> import {MuiX as X} from D
 *   import {X as L} from D            -> import {MuiX as L} from D
 *   import L from S, {default as L}   -> import {MuiX as L} from S
 *   {XProps} from D or S              -> {MuiXProps as XProps}
 *   {XOption} from S                  -> {MuiXOption as XOption}
 * A local name of MuiX takes no `as`. A default-only import merges into
 * another named import of the same kind (value or type) from the same source.
 * `import type` and inline `type` modifiers are kept. See "Codemod (menu
 * family)" in src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md.
 *
 *   cd frontend/packages/component-library
 *   TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/menuDropdowns-to-mui.ts \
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

const COMPONENTS = [
  'CustomDropdown',
  'ActionDropdown',
  'CheckboxDropdown',
  'IconDropdown',
];

const ENTRY_RENAMES: Record<string, string> = Object.fromEntries(
  COMPONENTS.flatMap(name => [
    [name, `Mui${name}`],
    [`${name}Props`, `Mui${name}Props`],
  ]),
);

const subpathRenames = (name: string): Record<string, string> => ({
  default: `Mui${name}`,
  [`${name}Props`]: `Mui${name}Props`,
  [`${name}Option`]: `Mui${name}Option`,
});

const SUBPATHS: Record<string, string> = {
  actionDropdown: 'ActionDropdown',
  checkboxDropdown: 'CheckboxDropdown',
  iconDropdown: 'IconDropdown',
};

const RENAMES_BY_SOURCE: Record<string, Record<string, string>> = {
  '@code-dot-org/component-library/dropdown': ENTRY_RENAMES,
  '@/dropdown': ENTRY_RENAMES,
  ...Object.fromEntries(
    Object.entries(SUBPATHS).flatMap(([folder, name]) => [
      [
        `@code-dot-org/component-library/dropdown/${folder}`,
        subpathRenames(name),
      ],
      [`@/dropdown/${folder}`, subpathRenames(name)],
    ]),
  ),
};

// Mock keys are the value exports only.
const MOCK_KEYS_BY_SOURCE: Record<
  string,
  Record<string, string>
> = Object.fromEntries(
  Object.entries(RENAMES_BY_SOURCE).map(([source, renames]) => [
    source,
    Object.fromEntries(
      Object.entries(renames).filter(([from]) => !/(Props|Option)$/.test(from)),
    ),
  ]),
);

const DISPLAY_NAMES: Record<string, string> = Object.fromEntries(
  COMPONENTS.map(name => [name, `Mui${name}`]),
);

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

const isSource = (source: string | undefined): source is string =>
  !!source && source in RENAMES_BY_SOURCE;

const isValueImport = (decl: ImportDeclaration) =>
  !decl.importKind || decl.importKind === 'value';

// A new node, not an edited one: recast patches a shorthand specifier's shared source span and drops the alias.
function specifier(j: JSCodeshift, imported: string, local: string) {
  return imported === local
    ? j.importSpecifier(j.identifier(imported))
    : j.importSpecifier(j.identifier(imported), j.identifier(local));
}

function renameSpecifiers(
  j: JSCodeshift,
  decl: ImportDeclaration,
  renames: Record<string, string>,
): boolean {
  let renamed = false;
  decl.specifiers = (decl.specifiers ?? []).map(spec => {
    const imported =
      spec.type === 'ImportSpecifier' ? nameOf(spec.imported) : undefined;
    if (!imported || !(imported in renames)) return spec;
    const next = specifier(j, renames[imported], spec.local?.name ?? imported);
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

  // Enzyme matches a string selector against the display name, which gains the Mui prefix.
  // A test does not import the component it finds, so a match may be another component.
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
        `.${method}('${selector}'): if it targets the component-library ${selector}, use '${DISPLAY_NAMES[selector]}'.`,
      );
    }
  });

  const sourceImports = root
    .find(j.ImportDeclaration)
    .filter(path => isSource(stringOf(path.value.source)));

  // Transforms 1-4: named, type and default imports, from the entry point, the subpaths and the package alias.
  sourceImports.forEach(path => {
    const decl = path.value;
    const source = stringOf(decl.source) as string;
    const renames = RENAMES_BY_SOURCE[source];
    if (
      (decl.specifiers ?? []).some(s => s.type === 'ImportNamespaceSpecifier')
    ) {
      report(decl, 'namespace import; switch its members by hand.');
      return;
    }
    if (renameSpecifiers(j, decl, renames)) changed = true;

    const specifiers = decl.specifiers ?? [];
    const defaultSpec = specifiers.find(
      s => s.type === 'ImportDefaultSpecifier',
    );
    // The entry point has no default export; only a subpath's is rewritten.
    if (!defaultSpec || !('default' in renames)) return;
    const named = specifier(
      j,
      renames.default,
      defaultSpec.local?.name ?? renames.default.replace(/^Mui/, ''),
    );
    const rest = specifiers.filter(s => s !== defaultSpec);
    changed = true;

    // A default-only import merges into another named import of the same kind and source, if one exists.
    const target =
      rest.length === 0
        ? sourceImports
            .filter(
              other =>
                other !== path &&
                stringOf(other.value.source) === source &&
                isValueImport(other.value) === isValueImport(decl) &&
                (other.value.specifiers ?? []).some(
                  s => s.type === 'ImportSpecifier',
                ),
            )
            .paths()[0]
        : undefined;
    if (!target) {
      decl.specifiers = [named, ...rest];
      return;
    }
    target.value.specifiers = [named, ...(target.value.specifiers ?? [])];
    const comments = (decl as {comments?: unknown[]}).comments;
    if (comments?.length) {
      const targetNode = target.value as {comments?: unknown[]};
      targetNode.comments = [...comments, ...(targetNode.comments ?? [])];
    }
    j(path).remove();
  });

  // Transform 5: jest and vitest mock factories that return an object literal.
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
      const source = stringOf(moduleName);
      if (!isSource(source) || !factory) return;
      const mockKeys = MOCK_KEYS_BY_SOURCE[source];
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
          'Mock factory does not return an object literal; add the Mui keys by hand.',
        );
        return;
      }
      const object = returned as ObjectExpression;
      const keys = new Set(object.properties.map(keyOf));
      const properties: Property[] = [];
      for (const property of object.properties) {
        properties.push(property);
        const key = keyOf(property);
        if (!key || !(key in mockKeys) || keys.has(mockKeys[key])) continue;
        if (
          property.type !== 'ObjectProperty' &&
          property.type !== 'Property'
        ) {
          report(
            property,
            `Mock key '${key}' is a method; add '${mockKeys[key]}' by hand.`,
          );
          continue;
        }
        // Copying an expression would build a second mock; a reference shares one.
        const valueType = (property.value as {type?: string}).type;
        if (valueType !== 'Identifier' && valueType !== 'MemberExpression') {
          report(
            property,
            `Mock key '${key}' is not a plain reference; add '${mockKeys[key]}' by hand, sharing its value.`,
          );
          continue;
        }
        properties.push(
          j.objectProperty(
            j.identifier(mockKeys[key]),
            property.value as Parameters<typeof j.objectProperty>[1],
          ),
        );
        keys.add(mockKeys[key]);
        changed = true;
      }
      object.properties = properties;
    });

  // Report only: shapes the transforms above do not reach.
  root
    .find(j.ExportAllDeclaration)
    .filter(path => isSource(stringOf(path.value.source)))
    .forEach(path =>
      report(
        path.value,
        're-export; point the menu dropdowns at their Mui names by hand.',
      ),
    );
  root
    .find(j.ExportNamedDeclaration)
    .filter(path => {
      const source = stringOf(path.value.source);
      return (
        isSource(source) &&
        (path.value.specifiers ?? []).some(
          spec => (nameOf(spec.local) ?? '') in RENAMES_BY_SOURCE[source],
        )
      );
    })
    .forEach(path =>
      report(
        path.value,
        're-export; point the menu dropdowns at their Mui names by hand.',
      ),
    );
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
        'require() or import() of a dropdown entry point; switch its members by hand.',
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
