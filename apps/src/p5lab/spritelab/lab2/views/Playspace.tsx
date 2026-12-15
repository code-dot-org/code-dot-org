import * as BlocklyCore from 'blockly/core';
import classNames from 'classnames';
import {isEqual} from 'lodash';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {AnyAction} from 'redux';

import {
  cancelLocationSelection,
  isPickingLocation,
  selectLocation,
  updateLocation,
} from '@cdo/apps/p5lab/redux/locationPicker';
import {useAppDispatch, useAppSelector} from '@cdo/apps/util/reduxHooks';
import {calculateOffsetCoordinates} from '@cdo/apps/utils';

import {getImageThumbnail} from '../imageTrim';

import {keepFocusOffAfterMousePress} from './blurAfterPointerClick';

import moduleStyles from './sprite-lab2-view.module.scss';

export type PlayspaceMode = 'preview' | 'play' | 'hidden';

// Read by a screen reader when focus reaches the game, which otherwise
// reports itself only in sound.
const FULL_HELP =
  'Left and right arrows move. Space jumps. In altered gravity, arrows ' +
  'steer. Turn on navigation sounds in Settings. Press H to hear this ' +
  'again.';
// After the first visit, so the full help does not hold up what the game
// says as play starts.
const SHORT_HELP = 'Arrow keys move. Press H for help.';
// Older entries leave the log; screen readers do not read removals.
const LOG_LENGTH = 5;
// Focus arriving this soon after play starts is Run handing it to the game.
const PLAY_FOCUS_MS = 1000;
// A pick's own trailing click arrives within a frame of pointerup; a touch's
// synthesized click lags further behind. A click this soon after a pick
// belongs to the pick, not to click-to-play.
const CLICK_AFTER_PICK_MS = 350;

// The engine's p5 canvas is a fixed 400x400 (p5lab APP_WIDTH/HEIGHT); we scale
// it with a CSS transform to fit either the corner preview or the centered
// play area.
const CANVAS = 400;
const MARGIN = 12;
// The editor strip's height ($editor-strip-height): the header over the
// preview column.
const EDITOR_STRIP_PX = 41;
// The stylesheet's $foot-height: the height of the bar along the overlay's
// foot, used until the bar has been measured.
const FOOT_BAR_PX = 53;
// The arrow cross: three keys and two gaps across, as the stylesheet's
// .arrowCross has them; the same size in every mode.
const CROSS_KEY = 38;
const CROSS_KEY_GAP = 6;
// Three keys across; two rows, the up key over left, down and right.
const CROSS_SIZE = {
  w: 3 * CROSS_KEY + 2 * CROSS_KEY_GAP,
  h: 2 * CROSS_KEY + CROSS_KEY_GAP,
};
// Under the preview the cross sits this far below the box.
const PREVIEW_CROSS_GAP = 2 * MARGIN;
// The preview column's share of the browser's width.
const PREVIEW_WIDTH_SHARE = 1 / 3;
// The box's slide between its two placements, and the fade of whatever
// appears in place.
const SLIDE_MS = 450;
const FADE_MS = 180;
// The whole overlay's fade as the Images editor takes the width and
// gives it back; the editor's slide takes as long (PANE_SLIDE_MS).
const HIDE_MS = 300;

interface Size {
  w: number;
  h: number;
}

interface Placement {
  scale: number;
  x: number;
  y: number;
}

/** The box centered and scaled to fill an area, MARGIN kept all round. */
function centeredIn(area: Size): Placement {
  const scale = Math.max(0.1, (Math.min(area.w, area.h) - 2 * MARGIN) / CANVAS);
  return {
    scale,
    x: (area.w - CANVAS * scale) / 2,
    y: (area.h - CANVAS * scale) / 2,
  };
}

/**
 * The box centered and scaled to fill the part of `size` that is left after
 * `reserveBelow` is kept clear under the box and `reserveLeft` to its left.
 */
export function playPlacement(
  size: Size,
  reserveBelow = 0,
  reserveLeft = 0
): Placement {
  const placement = centeredIn({
    w: size.w - reserveLeft,
    h: size.h - reserveBelow,
  });
  return {...placement, x: placement.x + reserveLeft};
}

type PlayLayout = {box: Placement; cross: {x: number; y: number} | null};

/**
 * Where the play view and its arrow cross go: the box centered on the stage
 * with the cross centered in the room to its right, or under the box when
 * that leaves the box bigger.
 * `cross` is its size; null means there is none. `reserveBottom` is the
 * bar's room.
 */
export function playLayout(
  size: Size,
  reserveBottom: number,
  cross: Size | null
): PlayLayout {
  if (!cross) {
    return {box: playPlacement(size, reserveBottom), cross: null};
  }
  // With the cross beside the box, the box is centered as it would be with
  // no cross. When the room right of the box is narrower than the cross
  // plus its margins, the stage is narrowed by that width on each side
  // before the box is placed, so the box stays centered.
  const edge = cross.w + 2 * MARGIN;
  let beside = playPlacement(size, reserveBottom);
  if (size.w - (beside.x + CANVAS * beside.scale) < edge) {
    const inner = playPlacement(
      {w: size.w - 2 * edge, h: size.h},
      reserveBottom
    );
    beside = {...inner, x: inner.x + edge};
  }
  const stacked = playPlacement(size, reserveBottom + cross.h + MARGIN);
  if (stacked.scale > beside.scale) {
    const boxSide = CANVAS * stacked.scale;
    return {
      box: stacked,
      cross: {
        x: stacked.x + (boxSide - cross.w) / 2,
        y: stacked.y + boxSide + MARGIN,
      },
    };
  }
  const boxSide = CANVAS * beside.scale;
  const boxRight = beside.x + boxSide;
  return {
    box: beside,
    cross: {
      x: boxRight + (size.w - boxRight - cross.w) / 2,
      y: beside.y + (boxSide - cross.h) / 2,
    },
  };
}

/**
 * Like playLayout, but keeps the game clear of `corner`, a rectangle in the
 * stage's top-left corner such as the share page's logo: when the game would
 * overlap it, the game is laid out again in the part of the stage below it,
 * which can make it smaller.
 */
export function playLayoutClearOf(
  corner: Size | null,
  size: Size,
  reserveBottom: number,
  cross: Size | null
): PlayLayout {
  const layout = playLayout(size, reserveBottom, cross);
  if (!corner || layout.box.x >= corner.w || layout.box.y >= corner.h) {
    return layout;
  }
  const lowered = playLayout(
    {w: size.w, h: size.h - corner.h},
    reserveBottom,
    cross
  );
  return {
    box: {...lowered.box, y: lowered.box.y + corner.h},
    cross: lowered.cross && {...lowered.cross, y: lowered.cross.y + corner.h},
  };
}

interface PlayspaceProps {
  mode: PlayspaceMode;
  // Scenes UI variant: increment to play a quick fade-in-from-black over the
  // canvas (used when the go-to-scene block jumps scenes). 0 = never faded.
  fadeTrigger?: number;
  // Hold a solid black cover over the canvas (from a jump trigger until the
  // target scene lands, when the fade takes over).
  covered?: boolean;
  // The engine's current default sprite size (canvas units), for sizing the
  // location-picker's hover ghost. Read at hover time — helper libraries can
  // change it per run.
  getDefaultSpriteSize?: () => number;
  // Clicking the live preview (Code tab) opens Play on the previewed scene.
  onPreviewClick?: () => void;
  // The play-mode game region, for handing keyboard focus to the game.
  boxRef?: React.RefObject<HTMLDivElement>;
  // Over the box's bottom edge, unscaled.
  prompt?: React.ReactNode;
  // Filled with a function that reads a sprite's line aloud.
  speakRef?: React.MutableRefObject<((text: string) => void) | null>;
  // Pinned to the foot: across the column in preview, across the stage in
  // play. The box is placed to leave it room.
  bottomBar?: React.ReactNode;
  // The arrow cross: under the box in preview; while playing beside or
  // under it, whichever leaves the box bigger.
  arrows?: React.ReactNode;
  // Across the top of the column in preview; the box is placed under it.
  columnHeader?: React.ReactNode;
  /** Which edge the preview column sits at; the code keeps the rest. */
  side?: 'left' | 'right';
  /** The column's share of the browser's width; PREVIEW_WIDTH_SHARE
      unless given. */
  columnShare?: number;
  /** The width of the preview column, reported in every mode. */
  onColumnWidth?: (width: number) => void;
  /** The id of an element fixed over the stage's top-left corner, such as
      the share page's logo. While playing, the game moves down below it
      when it would otherwise reach into it. */
  playClearOfId?: string;
}

/**
 * The single, persistent playspace. #divGameLab is rendered once here (the
 * engine binds to it for the lab's lifetime) and this overlay animates it
 * between a small top-right preview (Code tab) and a large centered view (Play
 * tab). Because it's always mounted, switching tabs only moves/scales it — the
 * engine keeps running, so the preview is always live without pressing Run.
 */
const Playspace: React.FunctionComponent<PlayspaceProps> = ({
  mode,
  fadeTrigger = 0,
  covered = false,
  boxRef,
  prompt,
  speakRef,
  bottomBar,
  arrows,
  columnHeader,
  side = 'right',
  columnShare = PREVIEW_WIDTH_SHARE,
  onColumnWidth,
  playClearOfId,
  getDefaultSpriteSize,
  onPreviewClick,
}) => {
  // The help and what sprites say share one log, so a screen reader reads
  // them in turn.
  const [log, setLog] = useState<{id: number; text: string}[]>([]);
  const logIdRef = useRef(0);
  const addToLog = useCallback((text: string) => {
    const id = ++logIdRef.current;
    setLog(entries => [...entries.slice(-(LOG_LENGTH - 1)), {id, text}]);
  }, []);
  const heardFullHelpRef = useRef(false);
  const addHelp = useCallback(() => {
    addToLog(heardFullHelpRef.current ? SHORT_HELP : FULL_HELP);
    heardFullHelpRef.current = true;
  }, [addToLog]);
  useEffect(() => {
    if (!speakRef) {
      return;
    }
    speakRef.current = text => {
      if (text.trim()) {
        addToLog(text.trim());
      }
    };
    return () => {
      speakRef.current = null;
    };
  }, [speakRef, addToLog]);
  // On play starting, not only on focus: VoiceOver's activation reads as a
  // pointer click, after which focus does not move to the box.
  const playStartedAtRef = useRef(0);
  useEffect(() => {
    if (mode === 'play') {
      playStartedAtRef.current = Date.now();
      addHelp();
    }
  }, [mode, addHelp]);
  const overlayRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({w: 0, h: 0});
  // The bar at the stage's foot is measured, because its buttons stack in
  // a narrow column and the bar grows taller to hold them.
  const [bottomBarHeight, setBottomBarHeight] = useState(FOOT_BAR_PX);
  const bottomBarObserver = useRef<ResizeObserver | null>(null);
  const bottomBarRef = useCallback((el: HTMLDivElement | null) => {
    bottomBarObserver.current?.disconnect();
    bottomBarObserver.current = null;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => {
      // offsetHeight is the bar's full height, padding and border
      // included. That is how much room the bar takes up under the stage.
      setBottomBarHeight(el.offsetHeight || FOOT_BAR_PX);
    });
    observer.observe(el);
    bottomBarObserver.current = observer;
  }, []);
  useEffect(() => () => bottomBarObserver.current?.disconnect(), []);

  const dispatch = useAppDispatch();
  // The location-picker block puts us in "selecting" mode; while active, the
  // playspace captures clicks and reports game coordinates back to the block.
  const picking = useAppSelector(state =>
    isPickingLocation(state.locationPicker)
  );

  // Hover ghost while picking: preview the sprite at the hovered location,
  // costume from the selected block's dropdown (the user just clicked its
  // pin); costume-less blocks fall back to crosshair only.
  const [hoverCoords, setHoverCoords] = useState<{x: number; y: number} | null>(
    null
  );
  const [ghostCostume, setGhostCostume] = useState<string | null>(null);
  useEffect(() => {
    if (!picking) {
      setHoverCoords(null);
      setGhostCostume(null);
      return;
    }
    const selected = BlocklyCore.common.getSelected();
    const block = selected instanceof BlocklyCore.BlockSvg ? selected : null;
    const costumeValue =
      block?.getFieldValue('ANIMATION_NAME') ||
      block?.getParent()?.getFieldValue('ANIMATION_NAME');
    // Costume field values are quoted names, e.g. '"owl_1"'.
    setGhostCostume(
      typeof costumeValue === 'string'
        ? costumeValue.replace(/^"|"$/g, '')
        : null
    );
  }, [picking]);
  const ghostImage = useAppSelector(state => {
    if (!picking || !ghostCostume) {
      return null;
    }
    const list = state.animationList;
    const key = list.orderedKeys.find(
      k => list.propsByKey[k]?.name === ghostCostume
    );
    const props = key && list.propsByKey[key];
    if (!props) {
      return null;
    }
    // The thumbnail map holds a sheet's first frame; the raw dataURI is the
    // whole strip, which must not render as the ghost.
    return getImageThumbnail(ghostCostume) || props.dataURI || props.sourceUrl;
  });

  // Maps screen points to the intrinsic 400x400 space; correct despite the
  // CSS transform scaling (getBoundingClientRect vs offsetWidth). A drag
  // that is released off the box still has to name a point on it, so the
  // result is clamped.
  const coordsFromEvent = useCallback((e: React.PointerEvent) => {
    if (!canvasRef.current) {
      return null;
    }
    const {x, y} = calculateOffsetCoordinates(
      canvasRef.current,
      Math.floor(e.clientX),
      Math.floor(e.clientY)
    );
    return {
      x: Math.max(0, Math.min(CANVAS, x)),
      y: Math.max(0, Math.min(CANVAS, y)),
    };
  }, []);

  // Set between pointerdown and pointerup while picking, when the box holds
  // the pointer capture that keeps a drag alive outside its 400px square.
  const draggingPickRef = useRef(false);

  // The hovered point only moves the ghost. It is deliberately not dispatched
  // on the way: the block's field is written from the store, and each write
  // serializes the workspace, saves the scene and re-runs the preview, which
  // no pointer move can afford. The field is written once, on release.
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!picking) {
        return;
      }
      const coords = coordsFromEvent(e);
      if (coords) {
        setHoverCoords(coords);
      }
    },
    [picking, coordsFromEvent]
  );

  const handlePointerLeave = useCallback(() => {
    // A captured drag reports leaving on its way past the box's edge; the
    // ghost belongs to the pointer until the drag ends.
    if (!draggingPickRef.current) {
      setHoverCoords(null);
    }
  }, []);

  // When the last pick finished. selectLocation leaves picking mode before
  // the browser fires the gesture's trailing click, so the click is
  // recognized by its timing rather than by a flag some later event has to
  // clear: a flag left armed would eat the next real click-to-play.
  const pickedAtRef = useRef(0);

  const releasePick = useCallback((e: React.PointerEvent) => {
    draggingPickRef.current = false;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!picking) {
        return;
      }
      releasePick(e);
      // Don't let the pick's click reach Blockly as a deselect.
      e.stopPropagation();
      e.preventDefault();
      pickedAtRef.current = Date.now();
      const coords = coordsFromEvent(e);
      if (coords) {
        // Update first: the block's field is written from UPDATE_LOCATION,
        // and only then is the selection finalized.
        dispatch(updateLocation(coords) as unknown as AnyAction);
        dispatch(selectLocation(coords) as unknown as AnyAction);
      }
    },
    [picking, coordsFromEvent, dispatch, releasePick]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!picking) {
        return;
      }
      // Hold the pointer for the whole drag. Without this the moves stop and
      // the release is lost the moment the pointer passes the box's edge,
      // which on a preview this small is most drags: picking would stay on
      // with nothing left listening.
      draggingPickRef.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      // A pick's press carries focus and selection side effects that belong
      // to neither the game nor Blockly.
      e.stopPropagation();
      e.preventDefault();
    },
    [picking]
  );

  // A pointer the system takes away (a gesture turning into a scroll, say)
  // ends the pick rather than leaving it live with nothing to drive it.
  const handlePointerCancel = useCallback(
    (e: React.PointerEvent) => {
      if (!picking) {
        return;
      }
      releasePick(e);
      setHoverCoords(null);
      dispatch(cancelLocationSelection() as unknown as AnyAction);
    },
    [picking, dispatch, releasePick]
  );

  // Escape leaves the picker, restoring the block's value: the only other way
  // out is a release on the box, and a student who changes their mind would
  // otherwise be stuck picking.
  useEffect(() => {
    if (!picking) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dispatch(cancelLocationSelection() as unknown as AnyAction);
      }
    };
    // Capture: Blockly's own Escape handling would otherwise see it first.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [picking, dispatch]);

  // Click-to-play is off entirely while the picker is on, and lives on the
  // box itself rather than a layer above the canvas: picking ends mid-gesture,
  // and a layer mounted on `!picking` would reappear in time to catch the
  // pick's own trailing click.
  const clickToPlay = mode === 'preview' && !!onPreviewClick && !picking;
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (picking || Date.now() - pickedAtRef.current < CLICK_AFTER_PICK_MS) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      if (clickToPlay) {
        onPreviewClick?.();
      }
    },
    [picking, clickToPlay, onPreviewClick]
  );

  // Animate the move/scale only between the two visible placements (Code
  // preview <-> Play); appearing/disappearing is instant. Until the
  // ResizeObserver delivers a measurement the transform is against a 0x0
  // overlay, so the box stays transparent and fades in at its destination.
  const measured = size.w > 0 && size.h > 0;
  const wasMeasured = useRef(false);
  const prevMode = useRef<PlayspaceMode>(mode);
  const animate =
    wasMeasured.current && prevMode.current !== 'hidden' && mode !== 'hidden';
  useEffect(() => {
    prevMode.current = mode;
  }, [mode]);
  useEffect(() => {
    wasMeasured.current = measured;
  }, [measured]);
  // The transform is against the overlay's corner, and a panel opening or
  // closing beside the overlay moves that corner: a transform animated
  // across such a resize would slide the box over the screen from where
  // the old corner put it, to end where it already was. So a resize moves
  // the box at once; only a change of mode slides it.
  const lastSize = useRef(size);
  const resized =
    lastSize.current.w !== size.w || lastSize.current.h !== size.h;
  useEffect(() => {
    lastSize.current = size;
  }, [size]);
  const slide = animate && !resized;

  // Track the overlay's size so we can center/scale the canvas to fit.
  useEffect(() => {
    const el = overlayRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(entries => {
      const rect = entries[0].contentRect;
      setSize({w: rect.width, h: rect.height});
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // From the stage's top-left corner to the element's right and bottom
  // edges.
  const [clearCorner, setClearCorner] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const element = playClearOfId && document.getElementById(playClearOfId);
    const overlay = overlayRef.current;
    if (!element || !overlay) {
      setClearCorner(null);
      return;
    }
    const measure = () => {
      const clear = element.getBoundingClientRect();
      const stage = overlay.getBoundingClientRect();
      const corner = {
        w: clear.right - stage.left,
        h: clear.bottom - stage.top,
      };
      setClearCorner(last => (isEqual(last, corner) ? last : corner));
    };
    measure();
    // The element's size can change after this first measure, for example
    // when an image loads.
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [playClearOfId, size]);

  // The column is a share of the browser's width, not of the playspace's,
  // so a panel left of the workspace takes its width from the code
  // workspace and the preview column keeps its width.
  const browserWidth = window.innerWidth || size.w;
  const columnWidth = Math.round(browserWidth * columnShare);
  const columnLeft = side === 'left' ? 0 : size.w - columnWidth;
  const bottomRoom = bottomBar ? bottomBarHeight : 0;
  const topRoom = columnHeader ? EDITOR_STRIP_PX : 0;
  const crossSize = arrows ? CROSS_SIZE : null;
  const crossRoom = crossSize ? crossSize.h + PREVIEW_CROSS_GAP : 0;
  const inColumn = playPlacement(
    {w: size.w, h: size.h - topRoom},
    bottomRoom + crossRoom,
    size.w - columnWidth
  );
  const previewBoxSide = CANVAS * inColumn.scale;
  const previewPlacement: Placement = {
    scale: inColumn.scale,
    x: columnLeft + (columnWidth - previewBoxSide) / 2,
    y: topRoom + MARGIN,
  };

  const playing =
    mode === 'play'
      ? playLayoutClearOf(clearCorner, size, bottomRoom, crossSize)
      : null;
  const placement: Placement = playing ? playing.box : previewPlacement;
  const {x, y, scale} = placement;
  // In preview the cross sits under the box, centered on it.
  const cross = playing
    ? playing.cross
    : crossSize
    ? {
        x: previewPlacement.x + (previewBoxSide - crossSize.w) / 2,
        y: previewPlacement.y + previewBoxSide + PREVIEW_CROSS_GAP,
      }
    : null;
  const transform = `translate(${x}px, ${y}px) scale(${scale})`;
  const boxSide = CANVAS * scale;
  const previewWidth = mode === 'preview' && measured ? columnWidth : 0;
  const reportColumnWidth = useRef(onColumnWidth);
  reportColumnWidth.current = onColumnWidth;
  const measuredColumnWidth = measured ? columnWidth : 0;
  useEffect(() => {
    reportColumnWidth.current?.(measuredColumnWidth);
  }, [measuredColumnWidth]);
  // The bar spans the column in preview and the stage in play.
  const barLeft = mode === 'play' ? 0 : columnLeft;
  const barWidth = mode === 'play' ? size.w : columnWidth;
  // Becomes true HIDE_MS after the mode changes to hidden, so the overlay's
  // contents stay shown while the overlay fades out.
  const [settledHidden, setSettledHidden] = useState(mode === 'hidden');
  useEffect(() => {
    if (mode !== 'hidden') {
      setSettledHidden(false);
      return;
    }
    const timer = window.setTimeout(() => setSettledHidden(true), HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [mode]);
  const visible = measured && !settledHidden;

  const promptRef = useRef<HTMLDivElement>(null);
  const crossRef = useRef<HTMLDivElement>(null);
  // Fade in the prompt bar and the arrow cross so they don't render
  // incorrectly while switching modes.
  useLayoutEffect(() => {
    if (animate) {
      [promptRef, crossRef].forEach(ref =>
        ref.current?.animate?.(
          [
            {opacity: 0},
            {opacity: 0, offset: SLIDE_MS / (SLIDE_MS + FADE_MS)},
            {opacity: 1},
          ],
          {duration: SLIDE_MS + FADE_MS, easing: 'ease-in'}
        )
      );
    }
    // Only a mode change moves them; animate is derived for that render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return (
    <div
      ref={overlayRef}
      className={moduleStyles.playspaceOverlay}
      // Use visibility (not display:none) so the overlay keeps its layout size
      // while hidden. Otherwise it measures 0 and, on reappearing, the box is
      // first placed with a stale size and then animates into the right spot.
      style={{
        visibility: settledHidden ? 'hidden' : 'visible',
        opacity: mode === 'hidden' ? 0 : 1,
        transition: `opacity ${HIDE_MS}ms ease`,
      }}
    >
      {previewWidth > 0 && (
        <div
          className={classNames(
            moduleStyles.previewColumn,
            side === 'left' && moduleStyles.previewColumnLeft
          )}
          style={{left: columnLeft, width: previewWidth}}
        />
      )}
      <div
        ref={boxRef}
        className={moduleStyles.playspaceBox}
        // A keyboard stop for players: game keys arrive via window listeners
        // regardless of focus, but focus needs somewhere harmless to rest
        // after the tab-bar buttons (a focused button turns Space into its
        // activator). role="application" also makes screen readers pass
        // keystrokes through to the game. In preview the same box is the
        // click-to-play button, except while it is picking a location.
        role={
          mode === 'play' ? 'application' : clickToPlay ? 'button' : undefined
        }
        aria-label={
          mode === 'play'
            ? 'Game playspace'
            : clickToPlay
            ? 'Run this scene'
            : undefined
        }
        title={clickToPlay ? 'Run this scene' : undefined}
        tabIndex={mode === 'play' || clickToPlay ? 0 : undefined}
        onFocus={
          mode === 'play'
            ? () => {
                // Run's own hand-off of focus; play starting already
                // added the help.
                if (Date.now() - playStartedAtRef.current > PLAY_FOCUS_MS) {
                  addHelp();
                }
              }
            : undefined
        }
        // On the box, not the window, so H is a shortcut only while the game
        // has focus (WCAG 2.1.4).
        onKeyDown={e => {
          if (mode === 'play') {
            if (
              e.key.toLowerCase() === 'h' &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.altKey
            ) {
              addToLog(FULL_HELP);
            }
          } else if (clickToPlay && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onPreviewClick?.();
          }
        }}
        style={{
          transform,
          // Fade in on appearance (first measurement or hidden -> visible);
          // slide only between the two visible placements.
          opacity: visible ? 1 : 0,
          // Hairline seam so a white game canvas reads against a white page
          // in light mode. A shadow, not a border, so the 400x400 geometry
          // the transform and pointer math rely on stays untouched.
          boxShadow: '0 0 0 1px var(--borders-neutral-primary)',
          transition: slide
            ? `transform ${SLIDE_MS}ms ease, opacity ${FADE_MS}ms ease-in`
            : `opacity ${FADE_MS}ms ease-in`,
          // Interactive in Play, as the click-to-play button in preview, and
          // while picking a location (so the preview can be clicked even on
          // the Code tab).
          pointerEvents:
            mode === 'play' || picking || clickToPlay ? 'auto' : 'none',
          cursor: picking ? 'crosshair' : clickToPlay ? 'pointer' : undefined,
          // A touch drag over the box is the pick, not a scroll of the page
          // under it.
          touchAction: picking ? 'none' : undefined,
        }}
        onPointerDown={handlePointerDown}
        onMouseDown={mode === 'play' ? keepFocusOffAfterMousePress : undefined}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      >
        {/* The id is hardcoded in P5Wrapper.startExecution. */}
        <div
          ref={canvasRef}
          id="divGameLab"
          className={moduleStyles.playspaceCanvas}
        />
        {/* What click-to-play looks like under the pointer: the veil and its
            glyph only draw, so mounting or unmounting it cannot take a click
            from the box beneath. */}
        {clickToPlay && <div className={moduleStyles.previewVeil} />}
        {/* Location-picker hover ghost: preview the sprite being placed at
            the hovered spot (box coordinates are canvas coordinates). */}
        {picking &&
          hoverCoords &&
          ghostImage &&
          (() => {
            const ghostSize = getDefaultSpriteSize?.() || 100;
            return (
              <img
                src={ghostImage}
                alt=""
                className={moduleStyles.locationGhost}
                style={{
                  left: hoverCoords.x - ghostSize / 2,
                  top: hoverCoords.y - ghostSize / 2,
                  width: ghostSize,
                  height: ghostSize,
                }}
              />
            );
          })()}
        {/* Solid black while a scene jump is loading its target. */}
        {covered && <div className={moduleStyles.sceneCover} />}
        {/* Keyed so each scene jump restarts the fade-from-black animation. */}
        {fadeTrigger > 0 && (
          <div key={fadeTrigger} className={moduleStyles.sceneFade} />
        )}
      </div>
      {/* Outside the box: role="application" hides what is inside it from
          screen readers, so anything to be read must sit beside it. */}
      {prompt && (
        <div
          ref={promptRef}
          className={moduleStyles.playspacePrompt}
          style={{
            left: x,
            top: y + boxSide,
            width: boxSide,
            opacity: visible ? 1 : 0,
            transition: `opacity ${FADE_MS}ms ease-in`,
            // Only clickable in Play; in preview, clicks reach the box beneath
            // to enable things like the location picker.
            pointerEvents: mode === 'play' ? 'auto' : 'none',
          }}
        >
          {prompt}
        </div>
      )}
      {/* Always mounted: a live region added along with its text is often
          not read. */}
      <div role="log" aria-live="polite" className={moduleStyles.srOnly}>
        {log.map(entry => (
          <p key={entry.id}>{entry.text}</p>
        ))}
      </div>
      {mode === 'preview' && columnHeader && measured && (
        <div
          className={moduleStyles.columnHeader}
          style={{left: columnLeft, width: columnWidth}}
        >
          {columnHeader}
        </div>
      )}
      {cross && arrows && (
        <div
          ref={crossRef}
          className={moduleStyles.arrowCrossHolder}
          style={
            {
              transform: `translate(${cross.x}px, ${cross.y}px)`,
              opacity: visible ? 1 : 0,
              transition: `opacity ${FADE_MS}ms ease-in`,
            } as React.CSSProperties
          }
        >
          {arrows}
        </div>
      )}
      {bottomBar && measured && (
        <div
          ref={bottomBarRef}
          className={classNames(
            moduleStyles.bottomBar,
            mode === 'preview' && moduleStyles.bottomBarColumn
          )}
          style={{
            left: barLeft,
            width: barWidth,
            opacity: visible ? 1 : 0,
            transition: `opacity ${FADE_MS}ms ease-in`,
          }}
        >
          {bottomBar}
        </div>
      )}
    </div>
  );
};

export default Playspace;
