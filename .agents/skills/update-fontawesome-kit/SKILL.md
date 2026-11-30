---
name: update-fontawesome-kit
description: Guide an operator step by step through publishing a new Code.org Font Awesome kit (new custom icons) - download, S3 upload, timestamped URL bumps, kitIcons list, storybook - automating every step except the ones only a human can do. Use when designers add icons to the kit and engineers need them in code.
---

# Update the Font Awesome kit

You lead the operator through the process in `frontend/packages/fonts/README.md` ("Updating FontAwesome
Files"). Do every step you can yourself; stop and wait for the operator at each **GATE**. Never assume a
gate passed: ask, and continue only on an explicit yes. Do not batch gates.

What a finished update must contain (all of it, or the icons are not usable):

1. The kit's `css/` and `webfonts/` in `s3://cdo-dsco/assets/font-awesome-pro/<unix-ts>/`, including the v4
   compatibility files (`v4-shims`, `v4-font-face`, `fa-v4compatibility.woff2`) that curriculum content needs.
2. The new timestamp in `frontend/packages/component-library-styles/font.scss`,
   `frontend/packages/fonts/src/fontAwesome/index.ts`, `shared/css/font.scss`.
3. `kitIcons` in `frontend/packages/component-library/src/fontAwesomeV6Icon/constants/index.ts` matching the
   kit exactly. This is the only list of custom icon names; there is no separate TS type.
4. The custom icons storybook (`.../fontAwesomeV6Icon/stories/FontAwesomeV6Icon.story.tsx`, story
   "Group Of Custom Icons Of Font Awesome V6 Icon") showing every icon in `kitIcons`, new ones included.

## Steps

### 1. Operator downloads the kit (human only)

Tell the operator: sign in to fontawesome.com with the shared dev account, open "Code.org FontAwesome Kit v7",
choose Self-Host on the Web, then "Download Web Files", and give you the zip path. The repo is on Font Awesome 7;
`update.mjs` refuses a v6 kit.

The download never contains the v4 compatibility files, whatever the kit's "Compatibility with Older Versions"
setting says. `update.mjs` adds them from the Font Awesome Free release of the kit's version (read from the
kit's `js/fontawesome.js` header) and renames the shim's font family from Free to Pro.

**GATE:** wait for the zip path. Check the file exists.

### 2. Check AWS access (you, then operator if it fails)

Run `aws --version` and `aws sts get-caller-identity`. Any AWS identity works if it has `s3:PutObject` and
`s3:ListBucket` on `cdo-dsco/assets/font-awesome-pro/*`. The script uses whatever credentials the CLI finds and
prints the active identity before it uploads. Other engineering roles may well work, but they are untested:
`Engineering_Contributor` is the only role confirmed so far. Use the operator's own role first, and identify it
from the `get-caller-identity` ARN, since AWS profile names differ between workstations.
If the upload fails with AccessDenied, the role lacks those permissions: ask in `#infrastructure` to grant them,
or have the operator use a role known to work.

Do not test for `s3:PutObject` by writing a test object to the bucket. The real upload is the test, and the
script's `aws s3 ls` already proves `s3:ListBucket`. If the checks above fail, tell the operator what is
missing (CLI install, credentials, role).

**GATE:** if it fails, ask whether to fix access now or continue with `--skip-upload` and upload by hand
(step 5).

### 3. Preview (you)

`node .agents/skills/update-fontawesome-kit/update.mjs <kit.zip> --dry-run` prints the kit version, the
timestamp, where the v4 compatibility files came from, and the added/removed icon names; it changes nothing (the
real run picks its own, later timestamp). When the kit lacks any v4 file it fetches all five from GitHub, so it
needs network access. It fails if the kit lacks a stylesheet the repo loads or the v4 shims still name the Free
family. Show the operator the added and removed lists. The icon names come from `.fa-kit.fa-NAME` in
`custom-icons.css`; if the lists look absurd, check that regex first. The usage search can take a minute or more,
so run it in the background.

For every removed icon the dry run also prints `USED:` (with every matching line) or `unused:`. It
matches the class `fa-<name>` and the bare quoted `'<name>'`, `"<name>"` or backticked name (as in
`iconName="<name>"`) in all tracked files except locales and lockfiles. Short or common names (`move`, `clever`)
match unrelated strings, so read each hit.

**If any removed icon has hits:**

1. Open each `USED` hit and classify it as a real usage or a false positive. Show the operator the real ones
   (file and line).
2. Check for a rename: a removed icon next to a similarly named added one (`ai-head-regular` -> `ai-head`).
3. A real usage blocks step 4 until the operator picks one of these in writing:
   - fix callers in the update PR (new name or another icon): unblocks step 4;
   - defer (apply anyway and open a follow-up; those spots render blank in production once the kit is live):
     unblocks step 4;
   - keep the icon (ask design to restore it in the kit): does not unblock; stop here.
4. Say plainly that "unused" is not proof: class names built at runtime (`fa-${x}`) are not found.

**GATE:** operator confirms the icon diff matches what design added (ask for names if unsure).

### 4. Apply (you)

Do not run this until the operator has explicitly confirmed the step 3 gate. A dry run alone is not consent.

Run the same command without `--dry-run` (add `--skip-upload` if step 2 chose it). It adds the v4
compatibility files, rewrites `../webfonts` to the timestamped URL, syncs to S3, bumps the three URL files and
rewrites `kitIcons`.

### 5. Manual upload, only if `--skip-upload` (operator)

The script prints the two source directories and their target prefixes. Tell the operator to confirm the
`s3://cdo-dsco/assets/font-awesome-pro/<ts>/` prefix is empty (`aws s3 ls`), then upload each directory to its
printed target. Never delete or overwrite older timestamp folders; e.g. `apps/src/applab/Exporter.js` still
pins one.

**GATE:** operator confirms the upload is done.

### 6. Verify the upload (you)

For each `<ts>/css/*.min.css` the loader and `font.scss` reference, and for `<ts>/webfonts/custom-icons.woff2`
and `<ts>/webfonts/fa-v4compatibility.woff2`:
`curl -sI -H 'Origin: https://studio.code.org' https://dsco.code.org/assets/font-awesome-pro/<ts>/<path>` must
return 200 with `access-control-allow-origin` (S3 sends it only when an `Origin` header is present). A missing
CORS header means the bucket CORS config needs fixing (see the README's Slack thread link); that is an
operator/infra task.

**GATE:** if anything fails, stop and report; do not commit URLs that do not resolve.

### 7. Verify code and storybook (you, then operator)

- Confirm `git diff` touches only the three URL files and `constants/index.ts`, plus the story file if you edited it
  and any caller files the operator approved in step 3.
- Run `yarn typecheck` in `apps/`, `yarn lint:fix` then `yarn release:dryrun` in `frontend/` (see
  `frontend/AGENTS.md`), and `./tools/hooks/pre-commit`.
- Storybook must show the new icons. Run `yarn build` in `frontend/packages/fonts` (Storybook reads the built
  package, so its URLs are stale until then), then `yarn storybook` in `frontend/apps/design-system-storybook`
  and open `DesignSystem/FontAwesomeV6Icon`, story "Group Of Custom Icons Of Font Awesome V6 Icon".

**GATE:** operator looks at the story and confirms every new icon renders (a blank square means the icon
name or the font URL is wrong).

### 8. PR (you)

The update PR must hold only the update, never skill edits (those go in their own PR). From a branch off
`origin/staging` named like `<user>/fontawesome-kit-update-<yyyy-mm>`:

- Stage exactly: the three URL files and `constants/index.ts`; add the story file if you edited it and the
  caller files the operator approved in step 3.
- End the commit message with the commit attribution line from the session's system reminder.
- End the PR body with the PR attribution line from the same reminder, and delete the placeholder comment in
  the template.
- Title: `Update Font Awesome kit: <added icons, or "N new custom icons">`.
- Body: fill in `.agents/skills/update-fontawesome-kit/pr-template.md` (summary, added/removed icons table,
  before/after story screenshots, testing checklist). It needs the S3 prefix
  (`cdo-dsco/assets/font-awesome-pro/<ts>`), the added and removed icons, usages found for removed icons, the
  step 6 check results, and before/after screenshots of the Custom Icons story. Take the screenshots yourself
  with Storybook plus Playwright: "before" is `origin/staging`, "after" is the branch.
- Open as a draft into `staging`, then tell the operator the link.
