# Codemods

This directory contains automated code transformation scripts (codemods) for migrating code to use updated component APIs.

## Available Codemods

A component's codemod outlives its DSCO source, so branches cut earlier can
still move their imports, and is deleted with the component's last Deferred
changes row, or at step 4 when it has none. The `button` and `dialog`
codemods predate this rule and went at step 4.

### `chips-to-mui-chips.ts`

Moves `MuiChips` and `MuiChipsProps` imports from `@code-dot-org/component-library/chips` to `Chips` and `ChipsProps`, the names the MUI wrapper ships under now that the DSCO source is deleted. Only imports and `jest.mock` factories change. Before the deletion it moved the legacy names the other way; that direction is gone, since `Chips` and the default export now resolve to the wrapper. See `src/chips/CHIPS_MIGRATION_TO_MUI.md`.

**What it does:**

- Rewrites named `MuiChips` / `MuiChipsProps` imports, values and types, keeping local names: `{MuiChips as Chips}` becomes `{Chips}`, and `{MuiChips}` becomes `{Chips as MuiChips}`, so the file's references still resolve; rename such a local by hand if you want the plain name throughout
- Leaves default imports alone
- Renames the `MuiChips` key in `jest.mock`, `jest.doMock`, `vi.mock` and `vi.doMock` factories that return one object literal to `Chips`, or drops it when a `Chips` key already holds the same identifier; any other `Chips` key, including an equal-looking call such as a second `jest.fn()`, or a return inside a branch, is reported instead
- Reports Enzyme string selectors that name `MuiChips` (`find('MuiChips')`, `w?.find('.x MuiChips')`), namespace imports, re-exports of the `Mui` names and `require()` / `import()` of the entry point, for hand work
- Idempotent; parses `.ts` files with the `ts` parser

Build the package first with `yarn build`, then run it as shown under Usage.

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
