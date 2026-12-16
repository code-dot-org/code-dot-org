import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {
  toolboxToWorkspaceBlocks,
  toolboxXmlToDefinition,
} from '@cdo/apps/blockly/utils/toolbox';
import {TOOLBOX_BLOCKS} from '@cdo/apps/lab2/constants';
import useSources from '@cdo/apps/lab2/hooks/useSources';
import {setPageError} from '@cdo/apps/lab2/lab2Redux';
import {
  getStandaloneProjectId,
  getAppOptionsEditBlocks,
  getAppOptionsViewingExemplar,
  getIsLevelEditMode,
} from '@cdo/apps/lab2/projects/utils';
import {LabProps} from '@cdo/apps/lab2/types';
import getInitialSources from '@cdo/apps/lab2/utils/getInitialSources';
import Loading from '@cdo/apps/lab2/views/Loading';
import {isEnglishLocale} from '@cdo/apps/localization/templates';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';

import {localizeLevelText} from '../blockly/localizeLevelText';
import {
  installSharedBlocks,
  setupSpriteLab2BlocklyEnvironment,
} from '../blockly/setup';
import defaultSources from '../defaultSources.json';
import {unpackSources} from '../packedWorld';
import {withoutTopLevelSource} from '../topLevelSource';
import type {SpriteLab2LevelProperties, Sources} from '../types';

import SpriteLab2View from './SpriteLab2View';
import useShareCheck, {checksOnLoad} from './useShareCheck';

const isToolboxMode = getAppOptionsEditBlocks() === TOOLBOX_BLOCKS;
const isLevelEditMode = getIsLevelEditMode();
const isViewingExemplar = !!getAppOptionsViewingExemplar();

/**
 * Returns the level's toolbox as workspace blocks, if in toolbox mode.
 * Uses the JSON definition if present, or falls back to and converts
 * the XML definition, if any.
 */
function getToolboxEditSources(
  levelProperties: SpriteLab2LevelProperties
): Sources | undefined {
  if (!isToolboxMode) {
    return undefined;
  }
  const {toolboxDefinition, toolboxBlocks} = levelProperties;
  let definition = toolboxDefinition;
  if (!definition && toolboxBlocks) {
    definition = toolboxXmlToDefinition(toolboxBlocks);
  }
  return {source: toolboxToWorkspaceBlocks(definition)};
}

// Keys that are not considered student edits.
const BOOKKEEPING_KEYS: ReadonlySet<keyof Sources> = new Set<keyof Sources>([
  'chosenBlocks',
  'freeplayIntroSeen',
  'inRestrictedShareMode',
  'teacherHasConfirmedUploadWarning',
]);
const isStudentEdit = (prev: Sources, next: Sources) =>
  (Object.keys({...prev, ...next}) as (keyof Sources)[]).some(
    key => !BOOKKEEPING_KEYS.has(key) && prev[key] !== next[key]
  );

const SpriteLab2Container: React.FunctionComponent<
  LabProps<SpriteLab2LevelProperties, Sources>
> = ({levelProperties}) => {
  const dispatch = useAppDispatch();
  // A share link is play only, for its owner too.
  const isShareView = !!useAppSelector(state => state.lab.isShareView);
  const viewAsUserId = useAppSelector(state => state.progress.viewAsUserId);
  const standaloneChannelId = useMemo(getStandaloneProjectId, []);

  useEffect(() => setupSpriteLab2BlocklyEnvironment(), []);

  // Must run before getToolboxEditSources is called (blocks must exist for XML-JSON conversion)
  useEffect(() => {
    installSharedBlocks(levelProperties.sharedBlocks || []);
  }, [levelProperties.sharedBlocks]);

  // The level's start and template sources with their blocks' words in the
  // student's language. A saved project is never translated: these are
  // used only where there is none. Translated once per level, so a language
  // change cannot reinitialize the sources.
  const sourcesLevelProperties = useMemo(
    () =>
      isLevelEditMode || isEnglishLocale()
        ? levelProperties
        : {
            ...levelProperties,
            startSources: localizeLevelText(levelProperties.startSources),
            templateSources: localizeLevelText(levelProperties.templateSources),
          },
    [levelProperties]
  );

  const [sourcesReinitializedCount, setSourcesReinitializedCount] = useState(0);
  const handleReinitialize = useCallback(
    () => setSourcesReinitializedCount(c => c + 1),
    []
  );
  const {
    currentSources: storedSources,
    updateSources: updateStoredSources,
    patchSources: patchStoredSources,
    channel,
    loadError,
    ...restOutputs
  } = useSources<Sources>({
    levelProperties: sourcesLevelProperties,
    defaultSources,
    // Without this a project page loads the visitor's own project for the
    // level, not the one in the address.
    standaloneChannelId,
    onReinitialize: handleReinitialize,
    getToolboxEditSources,
    computeHasEdited: isStudentEdit,
  });
  // A student on a level with no project (the no_project level property)
  // sees the level's own sources read-only; the lab's writes are dropped here
  // so none reaches a hook that may still hold the previous level.
  const readOnlyLevel =
    levelProperties.usesProjects === false && !isLevelEditMode;
  const levelSources = useMemo(
    () =>
      readOnlyLevel
        ? getInitialSources<Sources>(sourcesLevelProperties) ??
          (defaultSources as Sources)
        : undefined,
    [readOnlyLevel, sourcesLevelProperties]
  );
  // When the level or the viewed student changes, useSources still returns
  // the earlier sources for one render, until its load effect clears them.
  // The view is not given those, so it never runs with sources that belong
  // to another level or student.
  const loadKey = `${levelProperties.id}:${viewAsUserId ?? ''}`;
  const loadedForRef = useRef<string>();
  if (storedSources === undefined) {
    loadedForRef.current = undefined;
  } else if (loadedForRef.current === undefined) {
    loadedForRef.current = loadKey;
  }
  const storedForLoad =
    loadedForRef.current === loadKey ? storedSources : undefined;
  // View only on a project page the user cannot edit, when a teacher opens a
  // student's level, and on an exemplar.
  // A level with no project shows nobody's work, so it is never view only.
  const isViewOnly =
    isViewingExemplar ||
    (!restOutputs.isEditable &&
      !isShareView &&
      !readOnlyLevel &&
      (!!levelProperties.isProjectLevel || !!viewAsUserId));
  // Such a level's start sources may write a scene's world in the packed
  // form (packedWorld.ts). It is expanded here, for readers and for the base
  // an updater builds on, so the rest of the lab only sees the grid.
  const currentSources = useMemo(() => {
    const sources = readOnlyLevel ? levelSources : storedForLoad;
    return sources && unpackSources(sources);
  }, [readOnlyLevel, levelSources, storedForLoad]);
  const updateSources = useCallback<typeof updateStoredSources>(
    (next, forceSave) => {
      if (readOnlyLevel || isShareView || isViewOnly) {
        return;
      }
      // A level being edited keeps its start sources as they are written.
      const tidy = isLevelEditMode
        ? (sources: Sources) => sources
        : withoutTopLevelSource;
      updateStoredSources(
        typeof next === 'function'
          ? prev => tidy(next(unpackSources(prev)))
          : tidy(next),
        forceSave
      );
    },
    [readOnlyLevel, isShareView, isViewOnly, updateStoredSources]
  );
  const patchSources = useCallback<typeof patchStoredSources>(
    (patch, forceSave) =>
      updateSources(prev => ({...prev, ...patch}), forceSave),
    [updateSources]
  );

  useShareCheck(channel?.id, checksOnLoad(levelProperties));

  useEffect(() => {
    if (loadError) {
      dispatch(
        setPageError({errorMessage: 'Error loading project', error: loadError})
      );
    }
  }, [loadError, dispatch]);

  if (!currentSources) {
    return <Loading isLoading={true} />;
  }
  // One view per level: a level change remounts it, so no effect of the
  // last level runs against this one's sources.
  return (
    <SpriteLab2View
      key={levelProperties.id}
      currentSources={currentSources}
      updateSources={updateSources}
      patchSources={patchSources}
      levelProperties={levelProperties}
      channelId={channel?.id}
      sourcesReinitializedCount={sourcesReinitializedCount}
      {...restOutputs}
      isEditable={restOutputs.isEditable && !isShareView}
      isShareView={isShareView}
      isViewOnly={isViewOnly}
    />
  );
};

export default SpriteLab2Container;
