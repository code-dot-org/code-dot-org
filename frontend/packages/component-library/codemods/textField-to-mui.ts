/**
 * Codemod: move `@code-dot-org/component-library/textField` consumers off the
 * interim `MuiTextField` / `MuiTextFieldProps` names onto the plain ones, the
 * default export and `TextFieldProps`.
 *
 * The `Mui` names were the MUI wrapper's while the DSCO TextField shipped
 * beside it. The DSCO source is deleted and the wrapper is the default
 * export, so only imports and mock factories are rewritten. Default imports
 * already resolve to the wrapper and are left alone. Idempotent. Enzyme string
 * selectors and module shapes it cannot rewrite are reported per file for
 * hand work. See codemods/README.md.
 *
 * Import shapes:
 *   {MuiTextField as L}      -> import L from '<source>'
 *   {MuiTextField}           -> import TextField from '<source>'
 *   {MuiTextFieldProps as L} -> {TextFieldProps as L}
 *   {MuiTextFieldProps}      -> {TextFieldProps}
 * An unaliased local takes the plain name, and so do its references, unless
 * the file already uses that name; then it keeps the `Mui` name. The
 * package's own `@/textField` alias is rewritten the same way.
 *
 *   cd frontend/packages/component-library
 *   TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/textField-to-mui.ts \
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

const SOURCE = '@code-dot-org/component-library/textField';

// The package's own form stories import it by alias.
const SOURCES = new Set([SOURCE, '@/textField']);

const COMPONENT = 'MuiTextField';

// Interim name -> plain local; the component's plain export is `default`.
const PLAIN_LOCALS: Record<string, string> = {
  MuiTextField: 'TextField',
  MuiTextFieldProps: 'TextFieldProps',
};

const MOCKERS = new Set(['jest.mock', 'jest.doMock', 'vi.mock', 'vi.doMock']);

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

// The type part of a selector, as Enzyme matches it against the display name.
const MUI_SELECTOR = /(^|[\s>+~,(])MuiTextField(?![\w$])/;

type Located = {loc?: {start: {line: number}} | null};
type Property = ObjectExpression['properties'][number];
type Node = {type: string; [key: string]: unknown};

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

const valueNameOf = (property: Property): string | undefined => {
  const value = (property as {value?: {type?: string; name?: string}}).value;
  return value?.type === 'Identifier' ? value.name : undefined;
};

const isTypeOnly = (decl: ImportDeclaration, spec: unknown) =>
  decl.importKind === 'type' ||
  (spec as {importKind?: string}).importKind === 'type';

// Whether `name` appears as any identifier in the file, binding or not.
const isUsed = (j: JSCodeshift, root: Collection, name: string) =>
  root.find(j.Identifier, {name}).size() > 0 ||
  root.find(j.JSXIdentifier, {name}).size() > 0;

// Whether an identifier at this path names a variable, not a key or a member.
function isReference(path: ASTPath): boolean {
  const node = path.value;
  const parent = path.parent?.value as Node | undefined;
  if (!parent) return true;
  switch (parent.type) {
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
    case 'ExportSpecifier':
    case 'JSXAttribute':
      return false;
    case 'MemberExpression':
    case 'OptionalMemberExpression':
      return parent.object === node || Boolean(parent.computed);
    case 'JSXMemberExpression':
      return parent.object === node;
    case 'TSQualifiedName':
      return parent.left === node;
    case 'Property':
    case 'ObjectProperty':
    case 'ClassProperty':
    case 'ObjectMethod':
    case 'ClassMethod':
    case 'MethodDefinition':
    case 'TSPropertySignature':
    case 'TSMethodSignature':
      return parent.key !== node || Boolean(parent.computed);
    default:
      return true;
  }
}

// Whether this identifier declares a variable, parameter, class or type, not an import.
function isDeclaration(path: ASTPath): boolean {
  const node = path.value;
  const parent = path.parent?.value as Node | undefined;
  switch (parent?.type) {
    case 'VariableDeclarator':
    case 'ClassDeclaration':
    case 'ClassExpression':
    case 'TSTypeAliasDeclaration':
    case 'TSInterfaceDeclaration':
    case 'TSEnumDeclaration':
      return parent.id === node;
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return parent.id === node || (parent.params as unknown[]).includes(node);
    case 'AssignmentPattern':
      return parent.left === node;
    case 'CatchClause':
      return parent.param === node;
    case 'ArrayPattern':
    case 'RestElement':
    case 'TSTypeParameter':
      return true;
    case 'Property':
    case 'ObjectProperty':
      return (
        parent.value === node &&
        (path.parent?.parent?.value as Node | undefined)?.type ===
          'ObjectPattern'
      );
    default:
      return false;
  }
}

// Whether the file declares `name` again, which could shadow the import.
const isRedeclared = (j: JSCodeshift, root: Collection, name: string) =>
  root.find(j.Identifier, {name}).some(isDeclaration);

// Renames the import binding `from` to `to` at every reference; the caller has ruled out shadowing.
function renameReferences(
  j: JSCodeshift,
  root: Collection,
  from: string,
  to: string,
) {
  const rename = (path: ASTPath) => {
    if (!isReference(path)) return;
    const parent = path.parent?.value as Node | undefined;
    // A shorthand `{MuiTextField}` keeps its key and gains a value.
    if (
      parent &&
      (parent.type === 'ObjectProperty' || parent.type === 'Property') &&
      parent.shorthand
    ) {
      parent.shorthand = false;
      parent.key = j.identifier(from);
      parent.value = j.identifier(to);
      return;
    }
    (path.value as {name: string}).name = to;
  };
  root.find(j.Identifier, {name: from}).forEach(rename);
  root.find(j.JSXIdentifier, {name: from}).forEach(rename);
}

function transformer(file: FileInfo, api: API) {
  // tsx rejects `<T>x` casts, which are valid in .ts files.
  const j = api.jscodeshift.withParser(/\.ts$/.test(file.path) ? 'ts' : 'tsx');
  const root = j(file.source);
  const report = (node: Located, message: string) =>
    api.report(`line ${node.loc?.start.line ?? '?'}: ${message}`);
  let changed = false;

  // Enzyme matches a string selector against the display name, `TextField` again.
  root.find(j.CallExpression).forEach(path => {
    const {callee, arguments: args} = path.value;
    if (
      callee.type !== 'MemberExpression' &&
      callee.type !== 'OptionalMemberExpression'
    ) {
      return;
    }
    const method = nameOf(callee.property);
    const selector = stringOf(args[0]);
    if (
      method &&
      ENZYME_SELECTOR_METHODS.has(method) &&
      selector &&
      MUI_SELECTOR.test(selector)
    ) {
      report(
        path.value,
        `.${method}('${selector}'): the display name is TextField; use 'TextField' or the imported component.`,
      );
    }
  });

  const sourceImports = root
    .find(j.ImportDeclaration)
    .filter(path => SOURCES.has(stringOf(path.value.source) ?? ''));

  // Locals to rename after every import is rewritten, so the checks see the original file.
  const renames: [string, string][] = [];
  const plainLocal = (local: string) => {
    const plain = PLAIN_LOCALS[local];
    if (isUsed(j, root, plain) || isRedeclared(j, root, local))
      return undefined;
    renames.push([local, plain]);
    return plain;
  };

  sourceImports.forEach(path => {
    const decl = path.value;
    const specifiers = decl.specifiers ?? [];
    const namespace = specifiers.find(
      s => s.type === 'ImportNamespaceSpecifier',
    );
    if (namespace) {
      const ns = namespace.local?.name;
      const usesMui = Object.keys(PLAIN_LOCALS).some(
        name =>
          root
            .find(j.MemberExpression, {
              object: {name: ns},
              property: {name},
            })
            .size() > 0 ||
          root
            .find(j.TSQualifiedName, {left: {name: ns}, right: {name}})
            .size() > 0,
      );
      if (usesMui) {
        report(decl, `namespace import; switch ${ns}.Mui* members by hand.`);
      }
      return;
    }

    const next: typeof specifiers = [];
    let declChanged = false;
    let defaultSpecifier = specifiers.find(
      s => s.type === 'ImportDefaultSpecifier',
    );
    for (const spec of specifiers) {
      const imported =
        spec.type === 'ImportSpecifier' ? nameOf(spec.imported) : undefined;
      if (!imported || !(imported in PLAIN_LOCALS)) {
        next.push(spec);
        continue;
      }
      const local = spec.local?.name ?? imported;
      if (imported === COMPONENT) {
        if (isTypeOnly(decl, spec)) {
          report(
            decl,
            `type-only import of ${COMPONENT}; import the default export by hand.`,
          );
          next.push(spec);
          continue;
        }
        if (defaultSpecifier) {
          report(
            decl,
            `${COMPONENT} beside a default import; both are the same component now, so merge them by hand.`,
          );
          next.push(spec);
          continue;
        }
        const target = local === COMPONENT ? plainLocal(local) : local;
        if (!target) {
          report(
            decl,
            `kept the local name ${COMPONENT}: TextField is already used in this file, or ${COMPONENT} is declared again.`,
          );
        }
        defaultSpecifier = j.importDefaultSpecifier(
          j.identifier(target ?? local),
        );
        Object.assign(defaultSpecifier, {
          comments: (spec as {comments?: unknown[]}).comments,
        });
        declChanged = true;
        continue;
      }
      const plain = PLAIN_LOCALS[imported];
      const target = local === imported ? plainLocal(local) : local;
      if (!target) {
        report(
          decl,
          `kept the local name ${local}: ${plain} is already used in this file, or ${local} is declared again.`,
        );
      }
      // A new node, not an edited one: recast patches a shorthand specifier's shared source span and drops the alias.
      const renamed =
        (target ?? local) === plain
          ? j.importSpecifier(j.identifier(plain))
          : j.importSpecifier(
              j.identifier(plain),
              j.identifier(target ?? local),
            );
      Object.assign(renamed, {
        importKind: (spec as {importKind?: string}).importKind,
        comments: (spec as {comments?: unknown[]}).comments,
      });
      next.push(renamed);
      declChanged = true;
    }
    if (!declChanged) return;
    const named = next.filter(s => s.type !== 'ImportDefaultSpecifier');
    decl.specifiers = defaultSpecifier ? [defaultSpecifier, ...named] : named;
    changed = true;
  });

  for (const [from, to] of renames) renameReferences(j, root, from, to);

  // Mock factories that return an object literal: the MuiTextField key becomes `default`.
  root
    .find(j.CallExpression, {callee: {type: 'MemberExpression'}})
    .filter((path: ASTPath<CallExpression>) => {
      const callee = path.value.callee as {
        object?: {type?: string; name?: string};
        property?: {type?: string; name?: string};
      };
      return MOCKERS.has(`${callee.object?.name}.${callee.property?.name}`);
    })
    .forEach((path: ASTPath<CallExpression>) => {
      const [moduleName, factory] = path.value.arguments;
      if (!SOURCES.has(stringOf(moduleName) ?? '') || !factory) return;
      const isJest =
        (path.value.callee as {object?: {name?: string}}).object?.name ===
        'jest';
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
        if (j(factory).toSource().includes(COMPONENT)) {
          report(
            path.value,
            `Mock factory does not return an object literal; move its ${COMPONENT} to default by hand.`,
          );
        }
        return;
      }
      const object = returned as ObjectExpression;
      const mui = object.properties.find(p => keyOf(p) === COMPONENT);
      if (!mui) return;
      const plain = object.properties.find(p => keyOf(p) === 'default');
      if (plain) {
        const same =
          valueNameOf(mui) !== undefined &&
          valueNameOf(mui) === valueNameOf(plain);
        if (!same) {
          report(
            mui,
            `Mock has default and ${COMPONENT} with different values; keep one as default by hand.`,
          );
          return;
        }
        object.properties = object.properties.filter(p => p !== mui);
      } else if (mui.type === 'ObjectProperty' || mui.type === 'Property') {
        mui.key = j.identifier('default');
        (mui as {shorthand?: boolean}).shorthand = false;
      } else {
        report(mui, `Mock key ${COMPONENT} is a method; rename it by hand.`);
        return;
      }
      // Babel's interop reads `default` only from a module marked as ES.
      if (isJest && !object.properties.some(p => keyOf(p) === '__esModule')) {
        object.properties.unshift(
          j.objectProperty(j.identifier('__esModule'), j.booleanLiteral(true)),
        );
      }
      changed = true;
    });

  // Report only: shapes the transforms above do not reach.
  root
    .find(j.ExportNamedDeclaration)
    .filter(
      path =>
        SOURCES.has(stringOf(path.value.source) ?? '') &&
        (path.value.specifiers ?? []).some(
          s =>
            nameOf(s.local) !== undefined && nameOf(s.local)! in PLAIN_LOCALS,
        ),
    )
    .forEach(path =>
      report(
        path.value,
        're-export of a Mui name; point it at the plain one by hand.',
      ),
    );
  if (file.source.includes(COMPONENT)) {
    root
      .find(j.CallExpression)
      .filter(path => {
        const {callee, arguments: args} = path.value;
        const loads =
          callee.type === 'Import' ||
          (callee.type === 'Identifier' && callee.name === 'require');
        return loads && SOURCES.has(stringOf(args[0]) ?? '');
      })
      .forEach(path =>
        report(
          path.value,
          `require() or import() of the entry point; switch its ${COMPONENT} member to default by hand.`,
        ),
      );
  }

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
