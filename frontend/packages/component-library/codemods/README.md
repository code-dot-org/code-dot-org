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

Moves `TextField` imports from `@code-dot-org/component-library/textField` to
`MuiTextField`. The props are unchanged, so only imports and mock
factories (`jest.mock`, `vi.mock`, `doMock`) change; see `src/textField/TEXTFIELD_MIGRATION_TO_MUI.md`.

- Rewrites the default import and `TextFieldProps`, keeping local names
- Adds the `MuiTextField` key to `jest.mock`, `vi.mock` and `doMock` factories
- Reports Enzyme string selectors and import shapes it cannot rewrite

```bash
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/textField-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register <path>
```

### `simpleDropdown-to-mui.ts`

Moves imports of `MuiSimpleDropdown` and `MuiSimpleDropdownProps` from
`@code-dot-org/component-library/dropdown` and its `simpleDropdown` subpath to
`SimpleDropdown` and `SimpleDropdownProps`. The DSCO source is deleted and the
MUI wrapper ships under the plain names only, so an import of a plain name, or
of the subpath's default, already resolves to it and is left alone; see
`src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md`.

- Rewrites `{MuiSimpleDropdown as SimpleDropdown}` to `{SimpleDropdown}` and `{MuiSimpleDropdown as L}` to `{SimpleDropdown as L}`, and the same for the props type
- Rewrites an unaliased `{MuiSimpleDropdown}` to `{SimpleDropdown}` and renames its references, unless the plain name is already in the file, a nested scope rebinds the `Mui` one, or the file exports it with `export {MuiSimpleDropdown}`; then it keeps the local name and reports the file
- Leaves the menu family's specifiers (`MuiActionDropdown`, `CheckboxDropdown`, ...) alone
- Renames the `MuiSimpleDropdown` key in `jest.mock`, `vi.mock` and `doMock` factories, or drops it when a `SimpleDropdown` key holds the same value
- Reports Enzyme string selectors and import shapes it cannot rewrite

```bash
TS_NODE_TRANSPILE_ONLY=true yarn jscodeshift -t ./codemods/simpleDropdown-to-mui.ts \
  --parser=tsx --extensions=js,jsx,ts,tsx --require ts-node/register <path>
```

### `menuDropdowns-to-mui.ts`

Moves imports of `MuiCustomDropdown`, `MuiActionDropdown`,
`MuiCheckboxDropdown` and `MuiIconDropdown`, and their `Props` types, from
`@code-dot-org/component-library/dropdown` and its `actionDropdown`,
`checkboxDropdown` and `iconDropdown` subpaths to the plain names, and the
`Option` types from the subpaths, the only place they are exported. The DSCO sources are deleted and the MUI wrappers ship under the plain
names only, so an import of a plain name, or of a subpath's default, already
resolves to a wrapper and is left alone; see
`src/dropdown/DROPDOWN_MIGRATION_TO_MUI.md`.

- Rewrites `{MuiX as X}` to `{X}` and `{MuiX as L}` to `{X as L}`, and the same for the `Props` and `Option` types
- Rewrites an unaliased `{MuiX}` to `{X}` and renames its references, unless the plain name is already in the file, a nested scope rebinds the `Mui` one, or the file exports it with `export {MuiX}`; then it keeps the local name and reports the file
- Leaves `SimpleDropdown` and `dropdownColors` alone
- Renames the `MuiX` keys in `jest.mock`, `vi.mock` and `doMock` factories, or drops one when the plain key holds the same value
- Reports Enzyme string selectors, import shapes it cannot rewrite, and `.MuiX` member accesses such as `actual.MuiX` in a mock factory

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
