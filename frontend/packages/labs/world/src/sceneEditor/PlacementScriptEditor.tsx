// The workspace a placed actor, or the scene itself, carries in a `.scene` file
// (specs/SCENE_FIRST.md, "The editor's modes"; specs/SCENE_SCRIPTS_PLAN.md).
//
// The scene editor's third view. For a placement it is an actor file's shape
// for one instance — the kind's events with `this actor` as their subject,
// the actor's and the world's properties, and `the ⟨placement⟩` for a
// neighbour — and for the scene it is `define event` and the two scene hats. What
// it holds is one placement's `blocks` (or the scene's), a whole workspace
// serialization, read and written through the scene document's own `onChange`
// rather than a file's.
//
// A workspace of its own rather than the file editor with a different file:
// `BlocklyFileEditor` is keyed to a FILE — its palette, its rename machinery,
// the singletons it installs — and a placement is a
// subtree of a document that is not a workspace at all. What is shared is
// what can be: the block definitions, the palette builder, the theme, the
// localization, the stand-ins for block types nothing defines — and the
// workspace as sections (`blockly/useSectionWorkspace`): collapsible, reordered
// by dragging, a "+" between them, the scene's own definition first.

import {Button, IconButton, Typography} from '@mui/material';
import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';

import {
  Blockly,
  BlocklyProvider,
  BlocklyWorkspace,
  RectangleInputPlugin,
  ScrollBlockDragger,
  TopLeftMetricsManager,
  TriangleInputPlugin,
  type BlocklySerialization,
  type ToolboxCategory,
} from '@code-dot-org/blockly';
import DisableOrphansPlugin from '@code-dot-org/blockly/plugins/disableOrphans';
import ScrollOptionsPlugin from '@code-dot-org/blockly/plugins/scrollOptions';
import ToolboxTrashcanPlugin from '@code-dot-org/blockly/plugins/toolboxTrashcan';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {useLocalization} from '@code-dot-org/core/plugins/localization';

import {buildDomainPalette, simpleBlocksOf} from '../blockly/domainBlocks';
import {setEditingActor} from '../blockly/editingRule';
import {type EventChoice} from '../blockly/eventChoices';
import type {FileKind} from '../blockly/fileKind';
import {eventsNarrowerFor, eventsUnheardBy} from '../blockly/kindEvents';
import {localizeBlocks, localizeToolbox} from '../blockly/localizeBlocks';
import {
  MisplacedBlocksPlugin,
  setFileContext,
} from '../blockly/misplacedBlocks';
import {setCurrentPlacements} from '../blockly/moduleOptions';
import {setPlacementPicker} from '../blockly/placementPick';
import {projectOwnMetas, projectRuleMetas} from '../blockly/projectModules';
import {revealInToolbox, type ToolboxHost} from '../blockly/revealInToolbox';
import {standInBlocks} from '../blockly/standInBlocks';
import {
  onlyBlocks,
  withoutBlocks,
  withoutEmptyHeadings,
} from '../blockly/toolboxFilter';
import {DesignSystemToolboxPlugin, withAddRules} from '../blockly/toolboxStyle';
import {useSectionWorkspace} from '../blockly/useSectionWorkspace';
import {markCode} from '../blockly/workspaceRoots';
import {useWorldBlocklyTheme} from '../blockly/worldBlocklyTheme';
import {setRevealer, waitFor} from '../callouts/reveal';
import {useWorldSources} from '../files/useWorldSources';
import {refreshFor} from '../library/refreshRegistries';
import {MAIN_SCREEN_PATH} from '../mainWorld';
import {noteSelection} from '../rules/explainBlockMenu';
import {projectFiles} from '../runtime/projectFiles';
import {withAnyKind, withoutLoneLeads, withSimpleBlocks} from '../starterMode';

import {wornInProject} from './newBlocks';
import styles from './sceneEditor.module.css';

const plugins = [
  ToolboxTrashcanPlugin,
  ScrollOptionsPlugin,
  DisableOrphansPlugin,
  MisplacedBlocksPlugin,
  TriangleInputPlugin('Actor'),
  RectangleInputPlugin('Vector'),
  DesignSystemToolboxPlugin,
];

export interface PlacementScriptEditorProps {
  /** What the header says this is: the placement's name and kind, or the scene. */
  title: string;
  /**
   * `placement` for a placed actor's workspace, `scene` for the scene's own,
   * `screen` for a screen's own, which holds the game's hats.
   */
  kind: Extract<FileKind, 'placement' | 'scene' | 'screen'>;
  /** The placed actor's kind, `actors/button`; nothing for the scene's own. */
  actorKind?: string;
  /** …and what that kind is called, `Progress Bar`. */
  actorName?: string;
  /**
   * What the session remembers this workspace's collapsed sections under:
   * the scene file and the placement, or the scene's own.
   */
  memoryKey: string;
  /** The scene's module path — `scenes/pauseMenu` — whose events are at home here. */
  sceneModule: string;
  /** Every placement id in the scene, for `the ⟨placement⟩`. */
  placements: readonly string[];
  /** The workspace as stored, or nothing yet. */
  contents: BlocklySerialization | undefined;
  onChange: (next: BlocklySerialization) => void;
  /** The way back to the scene, when no breadcrumb above says it. */
  onBack?: () => void;
  /** What the way back says: the scene, or the screen. */
  backLabel?: string;
  /**
   * Pick `the ⟨placement⟩` for a block on the stage, which is `pickOn`
   * (`blockly/placementPick`). The blocks are saved first, so the block's id
   * is in them to be written to.
   */
  pickOn?: string;
  onPickPlacement?: (blockId: string) => void;
  /** The drawers to offer in place of the lab's, for a starter level. */
  drawers?: ReadonlyArray<{
    name: string;
    icon?: string;
    blocks: ReadonlyArray<string | {type: string}>;
  }>;
  /**
   * What goes round the workspace in place of this header, handed the
   * workspace's undo and redo buttons: a starter level's panel.
   */
  frame?: (history: ReactNode, workspace: ReactNode) => ReactNode;
  isReadOnly: boolean;
}

export const PlacementScriptEditor = ({
  title,
  kind,
  actorKind,
  actorName,
  memoryKey,
  sceneModule,
  placements,
  contents,
  onChange,
  onBack,
  backLabel = 'Scene',
  pickOn,
  onPickPlacement,
  drawers,
  frame,
  isReadOnly,
}: PlacementScriptEditorProps) => {
  const [steps, setSteps] = useState({undo: false, redo: false});
  const {currentSources} = useWorldSources();
  // `locale` is not read; it is the signal to translate again, as in the
  // file editor (`BlocklyFileEditor.localizedBlocks`).
  const locale = useLocalization();
  const {theme} = useWorldBlocklyTheme();

  // The registries the blocks read — actors, images, sounds, scenes — as the
  // file editor fills them on mount, since a scene may be the first tab open.
  // And this scene's placements, which are this workspace's alone.
  const files = useMemo(
    () => projectFiles(currentSources.source),
    [currentSources],
  );
  useMemo(() => refreshFor(currentSources.source), [currentSources]);
  useMemo(() => setCurrentPlacements(placements), [placements]);

  const {blocks, toolbox, unheard} = useMemo(() => {
    const rules = projectRuleMetas(files);
    const palette = buildDomainPalette(rules, {
      fileKind: kind,
      ownProperties: projectOwnMetas(files),
      ownSceneModule: sceneModule,
    });
    const known = new Set(palette.blocks.map(block => block.type));
    // The hats the placed actor cannot hear (`kindEvents`): its handlers are
    // about it and nobody else (specs/ACTOR_SUBJECT_PLAN.md), so they are not
    // offered, and one that arrives anyway is marked (`misplacedBlocks`).
    const unheard = actorKind
      ? eventsUnheardBy(
          palette.toolbox,
          palette.blocks,
          eventsNarrowerFor(files),
          actorKind,
        )
      : new Set<string>();
    return {
      blocks: [
        ...palette.blocks,
        ...standInBlocks(Object.values(files), known, {
          paths: Object.keys(files),
        }),
      ],
      toolbox: drawers
        ? withoutLoneLeads(
            onlyBlocks(
              palette.toolbox,
              withAnyKind(
                withSimpleBlocks(
                  drawers,
                  simpleBlocksOf(rules, wornInProject(files)),
                ),
              ),
            ) as ToolboxCategory[],
          )
        : withAddRules(
            withoutEmptyHeadings(withoutBlocks(palette.toolbox, unheard)),
          ),
      unheard,
    };
  }, [files, kind, sceneModule, actorKind, drawers]);
  const localizedBlocks = useMemo(
    () => localizeBlocks(blocks),
    [blocks, locale],
  );
  const localizedToolbox = useMemo(
    () => localizeToolbox(toolbox),
    [toolbox, locale],
  );

  const options = useMemo(
    () => ({
      readOnly: isReadOnly,
      trashcan: false,
      move: {wheel: true, drag: true, scrollbars: true},
      plugins: {
        metricsManager: TopLeftMetricsManager,
        blockDragger: ScrollBlockDragger,
      },
    }),
    [isReadOnly],
  );

  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  // A placed actor's "+" offers what its kind can hear, as the quick add
  // does (`kindEvents`), and as its drawers.
  const narrowEvents = useMemo(() => {
    if (!actorKind) {
      return undefined;
    }
    const narrow = eventsNarrowerFor(files);
    return (choices: EventChoice[]) => narrow(choices, actorKind);
  }, [files, actorKind]);
  const sections = useSectionWorkspace({
    memoryKey,
    definitions: blocks,
    getToolbox: () => toolbox,
    narrowEvents,
    isReadOnly,
    workspaceRef,
    isGameCode: kind === 'screen' && sceneModule === MAIN_SCREEN_PATH,
  });
  // Loaded once, from what the placement held when this opened; what it holds
  // after is what this writes.
  const [startBlocks] = useState(() =>
    sections.prepareFirst((contents ?? {}) as BlocklySerialization),
  );
  // Opening is not editing: Blockly reports what it creates while loading as
  // ordinary change events, and saving those would write the placement the
  // moment its workspace opened (`BlocklyFileEditor.loadedWorkspace`).
  const loadedWorkspace = useRef<Blockly.WorkspaceSvg | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onPickRef = useRef(onPickPlacement);
  onPickRef.current = onPickPlacement;
  const canPick = Boolean(pickOn && onPickPlacement && !isReadOnly);
  useEffect(() => {
    if (!canPick || !pickOn) {
      return undefined;
    }
    setPlacementPicker({
      on: pickOn,
      pick: blockId => {
        const workspace = workspaceRef.current;
        if (workspace) {
          onChangeRef.current(sections.save(workspace));
        }
        onPickRef.current?.(blockId);
      },
    });
    return () => setPlacementPicker(null);
  }, [canPick, pickOn]);
  useEffect(() => {
    return () => {
      loadedWorkspace.current = null;
    };
  }, []);

  // A drawer opened from outside: "Show me" in the new blocks' dialog, as
  // the file editor answers it (`BlocklyFileEditor`).
  useEffect(() => {
    setRevealer('toolbox', async step => {
      const workspace = await waitFor(() => workspaceRef.current);
      if (!workspace) {
        return false;
      }
      try {
        return revealInToolbox(
          workspace as unknown as ToolboxHost,
          step,
          node =>
            Blockly.getFocusManager().focusNode(node as Blockly.IFocusableNode),
          act => void Blockly.renderManagement.finishQueuedRenders().then(act),
        );
      } catch {
        return false;
      }
    });
    return () => setRevealer('toolbox', null);
  }, []);

  const handleChange = (event: Blockly.Events.Abstract) => {
    const workspace = workspaceRef.current;
    if (!workspace) {
      return;
    }
    noteSelection(workspace, event);
    if (loadedWorkspace.current !== workspace) {
      if (event.type === Blockly.Events.FINISHED_LOADING) {
        loadedWorkspace.current = workspace;
        // One column, in the order the saved positions read, so a section
        // the quick add put first is first — and in view.
        sections.layOut(workspace);
        workspace.scroll(0, 0);
        // Laying out is not a step a learner took.
        workspace.clearUndo();
      }
      return;
    }
    sections.handleEvent(event, workspace);
    if (frame) {
      const next = {
        undo: workspace.getUndoStack().length > 0,
        redo: workspace.getRedoStack().length > 0,
      };
      setSteps(was =>
        was.undo === next.undo && was.redo === next.redo ? was : next,
      );
    }
    if (event.isUiEvent) {
      return;
    }
    onChangeRef.current(sections.save(workspace));
  };

  const history = !isReadOnly && (
    <div className={styles.historyPlain}>
      <IconButton
        size="small"
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
        disabled={!steps.undo}
        onClick={() => workspaceRef.current?.undo(false)}
      >
        <FontAwesomeV6Icon iconName="rotate-left" iconStyle="solid" />
      </IconButton>
      <IconButton
        size="small"
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
        disabled={!steps.redo}
        onClick={() => workspaceRef.current?.undo(true)}
      >
        <FontAwesomeV6Icon iconName="rotate-right" iconStyle="solid" />
      </IconButton>
    </div>
  );
  const workspace = (
    <div className={styles.scriptBlocks} data-notranslate>
      <BlocklyProvider blocks={localizedBlocks} plugins={plugins} theme={theme}>
        <BlocklyWorkspace
          key={isReadOnly ? 'read-only' : 'editable'}
          className={styles.scriptWorkspace}
          onInject={workspace => {
            // The Main Screen's code is the game's (`markCode`).
            markCode(
              workspace,
              kind === 'screen' && sceneModule === MAIN_SCREEN_PATH
                ? 'game'
                : undefined,
            );
            // Which actor a placement's code is about: what `this actor`
            // draws, and that its hats hear only that actor
            // (`eventSubject`).
            setEditingActor(
              workspace,
              kind === 'placement' ? actorKind : undefined,
            );
            // …and which hats here the placed actor never hears.
            if (kind === 'placement') {
              setFileContext(workspace, {
                kind,
                offered: new Set(blocks.map(block => block.type)),
                unheard,
                actorName,
              });
            }
            sections.onInject(workspace);
          }}
          startBlocks={startBlocks}
          toolbox={localizedToolbox}
          options={options}
          theme={theme}
          workspaceRef={workspaceRef}
          onChange={handleChange}
        />
      </BlocklyProvider>
      {sections.menu}
      {sections.outlineButton}
    </div>
  );
  if (frame) {
    return <>{frame(history, workspace)}</>;
  }

  return (
    <div className={styles.script}>
      <div className={styles.scriptHeader}>
        {onBack && (
          <Button
            variant="text"
            size="extraSmall"
            startIcon={
              <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
            }
            onClick={onBack}
          >
            {backLabel}
          </Button>
        )}
        <Typography component="span" variant="label2">
          {title}
        </Typography>
      </div>
      {workspace}
    </div>
  );
};

export default PlacementScriptEditor;
