import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';

import {
  activateFile,
  getActiveFileForSource,
  InfoPanel,
  shouldShowFile,
  Workspace,
} from '@code-dot-org/codebridge';
import {
  KeyboardShortcutsDialog,
  PanelContainer,
  ResizeHandle,
  useKeyboardShortcutsKey,
} from '@code-dot-org/lab/components';
import {useMaybeLevelProperties} from '@code-dot-org/lab/contexts';
import {useAppSelector} from '@code-dot-org/lab/redux';
import type {ExtraTab, Setting} from '@code-dot-org/lab/resourcePanel';

import {useWorldTutor} from '../aiTutor/useWorldTutor';
import {setActiveAppBuilder} from '../appBuilder';
import {useWorldBlocklyTheme} from '../blockly/worldBlocklyTheme';
import {CalloutAnnouncer} from '../callouts/CalloutAnnouncer';
import {pointAt} from '../callouts/pointAt';
import {setRevealer} from '../callouts/reveal';
import {fileToReveal} from '../callouts/revealFile';
import {ConsolePanel} from '../debug/ConsolePanel';
import {ShowCodeContext} from '../debug/showCode';
import {FileMenus} from '../files/FileMenus';
import {useWorldSources} from '../files/useWorldSources';
import {buildsApps, starterTier, type WorldLevelProperties} from '../levelData';
import {LibraryImports} from '../library/LibraryImports';
import {entryFileOf} from '../mainWorld';
import {WorldPreview} from '../preview/WorldPreview';
import {ProgressionButton} from '../progression/ProgressionButton';
import {QUESTS_TAB, useQuests} from '../quests/questsContext';
import {QuestsPanel} from '../quests/QuestsPanel';
import {fileIdAt} from '../runtime/projectFiles';

import {useAddress} from './address';
import {Breadcrumb} from './Breadcrumb';
import {DevChromeButton} from './DevChromeButton';
import {ShortcutsContext} from './ShortcutsContext';
import {
  follow,
  isTopFile,
  modeOf,
  codeIsAViewOf,
  onItsPage,
  withScript,
  type Mode,
  type ScriptStep,
  sameTrail,
  type Trail,
} from './trail';
import {TrailContext, type TrailContextValue} from './TrailContext';
import {useTrailFocus} from './trailFocus';
import styles from './worldLayout.module.css';
import {WORLD_SHORTCUTS} from './worldShortcuts';

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const INSTRUCTIONS = {initial: 320, min: 200, max: 640};
const PREVIEW = {initial: 460, min: 240, max: 900};
/** How many pages Back remembers. */
const PAGES_KEPT = 20;

/**
 * The World Lab workspace, mirroring web-lab's `WebLayout`: the instructions /
 * resource panel on the far left, and beside it a single workspace column.
 *
 * The editor and the preview are two panes *inside* that column, under one
 * shared header. The header's segmented buttons collapse the split to either
 * pane alone.
 *
 * ```
 * ┌─────────────┬───────────────────────────────────────┐
 * │             │ [Code|Preview|Split]   header         │
 * │ instructions├───────────────────┬───────────────────┤
 * │             │ editor            │ world preview     │
 * │             │                   ├───────────────────┤
 * │             │                   │ console           │
 * └─────────────┴───────────────────┴───────────────────┘
 * ```
 *
 * The Console/Debugger box follows the running game: it sits under the preview
 * pane in split / preview-only view, and under the editor pane when the editor
 * is the only pane. It is not a full-width bar under both (web-lab's shape).
 */
/** What a clickable in the instructions does: point at the place it names. */
const showMe = (name: string) => void pointAt(name);

const WorldLayout = () => {
  const level = useMaybeLevelProperties<WorldLevelProperties>();
  // Whether this is App Builder, for the code that is not a component — the
  // AI tutor's context (`appBuilder`, `activeAppBuilder`).
  const app = buildsApps(level);
  // A starter level has the instructions, the editor and the game, and
  // none of what is around them (`starterMode`).
  const starter = starterTier(level) !== undefined;
  useEffect(() => {
    setActiveAppBuilder(app);
    return () => setActiveAppBuilder(false);
  }, [app]);

  const {currentSources, updateSources, sourcesEpoch} = useWorldSources();

  // "Show me" for a place in another FILE. Only the active file's editor is
  // mounted, so until the file is in front nobody answers for what is in it
  // (`callouts/reveal`). Answered here because this is what is always
  // mounted, and what has the project. A lesson names the actor, not a path:
  // the Hero is whichever file declares an actor called Hero.
  const sourcesRef = useRef(currentSources);
  sourcesRef.current = currentSources;
  const updateRef = useRef(updateSources);
  updateRef.current = updateSources;
  useEffect(() => {
    setRevealer('file', step => {
      const source = sourcesRef.current.source;
      const fileId = fileToReveal(source, step);
      if (!fileId) {
        return false;
      }
      if (!source.files[fileId]?.active) {
        updateRef.current({
          ...sourcesRef.current,
          source: activateFile(source, fileId),
        });
      }
      return true;
    });
    return () => setRevealer('file', null);
  }, []);
  const entryFileId = useMemo(
    () => fileIdAt(currentSources.source, entryFileOf()),
    [currentSources],
  );

  // THE TRAIL, from the page a mode has open to the file in front, which the
  // breadcrumb draws where the tabs were (specs/SHELL_PLAN.md, step 1 and
  // "Modes"). It follows the active file rather than being told where the
  // learner went, and is brought up to date as this renders, so no editor
  // below ever reads one a file behind.
  const [storedTrail, setTrail] = useState<Trail>([]);
  const source = currentSources.source;
  const activeId = getActiveFileForSource(source)?.id;
  const trail = follow(
    storedTrail,
    activeId,
    entryFileId,
    fileId => shouldShowFile(source.files[fileId]),
    fileId => isTopFile(source.files[fileId]?.name),
  );
  // The pages left behind this session, newest last, each as its trail was,
  // for Back, which sets the trail itself and so is not a leaving.
  const pagesBehind = useRef<Trail[]>([]);
  if (trail !== storedTrail) {
    const was = storedTrail[0]?.fileId;
    if (
      was &&
      trail[0]?.fileId !== was &&
      pagesBehind.current.at(-1) !== storedTrail
    ) {
      pagesBehind.current = [...pagesBehind.current, storedTrail].slice(
        -PAGES_KEPT,
      );
    }
    setTrail(trail);
  }
  const topFile = trail[0] && source.files[trail[0].fileId];
  const mode = modeOf(topFile?.name);
  // Each mode's page, as last left, for the mode switch to go back to.
  const lastTops = useRef<Partial<Record<Mode, string>>>({});
  if (topFile && isTopFile(topFile.name)) {
    lastTops.current[mode] = topFile.id;
  }
  const lastTop = useCallback((wanted: Mode) => {
    const id = lastTops.current[wanted];
    return id && shouldShowFile(sourcesRef.current.source.files[id])
      ? id
      : undefined;
  }, []);
  // A mode's own page has its header and nothing to go back to: no bar.
  const codeIsAView = codeIsAViewOf(topFile?.name);
  const onTop =
    onItsPage(trail, codeIsAView) &&
    Boolean(topFile && isTopFile(topFile.name));
  // The page Back goes to: the newest left whose file is still there.
  pagesBehind.current = pagesBehind.current.filter(page =>
    shouldShowFile(source.files[page[0].fileId]),
  );
  const behind = pagesBehind.current.at(-1)?.[0].fileId;
  const trailRef = useRef(trail);
  trailRef.current = trail;
  // Opens a trail as it was: Back's page, or the address's.
  const visit = useCallback((page: Trail, leaving: boolean) => {
    const tip = page.at(-1);
    const was = trailRef.current;
    if (!tip || sameTrail(page, was)) {
      return;
    }
    if (leaving && was[0] && was[0].fileId !== page[0].fileId) {
      pagesBehind.current = [...pagesBehind.current, was].slice(-PAGES_KEPT);
    }
    setTrail(page);
    const now = sourcesRef.current;
    if (!now.source.files[tip.fileId]?.active) {
      updateRef.current({...now, source: activateFile(now.source, tip.fileId)});
    }
  }, []);
  const back = useCallback(() => {
    const page = pagesBehind.current.pop();
    if (page) {
      visit(page, false);
    }
  }, [visit]);
  useAddress(trail, source, sourcesEpoch, visit);
  useTrailFocus(trail, codeIsAView);
  const goTo = useCallback((index: number) => {
    const step = trailRef.current[index];
    if (!step) {
      return;
    }
    // Cut back first, so the step's own script, if it is one, stays open
    // once its file is in front: the two land in one render.
    setTrail(trailRef.current.slice(0, index + 1));
    const now = sourcesRef.current;
    if (!now.source.files[step.fileId]?.active) {
      updateRef.current({
        ...now,
        source: activateFile(now.source, step.fileId),
      });
    }
  }, []);
  const setScript = useCallback(
    (fileId: string, script: ScriptStep | null) =>
      setTrail(withScript(trailRef.current, fileId, script)),
    [],
  );
  const [actionsHost, setActionsHost] = useState<HTMLElement | null>(null);
  const trailContext = useMemo<TrailContextValue>(
    () => ({
      trail,
      goTo,
      mode,
      lastTop,
      behind,
      back,
      setScript,
      actionsHost,
      setActionsHost,
    }),
    [trail, goTo, mode, lastTop, behind, back, setScript, actionsHost],
  );
  const [instructionsWidth, setInstructionsWidth] = useState(
    INSTRUCTIONS.initial,
  );
  const [previewWidth, setPreviewWidth] = useState(PREVIEW.initial);
  // Whether the editor pane is showing the JavaScript the open file compiles
  // to, in place of its blocks (`debug/showCode`). Off by default: a learner
  // authoring in blocks is not owed a pane they did not ask for, and the ones
  // who want it are asking a question ("what does this mean?") that a button
  // answers.
  const [showGeneratedCode, setShowGeneratedCode] = useState(false);
  // The editors are rendered by Codebridge, inside this tree but well below it
  // (`config.editorComponents`), so the answer reaches them through a context
  // rather than a prop. `hide` is what the code view's own "Back" calls.
  const showCode = useMemo(
    () => ({
      showing: showGeneratedCode,
      hide: () => setShowGeneratedCode(false),
      show: () => setShowGeneratedCode(true),
    }),
    [showGeneratedCode],
  );

  // The base ResourcePanel collapses to its icon strip; when it does, the
  // instructions resize seam has nothing to size, so hide it.
  const isInstructionsCollapsed = useAppSelector(
    state => state.labView?.isStandaloneCollapsed ?? false,
  );

  // A "Block Color Theme" dropdown in the settings pane. The context applies the
  // choice (and its dark variant) to the Blockly editors.
  const {options, selectedBase, setSelectedBase} = useWorldBlocklyTheme();
  const blocklyThemeSetting = useMemo<Setting>(
    () => ({
      id: 'blocklyTheme',
      label: 'Block Color Theme',
      options: [...options],
      selectedValue: selectedBase,
      onChange: setSelectedBase,
    }),
    [options, selectedBase, setSelectedBase],
  );

  // The AI Tutor tab. `undefined` when the access rules say it should not be
  // here at all, which is what `ResourcePanel` reads as "no tab".
  const aiTutor = useWorldTutor();

  const quests = useQuests();
  const questBadge = quests?.badge;
  const questsSeen = quests?.seen;
  const questTabs = useMemo<ExtraTab[] | undefined>(
    () =>
      questsSeen && [
        {
          id: QUESTS_TAB,
          title: 'Quests',
          icon: 'scroll',
          content: <QuestsPanel />,
          badge: questBadge,
          first: true,
          holdsInstructions: true,
          onShow: questsSeen,
        },
      ],
    [questBadge, questsSeen],
  );

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const openShortcuts = useCallback(() => setShortcutsOpen(true), []);
  useKeyboardShortcutsKey(openShortcuts, !shortcutsOpen);

  return (
    <TrailContext.Provider value={trailContext}>
      <ShowCodeContext.Provider value={showCode}>
        <ShortcutsContext.Provider value={openShortcuts}>
          <KeyboardShortcutsDialog
            shortcuts={WORLD_SHORTCUTS}
            isOpen={shortcutsOpen}
            onClose={() => setShortcutsOpen(false)}
          />
          {/* The instructions width rides on a custom property so it can land on the
        ResourcePanel itself (which takes a className but no style prop). */}
          <div
            className={styles.layout}
            style={
              {
                '--instructions-width': `${instructionsWidth}px`,
              } as CSSProperties
            }
          >
            <InfoPanel
              className={styles.instructions}
              documentationUrl={starter ? undefined : '/docs/ide/world'}
              hasConsole={false}
              // Read-only: it reads the generated code and the console, and answers
              // in blocks. It offers no file edits, because a model cannot author a
              // Blockly workspace safely (`aiTutor/useWorldTutor`).
              aiTutor={starter ? undefined : aiTutor}
              // "Show me": a link in a lesson's instructions names a place, and
              // pressing it points there (`callouts/pointAt`).
              onInstructionsTextClick={showMe}
              extraSettings={starter ? [] : [blocklyThemeSetting]}
              // The way into the progression map, in the panel's bottom icon strip
              // (specs/PROGRESSION_UI.md).
              extraLinks={
                <>
                  {!starter && <ProgressionButton />}
                  <DevChromeButton />
                </>
              }
              extraTabs={questTabs}
              requestedTab={quests?.requestedTab}
            />
            {!isInstructionsCollapsed && (
              <ResizeHandle
                axis="x"
                ariaLabel="Resize instructions"
                value={instructionsWidth}
                min={INSTRUCTIONS.min}
                max={INSTRUCTIONS.max}
                onDelta={dx =>
                  setInstructionsWidth(w =>
                    clamp(w + dx, INSTRUCTIONS.min, INSTRUCTIONS.max),
                  )
                }
                onReset={() => setInstructionsWidth(INSTRUCTIONS.initial)}
              />
            )}

            <div className={styles.workspaceColumn}>
              <PanelContainer
                id="world-workspace"
                className={styles.workspacePanel}
                // NO HEADER. The editor and the preview are always side by
                // side, and the one control the header held, JavaScript, is in
                // the header of the page it reads (`debug/JavaScriptButton`).
                headerContent={null}
                hideHeaders
              >
                <div className={styles.editorAndPreview}>
                  {/* The import shelves, mounted beside the workspace rather than
                inside an editor: they are asked for from a block's `(import…)`
                row AND from the scene editor and the Actor Editor, whatever is
                open (`library/LibraryImports`). */}
                  <LibraryImports />
                  {/* Where Show me says what it pointed at, and the ring's style. */}
                  <CalloutAnnouncer />
                  <div className={styles.editorPane}>
                    <div className={styles.editorMain}>
                      <Workspace
                        // NO FILE TREE, and no folder buttons either: each kind
                        // of file is reached where it is used — a picture from
                        // the look that shows it, a rule from Rules in Play
                        // (specs/SHELL_FINISH_PLAN.md). The tree could also do a
                        // thing nothing here will: rename a FILE, which for an
                        // actor leaves every reference pointing at a path that is
                        // not there any more.
                        hideFileBrowser
                        // NO TABS EITHER: one place at a time, and the
                        // breadcrumb is the way back to the ones before it
                        // (specs/SHELL_PLAN.md).
                        tabStrip={<Breadcrumb />}
                        hideTabBar={onTop}
                      >
                        {/* The host of the file acts, which draws nothing of
                              its own: every door asks it (`files/FileMenus`).
                              Inside the workspace for what it provides, and
                              not in its tab bar, which a mode's page hides. */}
                        <FileMenus />
                      </Workspace>
                    </div>
                  </div>
                  <ResizeHandle
                    axis="x"
                    ariaLabel="Resize preview"
                    value={previewWidth}
                    min={PREVIEW.min}
                    max={PREVIEW.max}
                    // Dragging right shrinks the preview: it is the trailing pane,
                    // so its width moves opposite to the pointer.
                    onDelta={dx =>
                      setPreviewWidth(w =>
                        clamp(w - dx, PREVIEW.min, PREVIEW.max),
                      )
                    }
                    onReset={() => setPreviewWidth(PREVIEW.initial)}
                  />
                  <div
                    className={styles.previewPane}
                    style={{width: previewWidth}}
                  >
                    <WorldPreview />
                    {/* The console lives under the preview. */}
                    {!starter && <ConsolePanel />}
                  </div>
                </div>
              </PanelContainer>
            </div>
          </div>
        </ShortcutsContext.Provider>
      </ShowCodeContext.Provider>
    </TrailContext.Provider>
  );
};

export default WorldLayout;
