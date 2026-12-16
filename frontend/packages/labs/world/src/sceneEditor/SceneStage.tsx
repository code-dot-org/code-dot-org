// The scene canvas, and the inspector beside it.
//
// Everything about arranging actors in a world: the camera, the drawing, the
// gestures, and the panel that edits the selected placement's properties.
// Everything EXCEPT which actors may be placed and where the document comes
// from, because those are the caller's: `SceneEditor` holds a file — a `.scene`,
// or a world with its main scene — and offers a palette of every actor
// template.
//
// So this takes the placements it may edit, the placements it may only draw,
// and the type a click places. It knows nothing about files, blocks, or where
// the thumbnails came from.
//
// Nor does it do arithmetic. Which actor is under a point, where a dropped
// one lands, whether the camera has to move — every answer that is a number
// comes from `stageGeometry`, which has no canvas in it and is tested as such.
// What is left here is drawing, gesture and state.

import {
  Button,
  IconButton,
  ListSubheader,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from '@mui/material';
import type {
  ChangeEvent,
  DragEvent as ReactDragEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

import Accordion from '@code-dot-org/component-library/accordion';
import Checkbox from '@code-dot-org/component-library/checkbox';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import TextField from '@code-dot-org/component-library/textField';

import {useEffectsPanel} from '../actors/editor/EffectsPanel';
import type {EventChoice} from '../blockly/eventChoices';
import {placementKey} from '../blockly/scenePlacements';
import {setRevealer} from '../callouts/reveal';
import {ColorField} from '../colorPicker/ColorField';
import {ANCHORS} from '../engine';
import {
  dividers,
  fixedSideOf,
  resize,
  undock,
  type Divider,
  type Side,
} from '../engine/core/layout';
import {DEFAULT_SCENE_COLOR} from '../engine/core/sceneColor';
import {CHANNELS} from '../engine/rules/channels';
import {SCROLLING} from '../engine/rules/scrolling';
import {STYLED} from '../engine/rules/styled';
import {VIEWPORT} from '../engine/rules/viewport';
import fields from '../formFields.module.css';
import type {Affordance} from '../progression/types';
import {useQuestHoldsEffect} from '../quests/questsContext';
import {coverSize} from '../runtime/driver/backdropPlacement';
import type {ActorSchema, PropertySchema} from '../runtime/messages';
import {thumbnailArea} from '../runtime/thumbnailFit';
import {VIEWPORT_HEIGHT, VIEWPORT_WIDTH} from '../runtime/viewport';
import {IMPORT_STYLE_VALUE, requestStyleImport} from '../styles/styleImport';

import {AngleInput} from './AngleInput';
import {CameraInspector} from './CameraInspector';
import {ChannelMenu} from './ChannelMenu';
import {
  channelLinks,
  channelNamed,
  channelOf,
  edgeToward,
  swatchSpot,
  symbolIsDark,
  symbolPoints,
} from './channels';
import {
  dividerAt,
  dockChoices,
  placementWords,
  zoneWords,
  dockedAt,
  dockedBox,
  dockedEdges,
  nudgeDivider,
  SET_BY_DOCK,
  dockZones,
  dragDivider,
  fitLayout,
  isDocked,
  withLayout,
  zoneAt,
  type DockZone,
} from './docking';
import {DockSizeField} from './DockSizeField';
import {IconAction, Lockable} from './IconAction';
import {LayerInspector} from './LayerInspector';
import {LayerPanel} from './LayerPanel';
import {RecordPanel} from './RecordPanel';
import {
  angleTo,
  handlePoint,
  normalizeRotation,
  RESIZE_HANDLES,
  resizeBox,
  rotationPoint,
  type Box,
  type ResizeHandle,
} from './rotatedResize';
import {
  legNear,
  pointNear,
  routeOf,
  spotsOf,
  withPointAt,
  withPointOn,
  withoutPoint,
  type Route,
} from './routes';
import styles from './sceneEditor.module.css';
import {SceneInspector} from './SceneInspector';
import {
  withPlacementCameraTrait,
  withPlacementCameraValue,
  withPlacementCameraRotation,
  withPlacementCameraZoom,
  asVec,
  extentOf,
  positionOf,
  chosenActors,
  linksFrom,
  placementChoices,
  propValue,
  withPicked,
  withProperty,
  type SceneDoc,
  type Placement,
  type Transform,
  type Size,
  type Vec,
  type View,
  asNum,
  DEFAULT_LAYER,
  hasScript,
  layerName,
  layerPageName,
  addWorldLayer,
  worldLayersOf,
  sceneLayerOf,
  moveWorldLayer,
  withLayerEffects,
  withWorldLayer,
  type WorldLayerDoc,
  layerOfPlacement,
  layerShade,
  parentIdOf,
  renamePlacementReferences,
  withoutPlacement,
  withPlacementAnchor,
  withSceneEffects,
  withPlacementEffects,
  withPlacementLayer,
  withPlacementDrawn,
  drawStanding,
  type DrawMove,
  withBackground,
  withScreenBackground,
  withEventHandler,
  type SceneSlotDoc,
  toLocalPosition,
  withParent,
  worldTransformOf,
} from './sceneModel';
import {
  clipCorners,
  clipsOf,
  insideClip,
  isInside,
  openedClip,
  type Clip,
} from './scrollViews';
import {
  DRAW_SIZE,
  drawnSize,
  fitView,
  hitTest,
  boundsOf,
  boundsOverlap,
  strokePoints,
  nextSelection,
  panIntoView,
  type Remembered,
  rememberedPicture,
  screenToWorld as toWorld,
  scriptButtonAt,
  worldToScreen,
  snapPoint,
  placementSize,
  snapToTile,
  type SnapBox,
  steppedBy,
  cellAt,
  cursorStep,
  zoomToward,
} from './stageGeometry';
import {
  STARTER_SCENE_SIZES,
  STARTER_SIZES,
  type StarterFacing,
  type StarterSize,
  starterFacingOf,
  starterSceneSizeOf,
  starterSizeOf,
  withQuarterTurn,
  withStarterFacing,
  withStarterSize,
} from './starterChoices';
import {StarterChoices} from './StarterChoices';
import {
  cameraTravels,
  distanceLayer,
  starterDistanceOf,
  type StarterDistance,
} from './starterDistance';
import {starterEffectChoices, starterEffectOf} from './starterEffects';
import {StarterSceneChoices} from './StarterSceneChoices';
import {useAfterImport} from './useAfterImport';
import {VectorInput} from './VectorInput';
import {
  LockBadge,
  WithheldNote,
  useWithheldPopover,
  useWithheldSentence,
} from './WithheldNote';
import type {CameraProperty} from './worldCameraCode';
import {WorldInspector, type WorldInspectorProps} from './WorldInspector';
import type {CameraTraitChoice} from './worldRuleProperties';

/** What the stage can blit: a decoded thumbnail, or a canvas painted here. */
type Picture = HTMLImageElement | HTMLCanvasElement;

/**
 * Who owns `width` and `height` — the `Has a Box` trait, not any one kind.
 *
 * Nine interface actors mean the same thing by a box, so the editor asks one
 * owner about all of them instead of knowing which kind is which
 * (specs/BOXES_PLAN.md).
 */
const BOX_OWNER = 'hasABox';
/** Small enough to grab again, which is the only floor a box needs. */
const MIN_BOX = 8;
/** How far a keyboard step resizes by, and turns by. */
const RESIZE_STEP = 8;
const TURN_STEP = 15;

/** The keys that change what the selection is drawn in front of, as Inkscape's. */
const ORDER_KEYS: Record<string, DrawMove> = {
  Home: 'front',
  PageUp: 'forward',
  PageDown: 'backward',
  End: 'back',
};

/** The four order actions, front first, with their icons and keys. */
const ORDER_ACTIONS: ReadonlyArray<{
  move: DrawMove;
  label: string;
  icon: string;
  key: string;
}> = [
  {move: 'front', label: 'Bring to Front', icon: 'bring-front', key: 'Home'},
  {
    move: 'forward',
    label: 'Bring Forward',
    icon: 'bring-forward',
    key: 'PageUp',
  },
  {
    move: 'backward',
    label: 'Send Backward',
    icon: 'send-backward',
    key: 'PageDown',
  },
  {move: 'back', label: 'Send to Back', icon: 'send-back', key: 'End'},
];
/** How big a grip is drawn and grabbed, in SCREEN pixels at any zoom. */
const HANDLE_SIZE = 9;
/**
 * The floating Code button's size, for keeping it inside the stage, and how
 * far it stands off the selection's corner — clear of the corner grip, which
 * reaches half a `HANDLE_SIZE` out from it.
 */
const SCRIPT_BUTTON = {w: 24, h: 24};
const SCRIPT_BUTTON_GAP = 10;
/** How far beyond the top edge the turn grip sits, in screen pixels. */
const TURN_REACH = 22;

const OUTSIDE_BG = '#0b0b12'; // the space beyond the scene
const SCENE_BG = '#151521'; // the scene region itself
const GRID = 'rgba(255, 255, 255, 0.07)';
const BORDER = 'rgba(255, 255, 255, 0.6)'; // outlines the placeable scene space
// Dashed: the part of a bigger scene the game's fixed viewport actually shows.
const VIEWPORT_EDGE = 'rgba(255, 214, 102, 0.75)';
const SELECT = '#4d9fff'; // highlights the selected placed actor
const HOVER = 'rgba(77, 159, 255, 0.45)'; // lighter outline for the hovered actor
// …and a third, for an actor the selected one POINTS AT. Amber rather than a
// paler blue: it is not a weaker selection, it is a different relationship, and
// two shades of one color would read as two strengths of the same thing.
const REFERENCE = '#ffb454';
/** A route's line and the squares on its points. */
const ROUTE = '#7fd4ff';
/** The zone a dragged placement would dock in: the selection's blue, faint. */
const DOCK_ZONE = 'rgba(77, 159, 255, 0.35)';
/**
 * …and its edge, blue inside dark: the fill alone is 1.9:1 on the stage, and
 * a screen's background may be any color, which one line cannot clear.
 */
const DOCK_ZONE_EDGE = [OUTSIDE_BG, SELECT] as const;
/** The line between docked sides. */
const DIVIDER = '#4d9fff';
/** How near a divider a press grabs it, in screen pixels. */
const DIVIDER_REACH = 6;
/**
 * How long a docked edge's grip is, in screen pixels. A bar along the edge
 * rather than a square on it, so it reads as "move this line".
 */
const EDGE_GRIP = 28;
/** How big a place's picture is on its longer side, in pixels. */
const PICTURE_SIZE = 240;
/** How long after the last change a place's picture is painted, in ms. */
const PICTURE_DELAY = 1500;
/** The corner mark on a placement whose workspace holds blocks. */
const SCRIPT = '#7c4dff';
/** What is not in an opened Scroll View, drawn faint behind it. */
const OUTSIDE_ALPHA = 0.3;
/** Behind what an opened Scroll View holds, so it reads over the rest. */
const OPENED_BACKING = SCENE_BG;
/**
 * Its edge and the foot of its window: the selection's blue, over a dark
 * line, since outside it is the screen's background, which may be any color.
 */
const OPENED_EDGE = SELECT;
const DEG2RAD = Math.PI / 180;

/**
 * The window a scene is seen through when the world says nothing — one object,
 * shared. A default written inline is a new object on every render, and the
 * draw effect lists the window among its dependencies, so the stage was
 * repainting on every render of its inspector for a value that never changed.
 */
const STANDARD_WINDOW: Size = {w: VIEWPORT_WIDTH, h: VIEWPORT_HEIGHT};

/** What the column shows with nothing selected; a layer's page by its id. */
export type ScenePage = 'world' | 'scene' | `layer:${string}`;

export interface SceneStageProps {
  /** The document this stage edits: its grid, and the placements it owns. */
  doc: SceneDoc;
  /** Write back — every commit, so the caller decides what persisting means. */
  onDocChange: (next: SceneDoc) => void;
  /**
   * The document as it is being edited, before it is committed — a field
   * half-typed. So a picture of the placement under edit can be asked for
   * while the typing goes on, rather than only once the field is left.
   */
  onDocPreview?: (next: SceneDoc) => void;
  /** The actor type a click places; null is select mode. */
  placing: string | null;
  /** Focus moves to the stage each time this goes up, after `placing` has. */
  focusAsked?: number;
  /** Sandbox-rendered thumbnails by type — what an actor is drawn as. */
  thumbnails: Record<string, string>;
  /**
   * Pictures painted in this window from the actor files, by placement key
   * or kind (`localPictures`). Preferred over a thumbnail for the same key:
   * the caller passes only the ones that should win.
   */
  pictures?: Record<string, HTMLCanvasElement>;
  /** Editable property schemas by type — what the inspector offers. */
  schemas: Record<string, ActorSchema>;
  /**
   * The project's themes as `[label, path]` — what a placement's `theme`
   * property offers instead of a text box (specs/STYLES_PLAN.md).
   */
  themeOptions?: ReadonlyArray<readonly [string, string]>;
  /** The project's pictures by file name, for a picture property. */
  pictureChoices?: readonly string[];
  /**
   * How big each kind is in the world, for the kinds that declare a picture.
   *
   * Absent for a sprite-backed one, which falls back to the nominal tile — see
   * `ThumbnailsReadyMessage.sizes`.
   */
  sizes?: Record<string, {width: number; height: number}>;
  /**
   * How big particular PLACEMENTS are, by `placementKey`, for the ones that
   * override anything — since what they override may be their width and
   * height (`ThumbnailsReadyMessage.placementSizes`).
   */
  placementSizes?: Record<string, {width: number; height: number}>;
  /**
   * What each kind scales itself by, for the kinds that say.
   *
   * The default a placement's own `positional.scale` falls back to: a
   * placement stores only what it OVERRIDES, so an actor whose file says `set
   * scale of this to x 1 y 2` has nothing here and was drawn as though it had
   * never been scaled (`ThumbnailsReadyMessage.scales`).
   */
  scales?: Record<string, {x: number; y: number}>;
  isReadOnly: boolean;
  /**
   * Open the workspace of one placement, or of the scene itself (undefined) —
   * the scene editor's third view (specs/SCENE_FIRST.md, "The editor's modes").
   */
  onEditScript?: (id: string | undefined) => void;
  /**
   * While set, the next click names a placement for the code it came from
   * (`blockly/placementPick`): an actor answers `onPick` with its id, and
   * nothing, or Escape, answers `onCancel`. `on` is `screen` or `scene`.
   */
  pickPlacement?: {
    on: string;
    onPick: (id: string) => void;
    onCancel: () => void;
  };
  /**
   * Undo and redo, which the editor keeps (`editHistory`); asked for by the
   * usual keys while the stage has focus.
   */
  /** Escape on the stage puts the kind in hand back, as its palette tile does. */
  onPutDown?: () => void;
  /**
   * Given when the kind in hand was taken by a key: Escape then goes back to
   * its tile with it still in hand, and Escape there puts it down.
   */
  onBackToTile?: () => void;
  /**
   * The column beside the stage where properties are shown: a selection's,
   * else the page's (`page`). Null while the column shows something else.
   * Without one, as alone in a test, they are drawn at the foot of the stage.
   */
  propertiesSlot?: HTMLElement | null;
  /**
   * Which face of the selection the column shows: its properties, or its
   * effects (the placement's own, or the page's: the world's or screen's).
   */
  facet?: 'properties' | 'effects';
  /**
   * Whose properties show with nothing selected: the World's, the scene's, or
   * one of the World's layers as `layer:<id>`. The World's by default, where
   * there is one.
   */
  page?: ScenePage;
  /**
   * Told what is selected, by name and, for a placement, its kind's path; or
   * null when nothing is.
   */
  onSelection?: (
    label: string | null,
    kind?: string,
    placement?: string,
  ) => void;
  /** The selection is let go of each time this changes from 0. */
  letGoAsked?: number;
  /** Show the properties of `page`, for a lesson that points at them. */
  onShowProperties?: (page: ScenePage) => void;
  /** Show the toolbox, for a lesson that points at the palette. */
  onShowToolbox?: () => void;
  /** The Main Screen's name, which is the game's, with its own properties. */
  screenName?: {name: string; onRename: (name: string) => void};
  onUndo?: () => void;
  /**
   * The place's picture, painted plain a while after it last changed, for
   * the switcher (specs/SHELL_FINISH_PLAN.md, step 1). Not asked in a
   * read-only project.
   */
  onPicture?: (picture: string) => void;
  onRedo?: () => void;
  /**
   * Whether a placement can be docked here: on a Screen, a placement dragged
   * into a zone at an edge docks there (specs/DOCKING_PLAN.md).
   */
  canDock?: boolean;
  /**
   * The kind being dragged out of the Actor Palette, while it is: dropped
   * on the stage it places one, and docks it if it is dropped in a zone.
   */
  incoming?: string | null;
  /**
   * The events an actor of a kind can start a section with, for the quick
   * add in the inspector (`blockly/eventChoices`). Absent, it is not offered.
   */
  eventsFor?: (kind: string) => readonly EventChoice[];
  /** What the toolbar's way into the scene's own workspace says. */
  sceneScriptLabel?: string;
  /** …and what the inspector with nothing selected is headed. */
  sceneTitle?: string;
  /** Whether the code button opens the Main Screen's code, which is never locked. */
  screenCode?: boolean;
  /**
   * What a gated lab WITHHOLDS here (specs/CURRICULUM_PLAN.md,
   * specs/KINDS_FROM_THE_SCENE_PLAN.md). A withheld control is drawn, disabled,
   * beside the lesson that grants it — so a learner looking round can tell
   * what is not theirs yet from what does not exist — and nothing else
   * changes: the canvas draws the layers and the marks the scene has, and a
   * new placement lands on the default layer.
   */
  withheld?: ReadonlySet<Affordance>;
  /**
   * App Builder (`appBuilder`): no layers and no cameras — no buttons for
   * them, no strip, no Layer on a placement. LEFT OUT rather than withheld,
   * since no lesson grants them to an app. A scene that has layers still draws
   * them.
   */
  appBuilder?: boolean;
  /**
   * A starter level (`starterMode`): the stage, its zoom and nothing else.
   * No layers, code, order bar, records or grips, and every layer's
   * placements can be clicked.
   */
  starter?: boolean;
  /** Choose the scene's one effect in the simple lab; absent leaves it out. */
  onStarterSceneEffect?: (id: string) => void;
  /** Move a starter scene's background nearer or farther. */
  onStarterSceneDistance?: (to: StarterDistance) => void;
  /** The game camera's zoom, which decides whether distance shows. */
  starterZoom?: number;
  /**
   * The kinds that have a file of their own, by type, with the name each
   * declares: what `Enhance ⟨Hero⟩…` and `Open ⟨Hero⟩` say and act on.
   */
  kinds?: Readonly<Record<string, {name: string}>>;
  /** Open the Enhance checklist on a kind — its abilities, ticked. */
  onEnhanceKind?: (type: string) => void;
  /** Make a kind's own file the active tab. */
  onOpenKind?: (type: string) => void;
  /**
   * The World: the game's values and rule settings, global to every scene, read
   * from the Main Screen (`WorldInspector`); `page` shows them. Absent on a
   * screen, and where there is no Main Screen to read.
   */
  world?: Omit<WorldInspectorProps, 'isReadOnly'>;
  /**
   * The traits the project's rules offer a camera, for a selected
   * Viewport's cameras; absent, a Viewport's are listed and not edited.
   */
  cameraChoices?: readonly CameraTraitChoice[];
  /**
   * The scene each Viewport placement shows, by placement id: the scene the
   * World starts with, parsed by the editor — drawn inside the Viewport's box,
   * dimmed, so the main scene reads as the game rather than as a readout over
   * an empty box.
   */
  heldScenes?: Readonly<Record<string, SceneDoc>>;
  /**
   * The World's layers, back to front (specs/WORLD_LAYERS_PLAN.md); absent,
   * the default alone. A screen has none.
   */
  worldLayers?: readonly WorldLayerDoc[];
  /** Change the World's layers: every scene's. Absent, they cannot be. */
  onWorldLayers?: (layers: WorldLayerDoc[]) => void;
  /** Take a layer out of the World and out of every scene. */
  onRemoveLayer?: (id: string) => void;
  /**
   * The project's backgrounds, by file name, for a layer's two slots — and
   * the same images decoded, so the canvas can draw the one a slot names
   * (specs/LAYERS_PLAN.md).
   */
  backgroundChoices?: readonly string[];
  backgroundImages?: Readonly<Record<string, HTMLImageElement>>;
  /**
   * The window this scene will be seen through, in pixels — see the guide below.
   *
   * Given by the caller rather than read from the constant, because a world
   * is shown at its Main Screen's size, and a scene drawn
   * against somebody else's window shows a dashed rectangle in the wrong
   * place. Absent is the standard window, which is what every scene had.
   */
  visible?: Size;
}

/**
 * The canvas and its inspector.
 *
 * With an actor in hand, a press paints one in the cell under it and a drag
 * paints along its path; a press on one of the same kind, on the layer it
 * would go on, takes it away, and a drag from there takes away along its
 * path. Alt places one off the grid.
 * Middle-drag (or left-drag with no actor selected) pans; the wheel zooms toward the cursor; a button
 * resets the view. In select mode, clicking a placed actor selects it, the arrow
 * keys cycle the selection (panning it into view), Shift+arrow nudges it a tile
 * (a pixel with Alt), dragging moves it, Delete removes it, and the inspector
 * edits its position and its other properties.
 */
/**
 * The quick-add menu's rows: each event under the drawer it is in, flat, as
 * a menu's children have to be its rows.
 */
const eventRows = (
  choices: readonly EventChoice[],
  onPick: (type: string) => void,
) => {
  if (choices.length === 0) {
    return [
      <MenuItem key="none" dense disabled>
        No events reach this kind
      </MenuItem>,
    ];
  }
  const rows: JSX.Element[] = [];
  let drawer = '';
  for (const choice of choices) {
    if (choice.drawer !== drawer) {
      drawer = choice.drawer;
      rows.push(
        <ListSubheader key={`drawer:${drawer}`}>{drawer}</ListSubheader>,
      );
    }
    rows.push(
      <MenuItem key={choice.type} dense onClick={() => onPick(choice.type)}>
        {choice.label}
      </MenuItem>,
    );
  }
  return rows;
};

/**
 * A button on the scene's toolbar: an icon, with its words as its accessible
 * name and the tooltip a pointer finds, as the inspector's icon actions'
 * are (`IconAction`).
 *
 * A SWITCH — the code marks, the Layers list, the Cameras list — is coloured
 * as a tab is: the brand's primary while on, neutral while off, with no box
 * either way, and `aria-pressed` says which. An action — Reset view, the
 * way into the scene's own code — is the neutral one, with no state to show;
 * that way into code wears the blocks icon every way into code does.
 */
/**
 * How the layers other than the selected one are drawn: shaded by depth,
 * not at all, or plainly. Only in the last can they be clicked.
 */
type LayerView = 'dimmed' | 'only' | 'all';
/** Each view's button, in the order a press steps through them. */
const LAYER_VIEWS: Record<
  LayerView,
  {label: string; icon: string; said: string; next: LayerView}
> = {
  dimmed: {
    label: 'Other layers: dimmed',
    icon: 'circle-half-stroke',
    said: 'Other layers dimmed; only this layer can be clicked',
    next: 'only',
  },
  only: {
    label: 'Other layers: hidden',
    icon: 'eye-slash',
    said: 'Other layers hidden',
    next: 'all',
  },
  all: {
    label: 'Other layers: shown',
    icon: 'eye',
    said: 'All layers shown, and every one can be clicked',
    next: 'dimmed',
  },
};

const ToolbarIcon = ({
  label,
  icon,
  pressed,
  lockedBy,
  ...rest
}: {
  label: string;
  icon: string;
  /** On or off, for a switch; absent for an action. */
  pressed?: boolean;
  className?: string;
  onClick?: (event: ReactMouseEvent<HTMLElement>) => void;
  /** Why a gated lab withholds it (`IconAction`). */
  lockedBy?: string;
  'aria-disabled'?: true;
  'aria-describedby'?: string;
  'aria-keyshortcuts'?: string;
  /** Where "Show me" finds it (`callouts/places`). */
  'data-callout'?: string;
}) => (
  <Tooltip title={<Lockable label={label} lockedBy={lockedBy} />}>
    <IconButton
      aria-label={label}
      aria-pressed={pressed}
      variant="text"
      color={pressed ? 'primary' : 'secondary'}
      size="extraSmall"
      {...rest}
    >
      <FontAwesomeV6Icon iconName={icon} iconStyle="solid" />
      {lockedBy && icon !== 'lock' && <LockBadge />}
    </IconButton>
  </Tooltip>
);

/** What a Viewport's camera can be told, from its inspector. */
interface CameraEditor {
  /** The traits the project's rules offer a camera. */
  choices: readonly CameraTraitChoice[];
  traits: readonly string[];
  valueOf: (property: CameraProperty) => string | undefined;
  setTrait: (trait: string, elected: boolean) => void;
  setValue: (property: CameraProperty, value: string) => void;
  /** Its zoom, 1 when it says none. */
  zoom: number;
  setZoom: (zoom: number) => void;
  /** Its rotation in degrees, 0 when it says none. */
  rotation: number;
  setRotation: (rotation: number) => void;
}

const starterSceneEffects = starterEffectChoices('scene');

export const SceneStage = ({
  doc,
  onDocChange,
  onDocPreview,
  onEditScript,
  pickPlacement,
  onPutDown,
  onBackToTile,
  propertiesSlot,
  facet = 'properties',
  page: pageProp,
  onSelection,
  letGoAsked = 0,
  onShowProperties,
  onShowToolbox,
  screenName,
  onUndo,
  onRedo,
  canDock = false,
  incoming = null,
  onPicture,
  eventsFor,
  cameraChoices,
  withheld,
  appBuilder = false,
  starter = false,
  onStarterSceneEffect,
  onStarterSceneDistance,
  starterZoom = 1,
  kinds,
  onEnhanceKind,
  onOpenKind,
  sceneScriptLabel = 'Scene code',
  sceneTitle = 'Scene',
  screenCode = false,
  world,
  heldScenes,
  worldLayers: worldLayersProp,
  onWorldLayers,
  onRemoveLayer,
  backgroundChoices,
  backgroundImages,
  placing,
  focusAsked = 0,
  thumbnails,
  pictures,
  schemas,
  themeOptions = [],
  pictureChoices = [],
  sizes,
  placementSizes,
  scales,
  isReadOnly,
  visible = STANDARD_WINDOW,
}: SceneStageProps) => {
  // The document as this stage currently has it. A drag mutates it live for
  // feedback and commits once on release, so the local copy leads and the
  // caller's follows; a document arriving from outside replaces it.
  const [scene, setScene] = useState(doc);
  useEffect(() => setScene(doc), [doc]);
  // The scene's extent in world pixels — what the camera fits and the canvas
  // draws. Read from the document, so resizing the scene moves the border.
  const extent = extentOf(scene);
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({});
  // The last picture drawn for each placement, by id, for the frames between
  // an edit and the sandbox's answer to it (`stageGeometry.rememberedPicture`).
  const remembered = useRef(new Map<string, Remembered<Picture>>());
  // The template to PLACE is the caller's (`placing`); when it is null we are in
  // select mode, where `selectedId` is the placed instance under edit.
  const selected = placing;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /**
   * Whether placements with a script wear their corner mark. On by default:
   * a scene is read for where its behavior is; off for a screenshot or a
   * crowded level.
   */
  const [showIcons, setShowIcons] = useState(true);

  // What a gated lab withholds (`WithheldNote`). A withheld control is
  // `aria-disabled`, NOT `disabled`: a disabled button leaves the tab order,
  // and a keyboard then has no way to reach it and hear why. It keeps its
  // place, wears a lock, and a press explains rather than acts. `where` tells
  // two notes about one affordance apart — scripts have a way in from the
  // toolbar and one in the inspector.
  const locked = (id: Affordance): boolean => withheld?.has(id) ?? false;
  // Whether a placement's script may be opened from the canvas — the floating
  // button, a double-click, Enter. Withheld, the inspector's button stays and
  // says which lesson brings it; the canvas offers nothing.
  const canOpenScript = Boolean(onEditScript) && !locked('scene-scripts');
  /** The open quick-add menu's anchor: the button it opened from. */
  const [eventMenu, setEventMenu] = useState<HTMLElement | null>(null);
  /** The open Dock menu's button, while it is open. */
  const [dockMenu, setDockMenu] = useState<HTMLElement | null>(null);
  const noteId = (id: Affordance, where: string) => `withheld-${id}-${where}`;
  const withheldSentence = useWithheldSentence();
  const {explain, popover: withheldPopover} = useWithheldPopover();
  const orWithheld = (id: Affordance, where: string, act: () => void) =>
    locked(id)
      ? {
          'aria-disabled': true as const,
          'aria-describedby': noteId(id, where),
          lockedBy: withheldSentence(id),
          onClick: explain(id),
        }
      : {onClick: act};
  const withheldClass = (id: Affordance) =>
    locked(id) ? styles.withheld : undefined;
  /** The note a withheld control points at, or nothing when it is held. */
  const note = (id: Affordance, where: string) =>
    locked(id) ? <WithheldNote affordance={id} id={noteId(id, where)} /> : null;
  /** The layer a new placement lands on, and the one the strip shows as selected. */
  const [selectedLayer, setSelectedLayer] = useState(DEFAULT_LAYER);
  // …with any this scene uses that the World does not state yet, as the engine
  // makes them (`layersFor`); a screen has none.
  const layers: readonly WorldLayerDoc[] = useMemo(
    () => worldLayersOf(worldLayersProp, canDock ? [] : [scene]),
    [worldLayersProp, canDock, scene],
  );
  // A layer taken out of the World leaves the default selected; one the
  // learner kept, when asked, stays.
  useEffect(() => {
    if (!layers.some(layer => layer.id === selectedLayer)) {
      setSelectedLayer(DEFAULT_LAYER);
    }
  }, [layers, selectedLayer]);
  /** How the layers other than the selected one are drawn. */
  const [layerView, setLayerView] = useState<LayerView>(
    starter ? 'all' : 'dimmed',
  );
  /** Whether the selected Viewport's camera is open in its inspector. */
  const [inspectingCamera, setInspectingCamera] = useState(false);
  // Opening the camera's inspector removes the row pressed, and closing it
  // removes its Close, so focus is placed on what takes their place.
  const [cameraFocus, setCameraFocus] = useState<'inspector' | 'row' | null>(
    null,
  );
  /** The Scroll View opened to arrange what it holds, by id. */
  const [openedScroll, setOpenedScroll] = useState<string | null>(null);
  // A placement selected closes the camera's inspector, so deselecting it
  // goes back to the world's rather than to one nobody asked for again.
  useEffect(() => {
    if (selectedId) {
      setInspectingCamera(false);
    }
  }, [selectedId]);
  /**
   * The actor-typed property being POINTED at something, if any.
   *
   * A reference's other affordance is a dropdown of every placement in the
   * scene, which is exact and unreadable the moment a level has thirty things in
   * it. Pointing is the gesture the canvas is already for: press the button
   * beside the field, then click the actor.
   *
   * The dropdown STAYS. A canvas click is not reachable from a keyboard, and
   * an affordance that is the only way to do something has to be.
   */
  const [picking, setPicking] = useState<{
    ownerId: string;
    propId: string;
  } | null>(null);
  // The placed actor under the cursor in select mode, highlighted so a heavily
  // skewed sprite (drawn far from a naive center point) is easy to find and grab.
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hover, setHoverTo] = useState<Vec | null>(null);
  // What a starter level's next one put down will be: its bar's choices for
  // the kind in hand. The size is kept from kind to kind; which way it faces
  // and stands is that kind's, and starts over with the next.
  const [placeSize, setPlaceSize] = useState<StarterSize>('medium');
  const [placeFacing, setPlaceFacing] = useState<StarterFacing>('right');
  const [placeRotation, setPlaceRotation] = useState(0);
  const placeScale = starter ? STARTER_SIZES[placeSize] : 1;
  useEffect(() => {
    setPlaceFacing('right');
    setPlaceRotation(0);
  }, [selected]);
  /** Where a kind dragged from the palette would land, while it is over. */
  const [dropAt, setDropAtTo] = useState<Vec | null>(null);
  /** Which way a draggable line under the pointer runs, for the cursor. */
  // A point snapped to the same place is the same point: no render, no paint.
  const samePoint = (to: Vec | null) => (was: Vec | null) =>
    was && to && was.x === to.x && was.y === to.y ? was : to;
  const setHover = (to: Vec | null) => setHoverTo(samePoint(to));
  const setDropAt = (to: Vec | null) => setDropAtTo(samePoint(to));
  const [overLine, setOverLine] = useState<'across' | 'down' | null>(null);
  const [size, setSize] = useState<Size>({w: 0, h: 0});
  const [view, setView] = useState<View | null>(null);
  const [panning, setPanning] = useState(false);
  // Inspector field drafts keyed by field name: `id`, or `${ownerId}.${propId}`
  // for a scalar, or `${ownerId}.${propId}.x` / `.y` for a vector component.
  // Strings so a field can be cleared mid-edit; seeded from the selected actor on
  // selection change and after a drag; a scalar edit applies live + commits on
  // blur, an id edit renames on blur.
  const [draft, setDraft] = useState<Record<string, string>>({});

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** The selection's inspector in the palette's column, when it is there. */
  const columnRef = useRef<HTMLDivElement>(null);
  // Latest scene, for gesture handlers that commit once at the end (a drag mutates
  // it live for feedback but writes `onChange` only on release).
  const sceneRef = useRef(scene);
  const earnedEffect = useQuestHoldsEffect();
  sceneRef.current = scene;
  // Active pan gesture: the pointer/offset at drag start (a ref so pointermove
  // doesn't need it in a dependency).
  const panRef = useRef<{
    sx: number;
    sy: number;
    ox: number;
    oy: number;
    id: number;
  } | null>(null);
  // Active actor-move gesture: which instance, the grab offset (actor − pointer,
  // in world units), the pointer id, and whether it actually moved.
  /**
   * A grip being dragged: which one, the box as it was when the drag began,
   * and where the pointer started.
   *
   * THE BOX AS IT WAS, not as it is. Each move works out the answer from the
   * TOTAL movement since the press rather than accumulating per-event deltas,
   * so a slow drag and a fast one over the same distance land in the same
   * place and nothing rounds away (`rotatedResize`, ported from Sketch Lab).
   */
  const gripRef = useRef<{
    handle: ResizeHandle | 'turn';
    start: Box;
    from: {x: number; y: number};
    pointerId: number;
  } | null>(null);

  const dragRef = useRef<{
    id: string;
    offX: number;
    offY: number;
    pointerId: number;
    moved: boolean;
    /** What it snaps by (`snapBoxOf`). */
    box?: SnapBox;
    /** Where the pointer last was, for the zone it is let go in. */
    last?: Vec;
  } | null>(null);
  /** The zone a dragged placement would dock in if let go now. */
  const [dockZone, setDockZone] = useState<DockZone | null>(null);
  /** The selected actor's route point in hand, 1 being the first. */
  const [routePoint, setRoutePoint] = useState<number | null>(null);
  const routeDragRef = useRef<{
    index: number;
    pointerId: number;
    moved: boolean;
  } | null>(null);
  /** The line between two docked sides, while it is dragged. */
  const dividerRef = useRef<{
    line: Divider;
    pointerId: number;
    moved: boolean;
  } | null>(null);

  /**
   * A stroke of the brush (specs/SHELL_PLAN.md, step 3). A press on an
   * empty cell paints one of the kind in hand, and a press on a placement of
   * that kind takes it away; the drag that follows does the same in each
   * cell it crosses, and nothing twice in one cell. The scene is written once,
   * when the stroke ends, as a drag writes it.
   */
  const strokeRef = useRef<{
    mode: 'paint' | 'erase';
    pointerId: number;
    last: Vec;
    done: Set<string>;
    changed: boolean;
  } | null>(null);
  /**
   * Whether a stroke just ended: the click that ends one has already been
   * acted on. A click with no press before it, as a test sends, is a stroke
   * of one cell.
   */
  const strokedRef = useRef(false);

  // Entering place mode drops any placed-actor selection: the two modes are
  // exclusive, and an inspector for something you are no longer editing is a
  // panel in the way.
  useEffect(() => {
    if (placing) {
      setSelectedId(null);
    }
  }, [placing]);

  // Decode thumbnail data URLs to images for canvas drawing. By the URL each
  // was decoded from, so a kind whose picture changes is decoded again.
  const decodedFrom = useRef<Record<string, string>>({});
  useEffect(() => {
    for (const [type, url] of Object.entries(thumbnails)) {
      if (decodedFrom.current[type] === url) {
        continue;
      }
      decodedFrom.current[type] = url;
      const image = new Image();
      image.onload = () => {
        // Not one overtaken by a newer picture while it loaded.
        if (decodedFrom.current[type] === url) {
          setImages(prev => ({...prev, [type]: image}));
        }
      };
      image.src = url;
    }
  }, [thumbnails]);

  // Track the pane size; the canvas buffer follows it so the scene fills the space.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    const observer = new ResizeObserver(entries => {
      const rect = entries[0].contentRect;
      setSize({w: Math.round(rect.width), h: Math.round(rect.height)});
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  // Initialise the camera to the fit view once the pane has a size.
  //
  // `extent` is read but not depended on: resizing the scene must NOT move a
  // camera the author has panned or zoomed — they resized the scene, not the
  // view. `Fit` is how they ask for the new extent to be framed.
  const extentRef = useRef(extent);
  extentRef.current = extent;
  useEffect(() => {
    if (size.w > 0 && size.h > 0 && !view) {
      setView(fitView(size.w, size.h, extentRef.current));
    }
  }, [size, view]);

  // …and again when a starter level's size is picked, which asks to see
  // the whole of the scene it made.
  const [refitAsked, setRefitAsked] = useState(false);
  useEffect(() => {
    if (refitAsked && size.w > 0 && size.h > 0) {
      setRefitAsked(false);
      setView(fitView(size.w, size.h, extent));
    }
  }, [refitAsked, size, extent]);

  // Wheel zoom toward the cursor. A native, non-passive listener so we can
  // preventDefault (the pane must not scroll under the zoom).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      setView(v => v && zoomToward(v, sx, sy, event.deltaY));
    };
    canvas.addEventListener('wheel', onWheel, {passive: false});
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const commit = (next: SceneDoc) => {
    setScene(next);
    onDocChange(next);
  };

  // A client point, through the canvas's rectangle and the camera. The
  // arithmetic is `stageGeometry`'s; what this adds is the one thing a pure
  // function cannot know, which is where the canvas is on the page.
  const screenToWorld = (clientX: number, clientY: number): Vec => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return toWorld(view!, clientX - rect.left, clientY - rect.top);
  };

  // Put a position on the grid unless Alt frees it. WITH a box, the box's
  // edges land on the grid lines; without one, the actor's middle lands on a
  // cell's middle, which is what a tile-sized thing wants (`snapToTile`).
  const snap = (pos: Vec, free: boolean, box?: SnapBox): Vec =>
    snapToTile(pos, scene.tile, free, box);

  // How big a kind is drawn — the size the outline hugs and the hit test
  // reaches for (`stageGeometry.drawnSize`).
  const sizeOf = (type: string, placement?: string) =>
    drawnSize(sizes, type, placement ? placementSizes?.[placement] : undefined);

  // A SCROLL VIEW'S CHILDREN are drawn and hit only inside it, at no scroll,
  // as the game starts; opened, it shows all it holds and only that can be
  // touched (`scrollViews`, specs/ONE_WORLD_PLAN.md, step 8).
  const scrollsKind = (actor: Placement) =>
    (schemas[actor.type] ?? []).some(group => group.trait === SCROLLING.trait);
  const boxSizeOf = (actor: Placement) =>
    sizeOf(actor.type, placementKey(actor.type, actor.properties));
  const opened = openedScroll
    ? scene.actors.find(actor => actor.id === openedScroll)
    : undefined;
  // One deleted, or undone away, while open is closed.
  useEffect(() => {
    if (openedScroll && !opened) {
      setOpenedScroll(null);
    }
  }, [openedScroll, opened]);
  const clipsHere = (actor: Placement, actors: readonly Placement[]) =>
    clipsOf(actor, actors, scrollsKind, boxSizeOf, openedScroll, scales);
  /** Whether a placement can be touched at a canvas point. */
  const reachableAt = (actor: Placement, world: Vec): boolean => {
    const actors = sceneRef.current.actors;
    const open = actors.find(one => one.id === openedScroll);
    return (
      (!open || isInside(actor, open, actors)) &&
      clipsHere(actor, actors).every(clip => insideClip(world, clip))
    );
  };

  // The topmost placed actor under a world point, through each one's own
  // transform (`stageGeometry.hitTest`). Reads the ref rather than the state
  // so a gesture mid-drag sees the position it just wrote.
  // The layers are rarely what a scene is being opened for, and are a column
  // of rows over the top-left of the scene, so they start hidden behind a
  // toolbar button. A lesson that points at them opens them
  // (`callouts/places`, `scene.layers`). The cameras were the other such
  // panel; a Viewport's camera is a row of its own inspector now.
  const [panels, setPanels] = useState({layers: false});
  const togglePanel = (panel: 'layers') =>
    setPanels(open => ({...open, [panel]: !open[panel]}));
  const layerIds = new Set(layers.map(layer => layer.id));
  /** The layer a placement is drawn on: the default, for one the World lacks. */
  const layerOn = (actor: Placement) =>
    layerIds.has(layerOfPlacement(actor))
      ? layerOfPlacement(actor)
      : DEFAULT_LAYER;
  /** The layer a new placement lands on. */
  const placingLayer = layerIds.has(selectedLayer)
    ? selectedLayer
    : DEFAULT_LAYER;
  /** Whether the layers are shaded by their depth from the selected one. */
  const shaded = layerView !== 'all' && layers.length > 1;
  /** Whether a click can find a placement: only on the selected layer, while shaded. */
  const shown = (actor: Placement) =>
    !shaded || layerOn(actor) === placingLayer;
  /** The placement whose channel swatch is under `world`, and its channel. */
  const swatchUnder = (world: Vec): {id: string; color: string} | undefined => {
    const actors = sceneRef.current.actors;
    for (let at = actors.length - 1; at >= 0; at--) {
      const actor = actors[at];
      const color = shown(actor)
        ? channelOf(actor, schemas[actor.type])
        : undefined;
      const bounds =
        color && actor.id
          ? boundsOf(actor, actors, sizes, scales, placementSizes)
          : undefined;
      const spot = bounds && view ? swatchSpot(bounds, view.scale) : undefined;
      if (
        spot &&
        color &&
        actor.id &&
        Math.abs(world.x - spot.x) <= spot.half &&
        Math.abs(world.y - spot.y) <= spot.half
      ) {
        return {id: actor.id, color};
      }
    }
    return undefined;
  };
  const [channelMenu, setChannelMenu] = useState<{
    id: string;
    current: string;
    at: {left: number; top: number};
  } | null>(null);
  const hitUnder = (world: Vec): Placement | undefined =>
    hitTest(
      sceneRef.current.actors,
      world,
      sizes,
      scales,
      placementSizes,
      actor => shown(actor) && reachableAt(actor, world),
    );

  /**
   * What to STORE so that placement `id` lands at world point `at`: the
   * point itself for a root, and the point in its parent's frame for a
   * child (`sceneModel.toLocalPosition`).
   */
  const storedPosition = (id: string, at: Vec): Vec => {
    const actors = sceneRef.current.actors;
    const actor = actors.find(one => one.id === id);
    const parentId = actor && parentIdOf(actor);
    const parent = parentId && actors.find(one => one.id === parentId);
    return parent
      ? toLocalPosition(at, worldTransformOf(parent, actors, scales))
      : at;
  };

  // Live-patch a placed actor's `owner.prop` override (local only — a drag or
  // field edit commits once on release / blur).
  const setProperty = (
    id: string,
    ownerId: string,
    propId: string,
    value: unknown,
  ) => {
    const next = {
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(a =>
        a.id === id ? withProperty(a, ownerId, propId, value) : a,
      ),
    };
    sceneRef.current = next;
    setScene(next);
    onDocPreview?.(next);
  };

  const deleteActor = (id: string) => {
    commit(withoutPlacement(sceneRef.current, id));
    setSelectedId(null);
  };

  /** One change to the selected placement, as one step of undo. */
  const changeSelected = (change: (actor: Placement) => Placement) => {
    const id = selectedRef.current;
    commit({
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(one =>
        one.id === id ? change(one) : one,
      ),
    });
  };

  /** Whether two placements share any of the scene, as drawn. */
  const overlapsOnScene = (a: Placement, b: Placement): boolean => {
    const actors = sceneRef.current.actors;
    const one = boundsOf(a, actors, sizes, scales, placementSizes);
    const other = boundsOf(b, actors, sizes, scales, placementSizes);
    // One that is not on the canvas may be anywhere, so it counts.
    return !one || !other || boundsOverlap(one, other);
  };

  /** Move placement `id` in its layer's drawing order, and say where it is. */
  const reorder = (id: string, move: DrawMove) => {
    const next = withPlacementDrawn(
      sceneRef.current,
      id,
      move,
      overlapsOnScene,
    );
    if (next !== sceneRef.current) {
      commit(next);
    }
    say(`${id}: ${standingWords(next, id)}`);
  };

  /** Where a placement is drawn among those it overlaps on its layer, in words. */
  const standingWords = (doc: SceneDoc, id: string): string => {
    const standing = drawStanding(doc, id, overlapsOnScene);
    if (!standing) {
      return '';
    }
    const {below, above} = standing;
    const placement = doc.actors.find(actor => actor.id === id);
    const layer =
      layers.length > 1 && placement
        ? layers.find(one => one.id === layerOfPlacement(placement))
        : undefined;
    const where = layer ? ` on the ${layerName(layer)} layer` : '';
    const those = (count: number) =>
      count === 1 ? 'the one it overlaps' : `all ${count} it overlaps`;
    if (!below && !above) {
      return `Overlaps nothing${where || ' on its layer'}`;
    }
    if (!below) {
      return `Behind ${those(above)}${where}`;
    }
    if (!above) {
      return `In front of ${those(below)}${where}`;
    }
    return `Of the ${below + above} it overlaps${where}, in front of ${below}, behind ${above}`;
  };

  /** The scene as it is mid-gesture, drawn and previewed, not yet written. */
  const preview = (next: SceneDoc) => {
    sceneRef.current = next;
    setScene(next);
    onDocPreview?.(next);
  };

  /**
   * A placement of the kind in hand under a world point, on the layer a new
   * one would land on, if there is one.
   */
  const sameKindUnder = (world: Vec): Placement | undefined =>
    hitTest(
      sceneRef.current.actors,
      world,
      sizes,
      scales,
      placementSizes,
      actor =>
        actor.type === selected &&
        layerOn(actor) === placingLayer &&
        reachableAt(actor, world),
    );

  /** The name of another layer a placement of the kind in hand is on under a point. */
  const otherLayerKindAt = (world: Vec): string | undefined => {
    const hit = hitTest(
      sceneRef.current.actors,
      world,
      sizes,
      scales,
      placementSizes,
      actor =>
        actor.type === selected &&
        layerOn(actor) !== placingLayer &&
        reachableAt(actor, world),
    );
    const layer = hit && layers.find(one => one.id === layerOn(hit));
    return layer ? layerName(layer) : undefined;
  };

  /**
   * One cell of a stroke: a placement of the kind in hand painted at the
   * point's cell, unless one is already there, or the one under the point
   * taken away. Whether it changed anything.
   */
  const brushAt = (world: Vec, mode: 'paint' | 'erase'): boolean => {
    if (!selected) {
      return false;
    }
    if (mode === 'erase') {
      const hit = sameKindUnder(world);
      if (hit) {
        preview(withoutPlacement(sceneRef.current, hit.id));
      }
      return Boolean(hit);
    }
    const pos = snap(world, false, ghostBox);
    if (sameKindUnder(pos)) {
      return false;
    }
    preview(withNewPlacement(sceneRef.current, selected, pos));
    return true;
  };

  /**
   * The scene with one more of `type` at `pos`: a child of the opened Scroll
   * View, where one is open.
   */
  /**
   * The scale a new placement of a kind is made at: the kind's, at the size
   * and facing a starter level's bar says for what is in hand.
   */
  const placedScale = (type: string): Vec => {
    const own = scales?.[type] ?? {x: 1, y: 1};
    return {
      x: own.x * placeScale * (placeFacing === 'left' ? -1 : 1),
      y: own.y * placeScale,
    };
  };
  const placedAsMade = placeScale === 1 && placeFacing === 'right';

  const withNewPlacement = (
    scene: SceneDoc,
    type: string,
    pos: Vec,
  ): SceneDoc => {
    const name = type.split('/').pop() ?? type;
    const made = withPlacementLayer(
      {
        type,
        id: `${name}-${crypto.randomUUID().slice(0, 8)}`,
        properties: {
          positional: {
            position: pos,
            ...(placedAsMade ? {} : {scale: placedScale(type)}),
            ...(placeRotation ? {rotation: placeRotation} : {}),
          },
        },
      },
      placingLayer,
    );
    const inside = scene.actors.some(actor => actor.id === openedScroll)
      ? withParent(made, openedScroll!, scene.actors, scales)
      : made;
    return {...scene, actors: [...scene.actors, inside]};
  };

  /** Which cell a point of a stroke is in, as the brush snaps it. */
  const cellOf = (world: Vec): string => {
    const at = snap(world, false, ghostBox);
    return `${at.x},${at.y}`;
  };

  // --- Inspector: edit the selected actor's properties -------------------

  const selectedActor = selectedId
    ? (scene.actors.find(a => a.id === selectedId) ?? null)
    : null;
  /**
   * The World's layer whose page is shown, if one is and the World has it.
   * Main's only beside another layer; alone, its page is the Scene's.
   */
  const pageLayer =
    pageProp?.startsWith('layer:') && layers.length > 1
      ? layers.find(layer => `layer:${layer.id}` === pageProp)
      : undefined;
  // The page's own effects: the screen's on a screen, a layer's on its page,
  // else the world's.
  const onScreen =
    canDock && (pageProp ?? (world ? 'world' : 'scene')) !== 'world';
  const pageEffects = useEffectsPanel({
    effects: pageLayer
      ? (sceneLayerOf(scene, pageLayer.id).effects ?? [])
      : (scene.effects ?? []),
    onEffects: effects =>
      commit(
        pageLayer
          ? withLayerEffects(sceneRef.current, pageLayer.id, effects)
          : withSceneEffects(sceneRef.current, effects),
      ),
    empty: pageLayer
      ? `No effects on the ${layerName(pageLayer)} layer on this scene. One here filters what is on the layer and its background, and leaves the other layers alone. Set Background only to filter its background picture alone.`
      : onScreen
        ? 'No effects on the screen. One here filters all of it: every view, and what is drawn around and over them.'
        : 'No effects on the world. One here filters the whole scene, through every view onto it, and stays put on the scene as the camera moves. Set Background only to filter the background picture and leave the actors alone.',
    backgroundOption: !onScreen,
    isReadOnly,
  });
  // The selected placement's own effects, on it alone, after its kind's.
  const placementEffects = useEffectsPanel({
    effects: selectedActor?.effects ?? [],
    onEffects: effects => {
      if (selectedActor) {
        commit(
          withPlacementEffects(sceneRef.current, selectedActor.id, effects),
        );
      }
    },
    own: selectedActor ? thumbnails[selectedActor.type] : undefined,
    empty:
      'No effects on this one. Its kind’s effects still apply; these are added to it alone.',
    isReadOnly,
  });
  // "Show me" on something in a placement's properties needs a placement
  // selected (`callouts/reveal`). By the NAME its kind declares — `Enhance
  // Ground…` wants a Ground — or by its own id; with no name, whatever is
  // selected stays, and with nothing selected the first placement is.
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const kindsRef = useRef(kinds);
  kindsRef.current = kinds;
  useEffect(() => {
    setRevealer('placement', ({named}) => {
      const actors = sceneRef.current.actors;
      const wanted = named?.toLowerCase();
      const isWanted = (actor: Placement) =>
        kindsRef.current?.[actor.type]?.name.toLowerCase() === wanted ||
        actor.id.toLowerCase() === wanted;
      const current = actors.find(actor => actor.id === selectedRef.current);
      // Already one of those: a learner who selected the second Hero keeps
      // it. Otherwise the first that answers to the name, or the first.
      const found =
        current && (!wanted || isWanted(current))
          ? current
          : wanted
            ? actors.find(isWanted)
            : actors[0];
      if (!found) {
        return false;
      }
      if (found !== current) {
        setSelectedId(found.id);
      }
      return true;
    });
    return () => setRevealer('placement', null);
  }, []);

  const onShowPropertiesRef = useRef(onShowProperties);
  onShowPropertiesRef.current = onShowProperties;
  const onShowToolboxRef = useRef(onShowToolbox);
  onShowToolboxRef.current = onShowToolbox;
  useEffect(() => {
    setRevealer('scenePanel', ({panel}) => {
      if (panel === 'inspector') {
        onShowPropertiesRef.current?.('world');
        return true;
      }
      if (panel === 'palette') {
        setSelectedId(null);
        setInspectingCamera(false);
        onShowToolboxRef.current?.();
        return true;
      }
      // An app has neither panel, so there is nothing to open.
      if (appBuilder) {
        return false;
      }
      setPanels(open => ({...open, [panel]: true}));
      return true;
    });
    return () => setRevealer('scenePanel', null);
  }, [appBuilder]);

  /** The selected placement's kind, when it has a file of its own. */
  const selectedKind = selectedActor ? kinds?.[selectedActor.type] : undefined;
  // The selected type's editable schema (trait groups), introspected in the
  // sandbox; empty until it arrives, or `[]` when nothing is selected.
  const selectedSchema: ActorSchema = selectedActor
    ? (schemas[selectedActor.type] ?? [])
    : [];
  /** The selected actor's route, if its kind walks one. */
  const selectedRoute: Route | undefined =
    selectedActor && !(canDock && isDocked(scene, selectedActor.id))
      ? routeOf(selectedActor, selectedSchema)
      : undefined;
  useEffect(() => setRoutePoint(null), [selectedId]);
  /** What the keys do to a route, said only while one is selected. */
  const routeKeys =
    selectedRoute && !isReadOnly
      ? ' The selected one walks a route: P takes its next point in hand, ' +
        'Shift and an arrow moves that point, Insert adds one after it, ' +
        'Delete removes it, and Escape lets go of it.'
      : '';
  /** Where the selected actor's route starts: where it stands. */
  const routeStart = (): Vec | undefined => {
    const actor = sceneRef.current.actors.find(one => one.id === selectedId);
    return actor
      ? worldTransformOf(actor, sceneRef.current.actors, scales).pos
      : undefined;
  };
  /** Commit a route edit, and show it in the inspector's fields. */
  const commitRoute = (points: Vec[]) => {
    const next = withRoute(points);
    sceneRef.current = next;
    commit(next);
    seedDraft(next.actors.find(one => one.id === selectedId) ?? null);
  };
  /** The scene with the selected actor's route points replaced. */
  const withRoute = (points: Vec[]): SceneDoc => ({
    ...sceneRef.current,
    actors: sceneRef.current.actors.map(one =>
      one.id === selectedId && selectedRoute
        ? withProperty(one, selectedRoute.ownerId, selectedRoute.propId, points)
        : one,
    ),
  });
  /** The route as it is now, read from the scene being edited. */
  const currentRoute = (): Route | undefined => {
    const actor = sceneRef.current.actors.find(one => one.id === selectedId);
    return actor && routeOf(actor, selectedSchema);
  };
  const routeWords = (index: number, count: number) =>
    `Point ${index} of ${count}`;
  const removeRoutePoint = (index: number) => {
    const route = currentRoute();
    if (!route) {
      return;
    }
    if (route.points.length <= 1) {
      say('A route keeps its last point');
      return;
    }
    commitRoute(withoutPoint(route.points, index));
    setRoutePoint(null);
    say(`Point ${index} removed; ${route.points.length - 1} left`);
  };

  const fieldKey = (prop: PropertySchema, axis?: 'x' | 'y') =>
    axis
      ? `${prop.ownerId}.${prop.propId}.${axis}`
      : `${prop.ownerId}.${prop.propId}`;

  // The property's current value: the placement's override, else the default.
  const valueOf = (actor: Placement, prop: PropertySchema): unknown =>
    propValue(actor, prop.ownerId, prop.propId) ?? prop.default;

  /**
   * Whether a kind is a RECORD — fields, and nowhere to be.
   *
   * ASKED OF THE SCHEMA, because that is the one place the editor can see it.
   * The sandbox lists a trait group per trait the actor HAS, so a kind that
   * said `is data` has no positional trait and therefore no `positional`
   * group. There is no separate flag to keep in step with the truth
   * (specs/RECORDS_PLAN.md).
   *
   * A kind whose schema has not arrived yet is not a record. It is the
   * honest answer while nothing is known, and it is the one that keeps a
   * placement on the canvas rather than making it vanish into the list for a
   * frame.
   */
  const isRecordKind = (type: string): boolean => {
    const schema = schemas[type];
    return (
      schema !== undefined &&
      schema.length > 0 &&
      !schema.some(group => group.trait === 'positional')
    );
  };

  /** What this scene holds that is not anywhere — the panel's rows. */
  const records = scene.actors.filter(actor => isRecordKind(actor.type));
  /** …and every record kind the project has, for the panel's Add. */
  const recordKinds = Object.keys(schemas).filter(isRecordKind).sort();
  /** `actors/note` → `Note`, which is what a kind is called. */
  // A kind is named by its file's id; what it calls itself is in `kinds`.
  const kindName = (type: string) => {
    const known = kinds?.[type]?.name;
    if (known) {
      return known;
    }
    const stem = type.split('/').pop() ?? type;
    return stem.charAt(0).toUpperCase() + stem.slice(1);
  };
  const dockName = (id: string) => {
    const type = scene.actors.find(actor => actor.id === id)?.type;
    return placementWords(id, type && (kinds?.[type]?.name ?? kindName(type)));
  };

  /**
   * Put a record in the scene — with NO POSITION, which is what makes it one.
   *
   * The stage's draw loop and its hit test both skip a placement with no
   * stored position already (`stageGeometry`), so this needs nothing of them:
   * a record is invisible and unclickable on the canvas by virtue of being a
   * record (specs/RECORDS_PLAN.md).
   */
  const addRecord = (type: string) => {
    const name = type.split('/').pop() ?? type;
    const id = `${name}-${crypto.randomUUID().slice(0, 8)}`;
    commit({
      ...sceneRef.current,
      actors: [...sceneRef.current.actors, {type, id}],
    });
    setSelectedId(id);
  };

  /**
   * The box a placement has, when it has one — `Has a Box`, which every
   * interface actor elects (specs/BOXES_PLAN.md).
   *
   * Through the SCHEMA rather than by reading the override alone, so an actor
   * that has never been resized reports the size its kind was built at rather
   * than nothing. A kind with no box at all — a Coin, a Ground — answers
   * undefined, which is how the handles know not to draw.
   */
  const boxOf = (
    actor: Placement,
  ): {width: number; height: number} | undefined => {
    const schema = schemas[actor.type] ?? [];
    const find = (propId: string) =>
      schema
        .flatMap(group => group.props)
        .find(prop => prop.ownerId === BOX_OWNER && prop.propId === propId);
    const width = find('width');
    const height = find('height');
    if (!width || !height) {
      return undefined;
    }
    const size = (prop: PropertySchema) => asNum(valueOf(actor, prop)) ?? 0;
    return {width: size(width), height: size(height)};
  };

  /**
   * The size to snap an actor's EDGES by, in world space — or nothing, when
   * the actor has no edges the grid can line up with.
   *
   * Nothing for two reasons. A kind with no box is a Coin or a Ground: a tile
   * that wants to sit IN a cell, which is the older snap and still the right
   * one for it. And a box turned off the axes has no side parallel to a grid
   * line, so there is nothing to put on one — a quarter turn does, with the
   * width and the height swapped.
   */
  /** The middle snap of a thing with no box, if it is small or large along an axis. */
  const smallSnapBox = (
    drawn: {width: number; height: number},
    scale: Vec,
  ): SnapBox | undefined => {
    const width = drawn.width * Math.abs(scale.x);
    const height = drawn.height * Math.abs(scale.y);
    const {tile} = sceneRef.current;
    const fits = (length: number, of: number) =>
      length > of / 2 && length <= of;
    return fits(width, tile.width) && fits(height, tile.height)
      ? undefined
      : {width, height, middle: true};
  };

  const snapBoxOf = (actor: Placement): SnapBox | undefined => {
    const at = worldTransformOf(actor, sceneRef.current.actors, scales);
    const size = boxOf(actor);
    if (!size) {
      // Its middle, by the size it is drawn at: half a tile or less snaps
      // by the quarter tile, more than a tile by the half (`snapToTile`).
      return smallSnapBox(
        placementSize(actor, sizes, placementSizes),
        at.scale,
      );
    }
    const quarter = normalizeRotation(at.rotation) / 90;
    if (Math.abs(quarter - Math.round(quarter)) > 1e-6) {
      return undefined;
    }
    const width = size.width * Math.abs(at.scale.x);
    const height = size.height * Math.abs(at.scale.y);
    return Math.round(quarter) % 2 === 0
      ? {width, height}
      : {width: height, height: width};
  };

  /**
   * The box of the kind that is about to be PLACED, at the size its file was
   * built at — so the ghost sits where the click will leave it.
   */
  const kindSnapBox = (type: string): SnapBox | undefined =>
    boxOf({type, id: 'ghost'}) ?? smallSnapBox(sizeOf(type), placedScale(type));
  const ghostBox = selected ? kindSnapBox(selected) : undefined;

  /**
   * The selection as a box in WORLD space — what the grips are placed around
   * and what a drag resizes. Undefined for a kind with no box, which is how
   * everything below knows to draw and grab nothing.
   */
  const selectedBox: Box | undefined = (() => {
    if (!selectedActor || starter) {
      return undefined;
    }
    const size = boxOf(selectedActor);
    if (!size) {
      return undefined;
    }
    // In WORLD space, through the parent chain — a child's stored transform is
    // its parent's frame, and a grip has to be where the thing is drawn.
    const at = worldTransformOf(selectedActor, scene.actors, scales);
    return {
      center: at.pos,
      width: size.width * Math.abs(at.scale.x),
      height: size.height * Math.abs(at.scale.y),
      rotation: at.rotation,
    };
  })();

  /** Every grip and where it is, for drawing and for hit-testing alike. */
  const handlesOf = (box: Box) =>
    RESIZE_HANDLES.map(handle => ({handle, at: handlePoint(box, handle)}));
  /**
   * DOCKED, A PLACEMENT'S BOX IS ITS REGION'S, and the dock decides it: a
   * resize is put back by `fitLayout`, and a turn is never drawn. So it has
   * no corner grips and no turn grip, only one on each edge that is a
   * divider, which drags that divider (`docking.dockedEdges`).
   */
  const selectedDocked =
    canDock && selectedId !== null && isDocked(scene, selectedId);
  const edgesOf = (doc: SceneDoc) =>
    selectedDocked && selectedId ? dockedEdges(doc, selectedId) : [];
  /** The docked edge whose grip is under a point, if any. */
  const edgeGripAt = (doc: SceneDoc, world: Vec, scale: number) => {
    const long = EDGE_GRIP / scale / 2;
    const thick = HANDLE_SIZE / scale;
    return edgesOf(doc).find(edge => {
      const across = edge.line.split === 'across';
      const dx = Math.abs(world.x - edge.at.x);
      const dy = Math.abs(world.y - edge.at.y);
      return across ? dx <= thick && dy <= long : dy <= thick && dx <= long;
    });
  };

  /** A list property's rows, as the inspector draws them. */
  const listItems = (value: unknown): unknown[] =>
    Array.isArray(value) ? value : [];
  const itemKey = (prop: PropertySchema, index: number) =>
    `${fieldKey(prop)}.${index}`;

  // Seed every field draft from the selected actor's schema + current values.
  const seedDraft = (actor: Placement | null) => {
    if (!actor) {
      setDraft({});
      return;
    }
    const next: Record<string, string> = {id: actor.id};
    for (const group of schemas[actor.type] ?? []) {
      for (const prop of group.props) {
        const value = valueOf(actor, prop);
        if (prop.type === 'vector' || prop.type === 'point') {
          const v = asVec(value) ?? {x: 0, y: 0};
          next[fieldKey(prop, 'x')] = String(v.x);
          next[fieldKey(prop, 'y')] = String(v.y);
        } else if (prop.type === 'points') {
          listItems(value).forEach((item, index) => {
            const at = asVec(item) ?? {x: 0, y: 0};
            next[`${itemKey(prop, index)}.x`] = String(at.x);
            next[`${itemKey(prop, index)}.y`] = String(at.y);
          });
        } else if (prop.type === 'words' || prop.type === 'numbers') {
          // One draft per row, so a row being typed into is not clobbered by
          // its neighbours being added or removed.
          listItems(value).forEach((item, index) => {
            next[itemKey(prop, index)] = String(item ?? '');
          });
        } else if (prop.unit === 'percent' && typeof value === 'number') {
          // To the hundredth of a percent: 0.07 is 7, not 7.000000000000001.
          next[fieldKey(prop)] = String(Math.round(value * 1e4) / 100);
        } else if (prop.type !== 'boolean') {
          next[fieldKey(prop)] = String(value ?? '');
        }
      }
    }
    setDraft(next);
  };

  // Re-seed on selection change, or when the schema for the type arrives (it
  // loads async). NOT on every value change — a live edit or drag must not
  // clobber a field mid-type; a drag re-seeds explicitly on release.
  useEffect(() => {
    seedDraft(sceneRef.current.actors.find(a => a.id === selectedId) ?? null);
    // …and disarm. An armed pick belongs to the property of the actor that was
    // selected when the button was pressed; carrying it to a different actor
    // would set a property nobody asked about.
    setPicking(null);
  }, [selectedId, schemas]);

  // Edit a scalar field: number applies parsed, string as-is; keep the draft.
  const editScalar = (prop: PropertySchema, value: string) => {
    setDraft(d => ({...d, [fieldKey(prop)]: value}));
    if (!selectedActor) {
      return;
    }
    if (prop.type === 'number' || prop.type === 'angle') {
      const n = Number(value);
      if (value.trim() === '' || !Number.isFinite(n)) {
        return;
      }
      setProperty(
        selectedActor.id,
        prop.ownerId,
        prop.propId,
        prop.unit === 'percent' ? n / 100 : n,
      );
    } else {
      setProperty(selectedActor.id, prop.ownerId, prop.propId, value);
    }
  };

  // Edit one component of a vector field.
  const editVector = (prop: PropertySchema, axis: 'x' | 'y', value: string) => {
    setDraft(d => ({...d, [fieldKey(prop, axis)]: value}));
    const n = Number(value);
    if (value.trim() === '' || !Number.isFinite(n) || !selectedActor) {
      return;
    }
    const cur = asVec(valueOf(selectedActor, prop)) ?? {x: 0, y: 0};
    setProperty(selectedActor.id, prop.ownerId, prop.propId, {
      x: axis === 'x' ? n : cur.x,
      y: axis === 'y' ? n : cur.y,
    });
  };

  // A ROUTE'S POINT, one axis of one row: a field edit, committed on blur.
  const editPoint = (
    prop: PropertySchema,
    index: number,
    axis: 'x' | 'y',
    text: string,
  ) => {
    setDraft(d => ({...d, [`${itemKey(prop, index)}.${axis}`]: text}));
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n) || !selectedActor) {
      return;
    }
    const items = listItems(valueOf(selectedActor, prop)).map(
      item => asVec(item) ?? {x: 0, y: 0},
    );
    items[index] = {...items[index], [axis]: n};
    setProperty(selectedActor.id, prop.ownerId, prop.propId, items);
  };

  // A LIST OF WORDS OR NUMBERS (specs/LISTS.md), a row at a time. Editing a
  // row is a field edit and commits on blur like one; adding and removing
  // rows are discrete and commit at once, the way a checkbox does.
  const editItem = (prop: PropertySchema, index: number, text: string) => {
    setDraft(d => ({...d, [itemKey(prop, index)]: text}));
    if (!selectedActor) {
      return;
    }
    const items = [...listItems(valueOf(selectedActor, prop))];
    if (prop.type === 'numbers') {
      const n = Number(text);
      if (text.trim() === '' || !Number.isFinite(n)) {
        return;
      }
      items[index] = n;
    } else {
      items[index] = text;
    }
    setProperty(selectedActor.id, prop.ownerId, prop.propId, items);
  };
  const setItems = (prop: PropertySchema, items: unknown[]) => {
    if (!selectedActor) {
      return;
    }
    const next = {
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(a =>
        a.id === selectedActor.id
          ? withProperty(a, prop.ownerId, prop.propId, items)
          : a,
      ),
    };
    sceneRef.current = next;
    commit(next);
    seedDraft(next.actors.find(a => a.id === selectedActor.id) ?? null);
  };
  const addItem = (prop: PropertySchema) => {
    if (!selectedActor) {
      return;
    }
    const items = listItems(valueOf(selectedActor, prop));
    const last = asVec(items.at(-1)) ?? {x: 0, y: 0};
    setItems(prop, [
      ...items,
      prop.type === 'points'
        ? {x: last.x + sceneRef.current.tile.width, y: last.y}
        : prop.type === 'numbers'
          ? 0
          : '',
    ]);
  };
  const removeItem = (prop: PropertySchema, index: number) => {
    if (!selectedActor) {
      return;
    }
    setItems(
      prop,
      listItems(valueOf(selectedActor, prop)).filter((_, at) => at !== index),
    );
  };

  // Toggle a boolean — a discrete action, so commit immediately.
  const toggleBool = (prop: PropertySchema, checked: boolean) => {
    if (!selectedActor) {
      return;
    }
    commit({
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(a =>
        a.id === selectedActor.id
          ? withProperty(a, prop.ownerId, prop.propId, checked)
          : a,
      ),
    });
  };

  // Select an enum option (dropdown) — also a discrete action; commit at once.
  const selectOption = (prop: PropertySchema, value: string) => {
    if (!selectedActor) {
      return;
    }
    setDraft(d => ({...d, [fieldKey(prop)]: value}));
    // A parent chosen here keeps the placement where it is on the canvas,
    // as the engine's `set parent` does: the stored transform is rewritten
    // in the new parent's frame (`sceneModel.withParent`).
    const isParent = prop.ownerId === 'positional' && prop.propId === 'parent';
    const next = {
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(a =>
        a.id === selectedActor.id
          ? isParent
            ? withParent(a, value || undefined, sceneRef.current.actors, scales)
            : withProperty(a, prop.ownerId, prop.propId, value)
          : a,
      ),
    };
    sceneRef.current = next;
    commit(next);
  };
  /** A theme imported from a placement's Theme field (`useAfterImport`). */
  const importThemeThen = useAfterImport<PropertySchema>(
    themeOptions.map(([, path]) => path),
    (path, prop) => selectOption(prop, path),
  );

  /** The ids a set-valued property currently names, in order. */
  const chosenIds = (actor: Placement, prop: PropertySchema): string[] =>
    chosenActors(actor, prop.ownerId, prop.propId);

  /**
   * Write a set-valued property whole.
   *
   * Whole rather than by adding and removing in place, because the scene holds
   * a list and a list is a value: writing it entire is what makes an undo one
   * step and what keeps the file the same shape however it was edited.
   */
  const setChosen = (prop: PropertySchema, ids: readonly string[]) => {
    if (!selectedActor) {
      return;
    }
    const next = {
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(a =>
        a.id === selectedActor.id
          ? withProperty(a, prop.ownerId, prop.propId, [...ids])
          : a,
      ),
    };
    sceneRef.current = next;
    commit(next);
  };

  const editId = (value: string) => setDraft(d => ({...d, id: value}));

  // Persist an in-progress edit (writes the `.scene`, recompiles) — on blur/Enter.
  const commitEdit = () => {
    if (selectedId) {
      commit(sceneRef.current);
    }
  };

  // Apply an id rename on blur / Enter. Rejects an empty name or one already
  // taken by another actor (which would make selection ambiguous), reverting.
  const applyRename = () => {
    if (!selectedActor) {
      return;
    }
    const next = draft.id?.trim() ?? '';
    const taken = sceneRef.current.actors.some(
      a => a.id === next && a !== selectedActor,
    );
    if (!next || next === selectedActor.id || taken) {
      setDraft(d => ({...d, id: selectedActor.id}));
      return;
    }
    // …and every block that named the old name, in any workspace of the scene.
    const updated = renamePlacementReferences(
      {
        ...sceneRef.current,
        actors: sceneRef.current.actors.map(a =>
          a.id === selectedActor.id ? {...a, id: next} : a,
        ),
      },
      selectedActor.id,
      next,
    );
    sceneRef.current = updated;
    commit(updated);
    setSelectedId(next);
  };

  const blurOnEnter = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.currentTarget.blur();
    }
  };

  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  // Render one property's editor by type: number/string → a field, vector → an
  // X/Y pair, boolean → a checkbox, color → a swatch and a hex field.
  const renderProp = (actor: Placement, prop: PropertySchema) => {
    // What the dock decides is shown and not edited: an edit would be put
    // back by `fitLayout` as soon as it was written.
    const locked =
      isReadOnly ||
      (canDock &&
        isDocked(scene, actor.id) &&
        SET_BY_DOCK.some(
          one => one.owner === prop.ownerId && one.prop === prop.propId,
        ));
    if (prop.type === 'boolean') {
      return (
        <Checkbox
          key={fieldKey(prop)}
          name={`prop-${fieldKey(prop)}`}
          label={capitalize(prop.name)}
          checked={Boolean(valueOf(actor, prop))}
          disabled={locked}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            toggleBool(prop, event.target.checked)
          }
        />
      );
    }
    if (prop.type === 'actor') {
      // A REFERENCE to another placement, stored as its id and resolved by
      // `WorldBuilder.loadScene` once every entry exists. The list is the scene's
      // own placements, which is the one thing the sandbox cannot supply: it
      // introspects actor KINDS, and which of them a particular scene holds is
      // this editor's to know.
      //
      // Itself excluded, and anonymous placements with it — see
      // `placementChoices`, which is where that list is decided.
      const others = placementChoices(sceneRef.current.actors, actor.id);
      const pickingThis =
        picking?.ownerId === prop.ownerId && picking?.propId === prop.propId;
      return (
        <div key={fieldKey(prop)} className={styles.inspectorPick}>
          <SimpleDropdown
            name={`prop-${fieldKey(prop)}`}
            labelText={capitalize(prop.name)}
            size="s"
            className={styles.inspectorDropdown}
            disabled={locked}
            selectedValue={draft[fieldKey(prop)] ?? ''}
            items={[{value: '', text: '(none)'}, ...others]}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              selectOption(prop, event.target.value)
            }
          />
          <Button
            variant={pickingThis ? 'contained' : 'text'}
            size="extraSmall"
            disabled={locked}
            aria-pressed={pickingThis}
            onClick={() =>
              setPicking(
                pickingThis
                  ? null
                  : {ownerId: prop.ownerId, propId: prop.propId},
              )
            }
          >
            {pickingThis ? 'Click an actor…' : 'Pick'}
          </Button>
        </div>
      );
    }
    if (prop.type === 'actors') {
      // SEVERAL references, and the same bargain as one: each is stored as a
      // placement's id and resolved by `loadScene` once every entry exists.
      //
      // A list rather than a multi-select, because the thing a person wants to
      // do here is see what is in the set and take one out — and because the
      // canvas is already drawing an outline round every one of them, so the
      // panel's job is to name them and let go of them, not to be the only
      // place they appear.
      const chosen = chosenIds(actor, prop);
      const others = placementChoices(sceneRef.current.actors, actor.id);
      const pickingThis =
        picking?.ownerId === prop.ownerId && picking?.propId === prop.propId;
      return (
        <div key={fieldKey(prop)} className={styles.inspectorSet}>
          <span className={styles.inspectorSetLabel}>
            {capitalize(prop.name)}
          </span>
          {chosen.length === 0 ? (
            <span className={styles.inspectorSetEmpty}>(none)</span>
          ) : (
            <ul className={styles.inspectorSetList}>
              {chosen.map(id => (
                <li key={id} className={styles.inspectorSetItem}>
                  <span>
                    {others.find(one => one.value === id)?.text ?? id}
                  </span>
                  <Button
                    variant="text"
                    size="extraSmall"
                    disabled={locked}
                    aria-label={`Remove ${id}`}
                    onClick={() =>
                      setChosen(
                        prop,
                        chosen.filter(one => one !== id),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant={pickingThis ? 'contained' : 'text'}
            size="extraSmall"
            disabled={locked}
            aria-pressed={pickingThis}
            onClick={() =>
              setPicking(
                pickingThis
                  ? null
                  : {ownerId: prop.ownerId, propId: prop.propId},
              )
            }
          >
            {pickingThis ? 'Click an actor…' : 'Add'}
          </Button>
        </div>
      );
    }
    if (prop.type === 'points') {
      const items = selectedActor
        ? listItems(valueOf(selectedActor, prop))
        : [];
      return (
        <div key={fieldKey(prop)} className={styles.inspectorPick}>
          <Typography variant="body3" component="span">
            {capitalize(prop.name)}, from where it is placed
          </Typography>
          <ul className={styles.inspectorSetList}>
            {items.map((_, index) => (
              <li key={index} className={styles.inspectorSetItem}>
                {(['x', 'y'] as const).map(axis => (
                  <TextField
                    key={axis}
                    name={`prop-${itemKey(prop, index)}-${axis}`}
                    label={`Point ${index + 1} ${axis.toUpperCase()}`}
                    inputType="number"
                    size="s"
                    value={draft[`${itemKey(prop, index)}.${axis}`] ?? ''}
                    disabled={locked}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      editPoint(prop, index, axis, event.target.value)
                    }
                    onBlur={commitEdit}
                    onKeyDown={blurOnEnter}
                  />
                ))}
                <Button
                  variant="text"
                  size="extraSmall"
                  // A route keeps one point.
                  disabled={locked || items.length <= 1}
                  aria-label={`Remove point ${index + 1}`}
                  onClick={() => removeItem(prop, index)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <Button
            variant="text"
            size="extraSmall"
            disabled={locked}
            aria-label={`Add a point to ${prop.name}`}
            onClick={() => addItem(prop)}
          >
            Add a point
          </Button>
        </div>
      );
    }
    if (prop.type === 'words' || prop.type === 'numbers') {
      const items = selectedActor
        ? listItems(valueOf(selectedActor, prop))
        : [];
      return (
        <div key={fieldKey(prop)} className={styles.inspectorPick}>
          <Typography variant="body3" component="span">
            {capitalize(prop.name)}
          </Typography>
          {items.length > 0 && (
            <ul className={styles.inspectorSetList}>
              {items.map((_, index) => (
                <li key={index} className={styles.inspectorSetItem}>
                  <TextField
                    name={`prop-${itemKey(prop, index)}`}
                    label={`${capitalize(prop.name)} ${index + 1}`}
                    inputType={prop.type === 'numbers' ? 'number' : 'text'}
                    size="s"
                    value={draft[itemKey(prop, index)] ?? ''}
                    disabled={locked}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      editItem(prop, index, event.target.value)
                    }
                    onBlur={commitEdit}
                    onKeyDown={blurOnEnter}
                  />
                  <Button
                    variant="text"
                    size="extraSmall"
                    disabled={locked}
                    aria-label={`Remove ${prop.name} ${index + 1}`}
                    onClick={() => removeItem(prop, index)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="text"
            size="extraSmall"
            disabled={locked}
            aria-label={`Add to ${prop.name}`}
            onClick={() => addItem(prop)}
          >
            Add
          </Button>
        </div>
      );
    }
    if (prop.type === 'string' && prop.options) {
      return (
        <SimpleDropdown
          key={fieldKey(prop)}
          name={`prop-${fieldKey(prop)}`}
          labelText={capitalize(prop.name)}
          size="s"
          className={styles.inspectorDropdown}
          disabled={locked}
          selectedValue={draft[fieldKey(prop)] ?? ''}
          items={[
            {value: '', text: '(none)'},
            ...prop.options.map(option => ({value: option, text: option})),
          ]}
          onChange={(event: ChangeEvent<HTMLSelectElement>) =>
            selectOption(prop, event.target.value)
          }
        />
      );
    }
    // THE ONE PROPERTY THE INSPECTOR KNOWS BY NAME, and the comment is the
    // justification. `theme` is a string, because an actor's own properties
    // have no closed-set type (`blockly/ruleMeta`, PROPERTY_TYPES) — and a
    // free-text box for a module path is the silent-name failure this lab
    // keeps meeting: type it wrong and the placement takes its scene's theme,
    // quietly. So this one is special-cased into a dropdown of the project's
    // themes, and an enum property type is what would replace it the day a
    // second property wants one (specs/STYLES_PLAN.md).
    if (prop.ownerId === STYLED.trait && prop.propId === STYLED.theme) {
      return (
        <SimpleDropdown
          key={fieldKey(prop)}
          name={`prop-${fieldKey(prop)}`}
          labelText="Theme"
          size="s"
          className={styles.inspectorDropdown}
          disabled={locked}
          selectedValue={draft[fieldKey(prop)] ?? ''}
          items={[
            // Empty is INHERIT, not "none": a placement that says nothing
            // takes its scene's theme, and the scene takes the world's.
            {value: '', text: '(the scene’s)'},
            ...themeOptions.map(([label, path]) => ({
              value: path,
              text: label,
            })),
            // …and a way in, because a project starts with no themes and a
            // menu of one row says nothing about where one comes from.
            {value: IMPORT_STYLE_VALUE, text: '(import…)'},
          ]}
          onChange={(event: ChangeEvent<HTMLSelectElement>) => {
            if (event.target.value === IMPORT_STYLE_VALUE) {
              // The import writes the file and answers its path, and the
              // placement takes it once the file is in the project — so
              // picking a theme and fetching one are one gesture
              // (`useAfterImport`).
              importThemeThen(requestStyleImport, prop);
              return;
            }
            selectOption(prop, event.target.value);
          }}
        />
      );
    }
    if (prop.type === 'picture') {
      // One of the project's pictures, as `set sprite` names one
      // (specs/ACTORS_AS_DATA_PLAN.md, step 4); empty is the kind's own.
      const held = draft[fieldKey(prop)] ?? '';
      return (
        <SimpleDropdown
          key={fieldKey(prop)}
          name={`prop-${fieldKey(prop)}`}
          labelText={capitalize(prop.name)}
          size="s"
          className={styles.inspectorDropdown}
          disabled={locked}
          selectedValue={held}
          items={[
            {value: '', text: '(its kind’s)'},
            ...pictureChoices.map(file => ({value: file, text: file})),
            ...(held && !pictureChoices.includes(held)
              ? [{value: held, text: held}]
              : []),
          ]}
          onChange={(event: ChangeEvent<HTMLSelectElement>) =>
            selectOption(prop, event.target.value)
          }
        />
      );
    }
    if (prop.type === 'color') {
      return (
        <ColorField
          key={fieldKey(prop)}
          name={`prop-${fieldKey(prop)}`}
          label={capitalize(prop.name)}
          value={draft[fieldKey(prop)] ?? ''}
          disabled={locked}
          onValue={next => editScalar(prop, next)}
          onSettle={commitEdit}
        />
      );
    }
    if (prop.type === 'vector') {
      // The block's own dial and arrow grid, as the world's inspector shows
      // one (`VectorInput`). A POINT stays two fields: a place is typed, a
      // direction is pointed. A move on the grid is a change and a commit in
      // one, like a checkbox, and the axis drafts follow it.
      const held = asVec(valueOf(actor, prop)) ?? {
        x: 0,
        y: 0,
      };
      return (
        <VectorInput
          key={fieldKey(prop)}
          name={`prop-${fieldKey(prop)}`}
          label={capitalize(prop.name)}
          value={held}
          disabled={locked}
          onChange={next => {
            setDraft(d => ({
              ...d,
              [fieldKey(prop, 'x')]: String(next.x),
              [fieldKey(prop, 'y')]: String(next.y),
            }));
            setProperty(actor.id, prop.ownerId, prop.propId, next);
            commitEdit();
          }}
        />
      );
    }
    if (prop.type === 'point') {
      // A child's position is stored in its parent's frame; the place it
      // lands on the canvas is worth seeing beside it.
      const carried =
        prop.ownerId === 'positional' &&
        prop.propId === 'position' &&
        selectedActor &&
        parentIdOf(selectedActor)
          ? worldTransformOf(selectedActor, scene.actors, scales).pos
          : undefined;
      return (
        <div key={fieldKey(prop)} className={styles.inspectorGrid}>
          {carried && (
            <Typography
              variant="body3"
              component="span"
              className={styles.inspectorNote}
            >
              In the world: {Math.round(carried.x)}, {Math.round(carried.y)}
            </Typography>
          )}
          {(['x', 'y'] as const).map(axis => (
            <TextField
              key={axis}
              name={`prop-${fieldKey(prop, axis)}`}
              label={`${capitalize(prop.name)} ${axis.toUpperCase()}`}
              inputType="number"
              size="s"
              value={draft[fieldKey(prop, axis)] ?? ''}
              disabled={locked}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                editVector(prop, axis, event.target.value)
              }
              onBlur={commitEdit}
              onKeyDown={blurOnEnter}
            />
          ))}
        </div>
      );
    }
    if (prop.type === 'angle') {
      // The block's own dial and ring: a direction is chosen, not typed. A
      // turn of the dial is a change and a commit in one, like a checkbox.
      const held = Number(draft[fieldKey(prop)]);
      return (
        <AngleInput
          key={fieldKey(prop)}
          name={`prop-${fieldKey(prop)}`}
          label={capitalize(prop.name)}
          value={Number.isFinite(held) ? held : 0}
          disabled={locked}
          onChange={degrees => {
            editScalar(prop, String(degrees));
            commitEdit();
          }}
        />
      );
    }
    return (
      <TextField
        key={fieldKey(prop)}
        name={`prop-${fieldKey(prop)}`}
        label={
          prop.unit === 'percent'
            ? `${capitalize(prop.name)} (%)`
            : capitalize(prop.name)
        }
        inputType={prop.type === 'number' ? 'number' : 'text'}
        size="s"
        value={draft[fieldKey(prop)] ?? ''}
        disabled={locked}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          editScalar(prop, event.target.value)
        }
        onBlur={commitEdit}
        onKeyDown={blurOnEnter}
      />
    );
  };

  const beginPan = (event: ReactPointerEvent, v: View) => {
    panRef.current = {
      sx: event.clientX,
      sy: event.clientY,
      ox: v.x,
      oy: v.y,
      id: event.pointerId,
    };
    canvasRef.current?.setPointerCapture(event.pointerId);
    setPanning(true);
  };

  /**
   * The scene as a drag leaves it on a Screen: docked in the zone it was let
   * go in, or, docked before and let go anywhere else, floating where it
   * was put (specs/DOCKING_PLAN.md).
   */
  const docked = (
    scene: SceneDoc,
    id: string,
    at: Vec | undefined,
  ): SceneDoc => {
    if (!canDock) {
      return scene;
    }
    const zone = at ? zoneAt(dockZones(scene, id), at) : undefined;
    if (zone) {
      return dockedAt(scene, id, zone.target, zone.side);
    }
    return isDocked(scene, id)
      ? withLayout(scene, undock(scene.layout, id))
      : scene;
  };

  const endGesture = () => {
    const divider = dividerRef.current;
    if (divider) {
      canvasRef.current?.releasePointerCapture(divider.pointerId);
      dividerRef.current = null;
      if (divider.moved) {
        commit(sceneRef.current);
      }
    }
    const stroke = strokeRef.current;
    if (stroke) {
      canvasRef.current?.releasePointerCapture(stroke.pointerId);
      strokeRef.current = null;
      strokedRef.current = true;
      if (stroke.changed) {
        commit(sceneRef.current);
      }
    }
    const grip = gripRef.current;
    if (grip) {
      canvasRef.current?.releasePointerCapture(grip.pointerId);
      gripRef.current = null;
      // Once, at the end. Every move wrote the scene in memory so the grips and
      // the outline follow the pointer; writing it back recompiles the game,
      // which must happen when the drag is finished and not sixty times a
      // second while it is happening.
      commit(sceneRef.current);
      seedDraft(
        sceneRef.current.actors.find(one => one.id === selectedId) ?? null,
      );
      say(announceBox(selectedId ?? ''));
    }
    const routeDrag = routeDragRef.current;
    if (routeDrag) {
      canvasRef.current?.releasePointerCapture(routeDrag.pointerId);
      routeDragRef.current = null;
      if (routeDrag.moved) {
        commit(sceneRef.current);
        seedDraft(
          sceneRef.current.actors.find(one => one.id === selectedId) ?? null,
        );
      }
    }
    const drag = dragRef.current;
    if (drag) {
      canvasRef.current?.releasePointerCapture(drag.pointerId);
      dragRef.current = null;
      // Commit ONCE, and only if the actor actually moved — writing the `.scene`
      // recompiles the game, so a bare select (down-up, no move) must not.
      if (drag.moved) {
        const wasDocked = isDocked(sceneRef.current, drag.id);
        const zone =
          canDock && drag.last
            ? zoneAt(dockZones(sceneRef.current, drag.id), drag.last)
            : undefined;
        commit(docked(sceneRef.current, drag.id, drag.last));
        if (zone) {
          say(`${drag.id} docked: ${zoneWords(zone, dockName)}`);
        } else if (canDock && wasDocked) {
          say(`${drag.id} undocked, floating where it was let go`);
        }
      }
      setDockZone(null);
      // Reflect the dragged position in the inspector fields.
      seedDraft(sceneRef.current.actors.find(a => a.id === drag.id) ?? null);
    }
    const pan = panRef.current;
    if (pan) {
      canvasRef.current?.releasePointerCapture(pan.id);
      panRef.current = null;
      setPanning(false);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent) => {
    pointerFocus.current = true;
    if (!view) {
      return;
    }
    if (event.button === 1) {
      event.preventDefault(); // middle button always pans
      beginPan(event, view);
      return;
    }
    if (event.button !== 0) {
      return;
    }
    // Left button in PLACE mode: a stroke of the brush. With Alt the click
    // places one, off the grid, and a press does nothing.
    if (selected) {
      if (isReadOnly || event.altKey) {
        return;
      }
      event.preventDefault();
      const world = screenToWorld(event.clientX, event.clientY);
      const mode = sameKindUnder(world) ? 'erase' : 'paint';
      strokeRef.current = {
        mode,
        pointerId: event.pointerId,
        last: world,
        done: new Set([cellOf(world)]),
        changed: brushAt(world, mode),
      };
      canvasRef.current?.setPointerCapture(event.pointerId);
      // A prevented press focuses nothing, and the keys (an undo straight
      // after the stroke) go where the focus is.
      canvasRef.current?.focus();
      return;
    }
    const world = screenToWorld(event.clientX, event.clientY);
    // A channel's swatch opens its palette, and selects nothing.
    const swatch =
      isReadOnly || picking || pickPlacement ? undefined : swatchUnder(world);
    if (swatch) {
      event.preventDefault();
      setChannelMenu({
        id: swatch.id,
        current: swatch.color,
        at: {left: event.clientX, top: event.clientY},
      });
      return;
    }
    const hit = isReadOnly ? undefined : hitUnder(world);
    // Left button while POINTING a reference: the click chooses, and does not
    // select or drag. Changing the selection would take away the very actor
    // whose property is being set, which is the one thing this must not do.
    if (pickPlacement) {
      event.preventDefault();
      const named =
        hit && sceneRef.current.actors.find(one => one.id === hit.id);
      if (named?.id) {
        pickPlacement.onPick(named.id);
      } else {
        pickPlacement.onCancel();
      }
      return;
    }
    if (picking && selectedActor) {
      event.preventDefault();
      setPicking(null);
      if (hit && hit.id !== selectedActor.id) {
        const prop = {
          ownerId: picking.ownerId,
          propId: picking.propId,
        } as PropertySchema;
        // A SET is added to and a single reference is replaced, which is the
        // whole difference between the two and the only place the click has to
        // know it. Naming the same actor twice adds nothing: a set holds a
        // thing or it does not.
        const isSet = (selectedSchema ?? [])
          .flatMap(group => group.props)
          .some(
            one =>
              one.ownerId === prop.ownerId &&
              one.propId === prop.propId &&
              one.type === 'actors',
          );
        const next = withPicked(
          propValue(selectedActor, prop.ownerId, prop.propId),
          hit.id,
          isSet,
        );
        if (Array.isArray(next)) {
          setChosen(prop, next);
        } else {
          selectOption(prop, next);
        }
      }
      // A click on nothing CANCELS rather than clearing the reference: undoing
      // a pick is what the dropdown's "(none)" row is for, and a missed click
      // should not be destructive.
      return;
    }
    // A DIVIDER before anything: the line between two docked sides is
    // dragged to resize them, and it lies along the edges of both, where a
    // press would otherwise grab one of them (specs/DOCKING_PLAN.md).
    if (canDock && !isReadOnly && sceneRef.current.layout) {
      const line = dividerAt(
        sceneRef.current,
        world,
        DIVIDER_REACH / view.scale,
      );
      if (line) {
        event.preventDefault();
        dividerRef.current = {line, pointerId: event.pointerId, moved: false};
        canvasRef.current?.setPointerCapture(event.pointerId);
        return;
      }
    }
    // A GRIP FIRST, before whatever is under it. The grips sit on the
    // selection's edge, which is usually over the actor itself or over its
    // neighbour, so a press there means "resize this" rather than "select
    // that" (specs/BOXES_PLAN.md).
    if (selectedDocked && !isReadOnly) {
      const edge = edgeGripAt(sceneRef.current, world, view.scale);
      if (edge) {
        event.preventDefault();
        dividerRef.current = {
          line: edge.line,
          pointerId: event.pointerId,
          moved: false,
        };
        canvasRef.current?.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (selectedBox && selectedId && !isReadOnly && !selectedDocked) {
      const reach = HANDLE_SIZE / view.scale;
      const near = (at: {x: number; y: number}) =>
        Math.abs(at.x - world.x) <= reach && Math.abs(at.y - world.y) <= reach;
      const turnAt = rotationPoint(selectedBox, TURN_REACH / view.scale);
      const grabbed = near(turnAt)
        ? ('turn' as const)
        : handlesOf(selectedBox).find(one => near(one.at))?.handle;
      if (grabbed) {
        event.preventDefault();
        gripRef.current = {
          handle: grabbed,
          start: selectedBox,
          from: world,
          pointerId: event.pointerId,
        };
        canvasRef.current?.setPointerCapture(event.pointerId);
        return;
      }
    }
    // A ROUTE POINT before the actor under it: the selected actor's route
    // is drawn over everything, so a press on its square means that point.
    const start = selectedRoute && !isReadOnly ? routeStart() : undefined;
    if (selectedRoute && start) {
      const index = pointNear(
        spotsOf(start, selectedRoute.points),
        world,
        HANDLE_SIZE / view.scale,
      );
      if (index !== undefined) {
        event.preventDefault();
        setRoutePoint(index);
        routeDragRef.current = {
          index,
          pointerId: event.pointerId,
          moved: false,
        };
        canvasRef.current?.setPointerCapture(event.pointerId);
        canvasRef.current?.focus();
        say(routeWords(index, selectedRoute.points.length));
        return;
      }
      // On its line: kept selected, so a second click can add a point there.
      if (
        legNear(
          spotsOf(start, selectedRoute.points),
          selectedRoute.loops,
          world,
          HANDLE_SIZE / view.scale,
        )
      ) {
        event.preventDefault();
        setRoutePoint(null);
        return;
      }
    }
    setRoutePoint(null);
    // Left button in SELECT mode: grab a placed actor, else deselect + pan.
    if (hit) {
      event.preventDefault();
      const pos = worldTransformOf(hit, sceneRef.current.actors, scales).pos;
      setSelectedId(hit.id);
      dragRef.current = {
        id: hit.id,
        offX: pos.x - world.x,
        offY: pos.y - world.y,
        pointerId: event.pointerId,
        moved: false,
        // Once, at the grab: the transform it snaps through cannot change
        // while the pointer is down, and a drag asks on every move.
        box: snapBoxOf(hit),
      };
      canvasRef.current?.setPointerCapture(event.pointerId);
      canvasRef.current?.focus(); // so Delete/Backspace reach onKeyDown
      return;
    }
    setSelectedId(null);
    event.preventDefault();
    beginPan(event, view);
  };

  const handlePointerMove = (event: ReactPointerEvent) => {
    const divider = dividerRef.current;
    if (divider) {
      divider.moved = true;
      const world = screenToWorld(event.clientX, event.clientY);
      preview(fitLayout(dragDivider(sceneRef.current, divider.line, world)));
      return;
    }
    const stroke = strokeRef.current;
    if (stroke) {
      const world = screenToWorld(event.clientX, event.clientY);
      for (const point of strokePoints(stroke.last, world, scene.tile)) {
        const cell = cellOf(point);
        if (!stroke.done.has(cell)) {
          stroke.done.add(cell);
          stroke.changed = brushAt(point, stroke.mode) || stroke.changed;
        }
      }
      stroke.last = world;
      setHover(snap(world, false, ghostBox));
      return;
    }
    const grip = gripRef.current;
    if (grip) {
      const world = screenToWorld(event.clientX, event.clientY);
      if (grip.handle === 'turn') {
        turnTo(angleTo(grip.start.center, world), event.altKey);
      } else {
        // SNAP THE HANDLE, not the size. A resize has one edge that moves and
        // one that stays, so putting the moving edge on a grid line is what
        // makes the box's sides line up — snapping the WIDTH instead would
        // only do that when the far edge already happened to be on the grid.
        //
        // Which means measuring from where the handle WAS rather than from
        // where the pointer went down: the two differ by however far into the
        // grip the pointer landed, and carrying that offset along would keep
        // the edge a few pixels off every line. Alt wants the offset kept,
        // because Alt means "leave it exactly where I put it".
        //
        // A TURNED BOX IS LEFT ALONE, for the reason `snapBoxOf` gives: its
        // sides are not along the grid, so a grid crossing is not a place any
        // edge of it can be.
        const free =
          event.altKey || normalizeRotation(grip.start.rotation) % 90 !== 0;
        const from = free ? grip.from : handlePoint(grip.start, grip.handle);
        const to = free ? world : snapPoint(world, scene.tile, false);
        const next = resizeBox({
          start: grip.start,
          handle: grip.handle,
          pointerDelta: {x: to.x - from.x, y: to.y - from.y},
          minWidth: MIN_BOX,
          minHeight: MIN_BOX,
        });
        sizeTo(next);
      }
      return;
    }
    const routeDrag = routeDragRef.current;
    if (routeDrag) {
      const start = routeStart();
      const route = currentRoute();
      if (start && route) {
        routeDrag.moved = true;
        const at = snap(
          screenToWorld(event.clientX, event.clientY),
          event.altKey,
        );
        preview(
          withRoute(
            withPointAt(route.points, routeDrag.index, {
              x: at.x - start.x,
              y: at.y - start.y,
            }),
          ),
        );
      }
      return;
    }
    const drag = dragRef.current;
    if (drag) {
      drag.moved = true;
      const world = screenToWorld(event.clientX, event.clientY);
      if (canDock) {
        drag.last = world;
        setDockZone(
          zoneAt(dockZones(sceneRef.current, drag.id), world) ?? null,
        );
      }
      setProperty(
        drag.id,
        'positional',
        'position',
        storedPosition(
          drag.id,
          snap(
            {x: world.x + drag.offX, y: world.y + drag.offY},
            event.altKey,
            drag.box,
          ),
        ),
      );
      return;
    }
    const pan = panRef.current;
    if (pan) {
      const dx = event.clientX - pan.sx;
      const dy = event.clientY - pan.sy;
      setView(v => v && {...v, x: pan.ox + dx, y: pan.oy + dy});
      return;
    }
    // Idle: in place mode track the placement ghost; in select mode track which
    // placed actor sits under the cursor, so the render highlights it.
    if (selected && view) {
      setHover(
        snap(
          screenToWorld(event.clientX, event.clientY),
          event.altKey,
          ghostBox,
        ),
      );
      return;
    }
    if (view) {
      const world = screenToWorld(event.clientX, event.clientY);
      const hit = isReadOnly ? undefined : hitUnder(world);
      setHoveredId(hit ? hit.id : null);
      // Over a line that can be dragged, the cursor says which way.
      const line =
        canDock && !isReadOnly && sceneRef.current.layout
          ? (edgeGripAt(sceneRef.current, world, view.scale)?.line ??
            dividerAt(sceneRef.current, world, DIVIDER_REACH / view.scale))
          : undefined;
      setOverLine(line ? line.split : null);
    }
  };

  const handlePointerLeave = () => {
    endGesture();
    setHover(null);
    setOverLine(null);
    setHoveredId(null);
  };

  // Pan the camera so `pos` is comfortably on-screen, centering it only when it
  // sits within a margin of the pane edge (or off it); the zoom is untouched. Used
  // when keyboard cycling lands on an actor that is scrolled out of view.
  const ensureVisible = (pos: Vec) => {
    const next = view && panIntoView(view, size, pos);
    if (next) {
      setView(next);
    }
  };

  // Move the selection to the next (`+1`) or previous (`-1`) placed actor, in
  // placement order and wrapping around. With nothing selected, `+1` starts at the
  // first actor and `-1` at the last. Only actors with a position participate.
  const cycleSelection = (dir: 1 | -1) => {
    // While a Scroll View is open, only what it holds; closed, a row below
    // its window is still reached, as the keyboard reaches it in the game.
    // Only the selected layer's, as a click reaches only them.
    const actors = sceneRef.current.actors;
    const open = actors.find(actor => actor.id === openedScroll);
    const next = nextSelection(
      actors.filter(
        actor => shown(actor) && (!open || isInside(actor, open, actors)),
      ),
      selectedId,
      dir,
    );
    if (next) {
      setSelectedId(next.id);
      ensureVisible(
        worldTransformOf(next, sceneRef.current.actors, scales).pos,
      );
    }
  };

  /** One keyboard step, in tiles, per arrow. */
  /**
   * What just happened, for a screen reader.
   *
   * A CANVAS HAS NO ACCESSIBILITY TREE. Everything on this stage is painted
   * pixels: a placement is not an element, a handle is not a button, and a
   * resize changes nothing a reader can observe. So the editor says it out
   * loud instead — which is the only way the keyboard half of this feature is
   * usable by the people it is FOR (specs/BOXES_PLAN.md).
   *
   * Polite rather than assertive: a stream of sizes while somebody holds an
   * arrow down should not interrupt them mid-word.
   */
  const [announcement, setAnnouncement] = useState('');
  const say = (what: string) => setAnnouncement(what);
  // A pick for the code is cancelled by Escape wherever the focus is: it
  // arrives from a workspace that has just gone, and the focus with it.
  const cancelPick = useRef(pickPlacement?.onCancel);
  cancelPick.current = pickPlacement?.onCancel;
  const pickingForCode = pickPlacement !== undefined;
  useEffect(() => {
    if (!pickingForCode) {
      return undefined;
    }
    canvasRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelPick.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickingForCode]);

  // A press focuses the canvas too, and its pointer is the cursor then.
  const pointerFocus = useRef(false);
  /**
   * With an actor in hand and no cursor yet, puts it in the middle of the
   * scene and says where, so the first Enter has somewhere to act.
   */
  const startCursor = (): boolean => {
    if (!selected || hover) {
      return false;
    }
    const at = cursorStep(null, scene.tile, extent, 0, 0, ghostBox);
    const {column, row} = cellAt(at, scene.tile, ghostBox);
    setHover(at);
    ensureVisible(at);
    say(
      `Cursor at column ${column}, row ${row}. Enter or Space places a ` +
        `${kinds?.[selected]?.name ?? kindName(selected)} there.`,
    );
    return true;
  };
  const handleFocus = () => {
    if (!pointerFocus.current) {
      startCursor();
    }
    pointerFocus.current = false;
  };

  const ARROW_STEPS: Record<string, {dx: number; dy: number}> = {
    ArrowRight: {dx: 1, dy: 0},
    ArrowLeft: {dx: -1, dy: 0},
    ArrowUp: {dx: 0, dy: -1},
    ArrowDown: {dx: 0, dy: 1},
  };

  /**
   * Move the selected actor a tile in an arrow's direction — a pixel with Alt,
   * which is the bargain the drag makes.
   *
   * The keyboard's half of dragging, and the half that was missing: a canvas
   * click is not reachable from a keyboard, and an actor that could only be
   * moved by one could only be moved by some people. A discrete edit, so it
   * commits at once, the way a checkbox does.
   */
  const nudgeSelection = (dx: number, dy: number, free: boolean) => {
    if (!selectedActor) {
      return;
    }
    const from = worldTransformOf(
      selectedActor,
      sceneRef.current.actors,
      scales,
    ).pos;
    const to = storedPosition(
      selectedActor.id,
      steppedBy(from, scene.tile, dx, dy, free, snapBoxOf(selectedActor)),
    );
    const next = {
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(a =>
        a.id === selectedActor.id
          ? withProperty(a, 'positional', 'position', to)
          : a,
      ),
    };
    sceneRef.current = next;
    commit(next);
    seedDraft(next.actors.find(a => a.id === selectedActor.id) ?? null);
  };

  /**
   * Resize the selection, and say what it became.
   *
   * THE KEYBOARD'S RESIZE IS THE WHOLE RESIZE for anybody who cannot use the
   * handles — a canvas has no accessibility tree, so a drawn handle is
   * reachable by a pointer and by nothing else. So this is not a shortcut for
   * the drag; it is the other half of the same feature, and the drag reads the
   * same floor (specs/BOXES_PLAN.md).
   */
  const resizeSelection = (dw: number, dh: number) => {
    const actor = selectedActor;
    const box = actor ? boxOf(actor) : undefined;
    if (!actor || !box) {
      return;
    }
    const width = Math.max(MIN_BOX, Math.round(box.width + dw));
    const height = Math.max(MIN_BOX, Math.round(box.height + dh));
    commit({
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(one =>
        one.id === actor.id
          ? withProperty(
              withProperty(one, BOX_OWNER, 'width', width),
              BOX_OWNER,
              'height',
              height,
            )
          : one,
      ),
    });
    say(`${actor.id} is ${width} by ${height}`);
  };

  /**
   * Write a size and a middle onto the selection, in memory.
   *
   * IN MEMORY, not committed: a drag calls this on every move so the outline
   * and the grips follow the pointer, and `endGesture` writes the scene back
   * once at the end. The middle comes too because resizing from a corner MOVES
   * the thing — the far corner is what stays put.
   */
  const sizeTo = (next: {
    center: {x: number; y: number};
    width: number;
    height: number;
  }) => {
    const actor = selectedActor;
    if (!actor) {
      return;
    }
    const width = Math.max(MIN_BOX, Math.round(next.width));
    const height = Math.max(MIN_BOX, Math.round(next.height));
    sceneRef.current = {
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(one =>
        one.id === actor.id
          ? withProperty(
              withProperty(
                withProperty(one, BOX_OWNER, 'width', width),
                BOX_OWNER,
                'height',
                height,
              ),
              'positional',
              'position',
              storedPosition(actor.id, next.center),
            )
          : one,
      ),
    };
    setScene(sceneRef.current);
  };

  /** …and a rotation, on the same terms. Alt turns freely, else by the step. */
  const turnTo = (degrees: number, free: boolean) => {
    const actor = selectedActor;
    if (!actor) {
      return;
    }
    const turned = normalizeRotation(
      free ? degrees : Math.round(degrees / TURN_STEP) * TURN_STEP,
    );
    sceneRef.current = {
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(one =>
        one.id === actor.id
          ? withProperty(one, 'positional', 'rotation', turned)
          : one,
      ),
    };
    setScene(sceneRef.current);
  };

  /** What a finished drag says out loud — see `say`. */
  const announceBox = (id: string): string => {
    const actor = sceneRef.current.actors.find(one => one.id === id);
    const size = actor ? boxOf(actor) : undefined;
    const turned = actor
      ? (asNum(propValue(actor, 'positional', 'rotation')) ?? 0)
      : 0;
    return size
      ? `${id} is ${size.width} by ${size.height}, turned to ${turned} degrees`
      : '';
  };

  /** Turn the selection, and say what it became. */
  const turnSelection = (degrees: number) => {
    const actor = selectedActor;
    if (!actor) {
      return;
    }
    const was = asNum(propValue(actor, 'positional', 'rotation')) ?? 0;
    const turned = normalizeRotation(was + degrees);
    commit({
      ...sceneRef.current,
      actors: sceneRef.current.actors.map(one =>
        one.id === actor.id
          ? withProperty(one, 'positional', 'rotation', turned)
          : one,
      ),
    });
    say(`${actor.id} turned to ${turned} degrees`);
  };

  const handleKeyDown = (event: ReactKeyboardEvent) => {
    // Undo and redo, in either mode: Ctrl or Cmd with Z, and with Shift or Y
    // for redo.
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      const again = key === 'y' || (key === 'z' && event.shiftKey);
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        (again ? onRedo : onUndo)?.();
        return;
      }
    }
    // Escape disarms a reference pick, which is what Escape means everywhere:
    // the next click goes back to selecting, and nothing was changed.
    if (event.key === 'Escape' && picking) {
      event.preventDefault();
      setPicking(null);
      return;
    }
    // …then puts down the kind in hand, else a click on one already placed
    // erases it…
    if (event.key === 'Escape' && selected && onBackToTile) {
      event.preventDefault();
      onBackToTile();
      say(
        `${kinds?.[selected]?.name ?? kindName(selected)} still in hand. ` +
          'Escape again puts it down.',
      );
      return;
    }
    if (event.key === 'Escape' && selected && onPutDown) {
      event.preventDefault();
      onPutDown();
      say(`Put down ${kinds?.[selected]?.name ?? kindName(selected)}`);
      return;
    }
    // …and then closes an opened Scroll View.
    if (event.key === 'Escape' && openedScroll && !selected) {
      event.preventDefault();
      closeScroll();
      return;
    }
    // …and last lets go of the selection, which gives the palette back.
    if (event.key === 'Escape' && inspecting) {
      event.preventDefault();
      backToActors();
      return;
    }
    // The column's inspector is before the canvas in the page, so Tab goes
    // the wrong way to reach it.
    if (
      event.key.toLowerCase() === 'i' &&
      propertiesSlot !== undefined &&
      inspecting &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      columnRef.current?.querySelector<HTMLElement>('button')?.focus();
      return;
    }
    // WITH AN ACTOR IN HAND the arrows move a cursor cell — the ghost, where
    // a press would leave one — and Enter or Space does there what a press
    // does: places one, or takes away the one of that kind already there.
    // Each is said aloud, since the cell is pixels (specs/PURPOSE_PLAN.md,
    // step 5). The select-mode keys are not taken here.
    if (selected) {
      const named = kinds?.[selected]?.name ?? kindName(selected);
      const where = (at: Vec) => {
        const {column, row} = cellAt(at, scene.tile, ghostBox);
        return `column ${column}, row ${row}`;
      };
      const step = ARROW_STEPS[event.key];
      if (step && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        const at = cursorStep(
          hover,
          scene.tile,
          extent,
          step.dx,
          step.dy,
          ghostBox,
        );
        setHover(at);
        ensureVisible(at);
        const elsewhere = sameKindUnder(at) ? undefined : otherLayerKindAt(at);
        const here = sameKindUnder(at)
          ? `, a ${named} is here`
          : elsewhere
            ? `, a ${named} is here on ${elsewhere}`
            : '';
        say(`${where(at)}${here}`);
        return;
      }
      if ((event.key === 'Enter' || event.key === ' ') && !hover) {
        event.preventDefault();
        startCursor();
        return;
      }
      if (
        (event.key === 'Enter' || event.key === ' ') &&
        hover &&
        !isReadOnly
      ) {
        event.preventDefault();
        const erase = Boolean(sameKindUnder(hover));
        if (brushAt(hover, erase ? 'erase' : 'paint')) {
          commit(sceneRef.current);
          say(
            `${erase ? 'Took away' : 'Placed'} a ${named} at ${where(hover)}`,
          );
        }
      }
      return;
    }
    // Enter opens the selection's script: what double-clicking it does, from
    // the keyboard the canvas already takes the arrows from.
    if (event.key === 'Enter' && selectedId && canOpenScript) {
      event.preventDefault();
      onEditScript?.(selectedId);
      return;
    }
    // DOCKED, THE DOCK DECIDES where it is, how big and which way up: Shift
    // and an arrow would be put back, and a turn never drawn. Alt and an
    // arrow moves the line the arrow points at — the edge on that side, or
    // the other if that one is the screen's — which is what dragging its
    // grip does.
    const step = ARROW_STEPS[event.key];
    if (selectedDocked && selectedId && !isReadOnly) {
      if (step && event.altKey) {
        event.preventDefault();
        const toward: Side =
          step.dx > 0
            ? 'right'
            : step.dx < 0
              ? 'left'
              : step.dy > 0
                ? 'bottom'
                : 'top';
        const opposite: Record<Side, Side> = {
          top: 'bottom',
          bottom: 'top',
          left: 'right',
          right: 'left',
        };
        const edges = dockedEdges(sceneRef.current, selectedId);
        const edge =
          edges.find(one => one.side === toward) ??
          edges.find(one => one.side === opposite[toward]);
        if (!edge) {
          say(`${selectedId} fills the screen, so it has no side to move`);
          return;
        }
        const next = fitLayout(
          nudgeDivider(
            sceneRef.current,
            edge.line,
            (step.dx + step.dy) * RESIZE_STEP,
          ),
        );
        commit(next);
        const box = dockedBox(next, selectedId);
        if (box) {
          say(`${selectedId} is ${box.width} by ${box.height}`);
        }
        return;
      }
      if (step && event.shiftKey) {
        event.preventDefault();
        say(`${selectedId} is docked; drag it, or use Dock, to move it`);
        return;
      }
      if (event.key === '[' || event.key === ']') {
        event.preventDefault();
        say('A docked actor does not turn');
        return;
      }
    }
    // P takes the next of the selected actor's route points in hand; with
    // one in hand Shift and an arrow move it, Delete removes it, Insert adds
    // one past it, and Escape lets go.
    if (selectedRoute && !isReadOnly) {
      const count = selectedRoute.points.length;
      if (event.key.toLowerCase() === 'p' && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        const next =
          routePoint === null || routePoint >= count ? 1 : routePoint + 1;
        setRoutePoint(next);
        say(
          `${routeWords(next, count)}. Shift and an arrow moves it; Delete removes it; Insert adds one after it`,
        );
        return;
      }
      if (routePoint !== null && routePoint <= count) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setRoutePoint(null);
          say('Point let go');
          return;
        }
        if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault();
          removeRoutePoint(routePoint);
          return;
        }
        const tile = sceneRef.current.tile;
        if (event.key === 'Insert' || event.key === '+') {
          event.preventDefault();
          const from = selectedRoute.points[routePoint - 1];
          const points = [
            ...selectedRoute.points.slice(0, routePoint),
            {x: from.x + tile.width, y: from.y},
            ...selectedRoute.points.slice(routePoint),
          ];
          commitRoute(points);
          setRoutePoint(routePoint + 1);
          say(`${routeWords(routePoint + 1, points.length)} added`);
          return;
        }
        if (step && event.shiftKey) {
          event.preventDefault();
          const from = selectedRoute.points[routePoint - 1];
          const moved = {
            x: from.x + step.dx * tile.width,
            y: from.y + step.dy * tile.height,
          };
          commit(
            withRoute(withPointAt(selectedRoute.points, routePoint, moved)),
          );
          say(
            `${routeWords(routePoint, count)} at ${moved.x}, ${moved.y} from the actor`,
          );
          return;
        }
      }
    }
    // Shift+arrow NUDGES the selection rather than cycling it.
    if (step && event.shiftKey && selectedId && !isReadOnly) {
      event.preventDefault();
      nudgeSelection(step.dx, step.dy, event.altKey);
      return;
    }
    // …and Alt+arrow RESIZES it, which is the same arrows with the modifier
    // Shift already took. Only for a kind that has a box; for anything else
    // the arrows go on cycling the selection.
    if (step && event.altKey && selectedId && !isReadOnly && !starter) {
      event.preventDefault();
      resizeSelection(step.dx * RESIZE_STEP, step.dy * RESIZE_STEP);
      return;
    }
    // …and the two brackets turn it. A quarter turn is six presses, which is
    // what a fifteen-degree step is for: the angles somebody wants are mostly
    // multiples of it, and the inspector has the exact number.
    if (
      (event.key === '[' || event.key === ']') &&
      selectedId &&
      !isReadOnly &&
      !starter
    ) {
      event.preventDefault();
      turnSelection(event.key === ']' ? TURN_STEP : -TURN_STEP);
      return;
    }
    const move = ORDER_KEYS[event.key];
    if (move && selectedId && !isReadOnly) {
      event.preventDefault();
      reorder(selectedId, move);
      return;
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      cycleSelection(1);
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      cycleSelection(-1);
      return;
    }
    if (
      !isReadOnly &&
      selectedId &&
      (event.key === 'Delete' || event.key === 'Backspace')
    ) {
      event.preventDefault();
      deleteActor(selectedId);
    }
  };

  /**
   * Open the script of the placement under a double-click, selecting it too.
   *
   * Not while placing: there a double-click is two placements, and the second
   * click already made one. Not on empty scene either, which has no script to
   * open — the scene's own is the toolbar's button.
   */
  const handleDoubleClick = (event: ReactMouseEvent) => {
    if (selected || !view) {
      return;
    }
    // On the selected actor's route line: a point there.
    const start = selectedRoute && !isReadOnly ? routeStart() : undefined;
    if (selectedRoute && start) {
      const world = screenToWorld(event.clientX, event.clientY);
      const spots = spotsOf(start, selectedRoute.points);
      const leg = legNear(
        spots,
        selectedRoute.loops,
        world,
        HANDLE_SIZE / view.scale,
      );
      if (
        leg &&
        pointNear(spots, world, HANDLE_SIZE / view.scale) === undefined
      ) {
        const at = snap(world, event.altKey);
        const points = withPointOn(selectedRoute.points, leg, {
          x: at.x - start.x,
          y: at.y - start.y,
        });
        commitRoute(points);
        const index = leg[1] === 0 ? points.length : leg[0] + 1;
        setRoutePoint(index);
        say(`${routeWords(index, points.length)} added`);
        return;
      }
    }
    if (!canOpenScript) {
      return;
    }
    const hit = hitUnder(screenToWorld(event.clientX, event.clientY));
    if (!hit) {
      return;
    }
    setSelectedId(hit.id);
    onEditScript?.(hit.id);
  };

  /**
   * A KIND DRAGGED OUT OF THE PALETTE, over the stage and let go on it: one
   * placement where it lands, docked if it lands in a zone, and selected.
   * Not the brush — the drag is for the one, a HUD bar or a panel, and the
   * brush is for painting rows (specs/DOCKING_PLAN.md, step 9).
   */
  const incomingBox = incoming ? kindSnapBox(incoming) : undefined;
  const handleDragOver = (event: ReactDragEvent) => {
    if (!incoming || isReadOnly || !view) {
      return;
    }
    // Accepting it is what makes it droppable here.
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    const world = screenToWorld(event.clientX, event.clientY);
    setDropAt(snap(world, false, incomingBox));
    if (canDock) {
      setDockZone(zoneAt(dockZones(sceneRef.current, ''), world) ?? null);
    }
  };
  const endDragOver = () => {
    setDropAt(null);
    setDockZone(null);
  };
  useEffect(() => {
    if (!incoming) {
      endDragOver();
    }
  }, [incoming]);
  const handleDrop = (event: ReactDragEvent) => {
    if (!incoming || isReadOnly || !view) {
      return;
    }
    event.preventDefault();
    const world = screenToWorld(event.clientX, event.clientY);
    const zone = canDock
      ? zoneAt(dockZones(sceneRef.current, ''), world)
      : undefined;
    let next = withNewPlacement(
      sceneRef.current,
      incoming,
      snap(world, false, incomingBox),
    );
    const id = next.actors[next.actors.length - 1].id;
    const named = kinds?.[incoming]?.name ?? kindName(incoming);
    if (zone) {
      next = dockedAt(next, id, zone.target, zone.side);
    }
    endDragOver();
    commit(next);
    setSelectedId(id);
    canvasRef.current?.focus();
    say(
      zone
        ? `Docked a ${named}: ${zoneWords(zone, dockName)}`
        : `Placed a ${named}`,
    );
  };

  const handleClick = (event: ReactMouseEvent) => {
    // The click that ends a stroke: the stroke has done what it meant.
    if (strokedRef.current) {
      strokedRef.current = false;
      return;
    }
    // Placement (place mode). A pan drag ends with a click; ignore it, and any
    // click with no template selected.
    if (isReadOnly || !selected || !view || panRef.current) {
      return;
    }
    const world = screenToWorld(event.clientX, event.clientY);
    // With Alt, one placed where it was put, whatever is there; without, a
    // stroke of one cell.
    if (event.altKey) {
      commit(
        withNewPlacement(
          sceneRef.current,
          selected,
          snap(world, true, ghostBox),
        ),
      );
      return;
    }
    if (brushAt(world, sameKindUnder(world) ? 'erase' : 'paint')) {
      commit(sceneRef.current);
    }
  };

  const resetView = () => {
    if (size.w > 0 && size.h > 0) {
      setView(fitView(size.w, size.h, extent));
    }
  };

  // Draw the scene through the camera transform: the outside fill, then (in world
  // space) the scene region, grid, its border, the placed actors, and the ghost.
  /** What the scene region is painted with, under its layers' images. */
  const skyColor =
    scene.backgroundColor ??
    world?.header.backgroundColor?.color ??
    (canDock ? SCENE_BG : DEFAULT_SCENE_COLOR);
  /**
   * Paint the scene onto `canvas` through `view`. DECORATED, it is the
   * stage: the grid, the border, the selection, the marks and the ghosts.
   * Plain, it is the place as the game would show it, which is what its
   * picture in the switcher is (specs/SHELL_FINISH_PLAN.md, step 1).
   */
  const scratch = useRef<HTMLCanvasElement | null>(null);
  /** A cleared-by-the-caller canvas of the stage's size, kept between paints. */
  const scratchFor = (width: number, height: number) => {
    scratch.current ??= document.createElement('canvas');
    if (scratch.current.width !== width) {
      scratch.current.width = width;
    }
    if (scratch.current.height !== height) {
      scratch.current.height = height;
    }
    return scratch.current.getContext('2d') ?? undefined;
  };
  /** The stage's scene as last painted, and what it was painted from. */
  const paintedRef = useRef<{
    canvas: HTMLCanvasElement;
    from: readonly unknown[];
    transforms: Map<string, Transform>;
    keys: Map<string, string | undefined>;
  } | null>(null);
  /** Everything the scene is drawn from, but the view and the stage's size. */
  const sceneFrom = [
    scene,
    layers,
    images,
    pictures,
    sizes,
    placementSizes,
    scales,
    schemas,
    visible,
    showIcons,
    heldScenes,
    backgroundImages,
    skyColor,
    shaded,
    layerView,
    placingLayer,
    openedScroll,
  ];
  const paint = (
    canvas: HTMLCanvasElement,
    view: View,
    size: {w: number; h: number},
    dpr: number,
    decorate: boolean,
  ) => {
    const bw = Math.round(size.w * dpr);
    const bh = Math.round(size.h * dpr);
    if (canvas.width !== bw) {
      canvas.width = bw;
    }
    if (canvas.height !== bh) {
      canvas.height = bh;
    }
    const stageCtx = canvas.getContext('2d');
    if (!stageCtx) {
      return;
    }
    // THE SCENE IS KEPT: the stage's placements are drawn to a canvas of
    // their own, and a paint that changes only what is over them (the hover,
    // the selection, a ghost) copies that canvas instead of drawing them all.
    const from = [bw, bh, ...sceneFrom, view.scale, view.x, view.y];
    const kept = decorate ? paintedRef.current : null;
    const fresh =
      !kept ||
      kept.from.length !== from.length ||
      kept.from.some((one, i) => one !== from[i]);
    const painted =
      decorate && fresh
        ? {
            canvas: kept?.canvas ?? document.createElement('canvas'),
            from,
            transforms: new Map<string, Transform>(),
            keys: new Map<string, string | undefined>(),
          }
        : kept;
    if (painted && painted.canvas.width !== bw) {
      painted.canvas.width = bw;
    }
    if (painted && painted.canvas.height !== bh) {
      painted.canvas.height = bh;
    }
    const base = (painted && painted.canvas.getContext('2d')) || stageCtx;
    // Reassigned to a scratch canvas while a darkened layer is drawn.
    let ctx = base;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    // World transform (device pixels): world → scaled + offset, DPR folded in.
    const s = view.scale * dpr;
    if (fresh) {
      ctx.fillStyle = OUTSIDE_BG;
      ctx.fillRect(0, 0, bw, bh);
      ctx.setTransform(s, 0, 0, s, view.x * dpr, view.y * dpr);

      // The scene's own color, or the world's where it sets one, as the game
      // paints behind everything; the editor's own dark otherwise.
      ctx.fillStyle = skyColor;
      ctx.fillRect(0, 0, extent.w, extent.h);
    }

    if (decorate && fresh) {
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1 / view.scale; // ~1 CSS px regardless of zoom
      ctx.beginPath();
      for (let x = 0; x <= extent.w; x += scene.tile.width) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, extent.h);
      }
      for (let y = 0; y <= extent.h; y += scene.tile.height) {
        ctx.moveTo(0, y);
        ctx.lineTo(extent.w, y);
      }
      ctx.stroke();

      ctx.strokeStyle = BORDER;
      ctx.lineWidth = 2 / view.scale;
      ctx.strokeRect(0, 0, extent.w, extent.h);

      // What the player will actually see: a scene bigger than the window has
      // actors off screen. Drawn only when the two differ, because on a
      // window-sized scene this line would sit exactly under the border and mean
      // nothing — which is the case for a one-room level that sets its view to
      // its own size, and the reason the window is a prop.
      if (extent.w !== visible.w || extent.h !== visible.h) {
        ctx.save();
        ctx.strokeStyle = VIEWPORT_EDGE;
        ctx.lineWidth = 2 / view.scale;
        ctx.setLineDash([6 / view.scale, 4 / view.scale]);
        ctx.strokeRect(0, 0, visible.w, visible.h);
        ctx.restore();
      }
    }

    // Draw a sprite through its transform (translate → skew → rotate → scale),
    // centered on its position, so the editor shows the actor as the game will.
    // The skew is a vertical shear about the center (y' = y + tan(skew)·x),
    // inserted after the translate so it matches the Phaser driver's
    // T(pos)·shear·R·S ordering.
    /**
     * What a placement is drawn as right now: its own picture once painted,
     * the last one drawn for it while that is pending, or nothing — in which
     * case the kind's picture is the answer.
     */
    const pictureOf = (
      placement?: string,
      id?: string,
    ): Remembered<Picture> | undefined => {
      const painted = placement
        ? (pictures?.[placement] ?? images[placement])
        : undefined;
      const own =
        placement && painted
          ? {image: painted, size: placementSizes?.[placement]}
          : undefined;
      return id
        ? rememberedPicture(remembered.current, id, placement, own)
        : own;
    };
    const drawSprite = (
      type: string,
      t: Transform,
      alpha: number,
      /** This placement's own picture, where it has one — three Labels on one
       *  scene say three different things (specs/UI_ACTORS.md). */
      placement?: string,
      /** Which placement, so the last picture drawn for it can stand in
       *  while a fresh one is being painted. */
      id?: string,
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(t.pos.x, t.pos.y);
      if (t.skew) {
        ctx.transform(1, Math.tan(t.skew * DEG2RAD), 0, 1, 0, 0);
      }
      ctx.rotate(t.rotation * DEG2RAD);
      ctx.scale(t.scale.x, t.scale.y);
      const shown = pictureOf(placement, id);
      const image = shown?.image ?? pictures?.[type] ?? images[type];
      // Whether anything measured this: the placement itself, or its kind.
      const measured = shown?.size ?? sizes?.[type];
      const box = measured ?? sizeOf(type);
      if (image) {
        // At the DECLARED size when there is one — the placement's own where
        // it was made a size, else its kind's — so a 64-by-8 bar is two tiles
        // wide beside a 32-pixel player rather than fitted into the same
        // square as everything else. A kind that declares none falls back to
        // the nominal tile, at the thumbnail's own aspect — a sprite's
        // thumbnail is square, so nothing changes for one, and a drawn actor
        // without a size would still not be squashed (`drawingThumbnail`).
        const longest = Math.max(image.width, image.height) || 1;
        const width = measured
          ? box.width
          : (image.width / longest) * DRAW_SIZE;
        const height = measured
          ? box.height
          : (image.height / longest) * DRAW_SIZE;
        // A square thumbnail holds the picture fitted inside it: the part it
        // is in, not the bands round it (`runtime/thumbnailFit`).
        const from = measured
          ? thumbnailArea(image, box)
          : {x: 0, y: 0, width: image.width, height: image.height};
        ctx.drawImage(
          image,
          from.x,
          from.y,
          from.width,
          from.height,
          -width / 2,
          -height / 2,
          width,
          height,
        );
      } else {
        ctx.fillStyle = '#33cc66';
        ctx.fillRect(-box.width / 2, -box.height / 2, box.width, box.height);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    };
    // Outline an actor: a box hugging its sprite through the same transform the
    // sprite uses (translate → skew → rotate), so it tracks the visible shape.
    // Scale is folded into the box size, not the context, so the stroke stays a
    // constant 2 screen px at any zoom.
    const strokeActorBox = (
      t: Transform,
      color: string,
      type: string,
      placement?: string,
      id?: string,
    ) => {
      ctx.save();
      ctx.translate(t.pos.x, t.pos.y);
      if (t.skew) {
        ctx.transform(1, Math.tan(t.skew * DEG2RAD), 0, 1, 0, 0);
      }
      ctx.rotate(t.rotation * DEG2RAD);
      // The size it is drawn at, so an outline hugs what is drawn rather than
      // the square everything used to be — and the same box the hit test uses.
      const box =
        (id ? remembered.current.get(id)?.size : undefined) ??
        sizeOf(type, placement);
      const hw = (box.width * Math.abs(t.scale.x)) / 2 + 3 / view.scale;
      const hh = (box.height * Math.abs(t.scale.y)) / 2 + 3 / view.scale;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 / view.scale;
      ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
      ctx.restore();
    };
    /**
     * The corner mark on a placement whose workspace holds blocks: a filled
     * disc at the box's top-right, ringed so it reads over any sprite. Sized
     * in screen pixels, so it stays the same size at every zoom.
     */
    const markScripted = (
      t: Transform,
      type: string,
      placement?: string,
      id?: string,
    ) => {
      ctx.save();
      ctx.translate(t.pos.x, t.pos.y);
      ctx.rotate(t.rotation * DEG2RAD);
      const box =
        (id ? remembered.current.get(id)?.size : undefined) ??
        sizeOf(type, placement);
      const hw = (box.width * Math.abs(t.scale.x)) / 2;
      const hh = (box.height * Math.abs(t.scale.y)) / 2;
      ctx.beginPath();
      ctx.arc(hw, -hh, 6 / view.scale, 0, Math.PI * 2);
      ctx.fillStyle = SCRIPT;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / view.scale;
      ctx.stroke();
      ctx.restore();
    };
    /**
     * Draw a line from the selected actor to one it names, labeled.
     *
     * DASHED, because it is a relationship and not a wall — the only other
     * lines on this canvas are the grid and the outlines, both of which are
     * things you could bump into. The label is what makes several references
     * readable: a Health Bar over a player is `subject` AND `attached to`, and
     * two identical lines would say there were two of something without
     * saying which.
     *
     * The text is drawn with a dark stroke under the fill, which is the
     * cheapest thing that stays legible over a sprite, a grid line or bare
     * background without a backing rectangle to keep aligned.
     */
    const strokeLink = (
      from: Vec,
      to: Vec,
      label: string,
      color = REFERENCE,
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5 / view.scale;
      ctx.setLineDash([6 / view.scale, 4 / view.scale]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `${11 / view.scale}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2;
      ctx.lineWidth = 3 / view.scale;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.strokeText(label, midX, midY);
      ctx.fillStyle = color;
      ctx.fillText(label, midX, midY);
      ctx.restore();
    };
    /** An arrowhead at `at`, pointing the way from `from` to it. */
    const drawArrowhead = (from: Vec, at: Vec, color: string) => {
      const angle = Math.atan2(at.y - from.y, at.x - from.x);
      const length = 9 / view.scale;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = 1 / view.scale;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-length, -length / 2);
      ctx.lineTo(-length, length / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    /** A channel's swatch: its color, ringed, with its symbol inside. */
    const drawSwatch = (spot: Vec & {half: number}, color: string) => {
      ctx.save();
      ctx.fillStyle = color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / view.scale;
      ctx.beginPath();
      ctx.rect(
        spot.x - spot.half,
        spot.y - spot.half,
        spot.half * 2,
        spot.half * 2,
      );
      ctx.fill();
      ctx.stroke();
      const symbol = channelNamed(color)?.symbol;
      if (symbol) {
        ctx.fillStyle = symbolIsDark(color) ? '#1a1a1a' : '#ffffff';
        ctx.beginPath();
        symbolPoints(symbol, spot.half * 0.7).forEach(([x, y], at) =>
          at
            ? ctx.lineTo(spot.x + x, spot.y + y)
            : ctx.moveTo(spot.x + x, spot.y + y),
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    // Where each placement was drawn, which the marks over the scene need.
    const transformById = painted?.transforms ?? new Map<string, Transform>();
    const keyById = painted?.keys ?? new Map<string, string | undefined>();
    // LAYER BY LAYER, back to front, which is how the game draws them
    // (specs/LAYERS_PLAN.md): a layer's background, then what is placed on
    // it in the document's order. A placement naming a
    // layer the scene no longer has is on the default, as the engine puts it.
    const known = new Set(layers.map(layer => layer.id));
    /** One slot's image over the scene: covering it, or tiled across it. */
    const drawSlot = (slot: SceneSlotDoc | undefined) => {
      const image = slot?.sprite ? backgroundImages?.[slot.sprite] : undefined;
      if (!slot || !image) {
        return;
      }
      const ox = slot.offset?.x ?? 0;
      const oy = slot.offset?.y ?? 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, extent.w, extent.h);
      ctx.clip();
      if (slot.repeat) {
        const pattern = ctx.createPattern(image, 'repeat');
        if (pattern) {
          ctx.translate(ox, oy);
          ctx.fillStyle = pattern;
          ctx.fillRect(-ox, -oy, extent.w, extent.h);
        }
      } else {
        const cover = coverSize(
          {x: extent.w, y: extent.h},
          {x: image.naturalWidth, y: image.naturalHeight},
        );
        ctx.drawImage(
          image,
          ox + (extent.w - cover.x) / 2,
          oy + (extent.h - cover.y) / 2,
          cover.x,
          cover.y,
        );
      }
      ctx.restore();
    };
    /** Clip what is drawn next to every rectangle in `clips`. */
    const clipTo = (clips: readonly Clip[]) => {
      for (const clip of clips) {
        const [first, ...rest] = clipCorners(clip);
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (const corner of rest) {
          ctx.lineTo(corner.x, corner.y);
        }
        ctx.closePath();
        ctx.clip();
      }
    };
    // The opened Scroll View, on the stage only: a picture is the place as
    // the game starts.
    const open = decorate ? opened : undefined;
    const drawPlacement = (actor: Placement, alpha: number) => {
      // Through the parent, so a child sits where the engine will put it
      // and a dragged parent brings its children (specs/PARENTING.md).
      const t = worldTransformOf(actor, scene.actors, scales);
      const key = placementKey(actor.type, actor.properties);
      const clips = decorate
        ? clipsHere(actor, scene.actors)
        : clipsOf(actor, scene.actors, scrollsKind, boxSizeOf, null, scales);
      ctx.save();
      clipTo(clips);
      drawSprite(actor.type, t, alpha, key, actor.id);
      ctx.restore();
      transformById.set(actor.id, t);
      keyById.set(actor.id, key);
      if (decorate && showIcons && hasScript(actor.blocks)) {
        markScripted(t, actor.type, key, actor.id);
      }
    };
    for (const layer of fresh ? layers : []) {
      // Plain in a picture, which is the place as it is.
      if (
        decorate &&
        shaded &&
        layerView === 'only' &&
        layer.id !== placingLayer
      ) {
        continue;
      }
      const shade =
        decorate && shaded
          ? layerShade(layers, placingLayer, layer.id)
          : {alpha: 1, brightness: 1};
      // A canvas filter is rasterized once per draw, which is slow on a scene
      // of many placements: the layer is drawn apart and darkened in one go.
      const apart = shade.brightness < 1 ? scratchFor(bw, bh) : undefined;
      if (apart) {
        apart.resetTransform();
        apart.globalCompositeOperation = 'source-over';
        apart.globalAlpha = 1;
        apart.clearRect(0, 0, bw, bh);
        apart.imageSmoothingEnabled = false;
        apart.setTransform(s, 0, 0, s, view.x * dpr, view.y * dpr);
        ctx = apart;
      }
      ctx.globalAlpha = shade.alpha;
      drawSlot(sceneLayerOf(scene, layer.id).background);
      for (const actor of scene.actors) {
        const on = known.has(layerOfPlacement(actor))
          ? layerOfPlacement(actor)
          : DEFAULT_LAYER;
        if (on !== layer.id || !positionOf(actor)) {
          continue;
        }
        // What an opened Scroll View holds is drawn over the rest, below.
        if (open && isInside(actor, open, scene.actors)) {
          continue;
        }
        drawPlacement(
          actor,
          (open && actor.id !== open.id ? OUTSIDE_ALPHA : 1) * shade.alpha,
        );
      }
      if (apart && scratch.current) {
        apart.resetTransform();
        apart.globalCompositeOperation = 'source-atop';
        apart.globalAlpha = 1 - shade.brightness;
        apart.fillStyle = '#000';
        apart.fillRect(0, 0, bw, bh);
        ctx = base;
        ctx.save();
        ctx.resetTransform();
        ctx.globalAlpha = 1;
        ctx.drawImage(scratch.current, 0, 0);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    // THE OPENED SCROLL VIEW: the whole of what it holds, on a backing the
    // color of the stage, with the window's foot marked, since what is above
    // it is what shows first.
    if (open && fresh) {
      const clip = openedClip(open, scene.actors, boxSizeOf, scales);
      const corners = clipCorners(clip);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (const corner of corners.slice(1)) {
        ctx.lineTo(corner.x, corner.y);
      }
      ctx.closePath();
      ctx.fillStyle = OPENED_BACKING;
      ctx.fill();
      ctx.strokeStyle = OUTSIDE_BG;
      ctx.lineWidth = 4 / view.scale;
      ctx.stroke();
      ctx.strokeStyle = OPENED_EDGE;
      ctx.lineWidth = 2 / view.scale;
      ctx.setLineDash([6 / view.scale, 4 / view.scale]);
      ctx.stroke();
      const [fold] = clipCorners({...clip, below: 0}).slice(3);
      const [, , foldEnd] = clipCorners({...clip, below: 0});
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(fold.x, fold.y);
      ctx.lineTo(foldEnd.x, foldEnd.y);
      ctx.stroke();
      ctx.restore();
      for (const actor of scene.actors) {
        if (positionOf(actor) && isInside(actor, open, scene.actors)) {
          drawPlacement(actor, 1);
        }
      }
    }
    // What each Viewport holds, drawn inside its box: the held scene's
    // placements at their own positions from the box's top-left corner,
    // clipped to the box and dimmed, over the Viewport's own face.
    for (const [id, held] of Object.entries(fresh ? (heldScenes ?? {}) : {})) {
      const t = transformById.get(id);
      const owner = scene.actors.find(actor => actor.id === id);
      if (!t || !owner) {
        continue;
      }
      const box =
        remembered.current.get(id)?.size ?? sizeOf(owner.type, keyById.get(id));
      const hw = (box.width * Math.abs(t.scale.x)) / 2;
      const hh = (box.height * Math.abs(t.scale.y)) / 2;
      ctx.save();
      ctx.translate(t.pos.x, t.pos.y);
      ctx.rotate(t.rotation * DEG2RAD);
      ctx.beginPath();
      ctx.rect(-hw, -hh, hw * 2, hh * 2);
      ctx.clip();
      // At the zoom of the camera it looks through, about the middle of the
      // box, where a camera at rest is (specs/MIRRORING_PLAN.md, step 7): so a
      // minimap reads as one before the game runs.
      const zoom = owner.camera?.zoom ?? 1;
      ctx.scale(zoom, zoom);
      // …and turned back by the way the camera's top points.
      ctx.rotate(-(owner.camera?.rotation ?? 0) * DEG2RAD);
      ctx.translate(-hw, -hh);
      for (const inside of held.actors) {
        if (!positionOf(inside)) {
          continue;
        }
        drawSprite(
          inside.type,
          worldTransformOf(inside, held.actors, scales),
          // Dimmed on the stage, which is not where they are edited; whole
          // in a picture, which is the game as it is shown.
          decorate ? 0.45 : 1,
          placementKey(inside.type, inside.properties),
        );
      }
      ctx.restore();
    }
    // The rest is the editor's, not the place's.
    if (!decorate || !painted) {
      return;
    }
    paintedRef.current = painted;
    ctx = stageCtx;
    // An identity `setTransform` opens a frame; the copy must not open another.
    if (fresh) {
      ctx.resetTransform();
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(painted.canvas, 0, 0);
    ctx.setTransform(s, 0, 0, s, view.x * dpr, view.y * dpr);
    const drawn = (id: string | null) => {
      const t = id ? transformById.get(id) : undefined;
      return {
        t: t ?? null,
        type: (t && scene.actors.find(one => one.id === id)?.type) || '',
        key: id ? keyById.get(id) : undefined,
      };
    };
    const {
      t: selectedTransform,
      type: selectedType,
      key: selectedKey,
    } = drawn(selectedId);
    const {
      t: hoveredTransform,
      type: hoveredType,
      key: hoveredKey,
    } = drawn(hoveredId);
    // Hover highlight (a lighter outline), drawn under the selection outline and
    // skipped when the hovered actor is already the selected one.
    if (hoveredTransform && hoveredId !== selectedId) {
      // While POINTING a reference, the hover says what the click will choose
      // rather than what it will select — so it wears the reference color,
      // which is the color the line to it will be.
      strokeActorBox(
        hoveredTransform,
        picking || pickPlacement ? REFERENCE : HOVER,
        hoveredType,
        hoveredKey,
        hoveredId ?? undefined,
      );
    }
    // EACH PLACEMENT'S CHANNEL, as a swatch under it, and from the selected
    // one a line to each other placement on its channel (specs/CHANNELS_PLAN.md).
    const spotOf = (actor: Placement) => {
      const bounds = boundsOf(
        actor,
        scene.actors,
        sizes,
        scales,
        placementSizes,
      );
      return bounds ? swatchSpot(bounds, view.scale) : undefined;
    };
    for (const actor of scene.actors) {
      const color = shown(actor)
        ? channelOf(actor, schemas[actor.type])
        : undefined;
      const spot = color ? spotOf(actor) : undefined;
      if (color && spot) {
        drawSwatch(spot, color);
      }
    }
    if (selectedActor && selectedTransform) {
      const color = channelOf(selectedActor, schemas[selectedActor.type]);
      const boundsById = (id: string | null) => {
        const one = scene.actors.find(actor => actor.id === id);
        return one
          ? boundsOf(one, scene.actors, sizes, scales, placementSizes)
          : undefined;
      };
      const mine = boundsById(selectedId);
      for (const link of channelLinks(selectedActor, scene.actors, schemas)) {
        const target = transformById.get(link.id);
        const theirs = boundsById(link.id);
        if (!color || !target) {
          continue;
        }
        // Unlabeled: the swatch at each end says which channel it is.
        strokeLink(selectedTransform.pos, target.pos, '', color);
        // …and an arrowhead at each end that listens: lever to wall.
        if (link.toIt && theirs) {
          drawArrowhead(
            selectedTransform.pos,
            edgeToward(selectedTransform.pos, theirs),
            color,
          );
        }
        if (link.fromIt && mine) {
          drawArrowhead(target.pos, edgeToward(target.pos, mine), color);
        }
      }
    }
    // The selected actor's route: a thick line from it through its points,
    // and back to it if it loops, with a square on each point to drag.
    if (selectedRoute && selectedTransform) {
      const spots = spotsOf(selectedTransform.pos, selectedRoute.points);
      ctx.save();
      ctx.strokeStyle = ROUTE;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 4 / view.scale;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      spots.forEach((spot, at) =>
        at ? ctx.lineTo(spot.x, spot.y) : ctx.moveTo(spot.x, spot.y),
      );
      if (selectedRoute.loops && spots.length > 2) {
        ctx.closePath();
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      const half = (HANDLE_SIZE * 0.75) / view.scale;
      spots.slice(1).forEach((spot, at) => {
        const held = routePoint === at + 1;
        ctx.fillStyle = held ? '#ffffff' : ROUTE;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.lineWidth = (held ? 2.5 : 1.5) / view.scale;
        ctx.fillRect(spot.x - half, spot.y - half, half * 2, half * 2);
        ctx.strokeRect(spot.x - half, spot.y - half, half * 2, half * 2);
      });
      ctx.restore();
    }
    // What the selected actor POINTS AT, before its own outline so that an
    // actor which is both selected and referenced reads as selected.
    //
    // A reference is otherwise invisible: the value is a name in a panel, and
    // the actor it names may be scrolled off the canvas. Drawing it is the
    // whole reason a scene can hold one.
    if (selectedActor && selectedTransform) {
      for (const link of linksFrom(
        selectedActor,
        selectedSchema,
        scene.actors,
      )) {
        const target = transformById.get(link.targetId);
        if (!target) {
          continue; // named, but nowhere on the canvas to point at
        }
        strokeActorBox(
          target,
          REFERENCE,
          scene.actors.find(one => one.id === link.targetId)?.type ?? '',
          keyById.get(link.targetId),
          link.targetId,
        );
        strokeLink(selectedTransform.pos, target.pos, link.name);
      }
    }
    if (selectedTransform) {
      strokeActorBox(
        selectedTransform,
        SELECT,
        selectedType,
        selectedKey,
        selectedId ?? undefined,
      );
      // …and the eight grips, on a kind that has a box to grab. Drawn in
      // SCREEN pixels so they stay the same size to grab at any zoom, and
      // placed by the same `handlePoint` the press hit-tests with, so what is
      // drawn and what is grabbable cannot drift apart (specs/BOXES_PLAN.md).
      const grips =
        selectedBox && selectedId && !selectedDocked
          ? handlesOf(selectedBox)
          : [];
      for (const {at} of grips) {
        const size = HANDLE_SIZE / view.scale;
        ctx.fillStyle = SCENE_BG;
        ctx.strokeStyle = SELECT;
        ctx.lineWidth = 2 / view.scale;
        ctx.beginPath();
        ctx.rect(at.x - size / 2, at.y - size / 2, size, size);
        ctx.fill();
        ctx.stroke();
      }
      // …or, docked, a bar on each edge that is a divider.
      for (const edge of edgesOf(scene)) {
        const long = EDGE_GRIP / view.scale;
        const thick = HANDLE_SIZE / view.scale;
        const across = edge.line.split === 'across';
        const w = across ? thick : long;
        const h = across ? long : thick;
        ctx.fillStyle = SCENE_BG;
        ctx.strokeStyle = SELECT;
        ctx.lineWidth = 2 / view.scale;
        ctx.beginPath();
        ctx.roundRect(edge.at.x - w / 2, edge.at.y - h / 2, w, h, thick / 2);
        ctx.fill();
        ctx.stroke();
      }
      if (selectedBox && selectedId && !selectedDocked) {
        // …and the turn grip, beyond the top edge, on a stalk so it reads as
        // apart from the corners rather than as a ninth resize.
        const top = handlePoint(selectedBox, 'top');
        const grip = rotationPoint(selectedBox, TURN_REACH / view.scale);
        ctx.strokeStyle = SELECT;
        ctx.lineWidth = 2 / view.scale;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(grip.x, grip.y);
        ctx.stroke();
        ctx.fillStyle = SCENE_BG;
        ctx.beginPath();
        ctx.arc(grip.x, grip.y, HANDLE_SIZE / view.scale / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    // The lines between docked sides, which are dragged to resize them.
    if (canDock && scene.layout) {
      const extent = extentOf(scene);
      ctx.strokeStyle = DIVIDER;
      ctx.lineWidth = 2 / view.scale;
      ctx.beginPath();
      for (const line of dividers(scene.layout, extent.w, extent.h)) {
        if (line.split === 'across') {
          ctx.moveTo(line.at, line.box.y);
          ctx.lineTo(line.at, line.box.y + line.box.height);
        } else {
          ctx.moveTo(line.box.x, line.at);
          ctx.lineTo(line.box.x + line.box.width, line.at);
        }
      }
      ctx.stroke();
    }
    // Where a dragged placement would dock if let go now.
    if (dockZone) {
      const {x, y, width, height} = dockZone.box;
      ctx.fillStyle = DOCK_ZONE;
      ctx.fillRect(x, y, width, height);
      const inset = 1 / view.scale;
      DOCK_ZONE_EDGE.forEach((color, i) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = (i === 0 ? 4 : 2) / view.scale;
        ctx.strokeRect(
          x + inset,
          y + inset,
          width - 2 * inset,
          height - 2 * inset,
        );
      });
    }
    if (selected && hover) {
      drawSprite(
        selected,
        {
          pos: hover,
          scale: placedScale(selected),
          rotation: placeRotation,
          skew: 0,
        },
        0.5,
      );
    }
    // …and, while a kind is dragged in from the palette, where it lands —
    // unless a zone is lit, which says where it will go instead.
    if (incoming && dropAt && !dockZone) {
      drawSprite(
        incoming,
        {
          pos: dropAt,
          scale: placedScale(incoming),
          rotation: 0,
          skew: 0,
        },
        0.5,
      );
    }
  };
  const paintRef = useRef(paint);
  paintRef.current = paint;
  // THE PLACE'S PICTURE: painted plain, PICTURE_SIZE on its longer side, a
  // while after the last change — so a burst of edits is one picture, and
  // the pictures of its actors, which arrive after the first paint, are in
  // it. Not where the stage has never been measured, which is a test's DOM
  // with no canvas to paint on.
  const measured = size.w > 0 && size.h > 0;
  useEffect(() => {
    if (!onPicture || !measured) {
      return;
    }
    const handle = window.setTimeout(() => {
      const scale = PICTURE_SIZE / Math.max(extent.w, extent.h, 1);
      const w = Math.max(1, Math.round(extent.w * scale));
      const h = Math.max(1, Math.round(extent.h * scale));
      const canvas = document.createElement('canvas');
      paintRef.current(canvas, {scale, x: 0, y: 0}, {w, h}, 1, false);
      try {
        onPicture(canvas.toDataURL('image/png'));
      } catch {
        // A canvas tainted by an image from elsewhere cannot be read; the
        // place keeps the picture it had.
      }
    }, PICTURE_DELAY);
    return () => window.clearTimeout(handle);
  }, [
    onPicture,
    measured,
    scene,
    images,
    pictures,
    backgroundImages,
    heldScenes,
    skyColor,
  ]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view || size.w === 0 || size.h === 0) {
      return;
    }
    paint(canvas, view, size, window.devicePixelRatio || 1, true);
  }, [
    view,
    size,
    scene,
    images,
    pictures,
    placementSizes,
    hover,
    selected,
    selectedId,
    hoveredId,
    sizes,
    scales,
    // The links are read through the schema, so a schema arriving from the
    // sandbox after the first paint has to repaint.
    selectedActor,
    selectedSchema,
    routePoint,
    // …and the hover changes color while a reference is being pointed.
    picking,
    pickPlacement,
    // The world may say how much of itself is on screen while this is open.
    visible,
    // …and the corner marks come and go with their toggle.
    showIcons,
    // …and what each Viewport holds, which changes with the files.
    heldScenes,
    // …and a slot's image, which arrives decoded after the first paint.
    backgroundImages,
    // …and the world's background color.
    skyColor,
    // …and where a dragged placement would dock.
    dockZone,
    canDock,
    selectedDocked,
    incoming,
    dropAt,
    // …and how each layer is shaded against the one edited.
    shaded,
    layerView,
    placingLayer,
    // …and the Scroll View opened, and the schema that says which scroll.
    openedScroll,
    schemas,
  ]);

  const canvasClass = [
    styles.canvas,
    // Pointing borrows the crosshair, which is the one cursor that already
    // means "this click is a choice, not a grab".
    picking || pickPlacement ? styles.picking : '',
    panning
      ? styles.panning
      : selected
        ? styles.placing
        : overLine === 'across'
          ? styles.resizeAcross
          : overLine === 'down'
            ? styles.resizeDown
            : hoveredId
              ? styles.hovering
              : '',
  ]
    .filter(Boolean)
    .join(' ');

  // THE SCENE'S BACKGROUND is its back layer's — the one `set background to`
  // sets — offered in the inspector with nothing selected, so that a scene has
  // a background without the Layers panel having to be found first. A
  // screen's is its own, since a screen has no layers.
  // A starter scene's is on the layer its distance names (`starterDistance`).
  const backLayer = starter
    ? {id: distanceLayer(starterDistanceOf(scene))}
    : layers[0];
  const backgroundProps = {
    background: canDock
      ? scene.background
      : sceneLayerOf(scene, backLayer.id).background,
    backgrounds: backgroundChoices ?? [],
    onBackground: (change: Partial<SceneSlotDoc>) =>
      commit(
        canDock
          ? withScreenBackground(sceneRef.current, change)
          : withBackground(sceneRef.current, backLayer.id, change),
      ),
  };
  const setBackgroundColor = (color: string | undefined) => {
    const next = {...sceneRef.current};
    if (color) {
      next.backgroundColor = color;
    } else {
      delete next.backgroundColor;
    }
    commit(next);
  };

  // The selection's Script button, floated just outside its top-right corner
  // (`stageGeometry.scriptButtonAt`). Around the box the grips are drawn on,
  // or for a kind with none, the outline drawn around what it looks like.
  const scriptButton = (() => {
    if (!selectedActor || !view || !canOpenScript || selected) {
      return undefined;
    }
    const at = worldTransformOf(selectedActor, scene.actors, scales);
    const drawn = sizeOf(selectedActor.type);
    const box: Box = selectedBox ?? {
      center: at.pos,
      width: drawn.width * Math.abs(at.scale.x),
      height: drawn.height * Math.abs(at.scale.y),
      rotation: at.rotation,
    };
    const corners = (
      ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const
    ).map(corner => worldToScreen(view, handlePoint(box, corner)));
    return scriptButtonAt(corners, SCRIPT_BUTTON, size, SCRIPT_BUTTON_GAP);
  })();

  // A SELECTED VIEWPORT'S camera, edited in its inspector: data on the
  // placement, made here and nowhere else, which the compiler turns into its
  // set-up (`blockly/placementCameras`).
  const isViewport = selectedSchema.some(
    group => group.trait === VIEWPORT.trait,
  );
  const settable = selectedSchema.filter(group => group.props.length > 0);
  const cameraEditor: CameraEditor | undefined =
    selectedActor && isViewport && cameraChoices
      ? (() => {
          const actor = selectedActor;
          const held = actor.camera;
          return {
            choices: cameraChoices,
            traits: held?.traits ?? [],
            valueOf: property =>
              held?.values.find(each => each.setter === property.setter)?.value,
            setTrait: (trait, elected) =>
              commit(
                withPlacementCameraTrait(
                  sceneRef.current,
                  actor.id,
                  trait,
                  elected,
                ),
              ),
            setValue: (property, value) =>
              commit(
                withPlacementCameraValue(sceneRef.current, actor.id, {
                  setter: property.setter,
                  type: property.type,
                  value,
                }),
              ),
            zoom: held?.zoom ?? 1,
            setZoom: zoom =>
              commit(withPlacementCameraZoom(sceneRef.current, actor.id, zoom)),
            rotation: held?.rotation ?? 0,
            setRotation: rotation =>
              commit(
                withPlacementCameraRotation(
                  sceneRef.current,
                  actor.id,
                  rotation,
                ),
              ),
          };
        })()
      : undefined;
  const inspectedCamera = Boolean(cameraEditor && inspectingCamera);
  useEffect(() => {
    if (focusAsked) {
      canvasRef.current?.focus();
    }
  }, [focusAsked]);
  useEffect(() => {
    if (!cameraFocus) {
      return;
    }
    const target = document.querySelector<HTMLElement>(
      cameraFocus === 'inspector'
        ? '[data-testid="camera-inspector"] [data-camera-heading]'
        : '[data-testid="camera-row"] button',
    );
    if (target) {
      target.focus();
      setCameraFocus(null);
    }
  }, [cameraFocus, inspectedCamera]);
  const inspecting = Boolean(selectedActor || inspectedCamera);
  // A kind the game has not described yet has no trait groups to show, and
  // tabbing through before they come passes over them.
  const traitsPending =
    selectedActor !== null && schemas[selectedActor.type] === undefined;
  const pendingFor = useRef<string | null>(null);
  useEffect(() => {
    if (traitsPending) {
      pendingFor.current = selectedId;
    } else {
      if (pendingFor.current !== null && pendingFor.current === selectedId) {
        say('Its traits have loaded, below its other properties.');
      }
      pendingFor.current = null;
    }
  }, [traitsPending, selectedId]);
  // Entering a zone while dragging is said, as the zone's tint is shown.
  const zoneSaid = dockZone ? zoneWords(dockZone, dockName) : '';
  useEffect(() => {
    if (zoneSaid) {
      say(`Let go to dock: ${zoneSaid}`);
    }
  }, [zoneSaid]);
  /** What the selection is called in the column's head. */
  const selectionLabel = !inspecting
    ? null
    : selectedActor
      ? `${kindName(selectedActor.type)}${inspectedCamera ? ' camera' : ''}`
      : null;
  /** Whose properties the column shows with nothing selected. */
  const page = pageProp ?? (world ? 'world' : 'scene');
  const pageName =
    page === 'world' && world
      ? 'World'
      : pageLayer
        ? layerPageName(pageLayer)
        : sceneTitle;
  const wasInspecting = useRef(inspecting);
  useEffect(() => {
    onSelection?.(
      selectionLabel,
      selectedActor?.type,
      selectedActor?.id ?? undefined,
    );
  }, [selectionLabel, selectedActor?.type, selectedActor?.id, onSelection]);
  useEffect(() => {
    // The column changing is a change nobody looking at the scene sees, and a
    // screen reader is not told of by anything else.
    if (propertiesSlot !== undefined && inspecting !== wasInspecting.current) {
      const box = inspecting && selectedId ? announceBox(selectedId) : '';
      say(
        inspecting
          ? `${box ? `${box}. ` : ''}Its properties are in the column beside ` +
              'the scene. I goes there, and Escape lets go.'
          : `The ${pageName} properties are back in the column beside the scene.`,
      );
    }
    wasInspecting.current = inspecting;
  }, [inspecting]);
  /** Let go of the selection, leaving focus where it is. */
  const letGo = () => {
    setSelectedId(null);
    setInspectingCamera(false);
  };
  useEffect(() => {
    if (letGoAsked) {
      letGo();
    }
  }, [letGoAsked]);
  /** Out of the selection's inspector, back to the scene. */
  const backToActors = () => {
    letGo();
    canvasRef.current?.focus();
  };

  /** Open a Scroll View, so what it holds is arranged at its full height. */
  const openScroll = (id: string) => {
    setOpenedScroll(id);
    setSelectedId(null);
    say(`Opened ${id}: all it holds is shown, and what is placed goes in it.`);
  };
  /** …and close it, leaving it selected. */
  const closeScroll = () => {
    if (openedScroll) {
      setSelectedId(openedScroll);
      say(`Closed ${openedScroll}.`);
    }
    setOpenedScroll(null);
  };
  // A selected Scroll View, as a row of its inspector that opens it.
  const scrollSection =
    selectedActor && !opened && scrollsKind(selectedActor) ? (
      <section className={styles.cameraList} aria-label="What it holds">
        <button
          type="button"
          className={styles.layerRow}
          data-testid="open-scroll-view"
          onClick={() => openScroll(selectedActor.id)}
        >
          Arrange what it holds
        </button>
      </section>
    ) : null;
  // A selected Viewport's camera, as a row of its inspector that opens the
  // camera's inspector in its place; its Close comes back.
  const cameraSection =
    !appBuilder && cameraEditor ? (
      <section
        className={styles.cameraList}
        aria-label="Camera"
        data-testid="camera-row"
      >
        <button
          type="button"
          className={styles.layerRow}
          onClick={() => {
            setInspectingCamera(true);
            setCameraFocus('inspector');
          }}
        >
          Camera
          {cameraEditor.traits.length > 0 && (
            <span className={styles.recordKind}>
              {cameraEditor.choices
                .filter(choice => cameraEditor.traits.includes(choice.value))
                .map(choice => choice.name)
                .join(', ')}
            </span>
          )}
        </button>
      </section>
    ) : null;

  /** The inspectors of a selection: a placement's, or its camera's. */
  const selectionInspectors = (
    <>
      {inspectedCamera && cameraEditor && (
        <CameraInspector
          // Re-keyed on whose camera it is, so another Viewport's opens
          // with its own fields.
          key={selectedActor?.id}
          traits={cameraEditor.traits}
          choices={cameraEditor.choices}
          valueOf={cameraEditor.valueOf}
          kinds={Object.entries(kinds ?? {})
            .map(([path, kind]) => [kind.name, path] as const)
            .sort(([a], [b]) => a.localeCompare(b))}
          onTrait={cameraEditor.setTrait}
          onValue={cameraEditor.setValue}
          zoom={cameraEditor.zoom}
          onZoom={cameraEditor.setZoom}
          rotation={cameraEditor.rotation}
          onRotation={cameraEditor.setRotation}
          onClose={() => {
            setInspectingCamera(false);
            setCameraFocus('row');
          }}
          isReadOnly={isReadOnly}
        />
      )}
      {/* `fields.narrow` below is what makes the design system's form widths
          fit a panel this size — see `formFields.module.css`, which says what
          the overrides are for and what each one was found by. */}
      {selectedActor && !inspectedCamera && (
        <div className={`${styles.inspector} ${fields.narrow}`}>
          <div className={styles.inspectorHead}>
            <Typography variant="subtitle2" component="span">
              {kindName(selectedActor.type)}
            </Typography>
            {/* The four things to do from here, as the icons they wear
                elsewhere (`IconAction`). This placement's own code first;
                then the two about its KIND, whose words still say which kind,
                since a tick in Enhance or a block in its file changes every
                one of them; and Delete last, apart. */}
            <div className={styles.inspectorActions}>
              {onEditScript && (
                <IconAction
                  label="Code"
                  icon="puzzle-piece"
                  className={withheldClass('scene-scripts')}
                  data-callout="scene.script"
                  {...orWithheld('scene-scripts', 'inspector', () =>
                    onEditScript(selectedActor.id),
                  )}
                />
              )}
              {canOpenScript && eventsFor && (
                // A section for THIS actor, started from the event it
                // answers: the quick way to its own code, for the events
                // its kind can actually hear (`blockly/eventChoices`).
                <IconAction
                  label="Add an event"
                  icon="bolt"
                  onClick={event => setEventMenu(event.currentTarget)}
                />
              )}
              {selectedKind && onEnhanceKind && (
                <IconAction
                  label={`Enhance ${selectedKind.name}…`}
                  icon="sparkles"
                  disabled={isReadOnly}
                  className={withheldClass('scene-enhance')}
                  data-callout="scene.enhance"
                  {...orWithheld('scene-enhance', 'inspector', () =>
                    onEnhanceKind(selectedActor.type),
                  )}
                />
              )}
              {selectedKind && onOpenKind && (
                <IconAction
                  label={`Open ${selectedKind.name}`}
                  icon="arrow-up-right-from-square"
                  className={withheldClass('scene-open-kind')}
                  data-callout="scene.openKind"
                  {...orWithheld('scene-open-kind', 'inspector', () =>
                    onOpenKind(selectedActor.type),
                  )}
                />
              )}
              <IconAction
                label="Delete"
                icon="trash"
                className={styles.inspectorDelete}
                onClick={() => deleteActor(selectedActor.id)}
                disabled={isReadOnly}
              />
              {eventMenu && eventsFor && selectedActor && (
                <Menu
                  open
                  anchorEl={eventMenu}
                  onClose={() => setEventMenu(null)}
                  slotProps={{paper: {style: {maxHeight: 420}}}}
                >
                  {eventRows(eventsFor(selectedActor.type), type => {
                    setEventMenu(null);
                    commit({
                      ...sceneRef.current,
                      actors: sceneRef.current.actors.map(actor =>
                        actor.id === selectedActor.id
                          ? withEventHandler(actor, type)
                          : actor,
                      ),
                    });
                    onEditScript?.(selectedActor.id);
                  })}
                </Menu>
              )}
            </div>
          </div>
          {onEditScript && note('scene-scripts', 'inspector')}
          {selectedKind && onEnhanceKind && note('scene-enhance', 'inspector')}
          {selectedKind && onOpenKind && note('scene-open-kind', 'inspector')}
          <TextField
            name="actor-id"
            label="ID"
            size="s"
            value={draft.id ?? ''}
            disabled={isReadOnly}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              editId(event.target.value)
            }
            onBlur={applyRename}
            onKeyDown={blurOnEnter}
          />
          {canDock &&
            !isReadOnly &&
            (() => {
              // DOCK WITHOUT A DRAG: the zones a drag offers, as a menu —
              // the screen's edges and the sides of what is docked already
              // — each doing what a drop there does (specs/PURPOSE_PLAN.md,
              // step 5; ACCESSIBILITY.md, "Docking").
              const choices = dockChoices(scene, selectedActor.id, dockName);
              if (choices.length === 0) {
                return null;
              }
              const rows: JSX.Element[] = [];
              let group = '';
              for (const choice of choices) {
                const heading = choice.target
                  ? `Beside ${dockName(choice.target)}`
                  : 'The screen';
                if (heading !== group) {
                  group = heading;
                  rows.push(
                    <ListSubheader key={`group:${heading}`}>
                      {heading}
                    </ListSubheader>,
                  );
                }
                rows.push(
                  <MenuItem
                    key={`${choice.target ?? ''}:${choice.side}`}
                    dense
                    onClick={() => {
                      setDockMenu(null);
                      commit(
                        dockedAt(
                          sceneRef.current,
                          selectedActor.id,
                          choice.target,
                          choice.side,
                        ),
                      );
                      say(`${selectedActor.id} docked: ${choice.label}`);
                    }}
                  >
                    {choice.label}
                  </MenuItem>,
                );
              }
              return (
                <>
                  <Button
                    variant="text"
                    size="extraSmall"
                    aria-haspopup="menu"
                    aria-expanded={dockMenu !== null}
                    onClick={event => setDockMenu(event.currentTarget)}
                  >
                    {isDocked(scene, selectedActor.id)
                      ? 'Dock somewhere else…'
                      : 'Dock…'}
                  </Button>
                  {dockMenu && (
                    <Menu
                      open
                      anchorEl={dockMenu}
                      onClose={() => setDockMenu(null)}
                      slotProps={{paper: {style: {maxHeight: 420}}}}
                    >
                      {rows}
                    </Menu>
                  )}
                </>
              );
            })()}
          {canDock && isDocked(scene, selectedActor.id) && (
            // Docked: it fills its region of the screen, and Undock lets
            // it float again where it is (specs/DOCKING_PLAN.md).
            <div className={styles.inspectorDocked}>
              <Typography variant="body3" component="span">
                Docked
              </Typography>
              {!isReadOnly && (
                <Button
                  variant="text"
                  size="extraSmall"
                  onClick={() =>
                    commit(
                      withLayout(
                        sceneRef.current,
                        undock(sceneRef.current.layout, selectedActor.id),
                      ),
                    )
                  }
                >
                  Undock
                </Button>
              )}
            </div>
          )}
          {canDock &&
            (() => {
              const fixed = fixedSideOf(scene.layout, selectedActor.id);
              return fixed ? (
                // The side it fixes, as a number: the same thing the line
                // beside it is dragged to change.
                <DockSizeField
                  split={fixed.split}
                  size={fixed.size}
                  isReadOnly={isReadOnly}
                  onSize={size =>
                    commit(
                      withLayout(
                        sceneRef.current,
                        resize(sceneRef.current.layout, fixed.path, size),
                      ),
                    )
                  }
                />
              ) : null;
            })()}
          {/*
           * WHICH EDGE IT KEEPS ITS DISTANCE FROM when the screen is another
           * size, measured within the docked region it sits over
           * (specs/ANCHORS_PLAN.md). Only on a screen: a level's placements
           * are in the World, where a corner of the window is no place. Not
           * on a docked placement, which its region places, nor on a child,
           * which its parent carries.
           */}
          {canDock && !selectedDocked && !parentIdOf(selectedActor) && (
            <SimpleDropdown
              name="actor-anchor"
              labelText="Anchored to"
              size="s"
              className={styles.inspectorDropdown}
              disabled={isReadOnly}
              selectedValue={selectedActor.anchor ?? ''}
              items={[
                {value: '', text: 'nothing'},
                ...ANCHORS.map(anchor => ({value: anchor, text: anchor})),
              ]}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                commit({
                  ...sceneRef.current,
                  actors: sceneRef.current.actors.map(actor =>
                    actor.id === selectedActor.id
                      ? withPlacementAnchor(actor, event.target.value)
                      : actor,
                  ),
                })
              }
            />
          )}
          {!appBuilder && !locked('scene-layers') && layers.length > 1 && (
            <SimpleDropdown
              name="actor-layer"
              labelText="Layer"
              size="s"
              className={styles.inspectorDropdown}
              disabled={isReadOnly}
              selectedValue={layerOfPlacement(selectedActor)}
              items={[...layers].reverse().map(layer => ({
                value: layer.id,
                text: layerName(layer),
              }))}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                commit({
                  ...sceneRef.current,
                  actors: sceneRef.current.actors.map(actor =>
                    actor.id === selectedActor.id
                      ? withPlacementLayer(actor, event.target.value)
                      : actor,
                  ),
                })
              }
            />
          )}
          {cameraSection}
          {scrollSection}
          {traitsPending && (
            <Typography
              variant="body3"
              component="p"
              className={styles.inspectorNote}
            >
              Loading its traits…
            </Typography>
          )}
          {settable.length > 0 && (
            <Accordion
              className={styles.inspectorAccordion}
              items={settable.map(group => ({
                id: group.trait,
                label: group.traitName,
                content: (
                  <div className={styles.inspectorGroup}>
                    {/* What the trait is FOR: a name like "Slows" says
                        little, and this is where its settings are. */}
                    {group.traitDescription && (
                      <Typography
                        variant="body3"
                        component="p"
                        className={styles.inspectorNote}
                      >
                        {group.traitDescription}
                      </Typography>
                    )}
                    {selectedDocked &&
                      group.props.some(prop =>
                        SET_BY_DOCK.some(
                          one =>
                            one.owner === prop.ownerId &&
                            one.prop === prop.propId,
                        ),
                      ) && (
                        <Typography
                          variant="body3"
                          component="p"
                          className={styles.inspectorNote}
                        >
                          Its place, size and turn are set by where it is
                          docked.
                        </Typography>
                      )}
                    {group.props.map(prop => renderProp(selectedActor, prop))}
                  </div>
                ),
              }))}
            />
          )}
        </div>
      )}
    </>
  );

  /** The page's own properties: the World's, a layer's, or the scene's or screen's. */
  const pageInspector = pageLayer ? (
    <LayerInspector
      // Re-keyed on what the World and the scene say, so a change from outside
      // — and a different layer — is what the fields show.
      key={JSON.stringify(pageLayer)}
      layer={pageLayer}
      layers={layers}
      background={sceneLayerOf(scene, pageLayer.id).background}
      backgrounds={backgroundChoices ?? []}
      onChange={change =>
        onWorldLayers?.(withWorldLayer(layers, pageLayer.id, change))
      }
      onBackground={change =>
        commit(withBackground(sceneRef.current, pageLayer.id, change))
      }
      hideHead={propertiesSlot !== undefined}
      isReadOnly={isReadOnly || !onWorldLayers}
    />
  ) : page === 'world' && world ? (
    <WorldInspector
      // NOT re-keyed on the header, though that is the obvious way to
      // make a change from outside show: a remount closes the rule
      // groups and the vector popover, and a drag on the grid commits
      // on every move. The inspector follows the header itself.
      {...world}
      hideHead={propertiesSlot !== undefined}
      isReadOnly={isReadOnly}
    />
  ) : (
    <SceneInspector
      title={sceneTitle}
      hideHead={propertiesSlot !== undefined}
      name={screenName?.name}
      onRename={screenName?.onRename}
      backgroundColor={scene.backgroundColor}
      onBackgroundColor={setBackgroundColor}
      theme={scene.theme}
      themeOptions={themeOptions}
      onTheme={path => commit({...sceneRef.current, theme: path})}
      {...backgroundProps}
      isReadOnly={isReadOnly}
    />
  );
  const propertiesInspector = pageInspector;
  /** The selection's effects: a placement's own, else the page's. */
  const {list: effectsList, foot: effectsFoot} = selectedActor
    ? placementEffects
    : pageEffects;
  const effectsView = (
    <div
      className={`${styles.inspectorGroup} ${styles.columnEffects}`}
      data-testid="column-effects"
    >
      {effectsList}
      {effectsFoot}
    </div>
  );

  return (
    <div className={styles.stage} ref={stageRef}>
      {pickPlacement && (
        <div className={styles.pickBanner} role="status">
          <span>
            Click an actor on the {pickPlacement.on} to name it in the code.
          </span>
          <Button
            variant="text"
            size="extraSmall"
            onClick={pickPlacement.onCancel}
          >
            Cancel
          </Button>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className={canvasClass}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onFocus={handleFocus}
        onPointerMove={handlePointerMove}
        onPointerUp={endGesture}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        onDragOver={handleDragOver}
        onDragLeave={endDragOver}
        onDrop={handleDrop}
        /*
         * APPLICATION, though the rule below calls that a non-interactive role
         * on an interactive element. It is the honest one and the same one the
         * running game's element carries (`runtime/driver/PhaserBinding`): this
         * stage takes the arrow keys, and a screen reader left in browse mode
         * would eat every one of them before it arrived.
         */
        // eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role
        role="application"
        // What the keys do depends on whether an actor is in hand, so the
        // name says which (specs/PURPOSE_PLAN.md, step 5).
        aria-label={
          selected
            ? `Scene, placing ${kinds?.[selected]?.name ?? kindName(selected)}. ` +
              'Arrow keys move a cursor a cell at a time. Enter or Space ' +
              'places one there, or takes away the one already there.'
            : starter
              ? 'Stage. Arrow keys move between the actors on it. Shift and ' +
                'an arrow moves the selected one, and Delete removes it. Its ' +
                'size and which way it faces are chosen after the stage.' +
                routeKeys
              : 'Scene. Arrow keys move between the actors on it. Shift and an ' +
                'arrow moves the selected one, Alt and an arrow resizes it, and ' +
                'the square brackets turn it. Enter opens its code, and Delete ' +
                'removes it.' +
                (propertiesSlot !== undefined
                  ? ' I goes to its properties, and Escape lets go of it.'
                  : '') +
                routeKeys
        }
      />
      {(() => {
        // Beside the route point in hand: take it away. Not on the last one,
        // which a route always keeps.
        if (
          !selectedRoute ||
          !selectedActor ||
          !view ||
          isReadOnly ||
          routePoint === null ||
          routePoint > selectedRoute.points.length ||
          selectedRoute.points.length <= 1
        ) {
          return null;
        }
        const start = worldTransformOf(selectedActor, scene.actors, scales).pos;
        const offset = selectedRoute.points[routePoint - 1];
        const at = worldToScreen(view, {
          x: start.x + offset.x,
          y: start.y + offset.y,
        });
        return (
          <div
            className={styles.routePointAction}
            style={{left: at.x + HANDLE_SIZE + 4, top: at.y - 14}}
          >
            <IconAction
              label={`Remove point ${routePoint}`}
              icon="trash-can"
              onClick={() => removeRoutePoint(routePoint)}
            />
          </div>
        );
      })()}
      <div
        className={styles.announcer}
        aria-live="polite"
        role="status"
        data-testid="stage-announcer"
      >
        {announcement}
      </div>
      {scriptButton && selectedActor && (
        // HTML rather than drawn, so it can be focused, read and pointed at
        // by a lesson, none of which a picture on a canvas can be. White and
        // raised, since it sits on whatever the scene is painted with; the
        // blocks icon every way into code wears, as the inspector's has.
        <Tooltip title={`Open the code of ${selectedActor.id}`}>
          <IconButton
            className={styles.scriptFloat}
            variant="contained"
            color="white"
            size="extraSmall"
            style={{left: scriptButton.x, top: scriptButton.y}}
            aria-label={`Open the code of ${selectedActor.id}`}
            onClick={() => onEditScript?.(selectedActor.id)}
          >
            <FontAwesomeV6Icon iconName="puzzle-piece" iconStyle="solid" />
          </IconButton>
        </Tooltip>
      )}
      <div className={styles.toolbar}>
        {/* In the toolbar, the one strip always clear of the panels. */}
        {opened && (
          <div
            className={styles.openedBar}
            role="group"
            aria-label={`Inside ${opened.id}`}
            data-testid="opened-scroll-view"
          >
            <Typography variant="body4" component="span">
              Inside {opened.id}
            </Typography>
            <Button variant="contained" size="extraSmall" onClick={closeScroll}>
              Done
            </Button>
          </div>
        )}
        <Typography variant="body4" component="span" className={styles.zoom}>
          {view ? `${Math.round(view.scale * 100)}%` : '—'}
        </Typography>
        <ToolbarIcon label="Reset view" icon="expand" onClick={resetView} />
        {onEditScript && (
          // Only with scripts to show or hide: the marks are about them. It
          // works whether or not scripts are withheld, since the marks are
          // drawn either way: they say what the file holds.
          <ToolbarIcon
            label="Code marks"
            icon="code"
            pressed={showIcons}
            onClick={() => setShowIcons(shown => !shown)}
          />
        )}
        {/* Not on a Screen, which has panels and docking instead of
            layers (SIMPLE_INTERFACE.md, "Scene Layers"); a Screen is the one
            place that docks. */}
        {!appBuilder && !starter && !canDock && (
          <ToolbarIcon
            label="Layers"
            icon="layer-group"
            pressed={panels.layers}
            onClick={() => togglePanel('layers')}
          />
        )}
        {!appBuilder && !starter && !canDock && layers.length > 1 && (
          <ToolbarIcon
            label={LAYER_VIEWS[layerView].label}
            icon={LAYER_VIEWS[layerView].icon}
            onClick={() => {
              const next = LAYER_VIEWS[layerView].next;
              setLayerView(next);
              say(LAYER_VIEWS[next].said);
            }}
          />
        )}
        {onEditScript &&
          // The Main Screen's code is the game's, and is never locked, as a
          // world's World view was not; a scene's own code is earned.
          (screenCode ? (
            <ToolbarIcon
              label={sceneScriptLabel}
              icon="puzzle-piece"
              data-callout="screen.code"
              onClick={() => onEditScript(undefined)}
            />
          ) : (
            <>
              <ToolbarIcon
                label={sceneScriptLabel}
                icon="puzzle-piece"
                className={withheldClass('scene-scripts')}
                {...orWithheld('scene-scripts', 'toolbar', () =>
                  onEditScript(undefined),
                )}
              />
              {note('scene-scripts', 'toolbar')}
            </>
          ))}
      </div>
      {starter && selected && !isReadOnly && (
        <StarterChoices
          name={kinds?.[selected]?.name ?? kindName(selected)}
          label={`How ${kinds?.[selected]?.name ?? kindName(selected)} is put down`}
          size={placeSize}
          facing={placeFacing}
          onSize={setPlaceSize}
          onFacing={setPlaceFacing}
          onTurn={() => {
            const to = normalizeRotation(placeRotation + 90);
            setPlaceRotation(to);
            say(`Put down turned ${to} degrees`);
          }}
        />
      )}
      {starter && selectedActor && !selected && !isReadOnly && (
        <StarterChoices
          name={
            kinds?.[selectedActor.type]?.name ?? kindName(selectedActor.type)
          }
          size={starterSizeOf(selectedActor, scales?.[selectedActor.type])}
          facing={starterFacingOf(selectedActor, scales?.[selectedActor.type])}
          onSize={to =>
            changeSelected(one => withStarterSize(one, to, scales?.[one.type]))
          }
          onFacing={to =>
            changeSelected(one =>
              withStarterFacing(one, to, scales?.[one.type]),
            )
          }
          onTurn={() => {
            changeSelected(withQuarterTurn);
            say(`${selectedActor.id} turned a quarter`);
          }}
          onFront={() => reorder(selectedActor.id, 'front')}
          onBack={() => reorder(selectedActor.id, 'back')}
          onRemove={() => deleteActor(selectedActor.id)}
        />
      )}
      {starter && !selectedActor && !selected && !isReadOnly && (
        <StarterSceneChoices
          slot={backgroundProps.background}
          backgrounds={backgroundProps.backgrounds}
          onBackground={backgroundProps.onBackground}
          color={scene.backgroundColor}
          onColor={setBackgroundColor}
          effect={
            onStarterSceneEffect && !canDock
              ? {
                  current: starterEffectOf(scene.effects),
                  choices: starterSceneEffects,
                  earned: earnedEffect,
                  onChoose: onStarterSceneEffect,
                }
              : undefined
          }
          distance={
            onStarterSceneDistance &&
            !canDock &&
            cameraTravels(scene.size, starterZoom)
              ? {
                  current: starterDistanceOf(scene),
                  onChoose: onStarterSceneDistance,
                }
              : undefined
          }
          sceneSize={starterSceneSizeOf(scene.size)}
          // A screen's size is its anchors' business, not three choices.
          onSceneSize={
            canDock
              ? undefined
              : to => {
                  const tiles = STARTER_SCENE_SIZES[to];
                  commit({
                    ...sceneRef.current,
                    size: {width: tiles, height: tiles},
                  });
                  setRefitAsked(true);
                  say(`Scene is now ${tiles} by ${tiles} tiles`);
                }
          }
        />
      )}
      {withheldPopover}
      {/* ONE COLUMN down the left: the panels at the top and whichever
          inspector is open at the foot, taking only the height the panels
          leave. Positioned apart, a tall inspector ran up over the camera
          list and took its clicks. */}
      <div className={styles.leftColumn}>
        {selectedActor && !starter && (
          // Not disabled at either end: a button that goes dead under the
          // press drops keyboard focus, and the words say it is there.
          <div className={styles.orderBar} role="group" aria-label="Order">
            <span className={styles.visuallyHidden}>
              {standingWords(scene, selectedActor.id)}
            </span>
            {ORDER_ACTIONS.map(({move, label, icon, key}) => (
              <ToolbarIcon
                key={move}
                label={label}
                icon={icon}
                aria-keyshortcuts={key}
                aria-disabled={isReadOnly || undefined}
                onClick={() => {
                  if (!isReadOnly) {
                    reorder(selectedActor.id, move);
                  }
                }}
              />
            ))}
          </div>
        )}
        <div className={styles.panels}>
          {!appBuilder &&
            !canDock &&
            panels.layers &&
            (locked('scene-layers') ? (
              // The strip's place, kept: a list nobody can use yet is still where
              // layers will be, and its lock says which lesson brings them.
              <div className={styles.layers} data-testid="layer-panel-locked">
                <div className={styles.lockedHeading}>
                  <Typography variant="subtitle2" component="span">
                    Layers
                  </Typography>
                  <ToolbarIcon
                    label="Layers are locked"
                    icon="lock"
                    {...orWithheld('scene-layers', 'strip', () => {})}
                  />
                </div>
                {note('scene-layers', 'strip')}
              </div>
            ) : (
              <LayerPanel
                layers={layers}
                selected={selectedLayer}
                onSelect={setSelectedLayer}
                onProperties={id => {
                  setSelectedId(null);
                  setInspectingCamera(false);
                  // Main alone has no page but the Scene's.
                  onShowPropertiesRef.current?.(
                    layers.length < 2 ? 'scene' : `layer:${id}`,
                  );
                }}
                onAdd={() => {
                  const made = addWorldLayer(layers);
                  onWorldLayers?.(made.layers);
                  setSelectedLayer(made.id);
                }}
                onRemove={id => onRemoveLayer?.(id)}
                onMove={(id, by) =>
                  onWorldLayers?.(moveWorldLayer(layers, id, by))
                }
                isReadOnly={isReadOnly || !onWorldLayers}
              />
            ))}
          {!starter && (
            <RecordPanel
              records={records}
              kinds={recordKinds}
              selected={selectedId}
              onSelect={id => {
                setSelectedId(id);
              }}
              onAdd={addRecord}
              onRemove={deleteActor}
              isReadOnly={isReadOnly}
              nameOf={kindName}
            />
          )}
        </div>
        {propertiesSlot === undefined && selectionInspectors}
        {propertiesSlot === undefined && !inspecting && propertiesInspector}
      </div>
      {propertiesSlot &&
        createPortal(
          <div
            ref={columnRef}
            className={styles.columnInspector}
            data-testid="column-inspector"
          >
            {facet === 'effects'
              ? effectsView
              : inspecting
                ? selectionInspectors
                : propertiesInspector}
          </div>,
          propertiesSlot,
        )}
      {channelMenu && (
        <ChannelMenu
          at={channelMenu.at}
          current={channelMenu.current}
          onChoose={color => {
            commit({
              ...sceneRef.current,
              actors: sceneRef.current.actors.map(one =>
                one.id === channelMenu.id
                  ? withProperty(one, CHANNELS.trait, CHANNELS.channel, color)
                  : one,
              ),
            });
          }}
          onClose={() => setChannelMenu(null)}
        />
      )}
    </div>
  );
};

export default SceneStage;
