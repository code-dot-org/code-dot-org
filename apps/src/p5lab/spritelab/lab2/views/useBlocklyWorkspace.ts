import * as BlocklyCore from 'blockly/core';
import {useCallback, useEffect, useRef, useState} from 'react';

import cdoDark from '@cdo/apps/blockly/themes/cdoDark';
import cdoTheme from '@cdo/apps/blockly/themes/cdoTheme';
import {BlockDefinition, WorkspaceSerialization} from '@cdo/apps/blockly/types';
import {validateBlockCategories} from '@cdo/apps/blockly/utils';
import {
  filterToolboxToRegisteredBlocks,
  workspaceToToolboxDefinition,
} from '@cdo/apps/blockly/utils/toolbox';
import {loadBlocksToWorkspace} from '@cdo/apps/blockly/utils/workspace/loadBlocks';
import {
  getUserTheme,
  setThemeAndRenderBlocks,
} from '@cdo/apps/blockly/utils/workspace/themes';
import {START_SOURCES, TOOLBOX_BLOCKS} from '@cdo/apps/lab2/constants';
import {getAppOptionsEditBlocks} from '@cdo/apps/lab2/projects/utils';
import localization from '@cdo/apps/localization';
import {isEnglishLocale} from '@cdo/apps/localization/templates';

import {OUTLINE_EVENT_GROUP, withoutOutlines} from '../addBlocks';
import {withoutBlockTypes} from '../blockCatalog';
import {lockBlocks, withoutLocks} from '../blockLocks';
import {widenFlyoutMargin} from '../blockly/flyoutRoom';
import {
  createLocaleChangeHandler,
  localizeBlockDefinitions,
  shownToolbox as localizedToolbox,
} from '../blockly/localizeBlocks';
import PlaceholderPreviewer from '../blockly/placeholderPreviewer';
import {installSharedBlocks} from '../blockly/setup';
import {getCompleteToolboxDefinition} from '../blockly/toolbox/completeToolbox';
import {
  applyToolboxAdditions,
  withLeadingBlocks,
} from '../blockly/toolbox/toolboxAdditions';
import {STACK_ROOM_EVENT_GROUP, watchStackRoom} from '../stackRoom';

export const BLOCKLY_DIV_ID = 'spritelab2-blockly-div';

const NO_BLOCK_TYPES: ReadonlySet<string> = new Set();

// In toolbox edit mode the roles swap: the toolbox offers every available block
// (so any of them can be added to the level's toolbox), and the workspace holds
// the level's toolbox definition itself, laid out as category blocks to edit and save.
const editBlocksMode = getAppOptionsEditBlocks();
const isToolboxMode = editBlocksMode === TOOLBOX_BLOCKS;
const isStartMode = editBlocksMode === START_SOURCES;

// Levelbuilder edits blocks and toolboxes in English.
const localizesBlocks = !isToolboxMode && !isStartMode;
const shownToolbox = (
  toolbox: BlocklyCore.utils.toolbox.ToolboxDefinition
): BlocklyCore.utils.toolbox.ToolboxDefinition =>
  localizesBlocks ? localizedToolbox(toolbox) : toolbox;

interface UseBlocklyWorkspaceOptions {
  enabled: boolean;
  toolboxDefinition?: BlocklyCore.utils.toolbox.ToolboxInfo;
  /** Block types kept out of the toolbox; read at inject and on refresh. */
  hiddenBlockTypes?: ReadonlySet<string>;
  /** Block types put first in the toolbox; read at inject and on refresh. */
  leadingBlockTypes?: string[];
  sharedBlocks?: BlockDefinition[];
  theme: 'Light' | 'Dark';
  /** The blocks can be read and not changed, and there is no toolbox. */
  readOnly?: boolean;
  /** Multiplies the flyout's margin; read at inject. */
  flyoutMarginFactor?: number;
}

interface UseBlocklyWorkspaceResult {
  /**
   * Increments on every injection. A new workspace starts empty, so whoever
   * owns its contents must reload them when this changes.
   */
  workspaceVersion: number;
  /** Compile the workspace to JavaScript for the runtime; null before inject. */
  getCode: () => string | null;
  /** Returns the serialization the workspace holds; null before inject. */
  getCurrentBlocks: () => WorkspaceSerialization | null;
  /** Serialize the workspace blocks into a toolbox definition; null before inject. */
  getToolboxDefinition: () => BlocklyCore.utils.toolbox.ToolboxInfo | null;
  /** Re-render the toolbox, so flyout dropdowns show data fetched since. */
  refreshToolbox: (definition?: BlocklyCore.utils.toolbox.ToolboxInfo) => void;
  /** Load code into the workspace. With `lock`, every loaded block is made
      undeletable except the blocks `isOwn` claims as the level's own
      (blockLocks.ts). */
  loadCode: (
    source: WorkspaceSerialization,
    options?: {
      lock?: boolean;
      isOwn?: (block: BlocklyCore.Block) => boolean;
    }
  ) => void;
  /**
   * Register the change listeners:
   * - onWorkspaceChange fires with the serialized workspace after a user edit.
   * - onIntermediateChange fires on mid-editor field edits (e.g. grid painting),
   * which don't serialize until the editor closes.
   */
  subscribeToChanges: (
    onWorkspaceChange: (source: WorkspaceSerialization) => void,
    onIntermediateChange?: () => void
  ) => () => void;
  /** Blockly's undo stacks: edits since the last load, and undone ones. */
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
}

/**
 * A Sprite Lab Blockly workspace rendered into the BLOCKLY_DIV_ID div the caller mounts.
 */
export default function useBlocklyWorkspace({
  enabled,
  toolboxDefinition,
  hiddenBlockTypes,
  leadingBlockTypes,
  sharedBlocks,
  theme,
  readOnly,
  flyoutMarginFactor,
}: UseBlocklyWorkspaceOptions): UseBlocklyWorkspaceResult {
  const workspaceRef = useRef<BlocklyCore.WorkspaceSvg | null>(null);
  const hiddenRef = useRef(hiddenBlockTypes);
  hiddenRef.current = hiddenBlockTypes;
  const leadingRef = useRef(leadingBlockTypes);
  leadingRef.current = leadingBlockTypes;
  const flyoutMarginRef = useRef(flyoutMarginFactor);
  flyoutMarginRef.current = flyoutMarginFactor;
  // A level's authored definition with the lab's additions and the leading
  // blocks, filtered to registered blocks and less the hidden ones.
  const prepareToolbox = useCallback(
    (definition: BlocklyCore.utils.toolbox.ToolboxInfo) =>
      withoutBlockTypes(
        filterToolboxToRegisteredBlocks(
          withLeadingBlocks(
            applyToolboxAdditions(definition),
            leadingRef.current ?? []
          )
        ),
        hiddenRef.current ?? NO_BLOCK_TYPES
      ),
    []
  );
  const toolboxRef = useRef<
    BlocklyCore.utils.toolbox.ToolboxDefinition | undefined
  >(undefined);
  // Store initial theme as a ref to prevent theme changes from re-injecting the workspace.
  const themeRef = useRef(theme);
  themeRef.current = theme;
  // Tracks workspace loads (as opposed to user edits).
  const pendingLoadsRef = useRef(0);
  const [history, setHistory] = useState({canUndo: false, canRedo: false});
  const currentBlocksRef = useRef<WorkspaceSerialization | null>(null);
  const onWorkspaceChangeRef = useRef<(source: WorkspaceSerialization) => void>(
    () => {}
  );
  const onIntermediateChangeRef = useRef<(() => void) | undefined>(undefined);
  const [workspaceVersion, setWorkspaceVersion] = useState(0);

  // Inject the workspace once enabled; re-injects when the level data changes.
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const blocksByCategory = installSharedBlocks(sharedBlocks || []);
    // Before inject, so the first blocks drawn are already translated.
    if (localizesBlocks && !isEnglishLocale()) {
      localizeBlockDefinitions();
    }

    const blocklyDiv = document.getElementById(BLOCKLY_DIV_ID);
    if (!blocklyDiv) {
      return;
    }

    // Levelbuilder edit modes get the complete toolbox.
    let toolbox: BlocklyCore.utils.toolbox.ToolboxDefinition | undefined;
    if (isToolboxMode || isStartMode) {
      toolbox = getCompleteToolboxDefinition(blocksByCategory, isToolboxMode);
    } else if (
      !readOnly &&
      toolboxDefinition &&
      toolboxDefinition.contents?.length !== 0
    ) {
      toolbox = prepareToolbox(toolboxDefinition);
    }

    // Variable/behavior naming goes through Blockly.customSimpleDialog —
    // creating a variable crashes without one.
    const customSimpleDialog = (options: {
      bodyText: string;
      promptPrefill: string;
      onCancel: (p1: string | null) => void;
    }) => {
      Blockly.dialog.prompt(
        options.bodyText,
        options.promptPrefill,
        options.onCancel
      );
    };

    toolboxRef.current = toolbox;
    workspaceRef.current = Blockly.inject(blocklyDiv, {
      toolbox: toolbox && shownToolbox(toolbox),
      rtl: localization.rtl,
      theme: themeRef.current === 'Dark' ? cdoDark : cdoTheme,
      trashcan: true,
      readOnly: !!readOnly,
      customSimpleDialog,
      editBlocks: getAppOptionsEditBlocks(),
    } as BlocklyCore.BlocklyOptions);
    if (flyoutMarginRef.current && toolbox) {
      // Inject lays the flyout out at Blockly's own margin, so it is laid
      // out again here, before the browser draws it.
      widenFlyoutMargin(workspaceRef.current, flyoutMarginRef.current);
      workspaceRef.current.updateToolbox(shownToolbox(toolbox));
    }

    // Drags onto a placeholder keep the placeholder showing, not a marker.
    workspaceRef.current.options.plugins[
      BlocklyCore.registry.Type.CONNECTION_PREVIEWER.toString()
    ] = PlaceholderPreviewer;

    // CDO Blockly shrinks the container by the workspace-header height to
    // leave room for a header bar we don't render, leaving a gap at the
    // bottom. Reclaim the full height and resize the workspace SVG to fill.
    blocklyDiv.style.height = '100%';
    Blockly.svgResize(workspaceRef.current);

    const onChange = (e: BlocklyCore.Events.Abstract) => {
      if (pendingLoadsRef.current > 0) {
        if (e.type === BlocklyCore.Events.FINISHED_LOADING) {
          // This load's event stream is over. A load is not an edit to
          // undo: a scene's blocks never undo into the last scene's.
          pendingLoadsRef.current--;
          workspaceRef.current?.clearUndo();
        }
        return;
      }
      // The stack-room pass tidies positions, and the outline pass draws
      // hints that are not saved. Neither is an edit to save or run.
      if (
        e.group === STACK_ROOM_EVENT_GROUP ||
        e.group === OUTLINE_EVENT_GROUP
      ) {
        return;
      }
      // Toolbox editing: flag blocks that won't serialize into a category.
      if (isToolboxMode && e.type === BlocklyCore.Events.BLOCK_MOVE) {
        if (workspaceRef.current?.rendered) {
          validateBlockCategories(workspaceRef.current, {
            dynamicCategoriesHoldBlocks: true,
          });
        }
      }
      // Emit intermediate change if detected.
      if (e.type === BlocklyCore.Events.BLOCK_FIELD_INTERMEDIATE_CHANGE) {
        onIntermediateChangeRef.current?.();
        return;
      }
      // Only proceed if the event is a user edit that changes the workspace serialization.
      if (
        e.type !== BlocklyCore.Events.BLOCK_CHANGE &&
        e.type !== BlocklyCore.Events.BLOCK_MOVE &&
        e.type !== BlocklyCore.Events.BLOCK_CREATE &&
        e.type !== BlocklyCore.Events.BLOCK_DELETE &&
        e.type !== BlocklyCore.Events.VAR_CREATE &&
        e.type !== BlocklyCore.Events.VAR_RENAME &&
        e.type !== BlocklyCore.Events.VAR_DELETE
      ) {
        return;
      }
      if (!workspaceRef.current) {
        return;
      }
      // A drag out of the flyout creates the block while it is still in
      // hand, and a release over the flyout deletes it again; the move or
      // delete that ends the drag fires once the gesture is over, and that
      // is the state to keep.
      if (workspaceRef.current.isDragging()) {
        return;
      }
      let serialized = Blockly.serialization.workspaces.save(
        workspaceRef.current
      ) as WorkspaceSerialization;
      // A levelbuilder editing the level authors its locks, so they are kept.
      // For a student the locks and the outlines come from the level, not
      // from the saved project, so neither is saved.
      if (!isToolboxMode && !isStartMode) {
        serialized = withoutOutlines(withoutLocks(serialized));
      }
      currentBlocksRef.current = serialized;
      onWorkspaceChangeRef.current(serialized);
    };

    workspaceRef.current.addChangeListener(onChange);
    // After onChange, which clears the stacks when a load ends.
    const onHistoryChange = () => {
      const workspace = workspaceRef.current;
      if (!workspace) {
        return;
      }
      const canUndo = workspace.getUndoStack().length > 0;
      const canRedo = workspace.getRedoStack().length > 0;
      setHistory(last =>
        last.canUndo === canUndo && last.canRedo === canRedo
          ? last
          : {canUndo, canRedo}
      );
    };
    workspaceRef.current.addChangeListener(onHistoryChange);
    setHistory({canUndo: false, canRedo: false});
    // Levelbuilder lays a toolbox and start sources out by hand.
    const stopStackRoom =
      isToolboxMode || isStartMode
        ? undefined
        : watchStackRoom(workspaceRef.current);
    setWorkspaceVersion(version => version + 1);

    // A new language redraws every block from retranslated definitions.
    // The reload counts as a load, not an edit, so nothing is saved for it.
    // localization.on calls this at once; inject has already drawn that.
    const localeChange = createLocaleChangeHandler({
      getWorkspace: () => workspaceRef.current,
      getToolbox: () => toolboxRef.current,
      beforeReload: () => pendingLoadsRef.current++,
    });
    let subscribed = false;
    const onLocaleChange = () => {
      if (subscribed && localizesBlocks) {
        localeChange.handle();
      }
    };
    localization.on('change', onLocaleChange);
    subscribed = true;

    return () => {
      localization.off('change', onLocaleChange);
      localeChange.dispose();
      stopStackRoom?.();
      workspaceRef.current?.dispose();
      workspaceRef.current = null;
      currentBlocksRef.current = null;
    };
  }, [enabled, sharedBlocks, toolboxDefinition, prepareToolbox, readOnly]);

  // Update workspace theme on display-theme change. Resolve through
  // getUserTheme rather than applying cdoDark/cdoTheme directly: a user
  // with a persisted accessibility theme (e.g. high contrast) must get
  // that theme's dark/light variant, not the modern palette.
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (workspace) {
      const previousTheme = workspace.getTheme();
      Blockly.isDarkTheme = theme === 'Dark';
      getUserTheme(theme === 'Dark' ? cdoDark : cdoTheme).then(userTheme => {
        setThemeAndRenderBlocks(workspace, userTheme, previousTheme);
      });
    }
  }, [theme]);

  const getCode = useCallback(
    () =>
      workspaceRef.current
        ? Blockly.JavaScript.workspaceToCode(workspaceRef.current)
        : null,
    []
  );

  const loadCode = useCallback(
    (
      source: WorkspaceSerialization,
      options?: {
        lock?: boolean;
        isOwn?: (block: BlocklyCore.Block) => boolean;
      }
    ) => {
      const workspace = workspaceRef.current;
      if (!workspace) {
        return;
      }
      pendingLoadsRef.current++;
      try {
        loadBlocksToWorkspace(workspace, JSON.stringify(source));
        if (options?.lock) {
          lockBlocks(workspace, options.isOwn);
        }
        // Update ref here (instead of in change listener) since callers may read this synchronously.
        currentBlocksRef.current = source;
      } catch (e) {
        // Decrement the counter if there was an error.
        pendingLoadsRef.current--;
        throw e;
      }
    },
    []
  );

  const getCurrentBlocks = useCallback(() => currentBlocksRef.current, []);

  const getToolboxDefinition = useCallback(
    () =>
      workspaceRef.current
        ? workspaceToToolboxDefinition(workspaceRef.current, {
            dynamicCategoriesHoldBlocks: true,
          })
        : null,
    []
  );

  const subscribeToChanges = useCallback(
    (
      onWorkspaceChange: (source: WorkspaceSerialization) => void,
      onIntermediateChange?: () => void
    ) => {
      onWorkspaceChangeRef.current = onWorkspaceChange;
      onIntermediateChangeRef.current = onIntermediateChange;
      return () => {
        onWorkspaceChangeRef.current = () => {};
        onIntermediateChangeRef.current = undefined;
      };
    },
    []
  );

  // A definition swaps the toolbox in place; without one the current
  // toolbox is re-applied (to pick up options that load late). Edit modes
  // own their toolbox and ignore a passed definition.
  const refreshToolbox = useCallback(
    (definition?: BlocklyCore.utils.toolbox.ToolboxInfo) => {
      // Blockly cannot swap a category toolbox for a flyout on a live
      // workspace, so a definition of the other kind is declined: the scene
      // keeps the blocks the workspace was injected with.
      const installed = toolboxRef.current;
      const installedKind =
        installed && typeof installed !== 'string' && 'kind' in installed
          ? installed.kind
          : undefined;
      const kindMatches = definition?.kind === installedKind;
      if (definition && kindMatches && !isToolboxMode && !isStartMode) {
        toolboxRef.current = prepareToolbox(definition);
      }
      if (workspaceRef.current?.rendered && toolboxRef.current) {
        workspaceRef.current.updateToolbox(shownToolbox(toolboxRef.current));
      }
    },
    [prepareToolbox]
  );

  const undo = useCallback(() => workspaceRef.current?.undo(false), []);
  const redo = useCallback(() => workspaceRef.current?.undo(true), []);

  return {
    workspaceVersion,
    getCode,
    getCurrentBlocks,
    getToolboxDefinition,
    loadCode,
    refreshToolbox,
    subscribeToChanges,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo,
    redo,
  };
}
