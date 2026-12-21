# Header progress widget for Lab2 lessons

Design notes for the CADS Progress Widget in the level header: what was
built, what was decided, and what was left.  Written by Denys Levada
(@levadadenys) during the work; committed on 2026-12-21 when the unmerged
PRs were closed, so the next person can pick it up.

## 1. Status (2026-12-21)

On staging:

- #76000, #76861, #76902: the library components, exported as
  `@code-dot-org/component-library/progressWidget`: `ProgressBubble`
  and `ProgressWidget`, with an optional `onLessonClick` and an
  `actionSlotId` the lab can portal its own button into.
- #76778, #76906: the HoAI 3-8 header (`SimpleHeader`, units with
  `simple_progress`) draws the library `ProgressWidget`.
- #76303: the adaptive 9-12 level draws its own `AdaptiveHeader`
  (skill tree button, title, "I'm finished!"), not on the widget.

Closed without merging, branches kept on GitHub:

- #76001 (`denys/progress-widget-2-lab2-continue`): `NavigationArea`
  hands Continue to the header.
- #75999 (`denys/progress-widget-mvp`): `ProgressWidgetHeader`, the
  `header.js` branch, the `progress_widget` unit flag.
- #76096 (`denys/progress-widget-4-all-levels`, this branch): the
  widget on every level of a flagged unit.

They were closed because product kept Continue / Finish in the
instructions panel for HoAI (a header Continue is next year's roadmap,
with no design yet), and because the headers that shipped wire the
button by portal, not by the redux hand-off in §2.  Expect rework, not
a rebase.  The next step is one header: `AdaptiveHeader` and
`SimpleHeader` both on `ProgressWidget`, then the rest of §5.

## 2. As built (closed stack)

### Gate

- Unit property `progress_widget` (`dashboard/app/models/unit.rb`,
  serialized attrs + `summarize` + `summarize_header` + boolean keys),
  permitted in `scripts_controller.rb`, checkbox in
  `levelbuilder/unit-editor/UnitEditor.jsx`.  A unit cannot set both
  `simple_progress` and `progress_widget` (model validation).
- `?progress-widget=1` (experiment key `progress-widget`,
  `util/experiments.js`) turns it on without the flag.
- `apps/src/code-studio/header.js`: a third branch beside `SimpleHeader`
  and `HeaderMiddle`.  Renders only when every level in the lesson
  `uses_lab2`; otherwise the old header.  Dispatches
  `showProgressWidget()` to the header slice.

### Component library (#76000)

`frontend/packages/component-library/src/progressWidget/`, exported as
`@code-dot-org/component-library/progressWidget`.  Draw only; text and
handlers arrive as props.  README there lists the caller rules.

- `ProgressBubble`: `levelType` (default circle / panelLevel diamond /
  lessonExtras flag), `status` (notStarted, inProgress, passed, completed,
  keepWorking, error), `isActive` (24px, number, `aria-current="step"`),
  `isAssessment` (star, circles only), `disabled`, `href`, `onClick`,
  `ariaLabel` (required; must carry what color and star show), `tooltip`
  (MUI Tooltip; not read twice when it equals the name).
  Role: link with `href`, button with only `onClick`, image otherwise;
  disabled keeps that role with `aria-disabled`, ignores clicks, focusable
  only when it has a tooltip.
- `ProgressWidget`: lesson button (MUI outlined secondary `extraSmall`,
  CADS Dropdown Button tweaks), save icon, bubbles in a named
  `role="group"`, `action` slot.  Required: `onLessonClick`,
  `bubblesLabel`, and `saveStatusLabel` whenever `saveStatus` is not
  `'none'`.  `lessonMenuExpanded` defaults to false.  Failed and offline
  saves go to a visually hidden `role="status"`; saving/saved are not
  announced.  Below 992px only the `aria-current` bubble shows (CSS
  `:has()`, so nothing hides when none is current).
- Styling: semantic tokens that resolve to CADS under codeai-next; focus
  is the library's `mixins.focus-styles` outline (survives forced-colors),
  on `::before` for diamonds; link bubbles override host `a:hover` /
  `a:focus` (Bootstrap underline and mouse-focus outline);
  `vertical-align: middle`; keep-working ink is black-fixed.
- Tests: vitest (24) and a Storybook story ("DesignSystem / Progress
  Widget": default, offline/no action, save statuses, bubble matrix) that
  CI runs through axe.

### Lab2 Continue handoff (#76001)

The lab keeps deciding Continue; the header only draws it and forwards
clicks.  Reason: each lab tracks `hasRun` / `hasEdited` / `requireRun` in
its own way and passes them to `NavigationArea` as props, and
`ExternalNavigationContext` overrides (MusicDanceAi, adaptive
`LevelStep`) live inside the lab's React tree.  The header is a separate
React root sharing only the redux store.

- `code-studio/headerRedux.ts`: `progressWidget: boolean`,
  `headerNavigation: {label, enabled, tooltip} | undefined`, actions
  `showProgressWidget`, `setHeaderNavigation`, `clearHeaderNavigation`.
- `lab2/progress/headerNavigation.ts`: `requestHeaderContinue()` fires a
  window event; `useHeaderContinue(handler)` listens;
  `useOwnsHeaderNavigation(active)` registers only areas that put Continue
  in the header, and only the most recently mounted publishes and answers.
  A leaving owner clears the header only if `hasHeaderNavigationOwner()` is
  false (no flicker on handoff).  The listener is attached only while
  Continue is enabled.
- `NavigationArea.tsx`: when `state.header?.progressWidget` and not
  submittable, not `keepContinueInLab`, and not the secondary Finish
  (`useSecondaryFinishButton`, kept next to its question), publishes, hides its own
  Continue (keeps the validation message), answers the event with its
  usual handler.  Header labels: "Continue", "Finish" on the last level;
  external overrides keep theirs.
- `GuideInstructions` passes `keepContinueInLab` (design: HoAI guide keeps
  its Continue).  Quiz passes `hideAllNavigation` (no `NavigationArea`).
  Labs with their own buttons (panels, standaloneVideo, bubbleChoice,
  ailab, spritelab explore, GenerateDancer) publish nothing, so the header
  shows no button.
- Success reporting is unchanged (validated levels report from
  `ProgressContainer`; others from `continueOrFinishLesson()`).

### Header (#75999)

`apps/src/code-studio/components/header/progressWidget/`:

- `ProgressWidgetHeader.tsx`: `ProjectInfo` + widget.  Bubbles from
  `getCurrentLevels` (bonus levels go to the lesson extras flag).  Clicks
  navigate in page with `navigateToLevelId` when `canChangeLevelInPage`;
  Cmd/Ctrl/Shift clicks fall through to the `href`.  Lesson button opens
  the existing lesson menu (`HeaderPopupPanel`, now exported from
  `HeaderPopup.jsx`), closes on outside click.  Continue is a MUI
  contained secondary button from `state.header.headerNavigation`, with
  the lab's tooltip.  Sets `data-header-present` /
  `data-header-fonts-relaid-out` for Eyes.  Lesson label is
  `scriptNameData.name` ("Lesson 2: ...").
- `progressWidgetLevels.ts`: status mapping and accessible names
  ("Level 4, assessment, keep working").
- `useOnline.ts`: `navigator.onLine` via `useSyncExternalStore`.
- Save status: shown only when `state.project.showProjectUpdatedAt`;
  saved "Saved {moment fromNow}", saving, failed "Not saved", offline
  "You're offline".
- Strings: English in code (repo rule, `.github/copilot-instructions.md`:
  new strings are hard-coded English, translated by localizeJS); existing
  keys reused (continue, finish, saving, notSaved, stageExtras).
- `apps/circular_dependencies.json`: one new allowlisted cycle
  (`ProgressWidgetHeader -> progress.js -> ... -> header.js`), same shape
  as `SimpleHeader`'s.

### Status mapping

| Bubble | Source |
|---|---|
| not started | `not_tried` (default) |
| in progress | `attempted` |
| passed | `passed` |
| completed | `perfect`, `free_play_complete`, `completed_assessment`, `submitted`, `review_accepted` |
| keep working (yellow) | teacher feedback `keepWorking`; outranks the result |
| error (red, "rejected") | `review_rejected` |
| disabled ("locked") | `isLocked` |

## 3. Design and product decisions

Design answers (Moshe Bari, 2026-10-13; Mark Barrett confirmed):

1. Labels: "Continue to Level N" -> "Continue"; "Finish Lesson" ->
   "Finish".
2. Disabled, not hidden, while validation is unmet.
3. Submit moves to the header (project-backed and assessment levels);
   exceptions such as the new assessments' sticky footer.
4. "Keep working" is its own yellow fill (`background/warning/primary`),
   not a badge.  Locked = disabled style + "locked" tooltip.  The star is
   only for assessments, never on panel (diamond) levels.
5. Back arrow (<992px) goes to the previous level.
6. Lesson button and "…" (<768px) open the existing lesson menu.
7. Bubble tooltips reuse today's content on the CADS (MUI) tooltip.
8. Save icon: spinner while saving, cloud-exclamation on failure, hidden
   with no project.
9. The header must not always own Continue (new assessments' footer, HoAI
   guide).  Covered by `keepContinueInLab` and labs that publish nothing.
10. Mark: no "progress bar with a logo" (`simple_progress`) going
    forward; the widget for HoAI is proposed, not signed off.

Open questions:

- **Mixed lessons**: lessons that include non-Lab2 levels (Match, legacy
  BubbleChoice; e.g. Programming with Music Lab lessons 4, 8, 10, 12;
  Coding with Music lesson 1) keep the old header today.  Option B, widget
  everywhere with no header Continue on non-Lab2 levels, is recommended.
  Explored 2026-10-15 by dropping the `every(uses_lab2)` gate locally: the
  widget renders without errors on Maze, BubbleChoice, External/unplugged,
  App Lab, Game Lab and LevelGroup pages; legacy save status works (legacy
  `project.js` drives the same `projectRedux`); non-Lab2 levels publish no
  Continue, so the header shows none and the lab keeps its own; a Lab2
  level inside a mixed lesson still moves Continue to the header.  Gaps
  before it can ship are listed under "Non-Lab2 and mixed lessons" in §5.
- **Teacher view-as**: show the student's bubbles (yes, assumed) and hide
  Continue while a teacher reviews (proposed).
- **Keep-working yellow** (Molly): inactive 12px dots are 1.69:1 against
  the white row (WCAG 1.4.11 asks 3:1) and the same lightness as passed
  light green (1.70:1).  Active bubble's number is 11:1.  One token change.
- **12px targets** under WCAG 2.5.8's 24px; the lesson menu is the
  equivalent larger route.  Design call.
- **Status by color only**: design-inherent; names carry it.
- **Save tooltip by keyboard**: icon is named and failures announced; a
  sighted-keyboard affordance is a design call.
- Skill tree (adaptive) variant: separate ticket.

## 4. Review notes

Review findings and fixes for each PR are in its threads on GitHub.
Two items stayed open for design: 12px bubbles are under WCAG 2.5.8's
24px target (the lesson menu is the larger route), and the save icon's
tooltip is not reachable by keyboard.

## 5. Backlog

### Next: the full widget

- [ ] Submit and Unsubmit in the header.  On submittable levels
      (projects, assessments) `NavigationArea` shows `SubmitButton`
      instead of Continue: a confirmation dialog, then
      `sendSubmitReport` marks the level submitted (no more edits) and
      `continueOrFinishLesson()` moves on; Unsubmit clears it and stays.
      Today these levels publish nothing, so the header has no button
      (music lab 2025 lesson 2, levels 4-6).  To move it:
      `NavigationArea` publishes a `kind` (continue / submit) with the
      label, the header shows Unsubmit once submitted, and a header click
      runs `SubmitButton`'s confirm-then-submit flow.  Keep exceptions.
- [ ] Back arrow below 992px: previous level via `navigateToLevelId`.
- [ ] Below 768px the lesson button becomes "…", same lesson menu.
- [ ] Long lessons at full width: clip the row around the current bubble
      with faded edges (as `LessonProgress` does).
- [ ] Bubble tooltips: today's `ProgressBubble` tooltip content; "locked"
      on locked bubbles.  Disabled Continue's tooltip is not keyboard
      reachable today (wrapper span); fix with it.
- [ ] Assessment pages: `currentPageNumber` picks the current bubble for
      multi-page assessments.
- [ ] Teacher view-as: pass `selectedStudentId` / `selectedSectionId` to
      `getBubbleUrl`; hide Continue (pending product).
- [ ] Render Continue disabled, not absent, while a Lab2 level loads.
- [ ] Lab2 product tours (`onboardingTourSteps`, `weblab2IntroTourSteps`)
      point their last step at the in-lab Continue
      (`resourcePanelNavigationButtonElementId`); retarget to the header
      button and reword when the widget is on.
- [ ] `GenerateSpriteLab` leaves an empty 10px `.guideContinue` wrapper
      when Continue moves to the header.
- [ ] Locked bubbles are disabled; the old header kept them clickable (to
      the "locked" page).  `levelWithProgress` defaults `locked` to
      `isLockable` with no progress row, so check what teachers see in a
      lockable lesson before rollout.
- [ ] Old header extras not carried over: unit-overview link under the
      lesson name (the lesson menu's "View Unit Overview" covers it),
      `HeaderFinish` (`lessonData.finishLink`), lesson tutor bubble, and
      the lesson extras "complete" state.  Confirm with design.
- [ ] Layout settles after the lab publishes Continue (Eyes waits on
      `data-header-fonts-relaid-out`, set before that).  Reserve the slot
      or set the flag after the lab loads.

### Fixed in #75999 (07f77c2): lesson extras flag was invisible

- [x] `legacy.scss` `.header-wrapper .header a:link` (0,3,1) sets header
      links white and beats the bubble's `color: var(--ink)`, so the
      extras flag icon is white on the white row.  Seen on allthethings
      lessons 1 and 18; any Lab2 lesson with extras has it too (the music
      lessons tested have none).  Fix in `progress-widget-header.module.scss`:
      widget links get `color: var(--ink)` under `:global(.header-wrapper
      .header)`.  Only the extras flag shows ink on a link today.

### Non-Lab2 and mixed lessons (#76096, stacks on #75999; needs product's option B)

- [x] `header.js`: drop `every(level => level.uses_lab2)`; keep the flag
      as the only gate.  Header Continue stays Lab2-only for free
      (`NavigationArea` is the only publisher).
- [x] Multi-page assessments: one bubble per page, all `isCurrentLevel`;
      use `state.progress.currentPageNumber` as `LessonProgress` does
      (already listed above; required here).
- [ ] Unplugged levels: old header shows an "Unplugged Activity" pill; the
      widget shows a numbered diamond.  Needs a design answer.
- [ ] `HeaderFinish` (`lessonData.finishLink`, HoC units' finish link) and
      the lesson tutor bubble: carry over or confirm dropped.
- [ ] The centred widget shifts when Continue appears or disappears
      between Lab2 and legacy levels; reserve the slot or accept.
- [ ] Legacy labs' own Continue/Finish (Blockly feedback dialog, Match,
      Multi, External) stay in the page; moving them is per-lab work, out
      of scope.

### Then: the remaining labs

- [ ] Panels, standaloneVideo, bubbleChoice, ailab, spritelab explore,
      GenerateDancer: publish to the header or opt out by level type.
- [ ] T+ (Tutor) bubble, behind `LESSON_TUTOR`.
- [ ] Save retry through the Lab2 ProjectManager, not legacy
      `project.save()` (existing bug in `ProjectUpdatedAt`).

### Then: hardening and rollout

- [ ] Accessibility pass (targets, keyboard tooltip, focus order, Light
      and Dark contrast).
- [ ] UI test and Eyes test for the header.
- [ ] Design sign-off in Storybook; drop WIP.
- [ ] Turn the flag on for the first units.
- [ ] When `simple_progress` is retired, drop the both-flags validation.
- [ ] Unrelated bug seen on the way: `progressReduxSelectors.js`
      `level.ids?.includes[currentLevelId]` indexes the function, so it
      is always false.

Original estimates (engineer-days): MVP 5–7 (done), full widget 6–9,
bespoke labs 5–8, hardening 4–6.

## 6. Working on it

### Checks before pushing

- Library: `cd frontend/packages/component-library && yarn vitest run
  src/progressWidget`, `../../node_modules/.bin/eslint src/progressWidget`,
  `yarn build` (apps reads `dist/`).
- Library a11y (what CI `ui-test` runs): `cd
  frontend/apps/design-system-storybook && yarn vitest --run
  --project=storybook ../../packages/component-library/src/progressWidget`.
- Apps: `yarn run typecheck`, `yarn eslint <files>`, `yarn test:unit
  test/unit/code-studio/components/header/progressWidget
  test/unit/lab2/views/components/Instructions/NavigationAreaTest.tsx`.
- New `en_us.json` keys: `yarn grunt messages` (rspack does not rebuild
  locales; missing keys blank the header root).
- Rails: `DISABLE_SPRING=1 bundle exec ruby -Itest
  test/models/unit_test.rb -n /progress/`; `bundle exec rubocop <files>`.
- Branch lint as Drone: `bundle exec ruby tools/hooks/lint.rb
  origin/staging HEAD`.
- Import cycles: webpack fails on new cycles; rspack only warns.  An
  emulation of the plugin's search (DFS in import order, shared seen set,
  skip `import type`) reproduced `SimpleHeader`'s allowlist entry exactly.

### Local repro

- Servers: `bin/dashboard-server` (:3000) and `cd apps && yarn start
  --rspack` (:9000).  Use `localhost-studio.code.org:9000` in the
  browser; :3000 serves the static build, which may be stale.
- Pages: all-Lab2 lessons in `programming-with-music-lab-2025` (lessons 2,
  3, 5, 6, 7, 9, 11, 13) with `?progress-widget=1`.  Lesson 5 level 5 has
  an enabled Continue (skip the "Select a track" dialog).  Lesson 2
  levels 4-6 are submittable (no header button yet).
- Seed a student with mixed statuses on lesson 2, and use a levelbuilder
  account for the unit editor (hoai2026-dev needs it).
- Storybook: `cd frontend/apps/design-system-storybook && yarn dev`
  (:6006).

### Background (how today's header works)

- `_header.html.haml` builds progress data and calls
  `dashboard.header.build(...)`; React mounts into `.header_level`.
- `HeaderMiddle.jsx` measures widths and waits up to 750ms for
  `appLoaded` (Lab2 never sets it); `SimpleHeader.tsx` (hoai2026,
  `simple_progress`) is a plain flex row.
- Bubbles: `templates/progress/{ProgressBubble,BubbleFactory}.jsx`,
  colors in `progressStyles.js`; `LessonProgress.jsx` centers the current
  bubble with fades.
- Progress: `progressRedux.ts`, `progressReduxSelectors.js`
  (`getCurrentLevels`, `levelWithProgress`); `LevelStatus` in
  `lib/cdo/shared_constants.rb`.  Lab2 changes level without a reload via
  `navigateToLevelId`; `sendSuccessReport` merges results into redux.
- Save status: `state.project.projectUpdatedStatus`
  (default/saving/saved/error) fed by Lab2 ProjectManager listeners
  (`lab2Redux.ts`), shown today by `ProjectUpdatedAt.jsx`.
