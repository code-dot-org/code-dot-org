# Dead-code sweep — apps/ and frontend/ — 2026-12-31

Static reference analysis (not deletion). Method: build the set of every
import/require/dynamic-import/worker-URL specifier across `apps`, `frontend`,
`dashboard`, and `lib`; flag source files whose module is referenced by
nothing. Each candidate below was then verified by hand against the four
ways these files are normally reached that a plain import grep misses:
webpack/lab2 entry config, `new Worker(new URL(...))`, haml
`webpack_asset_path(...)` script tags, and Rails `render partial`.

Excluded from the sweep by design (not dead): `*.story.*`/`*.stories.*`
(loaded by Storybook glob), `*.test.*`, `*.d.ts`, `index.*` barrels,
service workers, `locale-do-not-import.js`, and every build entry point in
`webpackEntryPoints.js` / `lab2EntryPoints.ts` — including the dynamically
built `levels-<app>-main.js` set and the `noop`/`repl` alias.

## The 5 files (full-file removals)

1. `apps/src/sites/studio/pages/layouts/_implicit_new_user_terms_interstitial.js`
   Orphaned prior version. Binds `#edit_user` and `#later-link`; the live
   partial `dashboard/app/views/layouts/_implicit_new_user_terms_interstitial.html.haml`
   has neither — it uses `#close_btn_go_to_account` and inlines its own JS.
   Not an entry point; no haml loads it.

2. `apps/src/sites/studio/pages/levels/editors/fields/_navigation_sidebar.js`
   Near-duplicate of the live `editors/_navigation_sidebar.js` (one dir up),
   differing only by `legacyReactDomRender: true`. The entry config and
   `_navigation_sidebar.html.haml` both point at the `editors/` file; nothing
   references this `fields/` copy.

3. `apps/src/templates/teacherDashboard/teacherNavigation/TemporaryBlankPage.tsx`
   "Coming soon" placeholder `<img>`. Zero references repo-wide.

4. `apps/src/util/findFirstFocusableElement.ts`
   Exported focus helper. Zero references repo-wide.

5. `apps/src/weblab2/cssLinter.ts`
   CodeMirror stylelint `linter(...)` for weblab2. Exported, imported nowhere.

## Likely 6th (stopped at 5 per task)

- `apps/src/code-studio/pd/components/customSchoolInfo.jsx` — the only
  repo-wide hit is a local variable `customSchoolInfo` in
  `TeacherHomepageDrawerTest.tsx`, not an import of this component.

## Not dead (checked, ruled out)

- `patternAiWorker.ts`, `pyodideWebWorker.ts` — loaded via `new Worker(new URL(...))`.
- `aichat-client-api.js` — lazy `import('./aichat-client-api.js')`.
- `regionalPartnerMiniContact.js`, `appOptions.js`, all `levels-*-main.js` — entry points / script-tag loaded.
- `useAiTutor.tsx`, `imageKinds.ts` — imported by live lab code.

## Caveats

Static analysis cannot see paths assembled from runtime strings. Odometer,
SaveStatus, showTts, workshop_details.jsx, PixelEditorModal were left
unconfirmed (common names / possible indirect loading) and are not in the 5.
Confirm with a build + the relevant test suite before deleting.
