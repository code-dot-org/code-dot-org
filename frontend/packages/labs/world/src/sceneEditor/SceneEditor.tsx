// Editing a `.scene` file.
//
// A palette of the project's actor templates, drawn as thumbnails the sandbox
// rendered, and the scene canvas beside it (`SceneStage`). This half is the FILE:
// parsing the document, writing it back through `onChange` so the running game
// updates, and asking the sandbox what each actor template looks like and what
// its editable properties are.
//
// The canvas and the inspector live in `SceneStage`. What this adds is the
// palette and the file.

import {Button, IconButton, Typography} from '@mui/material';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';

import {activateFile, type CustomEditorProps} from '@code-dot-org/codebridge';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';
import TextField from '@code-dot-org/component-library/textField';
import {PanelContainer} from '@code-dot-org/lab/components';
import {useMaybeLevelProperties} from '@code-dot-org/lab/contexts';
import {useAppSelector} from '@code-dot-org/lab/redux';

import {requestActorDelete} from '../actors/actorDelete';
import {purposeOf, type PaletteTab} from '../actors/actorPurpose';
import {requestActorCreate} from '../actors/create/actorCreate';
import {lookOf} from '../actors/create/actorLook';
import {requestActorEnhance} from '../actors/enhance/actorEnhance';
import {actorAt} from '../actors/enhance/actorPatch';
import {cameraAt, editCamera} from '../actors/enhance/cameraAbilities';
import type {EnhanceTarget} from '../actors/enhance/enhancements';
import {stockActorsWearing, withExpected} from '../actors/enhance/giveExpected';
import {importStockActor} from '../actors/importStockActor';
import {stockActorById} from '../actors/stock';
import {offersActor, useAppBuilder} from '../appBuilder';
import {isBackgroundPath} from '../appearance/backgroundsFolder';
import {STOCK_SPRITES} from '../appearance/stock';
import {usePicturePicker} from '../appearance/usePicturePicker';
import {useProjectImages} from '../appearance/useProjectImages';
import {projectActorIcons} from '../blockly/actorIconMeta';
import {actorIconImage} from '../blockly/actorIcons';
import {addActorThumbnails} from '../blockly/actorThumbnails';
import {buildDomainPalette} from '../blockly/domainBlocks';
import {eventChoicesIn, type EventChoice} from '../blockly/eventChoices';
import {
  unmetExpectations,
  type UnmetExpectation,
} from '../blockly/expectations';
import {eventsNarrowerFor, type NarrowEvents} from '../blockly/kindEvents';
import {fileIdForModule} from '../blockly/openModule';
import type {PlacementCamera} from '../blockly/placementCameras';
import {
  projectActorOptions,
  projectPlaceNames,
  projectSceneActorTypes,
  projectOwnMetas,
  projectRuleMetas,
  projectRuleOptions,
  projectStyleFileOptions,
} from '../blockly/projectModules';
import {placementKey} from '../blockly/scenePlacements';
import {parseScreenData} from '../blockly/screenData';
import {reveal, setRevealer} from '../callouts/reveal';
import {GeneratedCodeView} from '../debug/GeneratedCodeView';
import {JavaScriptButton} from '../debug/JavaScriptButton';
import {ShowCodeContext} from '../debug/showCode';
import {VIEWPORT_TILES} from '../engine/core/viewport';
import {CHANNELS} from '../engine/rules/channels';
import {requestFileAct} from '../files/fileActs';
import {fileLabel} from '../files/fileLabel';
import {useWorldSources} from '../files/useWorldSources';
import {isGameKind, type GameKind} from '../gameKind';
import {useOpenShortcuts} from '../layout/ShortcutsContext';
import {useScriptStep} from '../layout/TrailContext';
import {worldOpensOn, type WorldLevelProperties} from '../levelData';
import {refreshFor} from '../library/refreshRegistries';
import {gameModuleOf, MAIN_SCREEN_PATH} from '../mainWorld';
import {fingerprintOf} from '../pictures/fingerprint';
import {setDrawnPicture} from '../pictures/pictureRegistry';
import {useMaybeProgression} from '../progression/progressionContext';
import type {Affordance} from '../progression/types';
import {useQuestHoldsActor, useQuestHoldsEffect} from '../quests/questsContext';
import {
  explainAbilityOnce,
  explainBlockOnce,
  type Explained,
} from '../rules/explain';
import {ExplainBlockButton} from '../rules/ExplainBlockButton';
import {forgetSelection, setBlockExplainer} from '../rules/explainBlockMenu';
import {HowItWorksDialog} from '../rules/HowItWorksDialog';
import {gameViewSize} from '../runtime/declaredSizes';
import {browserTextMetrics} from '../runtime/driver/textMetrics';
import {pathFor, refFor} from '../runtime/fileIds';
import type {ActorSchema} from '../runtime/messages';
import {
  fileIdAt,
  filePath,
  pathAt,
  projectFiles,
  projectImagePaths,
} from '../runtime/projectFiles';
import {useWorldRuntime} from '../runtime/WorldRuntimeContext';
import {
  showsCode,
  showsVerbs,
  STARTER_BLOCKS,
  useLevelGameKind,
  useStarterTier,
} from '../starterMode';

import {ActorPalette, type PaletteActor} from './ActorPalette';
import {channelOf} from './channels';
import {atSize, fitLayout} from './docking';
import {EMPTY_HISTORY, record, redo, undo, type History} from './editHistory';
import {ExpectsDialog} from './ExpectsDialog';
import {requestLayerRemove} from './layerRemove';
import {
  drawsItself,
  localPictures,
  withoutWornPicture,
  type LocalPicture,
} from './localPictures';
import {
  gameBlocks,
  markSeen,
  newBlocksShown,
  offeredBlocks,
  type OfferedBlock,
  seenIn,
  setNewBlocksShown,
} from './newBlocks';
import {NewBlocksDialog} from './NewBlocksDialog';
import {PlaceHeading} from './PlaceHeading';
import {PlacementScriptEditor} from './PlacementScriptEditor';
import {placesOf} from './PlaceSwitcher';
import {sceneChange} from './sceneChange';
import {
  sceneFileDocument,
  screenFileDocument,
  type SceneDocumentAdapter,
} from './sceneDocument';
import styles from './sceneEditor.module.css';
import {
  clampTiles,
  layerPageName,
  MAX_SCENE_TILES,
  MIN_SCENE_TILES,
  parseScene,
  type SceneDoc,
  type WorldLayerDoc,
  type WorkspaceState,
  withPlacementPicked,
  withProperty,
  withSceneEffects,
} from './sceneModel';
import {movedTo, withSceneOrder} from './sceneOrder';
import {SceneStage, type ScenePage} from './SceneStage';
import {SceneStrip} from './SceneStrip';
import {
  readGameKind,
  screenPropertyUses,
  writeScreenWorldLayers,
} from './screenProperties';
import {StarterCard} from './StarterCard';
import {
  withDistanceLayers,
  withStarterDistance,
  type StarterDistance,
} from './starterDistance';
import {
  holdStockEffect,
  starterEffectChoices,
  starterEffectList,
  starterEffectOf,
  withKindEffect,
} from './starterEffects';
import {
  OPENING_HERO,
  OPENING_QUESTIONS,
  withGameKind,
  withOpening,
} from './starterOpening';
import {StarterOpeningDialog} from './StarterOpeningDialog';
import {withPicture} from './starterPicture';
import {StarterPlayerQuestions} from './StarterPlayerQuestions';
import {
  starterVerbsFor,
  withoutStarterVerb,
  withStarterVerb,
  withStarterVerbSet,
  withStarterVerbTold,
} from './starterVerbs';
import {projectWorldLayers} from './worldLayers';
import type {WorldProperty} from './worldProperties';
import {cameraTraitChoices, worldRuleProperties} from './worldRuleProperties';

/** How long after the last keystroke a placement's picture is asked for. */
const PICTURE_DEBOUNCE_MS = 150;

/** What a kind's file says when it elects Shows a Scene, which a Viewport is. */
const VIEWPORT_TRAIT_REF = 'Viewport#ViewportTrait';

/** Which workspace the editor is showing instead of the scene, if any. */

/** A screen's placements and code, or neither where its file does not read. */
const screenHeld = (
  contents: string | undefined,
): {actors?: Array<{id: string}>; blocks?: WorkspaceState} => {
  try {
    return JSON.parse(contents ?? '') ?? {};
  } catch {
    return {};
  }
};

export interface SceneEditorProps extends CustomEditorProps {
  /**
   * What the file is: a `.scene`, or a `.screen` holding a scene beside the
   * game's values. Decides how the scene is read out of the contents and
   * written back, and what owns its scripts.
   */
  document?: SceneDocumentAdapter;
}

/** What the shelf may withhold in the scene editor, each asked for by name. */
const SCENE_AFFORDANCES: readonly Affordance[] = [
  'scene-scripts',
  'scene-layers',
  'scene-enhance',
  'scene-open-kind',
  'scene-new-actor',
];

/**
 * `prev` with `answers` over it, or `prev` itself when they change nothing.
 *
 * What the sandbox is asked for is what the editor has not got, so an answer
 * that lacks something — a kind or a placement the sandbox cannot picture,
 * as the App's Note records cannot be — must not count as a change: a fresh
 * object asked again, and again, every few hundred milliseconds for as long
 * as the scene was open, and the stage, re-rendered each time, never sat still
 * long enough to paint the place's own picture.
 */
function withAnswers<T>(
  prev: Record<string, T>,
  answers: Record<string, T> | undefined,
): Record<string, T> {
  const changed = Object.entries(answers ?? {}).filter(
    ([key, value]) => prev[key] !== value,
  );
  return changed.length ? {...prev, ...Object.fromEntries(changed)} : prev;
}

const KIND_EFFECTS = starterEffectChoices('actor');

export const SceneEditor = ({
  fileId,
  initialContents,
  isReadOnly,
  onChange,
  document = sceneFileDocument,
}: SceneEditorProps) => {
  const {getActorInfo, hasCompiled} = useWorldRuntime();
  const {currentSources, sourcesEpoch, updateSources} = useWorldSources();
  // What a gated lab withholds here (specs/CURRICULUM_PLAN.md,
  // specs/KINDS_FROM_THE_SCENE_PLAN.md). With no progression, or an ungated
  // one, nothing is. A withheld control is drawn disabled beside the lesson
  // that grants it, and nothing else changes: a scene that has scripts or
  // layers draws and runs as it is.
  const progression = useMaybeProgression();
  // …and what App Builder leaves out altogether: layers and cameras
  // (`appBuilder`).
  const appBuilder = useAppBuilder();
  const earned = useQuestHoldsActor();
  const earnedEffect = useQuestHoldsEffect();
  // …and a starter level, most of the editor (`starterMode`).
  const starterTier = useStarterTier();
  const levelKind = useLevelGameKind();
  const [openingPutOff, setOpeningPutOff] = useState(false);
  const [playerAsked, setPlayerAsked] = useState<GameKind | null>(null);
  const pictures = usePicturePicker(currentSources.source, {
    title: 'Choose a picture',
  });
  const sourcesRef = useRef(currentSources);
  sourcesRef.current = currentSources;
  const starter = starterTier !== undefined;
  // A starter level's scenes are the project's scenes (`SceneStrip`).
  const scenes = starter ? placesOf(currentSources.source, 'scenes') : [];
  const openScene = (id: string) =>
    updateSources({
      ...currentSources,
      source: activateFile(currentSources.source, id),
    });
  // …and it is always on one: it has no way from a Screen to a scene.
  const firstScene = scenes[0]?.fileId;
  const onScreen = document.scriptKind === 'screen';
  useEffect(() => {
    if (starter && onScreen && firstScene) {
      openScene(firstScene);
    }
    // Asked again when the project changes under it: the first project a
    // level hands over can arrive after this has mounted.
  }, [starter, onScreen, firstScene, currentSources.source]);

  const withheld = useMemo(
    () =>
      new Set(
        SCENE_AFFORDANCES.filter(
          id => !(progression?.holds({kind: 'affordance', id}) ?? true),
        ),
      ),
    [progression],
  );

  const files = useMemo(
    () => projectFiles(currentSources.source),
    [currentSources],
  );
  const actorOptions = useMemo(() => projectActorOptions(files), [files]);

  // What each kind waits for another to be able to do, and the one being
  // asked about (specs/EXPECTS_PLAN.md).
  const unmet = useMemo(() => unmetExpectations(files), [files]);
  const waiting = useMemo(() => {
    const said = new Map<string, {said: string; asks: 'Who' | 'What'}>();
    for (const one of unmet) {
      const ref = refFor(files, one.kind);
      if (!said.has(ref)) {
        said.set(ref, {said: `Nothing ${one.phrase} yet`, asks: one.asks});
      }
    }
    return said;
  }, [unmet, files]);
  const waitingSaid = useMemo(
    () => new Map([...waiting].map(([ref, one]) => [ref, one.said])),
    [waiting],
  );
  const [asking, setAsking] = useState<UnmetExpectation | null>(null);
  const [explained, setExplained] = useState<Explained | null>(null);
  // A simple lab's blocks say which rule page they come from.
  useEffect(() => {
    if (!starter) {
      return;
    }
    setBlockExplainer({
      can: type => !!explainBlockOnce(sourcesRef.current.source, type),
      open: type =>
        setExplained(explainBlockOnce(sourcesRef.current.source, type) ?? null),
    });
    return () => {
      setBlockExplainer(null);
      forgetSelection();
    };
  }, [starter]);
  /** A kind being made to be given a trait, once its file is there. */
  const [toGive, setToGive] = useState<{path: string; trait: string} | null>(
    null,
  );
  /**
   * What was unmet before something a starter level asks after: an
   * ability given, an actor made. Whatever is unmet once it lands, and was
   * not before, is asked about at once.
   */
  const askAfter = useRef<Set<string> | null>(null);
  const unmetKey = (one: UnmetExpectation) => `${one.kind} ${one.expects}`;
  useEffect(() => {
    if (toGive && files[`${toGive.path}.actor`] !== undefined) {
      setToGive(null);
      giveExpected(toGive.path, toGive.trait);
    }
    // giveExpected reads the latest sources itself.
  }, [toGive, files]);
  useEffect(() => {
    const before = askAfter.current;
    if (!before) {
      return;
    }
    askAfter.current = null;
    const fresh = unmet.find(one => !before.has(unmetKey(one)));
    if (fresh) {
      setAsking(fresh);
    }
    // Asked once, after the change that was waited on.
  }, [unmet]);
  /** Ask about what the next change leaves unmet: a starter level's. */
  const askAfterNextChange = () => {
    if (starter) {
      askAfter.current = new Set(unmet.map(unmetKey));
    }
  };

  /**
   * The events an actor of a kind can start a section with, for the scene
   * inspector's quick add (`blockly/eventChoices`): what a placement's own
   * script can hold, narrowed to what reaches that kind. Built when the menu
   * asks, and kept until the files change — building a palette is not
   * something to do on every edit of the scene.
   */
  const eventsCache = useRef<{
    files: Record<string, string>;
    choices: EventChoice[];
    narrow: NarrowEvents;
  } | null>(null);
  const eventsFor = useCallback(
    (kind: string): EventChoice[] => {
      if (eventsCache.current?.files !== files) {
        const palette = buildDomainPalette(projectRuleMetas(files), {
          fileKind: 'placement',
          ownProperties: projectOwnMetas(files),
        });
        eventsCache.current = {
          files,
          choices: eventChoicesIn(palette.toolbox, palette.blocks),
          narrow: eventsNarrowerFor(files),
        };
      }
      const held = eventsCache.current;
      return held.narrow(held.choices, kind);
    },
    [files],
  );
  // The project's themes, for the scene's own choice and for each placement's
  // (specs/STYLES_PLAN.md).
  const themeOptions = useMemo(() => projectStyleFileOptions(files), [files]);

  /**
   * The kinds with a file of their own, and what each calls itself — what
   * `Enhance ⟨Hero⟩…` and `Open ⟨Hero⟩` say and act on. A world's own actor
   * has no file to open and is not here.
   */
  const kinds = useMemo(
    () =>
      Object.fromEntries(
        actorOptions
          .filter(([, path]) => fileIdForModule(currentSources.source, path))
          .map(([name, path]) => [path, {name}]),
      ),
    [actorOptions, currentSources],
  );
  /** The Enhance checklist on a kind, asked of the lab as the file menus ask. */
  const enhanceKind = useCallback(
    (type: string) => {
      const kind = kinds[type];
      if (kind) {
        void requestActorEnhance({
          kind: 'actor',
          path: pathAt(currentSources.source, type),
          name: kind.name,
        });
      }
    },
    [kinds, currentSources],
  );
  /**
   * A new kind, from the Actor Creator. The world stays the tab in front,
   * and the kind that was made is the one in hand: a learner who asked from
   * the scene wants to place it.
   */
  const newActor = (purpose?: PaletteTab) => {
    // A template may bring a trait nothing else answers: a pad.
    // Set before asking: the new file may land before the answer does.
    askAfterNextChange();
    void requestActorCreate(purpose).then(path => {
      if (!path) {
        askAfter.current = null;
      }
      if (path) {
        setSelected(path);
        setTakenByKey(false);
      }
    });
  };
  /** A kind's own file, made the active tab. */
  const openKind = useCallback(
    (type: string) => {
      const fileId = fileIdForModule(currentSources.source, type);
      if (fileId) {
        updateSources({
          ...currentSources,
          source: activateFile(currentSources.source, fileId),
        });
      }
    },
    [currentSources, updateSources],
  );
  /**
   * A kind taken out of the project, from the palette's Delete. The file
   * menus ask first, saying where it is used (`actors/actorDelete`).
   */
  const deleteKind = useCallback((path: string) => {
    void requestActorDelete(path).then(deleted => {
      if (deleted) {
        setSelected(null);
      }
    });
  }, []);
  const worldPath = useMemo(() => gameModuleOf(files) ?? '', [files]);

  /** The project's scenes by name, each worth its id, for the World's scene. */
  const sceneChoices = useMemo(() => {
    const names = projectPlaceNames(files);
    return Object.keys(projectSceneActorTypes(files))
      .map(ref => [names[ref] ?? ref, ref] as const)
      .sort(([a], [b]) => a.localeCompare(b));
  }, [files]);

  /** The window this scene will be seen through — see `gameViewSize`. */
  const visible = useMemo(
    () => gameViewSize(files[`${MAIN_SCREEN_PATH}.screen`]),
    [files],
  );

  // A screen other than the Main Screen is shown at the Main Screen's size,
  // since that is the only size the game shows it at. Its `size` is kept as
  // the size it was last arranged at, which the engine measures its anchors
  // from (`World.applyAnchors`); written back, it is the Main Screen's.
  const mainSize = useMemo(
    () => parseScene(files[`${MAIN_SCREEN_PATH}.screen`] ?? '').size,
    [files],
  );
  const otherScreen =
    document.scriptKind === 'screen' &&
    filePath(currentSources.source, fileId) !== `${MAIN_SCREEN_PATH}.screen`;
  /** The document as the stage shows it (`docking.fitLayout`, `atSize`). */
  const asShown = (doc: SceneDoc) =>
    fitLayout(otherScreen ? atSize(doc, mainSize) : doc);
  const [scene, setScene] = useState(() =>
    asShown(document.read(initialContents)),
  );
  // The file as last known — what a write is made from, so a world's blocks
  // come through a scene edit untouched. A ref for writing, since several
  // commits may land in one tick, and a state beside it for what is drawn
  // from the file itself (the world's header).
  const contentsRef = useRef(initialContents);
  /** The document when a size field took focus (`resize`). */
  const sizedFrom = useRef<SceneDoc | null>(null);
  const [fileText, setFileText] = useState(initialContents);
  // Re-seed when the lab is handed a different document — the project
  // loading, a version restored, a start-over. `sourcesEpoch` counts exactly
  // those (SourcesContext), so this editor's own writes never trip it.
  const seenEpoch = useRef(sourcesEpoch);
  useEffect(() => {
    if (seenEpoch.current === sourcesEpoch) {
      return;
    }
    seenEpoch.current = sourcesEpoch;
    // What came before was another document's.
    setHistory(EMPTY_HISTORY);
    contentsRef.current = initialContents;
    setFileText(initialContents);
    setScene(asShown(document.read(initialContents)));
  }, [sourcesEpoch, initialContents, document]);

  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [schemas, setSchemas] = useState<Record<string, ActorSchema>>({});
  /** How big each kind is, for the kinds that declare a picture. */
  const [sizes, setSizes] = useState<
    Record<string, {width: number; height: number}>
  >({});
  /**
   * …and what each scales itself by, which is the other half of how big it is
   * drawn and the half a placement usually does not carry
   * (`stageGeometry.KindScales`).
   */
  const [scales, setScales] = useState<Record<string, {x: number; y: number}>>(
    {},
  );
  /**
   * …and how big particular placements are, for the ones drawn on their own
   * — a Label made wider than its kind (`ThumbnailsReadyMessage.placementSizes`).
   */
  const [placementSizes, setPlacementSizes] = useState<
    Record<string, {width: number; height: number}>
  >({});
  /**
   * Which symbol each kind elected, read out of the files. Read here rather
   * than from the registry the Blockly editor fills (`setActorIcons`), since
   * a scene may be the first tab opened and the registry is empty until a
   * Blockly file has been.
   */
  const icons = useMemo(() => projectActorIcons(files), [files]);
  /** What the palette draws for a kind: its elected symbol, else its picture. */
  const pictureOf = (path: string): string | undefined =>
    actorIconImage(icons[path] ?? '') ?? thumbnails[path];
  // The picker template to PLACE; null is the stage's select mode.
  const [selected, setSelected] = useState<string | null>(null);
  // The Actor Creator answers with a path; the palette names a kind by id.
  useEffect(() => {
    if (selected && refFor(files, selected) !== selected) {
      setSelected(refFor(files, selected));
    }
  }, [files, selected]);
  /** Counts the times focus was sent to the stage (`SceneStage.focusAsked`). */
  const [stageFocus, setStageFocus] = useState(0);
  /** The tile an actor put down on the stage came from, to go back to. */
  const [tileFocus, setTileFocus] = useState<{path: string} | null>(null);
  /** Whether the actor in hand was taken by a key (`SceneStage.onBackToTile`). */
  const [takenByKey, setTakenByKey] = useState(false);
  const openShortcuts = useOpenShortcuts();
  // THE COLUMN BESIDE THE STAGE is the Toolbox while nothing is selected,
  // and the selection's Properties and Effects while something is: a
  // placement picked on the stage, or the World, the Scene or the Screen
  // picked from the Toolbox (specs/PROPERTIES_PANEL_PLAN.md).
  const [side, setSide] = useState<'properties' | 'toolbox'>('toolbox');
  const [facet, setFacet] = useState<'properties' | 'effects'>('properties');
  /**
   * Whether the page itself is selected, rather than a placement on it: what
   * the column goes back to when a placement is let go.
   */
  const pageChosen = useRef(false);
  const [propertiesSlot, setPropertiesSlot] = useState<HTMLDivElement | null>(
    null,
  );
  const [page, setPage] = useState<ScenePage>('world');
  /** What is selected on the stage, by name, and a placement's kind. */
  const [selection, setSelection] = useState<string | null>(null);
  const [selectedKind, setSelectedKind] = useState<string | undefined>();
  /** The placement selected on the stage, by id, for its card's channel. */
  const [selectedPlacement, setSelectedPlacement] = useState<
    string | undefined
  >();
  /** Whether a starter level's card is the camera's (`cameraAbilities`). */
  const [cameraChosen, setCameraChosen] = useState(false);
  /** Counts the times the column let go of the selection. */
  const [letGoAsked, setLetGoAsked] = useState(0);
  const starterRef = useRef(starter);
  starterRef.current = starter;
  const onSelection = useCallback(
    (label: string | null, kind?: string, placement?: string) => {
      setSelection(label);
      setSelectedKind(label ? kind : undefined);
      setSelectedPlacement(label ? placement : undefined);
      // An actor chosen on the stage puts the camera's card away.
      if (label) {
        setCameraChosen(false);
      }
      // A starter level has no inspector: the column stays the palette.
      if (label && !starterRef.current) {
        pageChosen.current = false;
        setSide('properties');
      } else if (!pageChosen.current) {
        setSide('toolbox');
      }
    },
    [],
  );
  /**
   * The place's picture as this editor draws it, offered to the keeper, which
   * keeps it when the project has been still a moment (`pictures/PictureKeeper`).
   * Through a ref, since it is asked a while after the render that made it.
   */
  const latestSources = useRef(currentSources);
  latestSources.current = currentSources;
  const keepPicture = useCallback(
    (picture: string) => {
      setDrawnPicture(fileId, {
        dataUrl: picture,
        fingerprint: fingerprintOf(latestSources.current.source, fileId),
      });
    },
    [fileId],
  );
  /** The kind being dragged out of the palette, while it is (`ActorPalette`). */
  const [incoming, setIncoming] = useState<string | null>(null);
  /**
   * The document as it is being edited — a field half-typed — which the stage
   * reports before committing it (`SceneStage.onDocPreview`). Pictures are
   * asked for against THIS, so the placement under edit is painted while the
   * typing goes on rather than once the field is left; the committed `scene` is
   * still what is written back.
   */
  const [liveScene, setLiveScene] = useState<SceneDoc | null>(null);
  useEffect(() => setLiveScene(null), [scene]);

  // `getActorInfo` is a fresh closure each render; hold it in a ref so the fetch
  // effect doesn't re-run every render.
  const infoFn = useRef(getActorInfo);
  infoFn.current = getActorInfo;

  // Introspect the actor templates (thumbnails + property schemas) as soon as the
  // project has compiled once (compiler warm, surfaces up) and we have actors + a
  // world — not waiting for the game to boot. Merge so new templates fill in.
  useEffect(() => {
    const paths = actorOptions.map(([, path]) => path);
    if (!hasCompiled || !paths.length || !worldPath) {
      return;
    }
    if (paths.every(path => thumbnails[path])) {
      return;
    }
    let alive = true;
    void infoFn.current(paths, worldPath).then(info => {
      if (alive) {
        // The same objects when the answer adds nothing: a kind the sandbox
        // cannot picture stays missing, and a fresh object would run this
        // effect again and ask again, without end (`withAnswers`).
        setThumbnails(prev => withAnswers(prev, info.thumbnails));
        // …and for every other view of an actor, the actor picker among them.
        addActorThumbnails(info.thumbnails);
        setSchemas(prev => withAnswers(prev, info.schemas));
        setSizes(prev => withAnswers(prev, info.sizes));
        setScales(prev => withAnswers(prev, info.scales));
      }
    });
    return () => {
      alive = false;
    };
  }, [actorOptions, worldPath, hasCompiled, thumbnails]);

  // …and a picture of each PLACEMENT that overrides anything, because a kind's
  // picture is not a placement's: three Labels on one scene say three different
  // things, and drawing them all from the kind is three identical smudges
  // (specs/UI_ACTORS.md). Keyed by content, so a placement that changed nothing
  // is not re-rendered and two that match are rendered once.
  const pictured = liveScene ?? scene;

  // PICTURES READ FROM THE FILES, before the sandbox is asked for anything.
  // A `define drawing` cannot set anything, so a placement's picture can be
  // had by reading the rows against the placement's own values and painting
  // them here, on this keystroke (`localPictures`). The sandbox is asked only
  // for what the reading could not finish — a drawing that reads the time or
  // a rule's live state — and for kinds that wear a picture instead.
  const measure = useMemo(() => browserTextMetrics(), []);
  const images = useProjectImages(currentSources.source);
  const imageFor = useCallback(
    (sprite: string) => {
      // A `draw image` names a picture as the engine does — bare, or with a
      // cell after a `#` — and the project's decoded images go by file name.
      const name = sprite.replace(/#.*$/, '');
      return images[name] ?? images[`${name}.png`];
    },
    [images],
  );
  // The reading depends on the files, the images and the measure and nothing
  // else, so within one set of them a key names one picture for good.
  const readings = useMemo(
    () => new Map<string, LocalPicture | null>(),
    [files, images, measure],
  );
  const local = useMemo(
    () =>
      localPictures(
        files,
        pictured,
        actorOptions.map(([, path]) => path),
        measure,
        imageFor,
        readings,
      ),
    [files, pictured, actorOptions, measure, imageFor, readings],
  );

  const placements = useMemo(
    () =>
      pictured.actors.flatMap(actor => {
        // No key means the kind's own picture is the answer — nothing
        // overridden, or nothing but where it stands. A key the reading
        // finished needs nothing from the sandbox either.
        const key = placementKey(actor.type, actor.properties);
        return key && !local.complete.has(key)
          ? [{key, type: actor.type, properties: actor.properties ?? {}}]
          : [];
      }),
    [pictured, local],
  );
  // The effect depends on WHICH pictures are wanted, not on the array — the
  // array is fresh every time the document is touched, and a dragged actor
  // touches it on every frame of the drag.
  const wanted = placements
    .map(request => request.key)
    .sort()
    .join('|');
  useEffect(() => {
    // The paths are what put builders in the manifest; without them there is
    // nothing to instantiate a placement from, and the reply comes back empty.
    const paths = actorOptions.map(([, path]) => path);
    if (!hasCompiled || !worldPath || !placements.length) {
      return;
    }
    if (placements.every(request => thumbnails[request.key])) {
      return;
    }
    // A breath after the last keystroke, so typing a word asks for one
    // picture rather than one per letter. The compile behind the request is
    // a cache hit for a scene edit (`thumbnailManifest.manifestFiles`), so
    // what is being rationed is the sandbox's paint and the round trip.
    let alive = true;
    const timer = window.setTimeout(() => {
      void infoFn.current(paths, worldPath, placements).then(info => {
        if (alive) {
          // The same object when the answer adds nothing (`withAnswers`).
          setThumbnails(prev => withAnswers(prev, info.placements));
          setPlacementSizes(prev => withAnswers(prev, info.placementSizes));
        }
      });
    }, PICTURE_DEBOUNCE_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // `wanted` stands in for `placements`, which is a fresh array every time
    // the document is touched — and a dragged actor touches it on every frame
    // of the drag. What the fetch depends on is WHICH pictures are missing.
  }, [wanted, worldPath, hasCompiled, thumbnails, actorOptions, placements]);

  /**
   * What the stage draws with: the reading where it finished or where the
   * sandbox has not answered, the sandbox's picture otherwise — and each
   * picture's size beside it, from the same source.
   */
  const shown = useMemo(() => {
    const pictures: Record<string, HTMLCanvasElement> = {};
    const kindSizes = {...local.sizes, ...sizes};
    const ownSizes = {...local.sizes, ...placementSizes};
    for (const [key, canvas] of Object.entries(local.pictures)) {
      if (local.complete.has(key) || !thumbnails[key]) {
        pictures[key] = canvas;
        if (key in local.sizes) {
          kindSizes[key] = local.sizes[key];
          ownSizes[key] = local.sizes[key];
        }
      }
    }
    return {pictures, sizes: kindSizes, placementSizes: ownSizes};
  }, [local, sizes, placementSizes, thumbnails]);

  // A kind that draws itself has no use for `set sprite` or `set animation`,
  // and the inspector does not offer them (`withoutWornPicture`).
  const shownSchemas = useMemo(
    () => withoutWornPicture(schemas, type => drawsItself(files, type)),
    [schemas, files],
  );

  /**
   * Undo and redo (specs/SHELL_PLAN.md, step 5): every write is a step, and
   * a run of writes from one gesture (`group`) is one. Kept while the editor
   * is open, and forgotten when the document is replaced from outside.
   */
  const [history, setHistory] = useState<History>(EMPTY_HISTORY);
  const historyRef = useRef(history);
  historyRef.current = history;
  const writeFile = (
    written: string,
    group?: string,
    // How the write reaches the project; a write that adds a file as well
    // saves both at once.
    save: (written: string) => void = onChange,
  ) => {
    const next = record(
      historyRef.current,
      contentsRef.current,
      written,
      Date.now(),
      group,
    );
    historyRef.current = next;
    setHistory(next);
    contentsRef.current = written;
    setFileText(written);
    save(written);
  };
  // What the last undo or redo changed, said beside its buttons: the scene
  // changing under focus says nothing by itself.
  const [historySaid, setHistorySaid] = useState('');
  /** The file as a step of the history left it, put back in front. */
  const restore = (
    step: {contents: string; history: History} | undefined,
    verb: 'Undid' | 'Redid',
  ) => {
    if (!step) {
      return;
    }
    setHistorySaid(
      `${verb}: ${sceneChange(
        document.read(contentsRef.current),
        document.read(step.contents),
      )}`,
    );
    historyRef.current = step.history;
    setHistory(step.history);
    contentsRef.current = step.contents;
    setFileText(step.contents);
    setScene(asShown(document.read(step.contents)));
    onChange(step.contents);
  };
  const undoEdit = () =>
    restore(undo(historyRef.current, contentsRef.current), 'Undid');
  const redoEdit = () =>
    restore(redo(historyRef.current, contentsRef.current, Date.now()), 'Redid');
  /** The project's backgrounds by file name, for a layer's two slots. */
  const backgroundChoices = useMemo(
    () =>
      projectImagePaths(currentSources.source)
        .filter(isBackgroundPath)
        .map(path => path.split('/').pop() ?? path)
        .sort(),
    [currentSources],
  );

  /** …and its pictures, for a placement's picture property. */
  const pictureChoices = useMemo(
    () =>
      projectImagePaths(currentSources.source)
        .filter(path => !isBackgroundPath(path))
        .map(path => path.split('/').pop() ?? path)
        .sort(),
    [currentSources],
  );

  // The game's own file, whose code is never locked and whose properties
  // offer the game's enhancements.
  const isMainScreen =
    document.scriptKind === 'screen' &&
    filePath(currentSources.source, fileId) === `${MAIN_SCREEN_PATH}.screen`;
  // What every Viewport here shows: the scene the World starts with, which
  // the Main Screen names (specs/ONE_WORLD_PLAN.md).
  const heldScenes = useMemo(() => {
    const held: Record<string, SceneDoc> = {};
    const screen = parseScreenData(files[`${MAIN_SCREEN_PATH}.screen`] ?? '');
    const contents = screen?.worldScene
      ? files[`${pathFor(files, screen.worldScene)}.scene`]
      : undefined;
    if (!contents) {
      return held;
    }
    const world = parseScene(contents);
    for (const actor of scene.actors) {
      // A Viewport is a kind that elects Shows a Scene.
      const kind = files[`${pathFor(files, actor.type)}.actor`] ?? '';
      if (kind.includes(VIEWPORT_TRAIT_REF)) {
        held[actor.id] = world;
      }
    }
    return held;
  }, [scene, files]);

  const commit = (next: SceneDoc, group?: string) => {
    // A change to the layout, or to the size it divides, moves what is
    // docked; written so, the file agrees with the game.
    const fitted = fitLayout(next);
    setScene(fitted);
    writeFile(document.write(contentsRef.current, fitted), group);
  };
  /** The scene's one effect, its stock file copied in by the same write. */
  const chooseSceneEffect = (id: string) => {
    const now = latestSources.current;
    const held = holdStockEffect(now.source, id);
    const next = fitLayout(withSceneEffects(scene, starterEffectList(id)));
    if (held === now.source) {
      commit(next);
      return;
    }
    setScene(next);
    writeFile(document.write(contentsRef.current, next), undefined, written => {
      const source = {
        ...held,
        files: {
          ...held.files,
          [fileId]: {...held.files[fileId], contents: written},
        },
      };
      updateSources({...now, source});
      refreshFor(source);
    });
  };
  /** Where the scene's background is, its layer made by the same write. */
  const chooseSceneDistance = (to: StarterDistance) => {
    const now = latestSources.current;
    const layers = withDistanceLayers(worldLayers);
    const next = fitLayout(withStarterDistance(scene, to));
    setScene(next);
    writeFile(document.write(contentsRef.current, next), undefined, written => {
      const files = {
        ...now.source.files,
        [fileId]: {...now.source.files[fileId], contents: written},
      };
      const main = fileIdAt({...now.source, files}, mainScreenPath);
      if (main) {
        files[main] = {
          ...files[main],
          contents: writeScreenWorldLayers(files[main].contents ?? '', layers),
        };
      }
      const source = {...now.source, files};
      updateSources({...now, source});
      refreshFor(source);
    });
  };
  // What the world's window offers besides the world's own properties
  // (`worldRuleProperties`, specs/WORLD_RULE_FIELDS_PLAN.md).
  const ruleProperties = useMemo(() => worldRuleProperties(files), [files]);

  // The Main Screen's own header: on the Main Screen, its name, the game's.
  const worldHeader = useMemo(
    () => document.world?.read(fileText, ruleProperties),
    [document, fileText, ruleProperties],
  );
  const screenName =
    document.world && worldHeader
      ? {
          name: worldHeader.name,
          onRename: (name: string) =>
            writeFile(document.world!.writeName(contentsRef.current, name)),
        }
      : undefined;
  // The traits a Viewport's camera may elect: the project's rules' camera
  // traits.
  const cameraChoices = useMemo(() => cameraTraitChoices(files), [files]);

  // THE WORLD, a scene's other page: the game's values and rule settings,
  // global to every scene. They are held by the Main Screen, so they are read
  // from its file and written back to it (specs/PROPERTIES_PANEL_PLAN.md).
  // Not on a screen, where game logic is not edited.
  const mainScreenPath = `${MAIN_SCREEN_PATH}.screen`;
  const mainScreenText =
    document.scriptKind === 'screen' ? undefined : files[mainScreenPath];
  const gameHeader = useMemo(
    () =>
      mainScreenText === undefined
        ? undefined
        : screenFileDocument.world!.read(mainScreenText, ruleProperties),
    [mainScreenText, ruleProperties],
  );
  /** Change the Main Screen's file, from a page that is not it. */
  const writeMainScreen = (change: (contents: string) => string) => {
    const now = latestSources.current;
    const id = fileIdAt(now.source, mainScreenPath);
    const file = id ? now.source.files[id] : undefined;
    if (!id || !file) {
      return;
    }
    const contents = change(file.contents ?? '');
    if (contents !== file.contents) {
      updateSources({
        ...now,
        source: {
          ...now.source,
          files: {...now.source.files, [id]: {...file, contents}},
        },
      });
    }
  };
  // THE WORLD'S LAYERS, which every scene shares (specs/WORLD_LAYERS_PLAN.md):
  // kept on the Main Screen, and none on a screen, which is flat.
  const worldLayers = useMemo(
    () => (document.scriptKind === 'screen' ? [] : projectWorldLayers(files)),
    [document, files],
  );
  const hasMainScreen = files[mainScreenPath] !== undefined;
  // The level's word first; else what the project was told at its opening.
  const storedKind = readGameKind(files[mainScreenPath] ?? '');
  const gameKind =
    levelKind ?? (isGameKind(storedKind) ? storedKind : undefined);

  // New blocks, announced the first time this game's drawers offer them
  // (specs/NEW_BLOCKS.md). Worked out from the rules and the actors only,
  // so moving things about the scene does not ask again.
  const channel = useAppSelector(state => state.lab.channel?.id) ?? 'local';
  const blockSourceKey = Object.entries(files)
    .filter(([path]) => path.startsWith('rules/') || path.endsWith('.actor'))
    .map(([path, text]) => `${path}\n${text}`)
    .join('\n');
  const offered = useMemo(
    () => (starter && !isReadOnly ? offeredBlocks(files) : null),
    [starter, isReadOnly, blockSourceKey],
  );
  const [starterCode, setStarterCode] = useState(false);
  const [announced, setAnnounced] = useState<OfferedBlock[] | null>(null);
  // A drawer to open once the code view has mounted to open it.
  const [toReveal, setToReveal] = useState<{
    drawer: string;
    block: string;
  } | null>(null);
  useEffect(() => {
    if (toReveal && starterCode) {
      setToReveal(null);
      void reveal({kind: 'toolbox', ...toReveal});
    }
  }, [toReveal, starterCode]);
  // While the game is being set up, what it starts with is not news: the
  // opening is due, as `openingDue` has it, or asking about the player.
  const settingUp =
    (!levelKind &&
      storedKind === undefined &&
      !openingPutOff &&
      actorOptions.every(
        ([, path]) =>
          purposeOf(files[`${pathFor(files, path)}.actor`]) === 'interface',
      )) ||
    !!playerAsked;
  const holding = settingUp || !!asking || !!explained || !!announced;
  useEffect(() => {
    if (!offered) {
      return;
    }
    const seen = seenIn(channel);
    if (!seen || settingUp) {
      markSeen(channel, offered.keys());
      return;
    }
    if (holding) {
      return;
    }
    const fresh = [...offered.values()].filter(one => !seen.has(one.type));
    if (!fresh.length) {
      return;
    }
    // A moment's wait: a question an ability asks opens just after it
    // lands, and holds this until it is answered.
    const wait = window.setTimeout(() => {
      markSeen(
        channel,
        fresh.map(one => one.type),
      );
      if (newBlocksShown()) {
        setAnnounced(fresh);
      }
    }, 400);
    return () => window.clearTimeout(wait);
  }, [offered, channel, settingUp, holding]);
  const announcedDefinitions = useMemo(
    () => (announced ? gameBlocks(files) : []),
    [announced],
  );
  const newBlocksDialog = announced && (
    <NewBlocksDialog
      blocks={announced}
      definitions={announcedDefinitions}
      onClose={keepShowing => {
        setNewBlocksShown(keepShowing);
        setAnnounced(null);
      }}
      onShow={(drawer, type, keepShowing) => {
        setNewBlocksShown(keepShowing);
        setAnnounced(null);
        setStarterCode(true);
        setToReveal({drawer, block: type});
      }}
    />
  );
  const writeWorldLayers = (layers: WorldLayerDoc[]) =>
    writeMainScreen(contents => writeScreenWorldLayers(contents, layers));
  const game = screenFileDocument.world!;
  const worldInspector = gameHeader
    ? {
        header: gameHeader,
        title: 'World',
        onEnhance: () =>
          void requestActorEnhance({
            kind: 'game',
            path: MAIN_SCREEN_PATH,
            name: gameHeader.name,
          }),
        // A rule's property is a rule setting; the game's own is a value's
        // starting value.
        onSetDefault: (property: WorldProperty, value: string) => {
          const found =
            property.setter &&
            ruleProperties.find(each => each.setter === property.setter);
          writeMainScreen(contents =>
            found
              ? game.writeRuleValue(contents, found, value)
              : game.writeDefault(contents, property.name, value),
          );
        },
        onAddProperty: (name: string, type: string) =>
          writeMainScreen(contents => game.addProperty!(contents, name, type)),
        // …and one taken away, naming the files whose code uses it first.
        onRemoveProperty: (name: string) =>
          writeMainScreen(contents => game.removeProperty!(contents, name)),
        propertyUses: (name: string) =>
          screenPropertyUses(currentSources.source, MAIN_SCREEN_PATH, name).map(
            id => fileLabel(currentSources.source.files[id]),
          ),
        // …and the scene the World starts with.
        sceneChoices,
        onWorldScene: (path: string | undefined) =>
          writeMainScreen(contents => game.writeWorldScene(contents, path)),
        // …and how many rules it holds, for the button that opens them.
        ruleCount: projectRuleOptions(files).length,
      }
    : undefined;
  /** The page shown with nothing selected: a screen has no World. */
  const shownPage =
    worldInspector || page.startsWith('layer:') ? page : 'scene';
  const isScreen = document.scriptKind === 'screen';
  /** Pick the World, the Scene, a layer, or the Screen: what the column modifies. */
  const choosePage = (chosen: ScenePage) => {
    setPage(chosen);
    pageChosen.current = true;
    setSide('properties');
    // A page's properties are not the actor in hand's: it is put down.
    setSelected(null);
    if (selection) {
      setLetGoAsked(asked => asked + 1);
    }
  };
  /** Let go of whatever is selected, and show the Toolbox. */
  const letGo = () => {
    pageChosen.current = false;
    if (selection) {
      setLetGoAsked(asked => asked + 1);
    }
    setSide('toolbox');
  };
  /** What the column modifies: a placement's kind, else the page. */
  const modifying = selection
    ? (actorOptions.find(([, path]) => path === selectedKind)?.[0] ?? selection)
    : isScreen
      ? 'Screen'
      : shownPage === 'world'
        ? 'World'
        : shownPage.startsWith('layer:')
          ? layerPageName(
              worldLayers.find(layer => `layer:${layer.id}` === shownPage) ?? {
                id: shownPage.slice('layer:'.length),
              },
            )
          : 'Scene';
  /** The pages the Toolbox offers to pick, ahead of the actors. */
  const pages = isScreen
    ? [{id: 'scene', name: 'Screen', icon: 'display'}]
    : [
        ...(worldInspector
          ? [{id: 'world', name: 'World', icon: 'earth-americas'}]
          : []),
        // A layer's page is opened from the stage's layer strip.
        {id: 'scene', name: 'Scene', icon: 'map'},
      ];

  /**
   * The third view (specs/SCENE_FIRST.md, "The editor's modes"): a placement's
   * workspace, or the scene's own, in the editor's place. The scene document
   * stays here, so what the workspace writes lands in it through `commit`
   * as an inspector edit does. Which one is open is a step on the trail, so
   * the breadcrumb is the way back (specs/SHELL_PLAN.md); without the
   * layout, the header's own button is.
   */
  const [step, setScript, onTrail] = useScriptStep(fileId);
  // A scene's are a placement's code and its own; an actor's is not one here.
  const script =
    step?.kind === 'code' || step?.kind === 'drawing' ? null : step;
  // A level whose work is in blocks opens the Main Screen on its code, as it
  // opened a world on its World view (`levelData.worldOpensOn`).
  const level = useMaybeLevelProperties<WorldLevelProperties>();
  const opensOnCode = isMainScreen && worldOpensOn(level) === 'world';
  // "Show me" the Main Screen's code (`callouts/places`, `screen.code`).
  useEffect(() => {
    if (!isMainScreen) {
      return;
    }
    setRevealer('code', () => setScript({kind: 'scene'}));
    return () => setRevealer('code', null);
  }, [isMainScreen, setScript]);
  const openedOnCode = useRef(false);
  useEffect(() => {
    if (opensOnCode && !openedOnCode.current) {
      openedOnCode.current = true;
      setScript({kind: 'scene'});
    }
  }, [opensOnCode, setScript]);
  // A REVEAL NEVER LEAVES A SCRIPT A LEARNER HAS OPEN
  // (specs/SHOW_ME_PLAN.md). While one is, the stage is not mounted to
  // answer for a selection, and this answers no: Show me then says where the
  // thing is, and rings nothing.
  const scriptOpen = script !== null;
  useEffect(() => {
    if (!scriptOpen) {
      return undefined;
    }
    setRevealer('placement', () => false);
    return () => setRevealer('placement', null);
  }, [scriptOpen]);
  // `the ⟨placement⟩` picked by clicking it: the code gives way to the stage,
  // and the click is written into the block by its id (`placementPick`).
  const [pickFor, setPickFor] = useState<{
    step: NonNullable<typeof script>;
    blockId: string;
  } | null>(null);
  /** Whether a starter level's code shows the JavaScript it becomes. */
  const [starterJs, setStarterJs] = useState(false);
  const pickOn = document.scriptKind === 'screen' ? 'screen' : 'scene';
  // Code opened any other way ends a pick that was waiting.
  useEffect(() => {
    if (script) {
      setPickFor(null);
    }
  }, [script]);
  const backToCode = (picked?: string) => {
    if (!pickFor) {
      return;
    }
    if (picked !== undefined) {
      commit(withPlacementPicked(scene, pickFor.blockId, picked));
    }
    setPickFor(null);
    setScript(pickFor.step);
  };
  const sceneModule = useMemo(
    () => document.modulePath(filePath(currentSources.source, fileId) ?? ''),
    [currentSources, fileId, document],
  );
  const scripted =
    script?.kind === 'placement'
      ? (scene.actors.find(actor => actor.id === script.id) ?? null)
      : null;
  const kindName = (type: string) =>
    actorOptions.find(([, path]) => path === type)?.[0] ??
    type.split('/').pop() ??
    type;
  const writeScript = (next: WorkspaceState) => {
    if (!script) {
      return;
    }
    if (script.kind === 'scene') {
      commit({...scene, blocks: next});
      return;
    }
    commit({
      ...scene,
      actors: scene.actors.map(actor =>
        actor.id === script.id ? {...actor, blocks: next} : actor,
      ),
    });
  };
  // A starter level's code: the game's one workspace, the Main Screen's,
  // shown from whichever scene is on the stage.
  const codeToggle = starter && showsCode(starterTier) && (
    <div className={styles.starterToggle}>
      {starterCode && <JavaScriptButton />}
      <SegmentedButtons
        size="s"
        selectedButtonValue={starterCode ? 'code' : 'stage'}
        onChange={value => {
          setStarterCode(value === 'code');
          setStarterJs(false);
        }}
        buttons={[
          {label: 'Scene', value: 'stage'},
          {label: 'Code', value: 'code'},
        ]}
      />
    </div>
  );
  // The lab's panel head over a starter level's stage and its code alike.
  const starterPanel = (history: ReactNode, body: ReactNode) => (
    <PanelContainer
      id="starter-workspace"
      headerContent="Workspace"
      leftHeaderContent={history}
      rightHeaderContent={codeToggle}
    >
      {body}
    </PanelContainer>
  );
  const howItWorks = explained && (
    <HowItWorksDialog
      explained={explained}
      onClose={() => setExplained(null)}
    />
  );
  if (starterCode && codeToggle) {
    const game = screenHeld(files[mainScreenPath]);
    const gameId = fileIdAt(currentSources.source, mainScreenPath);
    // The JavaScript of the game's code, in the same panel: its own switch,
    // since the lab's would show the scene this editor has open.
    const showingJs = {
      showing: starterJs,
      show: () => setStarterJs(true),
      hide: () => setStarterJs(false),
    };
    if (starterJs && gameId) {
      return (
        <ShowCodeContext.Provider value={showingJs}>
          <div className={styles.editor}>
            {starterPanel(null, <GeneratedCodeView fileId={gameId} />)}
          </div>
          {howItWorks}
          {starter && !explained && <ExplainBlockButton />}
          {newBlocksDialog}
        </ShowCodeContext.Provider>
      );
    }
    return (
      <ShowCodeContext.Provider value={showingJs}>
        <div className={styles.editor}>
          <PlacementScriptEditor
            key="game"
            memoryKey="starter#game"
            title="The game"
            frame={starterPanel}
            kind="screen"
            sceneModule={MAIN_SCREEN_PATH}
            placements={(game.actors ?? []).map(actor => actor.id)}
            contents={game.blocks}
            onChange={next =>
              writeMainScreen(contents =>
                JSON.stringify(
                  {...screenHeld(contents), blocks: next},
                  null,
                  2,
                ),
              )
            }
            drawers={STARTER_BLOCKS}
            isReadOnly={isReadOnly}
          />
        </div>
        {howItWorks}
        {starter && !explained && <ExplainBlockButton />}
        {newBlocksDialog}
      </ShowCodeContext.Provider>
    );
  }
  if (script && (script.kind === 'scene' || scripted)) {
    return (
      <PlacementScriptEditor
        // A workspace per placement: opening another is a new one.
        key={script.kind === 'scene' ? 'scene' : `placement:${script.id}`}
        memoryKey={`${fileId}#${script.kind === 'scene' ? 'scene' : script.id}`}
        title={
          scripted
            ? `${scripted.id} (${kindName(scripted.type)})`
            : document.scriptKind === 'screen'
              ? 'Screen'
              : 'Scene'
        }
        kind={scripted ? 'placement' : (document.scriptKind ?? 'scene')}
        actorKind={scripted?.type}
        actorName={scripted ? kindName(scripted.type) : undefined}
        sceneModule={sceneModule}
        placements={scene.actors.map(actor => actor.id)}
        contents={scripted ? scripted.blocks : scene.blocks}
        onChange={writeScript}
        onBack={onTrail ? undefined : () => setScript(null)}
        backLabel={document.scriptKind === 'screen' ? 'Screen' : 'Scene'}
        pickOn={pickOn}
        onPickPlacement={blockId => {
          setPickFor({step: script, blockId});
          setScript(null);
        }}
        isReadOnly={isReadOnly}
      />
    );
  }

  /**
   * Resize the scene, in tiles.
   *
   * Placements are left exactly where they are, including any that the new size
   * leaves outside. Shrinking a scene is how an author trims it, and deleting
   * their work to do it — silently, on a keystroke, while the number is still
   * being typed — would be the worse mistake by far. An actor outside the
   * border is visible as such and can be dragged back in or removed.
   */
  const resize = (axis: 'width' | 'height', value: string) => {
    const tiles = clampTiles(value);
    if (tiles === undefined) {
      return; // mid-edit: an emptied field is not a size
    }
    const size = {...scene.size, [axis]: tiles};
    // Each keystroke is a write, and the typing one step. A screen's anchored
    // placements are moved from where they were before the typing began, so
    // the sizes typed on the way to the one meant (a 1 on the way to 16) do
    // not move them for good.
    const from = sizedFrom.current ?? scene;
    commit(
      document.scriptKind === 'screen' ? atSize(from, size) : {...scene, size},
      `size:${axis}`,
    );
  };
  const sizeFieldFocus = {
    onFocus: () => {
      sizedFrom.current = scene;
    },
    onBlur: () => {
      sizedFrom.current = null;
    },
  };

  /**
   * Ask the sandbox about a kind again, its placements' own pictures too,
   * which are keyed under it: its picture, or what its traits let a placement
   * set (a channel), has changed.
   */
  const forgetKind = (kind: string) =>
    setThumbnails(held =>
      Object.fromEntries(
        Object.entries(held).filter(([path]) => !path.startsWith(kind)),
      ),
    );

  // A starter level's card, for the actor in hand: what it can do.
  // The card's actor: the kind in hand from the palette, else the kind of
  // the placement clicked on the stage, so a click on either shows it.
  const cardPath = starter ? (selected ?? selectedKind ?? null) : null;
  const cardKind = cardPath ? kinds[cardPath] : undefined;
  const cardTarget =
    cardKind && cardPath
      ? {
          kind: 'actor' as const,
          path: pathAt(currentSources.source, cardPath),
          name: cardKind.name,
        }
      : undefined;
  // The placement clicked, when the card is its kind's: its channel is its
  // own, the one value a starter card keeps per placement.
  const cardPlacement =
    starter && !selected && selectedPlacement
      ? scene.actors.find(actor => actor.id === selectedPlacement)
      : undefined;
  const cardChannel = cardPlacement
    ? channelOf(cardPlacement, schemas[cardPlacement.type])
    : undefined;
  // "How does it work?" for a held ability, where a rule is behind it.
  const explaining = (target: EnhanceTarget) => ({
    explains: (id: string) =>
      !!explainAbilityOnce(currentSources.source, target, id),
    onExplain: (id: string) =>
      setExplained(
        explainAbilityOnce(currentSources.source, target, id) ?? null,
      ),
  });
  const actorCard = cardTarget && (
    <StarterCard
      gameKind={gameKind}
      name={cardTarget.name}
      {...explaining(cardTarget)}
      waiting={
        cardPath && waiting.has(refFor(files, pathFor(files, cardPath)))
          ? {
              ...waiting.get(refFor(files, pathFor(files, cardPath)))!,
              onChoose: () =>
                setAsking(
                  unmet.find(one => one.kind === pathFor(files, cardPath)) ??
                    null,
                ),
            }
          : undefined
      }
      channel={
        cardPlacement && cardChannel
          ? {
              current: cardChannel,
              onChoose: color =>
                commit({
                  ...scene,
                  actors: scene.actors.map(actor =>
                    actor === cardPlacement
                      ? withProperty(
                          actor,
                          CHANNELS.trait,
                          CHANNELS.channel,
                          color,
                        )
                      : actor,
                  ),
                }),
            }
          : undefined
      }
      effect={{
        current: starterEffectOf(
          actorAt(currentSources.source, cardTarget)?.effects,
        ),
        choices: KIND_EFFECTS,
        earned: earnedEffect,
        onChoose: id => {
          const source = withKindEffect(currentSources.source, cardTarget, id);
          updateSources({...currentSources, source});
          refreshFor(source);
        },
      }}
      picture={cardPath ? pictureOf(cardPath) : undefined}
      verbs={
        showsVerbs(starterTier)
          ? starterVerbsFor(currentSources.source, cardTarget)
          : []
      }
      onGive={(id, answer) => {
        askAfterNextChange();
        updateSources({
          ...currentSources,
          source: withStarterVerb(
            currentSources.source,
            cardTarget,
            id,
            answer,
          ),
        });
        forgetKind(cardPath ?? '');
      }}
      onTake={id => {
        updateSources({
          ...currentSources,
          source: withoutStarterVerb(currentSources.source, cardTarget, id),
        });
        forgetKind(cardPath ?? '');
      }}
      onTell={(id, answer) =>
        updateSources({
          ...currentSources,
          source: withStarterVerbTold(
            currentSources.source,
            cardTarget,
            id,
            answer,
          ),
        })
      }
      onSet={(setter, value) =>
        updateSources({
          ...currentSources,
          source: withStarterVerbSet(
            currentSources.source,
            cardTarget,
            setter,
            value,
          ),
        })
      }
      onDelete={cardPath ? () => deleteKind(cardPath) : undefined}
      onRename={() => {
        const fileId = fileIdForModule(currentSources.source, cardPath ?? '');
        if (fileId) {
          void requestFileAct({act: 'rename', fileId});
        }
      }}
      onPicture={() => {
        const id = fileIdForModule(currentSources.source, cardPath ?? '');
        const file = id ? currentSources.source.files[id] : undefined;
        if (!id || !file) {
          return;
        }
        void pictures.pick(lookOf(file.contents ?? '')?.value).then(picked => {
          const now = sourcesRef.current;
          const held = now.source.files[id];
          if (!picked || !held) {
            return;
          }
          updateSources({
            ...now,
            source: {
              ...now.source,
              files: {
                ...now.source.files,
                [id]: {
                  ...held,
                  contents: withPicture(held.contents ?? '', picked),
                },
              },
            },
          });
          // Asked for again: the picture this editor holds is the old one.
          forgetKind(cardPath ?? '');
        });
      }}
      isReadOnly={isReadOnly}
    />
  );
  // With no actor in hand the card is the game's: what is on the screen, and
  // how the game ends.
  const gameTarget = {
    kind: 'game' as const,
    path: MAIN_SCREEN_PATH,
    name: 'The game',
  };
  const gameCard = starter && !cardTarget && showsVerbs(starterTier) && (
    <StarterCard
      gameKind={gameKind}
      name={gameTarget.name}
      {...explaining(gameTarget)}
      game
      verbs={starterVerbsFor(currentSources.source, gameTarget)}
      onGive={(id, answer) =>
        updateSources({
          ...currentSources,
          source: withStarterVerb(
            currentSources.source,
            gameTarget,
            id,
            answer,
          ),
        })
      }
      onTake={id =>
        updateSources({
          ...currentSources,
          source: withoutStarterVerb(currentSources.source, gameTarget, id),
        })
      }
      onTell={(id, answer) =>
        updateSources({
          ...currentSources,
          source: withStarterVerbTold(
            currentSources.source,
            gameTarget,
            id,
            answer,
          ),
        })
      }
      onSet={(setter, value) =>
        updateSources({
          ...currentSources,
          source: withStarterVerbSet(
            currentSources.source,
            gameTarget,
            setter,
            value,
          ),
        })
      }
      isReadOnly={isReadOnly}
    />
  );
  // A scene bigger than the viewport has a camera worth choosing for: the
  // game Viewport's, given what it does on its own card.
  const bigScene =
    Math.max(scene.size.width, scene.size.height) > VIEWPORT_TILES;
  const cameraTarget = {
    kind: 'camera' as const,
    path: MAIN_SCREEN_PATH,
    name: 'Camera',
  };
  const cameraShown =
    starter &&
    cameraChosen &&
    bigScene &&
    !cardTarget &&
    showsVerbs(starterTier);
  const gameZoom = cameraAt(currentSources.source, cameraTarget)?.zoom ?? 1;
  const cameraCard = cameraShown && (
    <StarterCard
      gameKind={gameKind}
      name={cameraTarget.name}
      {...explaining(cameraTarget)}
      camera
      zoom={{
        current: gameZoom,
        onChoose: zoom =>
          updateSources({
            ...currentSources,
            source: editCamera(currentSources.source, cameraTarget, held => {
              const next: PlacementCamera = {...held, zoom};
              if (zoom === 1) {
                delete next.zoom;
              }
              return next;
            }),
          }),
      }}
      verbs={starterVerbsFor(currentSources.source, cameraTarget)}
      onGive={(id, answer) =>
        updateSources({
          ...currentSources,
          source: withStarterVerb(
            currentSources.source,
            cameraTarget,
            id,
            answer,
          ),
        })
      }
      onTake={id =>
        updateSources({
          ...currentSources,
          source: withoutStarterVerb(currentSources.source, cameraTarget, id),
        })
      }
      onTell={(id, answer) =>
        updateSources({
          ...currentSources,
          source: withStarterVerbTold(
            currentSources.source,
            cameraTarget,
            id,
            answer,
          ),
        })
      }
      onSet={(setter, value) =>
        updateSources({
          ...currentSources,
          source: withStarterVerbSet(
            currentSources.source,
            cameraTarget,
            setter,
            value,
          ),
        })
      }
      isReadOnly={isReadOnly}
    />
  );
  const starterCard = actorCard || cameraCard || gameCard;
  /** Put the actor in hand down and let go of the stage's selection. */
  const putDown = () => {
    setSelected(null);
    if (selection) {
      setLetGoAsked(asked => asked + 1);
      setSelection(null);
      setSelectedKind(undefined);
    }
  };
  // Over the card, the way to a new actor (the lab's Actor Creator), then
  // the way to the game's card, then the card.
  const starterFoot = starter && (
    <>
      {showsVerbs(starterTier) && !isReadOnly && (
        <div className={styles.starterNew}>
          <Button
            variant="outlined"
            color="secondary"
            size="small"
            fullWidth
            aria-haspopup="dialog"
            startIcon={<FontAwesomeV6Icon iconName="plus" iconStyle="solid" />}
            onClick={() => newActor('game')}
          >
            New actor
          </Button>
        </div>
      )}
      {bigScene && !cameraShown && showsVerbs(starterTier) && (
        <div className={styles.starterNew}>
          <Button
            variant="text"
            color="secondary"
            size="small"
            fullWidth
            startIcon={<FontAwesomeV6Icon iconName="video" iconStyle="solid" />}
            onClick={() => {
              putDown();
              setCameraChosen(true);
            }}
          >
            Camera
          </Button>
        </div>
      )}
      {(actorCard || cameraShown) && showsVerbs(starterTier) && (
        <div className={styles.starterNew}>
          <Button
            variant="text"
            color="secondary"
            size="small"
            fullWidth
            startIcon={
              <FontAwesomeV6Icon iconName="planet-ringed" iconStyle="solid" />
            }
            // Putting the actor down, and letting go of a placement on the
            // stage, leaves the game's card in its place.
            onClick={() => {
              putDown();
              setCameraChosen(false);
            }}
          >
            Game rules
          </Button>
        </div>
      )}
      {starterCard}
      {pictures.dialog}
    </>
  );

  /** The kinds, as the palette draws them, each with what it is for. */
  const paletteActors: PaletteActor[] = actorOptions.map(([name, path]) => ({
    name,
    path,
    picture: pictureOf(path),
    purpose: purposeOf(files[`${pathFor(files, path)}.actor`]),
  }));

  const historyButtons = (plain: boolean) =>
    !isReadOnly && (
      <div className={plain ? styles.historyPlain : styles.history}>
        <IconButton
          size="small"
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          disabled={!history.past.length}
          onClick={undoEdit}
        >
          <FontAwesomeV6Icon iconName="rotate-left" iconStyle="solid" />
        </IconButton>
        <IconButton
          size="small"
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!history.future.length}
          onClick={redoEdit}
        >
          <FontAwesomeV6Icon iconName="rotate-right" iconStyle="solid" />
        </IconButton>
        {openShortcuts && !starter && (
          <IconButton
            size="small"
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (/)"
            aria-haspopup="dialog"
            onClick={openShortcuts}
          >
            <FontAwesomeV6Icon iconName="keyboard" iconStyle="solid" />
          </IconButton>
        )}
        <div
          className={styles.announcer}
          role="status"
          aria-live="polite"
          data-testid="history-announcer"
        >
          {historySaid}
        </div>
      </div>
    );
  // A starter level's stage under the Workspace head, beside the column's
  // Toolbox head: two sections of one row, as the lab's panels are.
  const starterStageHead = (element: ReactNode) =>
    starter ? (
      // The scenes sit under the stage, so the toolbox keeps the full height.
      <div className={styles.starterColumn}>
        <PanelContainer
          id="starter-workspace"
          className={styles.starterStage}
          headerContent="Workspace"
          leftHeaderContent={historyButtons(true)}
          rightHeaderContent={codeToggle}
        >
          {element}
        </PanelContainer>
        <SceneStrip
          scenes={scenes}
          currentId={fileId}
          onOpen={openScene}
          onNew={() =>
            void requestFileAct({act: 'make', folder: 'scenes', answer: 'id'})
          }
          onMove={(id, to) => {
            const now = sourcesRef.current;
            const ids = placesOf(now.source, 'scenes').map(
              scene => scene.fileId,
            );
            updateSources({
              ...now,
              source: withSceneOrder(now.source, movedTo(ids, id, to)),
            });
          }}
          isReadOnly={isReadOnly}
        />
      </div>
    ) : (
      element
    );
  const giveExpected = (path: string, trait: string) => {
    const now = sourcesRef.current;
    const name =
      actorOptions.find(([, ref]) => pathFor(files, ref) === path)?.[0] ?? path;
    updateSources({
      ...now,
      source: withExpected(now.source, {kind: 'actor', path, name}, trait),
    });
    forgetKind(path);
  };

  // A new starter game is asked what kind it is. A level that says is not.
  const scenePath = filePath(currentSources.source, fileId) ?? '';
  const openingDue =
    starter &&
    showsVerbs(starterTier) &&
    !isReadOnly &&
    !levelKind &&
    hasMainScreen &&
    storedKind === undefined &&
    scenePath.endsWith('.scene') &&
    !openingPutOff &&
    paletteActors.every(actor => actor.purpose === 'interface');
  const openingDialog = openingDue ? (
    <StarterOpeningDialog
      onAccept={kind => {
        const now = sourcesRef.current;
        const source = withOpening(now.source, kind, scenePath);
        updateSources({...now, source});
        // The scene was written under this editor, which holds its own copy.
        const contents = source.files[fileId]?.contents ?? '';
        setHistory(EMPTY_HISTORY);
        contentsRef.current = contents;
        setFileText(contents);
        setScene(asShown(document.read(contents)));
        setPlayerAsked(kind);
      }}
      onSkip={() => {
        const now = sourcesRef.current;
        updateSources({...now, source: withGameKind(now.source, 'any')});
      }}
      onClose={() => setOpeningPutOff(true)}
    />
  ) : (
    playerAsked && (
      <StarterPlayerQuestions
        questions={OPENING_QUESTIONS[playerAsked]}
        onDone={ids => {
          setPlayerAsked(null);
          if (ids.length === 0) {
            return;
          }
          // What the Hero now waits on is asked about next.
          askAfterNextChange();
          const now = sourcesRef.current;
          updateSources({
            ...now,
            source: ids.reduce(
              (source, id) => withStarterVerb(source, OPENING_HERO, id),
              now.source,
            ),
          });
          forgetKind(OPENING_HERO.path);
        }}
      />
    )
  );

  const expectsDialog = asking && !isReadOnly && (
    <ExpectsDialog
      kindName={
        actorOptions.find(
          ([, ref]) => pathFor(files, ref) === asking.kind,
        )?.[0] ?? asking.kind
      }
      phrase={asking.phrase}
      asks={asking.asks}
      actors={paletteActors
        .filter(
          actor =>
            actor.purpose !== 'interface' &&
            pathFor(files, actor.path) !== asking.kind,
        )
        .map(actor => ({
          path: pathFor(files, actor.path),
          name: actor.name,
          picture: actor.picture,
        }))}
      onGive={path => {
        setAsking(null);
        giveExpected(path, asking.expects);
      }}
      stock={stockActorsWearing(asking.expects)
        .filter(
          actor =>
            offersActor(actor.id, appBuilder) &&
            earned(actor.id) &&
            (progression?.holds({kind: 'actor', id: actor.id}) ?? true) &&
            // One the project has already wears it, or was asked about above.
            !paletteActors.some(
              held => pathFor(files, held.path) === `actors/${actor.id}`,
            ),
        )
        .map(actor => {
          const look = lookOf(actor.contents);
          return {
            id: actor.id,
            name: actor.name,
            picture:
              look?.kind === 'sprite'
                ? STOCK_SPRITES.find(
                    sprite => `${sprite.id}.png` === look.value,
                  )?.dataUrl
                : undefined,
          };
        })}
      onStock={
        withheld.has('scene-new-actor')
          ? undefined
          : id => {
              const stock = stockActorById(id);
              if (!stock) {
                return;
              }
              setAsking(null);
              const now = sourcesRef.current;
              const imported = importStockActor(now.source, stock);
              updateSources({...now, source: imported.source});
              // In hand, to be put down.
              setSelected(imported.ref);
              setTakenByKey(false);
            }
      }
      onNew={
        withheld.has('scene-new-actor')
          ? undefined
          : () => {
              const trait = asking.expects;
              setAsking(null);
              void requestActorCreate('game').then(path => {
                if (path) {
                  setToGive({path, trait});
                }
              });
            }
      }
      onClose={() => setAsking(null)}
    />
  );

  const stage = (
    <div className={styles.editor}>
      {!starter && (
        <div className={styles.picker}>
          {!starter && <PlaceHeading fileId={fileId} isReadOnly={isReadOnly} />}
          {/* The Main Screen's size is the game's; another screen is shown at
            it, and a level's is how far its camera can scroll. */}
          {!otherScreen && !starter && (
            <>
              <div className={styles.sizeField}>
                <TextField
                  name="scene-width"
                  label="Width"
                  inputType="number"
                  size="s"
                  min={MIN_SCENE_TILES}
                  max={MAX_SCENE_TILES}
                  step={1}
                  value={scene.size.width}
                  disabled={isReadOnly}
                  {...sizeFieldFocus}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    resize('width', event.target.value)
                  }
                />
              </div>
              <div className={styles.sizeField}>
                <TextField
                  name="scene-height"
                  label="Height"
                  inputType="number"
                  size="s"
                  min={MIN_SCENE_TILES}
                  max={MAX_SCENE_TILES}
                  step={1}
                  value={scene.size.height}
                  disabled={isReadOnly}
                  {...sizeFieldFocus}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    resize('height', event.target.value)
                  }
                />
              </div>
              <Typography
                variant="body4"
                component="span"
                className={styles.sizeUnit}
              >
                tiles
              </Typography>
            </>
          )}
          {historyButtons(false)}
          {/*
          WHAT IS NOT HERE: whether the scene covers what is under it, and what it
          is painted out of. Both were, beside the sizes — and neither is about
          where things are, which is what this strip is for. They are properties
          of the scene, so they are in the inspector with nothing selected, where a
          reader already looks for properties (`SceneInspector`, `ThemeField`).

          The width and the height stay. They are the frame you are drawing
          inside rather than a property of the finished thing, and they are
          adjusted while looking at the canvas.
        */}
          {!starter && (
            <div className={styles.toolbarEnd}>
              <JavaScriptButton />
            </div>
          )}
        </div>
      )}
      <div className={styles.body}>
        <div className={styles.side}>
          {/* The lab's own panel head: what the column is about, and, for
              a selection, the way to let it go. The toggles beneath stay in
              one place whatever that is. */}
          <PanelContainer
            id="scene-editor-column"
            className={styles.sidePanel}
            headerClassName={styles.sideHeader}
            headerContent={
              side === 'toolbox'
                ? 'Toolbox'
                : // A page by name; a placement is named by its inspector.
                  selection
                  ? 'Modifying'
                  : `Modifying ${modifying}`
            }
            rightHeaderContent={
              side === 'properties' ? (
                <IconButton
                  size="small"
                  aria-label={`Unselect ${modifying}`}
                  title={`Unselect ${modifying}`}
                  onClick={letGo}
                >
                  <FontAwesomeV6Icon iconName="xmark" iconStyle="solid" />
                </IconButton>
              ) : undefined
            }
          >
            {side === 'properties' && (
              <div className={styles.sideTabs}>
                <SegmentedButtons
                  size="xs"
                  selectedButtonValue={facet}
                  onChange={value =>
                    setFacet(value as 'properties' | 'effects')
                  }
                  buttons={[
                    {value: 'properties', label: 'Properties'},
                    {value: 'effects', label: 'Effects'},
                  ]}
                />
              </div>
            )}
            <ActorPalette
              // A screen holds an interface, a scene a game; either tab is a
              // press away.
              key={document.scriptKind === 'screen' ? 'interface' : 'game'}
              startTab={document.scriptKind === 'screen' ? 'interface' : 'game'}
              // A starter level's stage is the game: no interface actors.
              actors={
                starter
                  ? paletteActors.filter(actor => actor.purpose !== 'interface')
                  : paletteActors
              }
              selected={selected}
              // Entering place mode clears any placed-actor selection — the
              // stage does that itself, since that selection is its state.
              onSelect={path => {
                setSelected(path);
                setTakenByKey(false);
                if (path) {
                  setCameraChosen(false);
                }
              }}
              onOpen={openKind}
              onDelete={deleteKind}
              onNew={newActor}
              newWithheld={withheld.has('scene-new-actor')}
              isReadOnly={isReadOnly}
              onDragOut={setIncoming}
              onTakenByKey={() => {
                setTakenByKey(true);
                setStageFocus(asked => asked + 1);
              }}
              focusTile={tileFocus}
              hidden={side !== 'toolbox'}
              pages={starter ? [] : pages}
              onPage={id => choosePage(id as ScenePage)}
              // A screen holds an interface, and only that; a starter level
              // has the one list.
              fixedTab={starter || document.scriptKind === 'screen'}
              bare={starter}
              foot={starterFoot}
              waiting={waitingSaid}
              onWaiting={path =>
                setAsking(
                  unmet.find(one => one.kind === pathFor(files, path)) ?? null,
                )
              }
            />
            <div className={styles.properties} hidden={side !== 'properties'}>
              <div ref={setPropertiesSlot} className={styles.propertiesBody} />
            </div>
          </PanelContainer>
        </div>
        {starterStageHead(
          <SceneStage
            propertiesSlot={propertiesSlot}
            page={shownPage}
            onSelection={onSelection}
            letGoAsked={letGoAsked}
            facet={facet}
            onShowProperties={choosePage}
            onShowToolbox={letGo}
            screenName={screenName}
            incoming={incoming}
            onPicture={isReadOnly ? undefined : keepPicture}
            doc={scene}
            onDocChange={commit}
            onDocPreview={setLiveScene}
            placing={selected}
            focusAsked={stageFocus}
            onPutDown={() => {
              if (selected) {
                setTileFocus({path: selected});
              }
              setSelected(null);
            }}
            onBackToTile={
              takenByKey && selected
                ? () => {
                    setTileFocus({path: selected});
                    setTakenByKey(false);
                  }
                : undefined
            }
            thumbnails={thumbnails}
            pictures={shown.pictures}
            schemas={shownSchemas}
            themeOptions={themeOptions}
            pictureChoices={pictureChoices}
            sizes={shown.sizes}
            placementSizes={shown.placementSizes}
            scales={scales}
            isReadOnly={isReadOnly}
            visible={visible}
            onUndo={undoEdit}
            onRedo={redoEdit}
            // A Screen's placements dock; a level's do not
            // (specs/DOCKING_PLAN.md).
            canDock={(filePath(currentSources.source, fileId) ?? '').endsWith(
              '.screen',
            )}
            pickPlacement={
              pickFor
                ? {
                    on: pickOn,
                    onPick: id => backToCode(id),
                    onCancel: () => backToCode(),
                  }
                : undefined
            }
            onEditScript={
              starter
                ? undefined
                : id => {
                    setScript(
                      id !== undefined
                        ? {kind: 'placement', id}
                        : {kind: 'scene'},
                    );
                  }
            }
            starter={starter}
            onStarterSceneEffect={starter ? chooseSceneEffect : undefined}
            onStarterSceneDistance={
              starter && hasMainScreen ? chooseSceneDistance : undefined
            }
            starterZoom={gameZoom}
            withheld={withheld}
            appBuilder={appBuilder}
            eventsFor={eventsFor}
            kinds={kinds}
            onEnhanceKind={enhanceKind}
            onOpenKind={openKind}
            sceneScriptLabel={
              document.scriptKind === 'screen' ? 'Screen code' : 'Scene code'
            }
            sceneTitle={document.scriptKind === 'screen' ? 'Screen' : 'Scene'}
            screenCode={isMainScreen}
            world={worldInspector}
            cameraChoices={cameraChoices}
            heldScenes={heldScenes}
            worldLayers={worldLayers}
            onWorldLayers={
              hasMainScreen && !isReadOnly ? writeWorldLayers : undefined
            }
            onRemoveLayer={id =>
              void requestLayerRemove(id).then(removed => {
                if (removed && page === `layer:${id}`) {
                  setPage('scene');
                }
              })
            }
            backgroundChoices={backgroundChoices}
            backgroundImages={images}
          />,
        )}
      </div>
      {expectsDialog}
      {howItWorks}
      {newBlocksDialog}
      {openingDialog}
    </div>
  );
  return stage;
};

export default SceneEditor;
