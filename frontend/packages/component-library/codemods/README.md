# Codemods

This directory contains automated code transformation scripts (codemods) for migrating code to use updated component APIs.

## Available Codemods

A component's codemod outlives its DSCO source, so branches cut earlier can
still move their imports, and is deleted with the component's last Deferred
changes row, or at step 4 when it has none. The `button` and `dialog`
codemods predate this rule and went at step 4. The `chips` codemod went at
step 4 too: nothing imported the `Mui` names by then, and typecheck flags a
stale import on an older branch.

### `textField-to-mui.ts`

Moves `MuiTextField` and `MuiTextFieldProps` imports from
`@code-dot-org/component-library/textField` (and the package's `@/textField`)
to the default export and `TextFieldProps`, the names the MUI wrapper ships
under now that the DSCO source is deleted. Only imports and mock factories
(`jest.mock`, `vi.mock`, `doMock`) change. Before the deletion it moved the
DSCO names the other way; that direction is gone, since the default export
now resolves to the wrapper. See `src/textField/TEXTFIELD_MIGRATION_TO_MUI.md`.

- Rewrites `{MuiTextField as X}` to `import X from`, and `{MuiTextFieldProps as X}` to `{TextFieldProps as X}`
- Gives an unaliased `MuiTextField` or `MuiTextFieldProps` local the plain name and renames its references, unless the file already uses that name or declares the `Mui` name again; then it keeps the local and reports it
- Leaves default imports alone
- Renames the `MuiTextField` key of a mock factory that returns one object literal to `default`, adding `__esModule: true` to a jest factory, or drops it when a `default` key names the same identifier; a `default` key with another value is reported
- Reports Enzyme string selectors that name `MuiTextField`, type-only imports of `MuiTextField`, namespace imports that use a `Mui` member, re-exports of the `Mui` names and `require()` / `import()` of the entry point, for hand work
- Recast can drop blank lines between JSX siblings next to a renamed element; review the diff

```bash
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/textField-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register <path>
```

### `simpleDropdown-to-mui.ts`

Moves `SimpleDropdown` imports from `@code-dot-org/component-library/dropdown`
and its `simpleDropdown` subpath to `MuiSimpleDropdown`. The props are
unchanged, so only imports and mock factories change; see
`src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md`.

- Rewrites `SimpleDropdown`, the subpath's default import and `SimpleDropdownProps`, keeping local names
- Leaves the menu family's specifiers (`ActionDropdown`, `CheckboxDropdown`, ...) alone
- Adds the `MuiSimpleDropdown` key to `jest.mock`, `vi.mock` and `doMock` factories
- Reports Enzyme string selectors and import shapes it cannot rewrite

```bash
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/simpleDropdown-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register <path>
```

### `menuDropdowns-to-mui.ts`

Moves `CustomDropdown`, `ActionDropdown`, `CheckboxDropdown` and
`IconDropdown` imports from `@code-dot-org/component-library/dropdown` and its
`actionDropdown`, `checkboxDropdown` and `iconDropdown` subpaths to their Mui
names. The props are unchanged, so only imports and mock factories change; see
`src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md`.

- Rewrites the four components, the subpaths' default imports and the `Props` and `Option` types, keeping local names
- Leaves `SimpleDropdown`, `MuiSimpleDropdown` and `dropdownColors` alone
- Adds the Mui keys to `jest.mock`, `vi.mock` and `doMock` factories
- Reports Enzyme string selectors and import shapes it cannot rewrite

```bash
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/menuDropdowns-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register <path>
```

## Usage

Codemods are one-off migration scripts. Run `jscodeshift` from the `component-library` package directory.

```bash
cd frontend/packages/component-library
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift \
  -t ./codemods/<codemod>.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register \
  <path-to-files-or-directory>...
```

### Path Notes

- Paths are relative to the `component-library` package directory
- Use `../../../` to go up to the repo root, then navigate to your target files
- `--extensions=js,jsx,ts,tsx` processes all four file types
- Directories are processed recursively; several files, directories and
  globs may be given at once

## Dry Run

Add `--dry --print` before the paths to print the rewritten source without
writing any file.

## Output

The codemod will show:

- Number of files processed
- Number of files modified
- Number of files unmodified (nothing to rewrite)
- Number of errors (if any)
- Processing time

Example output:

```
Processing 6 files...
All done.
Results:
0 errors
4 unmodified
0 skipped
2 ok
Time elapsed: 0.971seconds
```

## Important Notes

1. **Always review changes**: The codemod makes automated transformations. Review the diff before committing.

2. **Backup your work**: Commit or stash your changes before running codemods on large codebases.

3. **Run tests**: After running a codemod, run your test suite to ensure everything still works.

4. **Manual fixes may be needed**: Some edge cases or complex prop expressions might require manual adjustment.

5. **Git workflow**: Consider running the codemod on a feature branch and creating a separate commit for the automated changes.
