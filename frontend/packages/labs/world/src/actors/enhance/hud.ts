// A starter level's HUD: a strip over the top of the game, a tile high and
// half see-through, that what the game shows about itself sits on
// (specs/STARTER_MODE_PLAN.md).
//
// OVER THE GAME, NOT BESIDE IT. The full lab docks a scoreboard in a bar
// above the Viewport (`scoreboard`), which shrinks the Viewport and hides the
// bottom row of a scene exactly one screen big. Here the HUD is placed on
// the Main Screen in no region of its layout, as the Banner is, and the
// Viewport keeps the whole window.
//
// WHERE EACH THING GOES is worked out from what is on the screen, every time
// something is added or taken away (`withHudLaidOut`): the score on the left,
// a bar on the right. Each is half a tile high. One on a side sits in the
// middle of the strip; a second goes beneath it, and the first moves up. A
// side with more than two makes the strip taller, a tile for every two.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {folderIn} from '../../projectWrite';
import {newFileId} from '../../runtime/fileIds';
import {fileIdAt, pathAt, refAt} from '../../runtime/projectFiles';
import {CREATED_HAT} from '../actorData';
import {actorDocument} from '../actorDocument';
import {importStockActor} from '../importStockActor';
import {stockActorById} from '../stock';
import {boxValue, labelSizeOf} from '../stock/label';
import {progressBarDrawing} from '../stock/progressBar';
import {drawing, fill, labelValue, rectangle} from '../stock/workspace';

import {edit, editActor, importRules, me} from './actorPatch';
import {CARRIES} from './bag';
import {kindsWearing} from './endings';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {hasHealthTrait, withoutRidingBar, withRidingBar} from './health';
import {
  HUD_HEALTH,
  HUD_HEALTH_PATH,
  hudHealthKind,
  kindToldIn,
} from './hudHealth';
import {electTraits} from './patch';
import {boardName, boardPath, withScoreboardKind} from './scoreboard';
import {editScreen, screenAt, type ScreenData} from './screenPatch';

/** The strip's kind, and its placement's name. */
const HUD_PATH = 'actors/hud';
const HUD_NAME = 'HUD';
/** How far in from the edge of the screen a thing on the strip sits. */
const MARGIN = 8;
/** How wide a thing on the strip is, unless its placement says. */
const ITEM_WIDTH = 112;
/** The words on the strip: as tall as half a tile allows. */
const TEXT_SIZE = 12;
/** Black at half strength. */
const STRIP = '#00000080';
/** The kinds that are a bar, wherever a kind acting like one comes from. */
const BARS = ['actors/progressBar', 'actors/healthBar'];

type Side = 'left' | 'center' | 'right';
type Placement = NonNullable<ScreenData['actors']>[number] & {
  properties?: Record<string, Record<string, unknown>>;
};

/** What a kind acts like, followed to the end: its own path first. */
function lineageOf(source: MultiFileSource, type: string): string[] {
  const seen: string[] = [];
  for (let at: string | undefined = pathAt(source, type); at; ) {
    if (seen.includes(at)) {
      break;
    }
    seen.push(at);
    const id = fileIdAt(source, `${at}.actor`);
    let next: unknown;
    try {
      next = id
        ? (JSON.parse(source.files[id].contents ?? '') as {actsLike?: unknown})
            .actsLike
        : undefined;
    } catch {
      next = undefined;
    }
    at = typeof next === 'string' ? pathAt(source, next) : undefined;
  }
  return seen;
}

/** Which side of the strip a placement goes on, or none for one not on it. */
function sideOf(
  source: MultiFileSource,
  placement: Placement,
): Side | undefined {
  if (!placement.type || placement.id === HUD_NAME) {
    return undefined;
  }
  const lineage = lineageOf(source, placement.type);
  if (lineage.includes(boardPath)) {
    return 'left';
  }
  // What a bag holds, in the middle (`writeHudBag`).
  if (lineage.includes(HUD_BAG_PATH)) {
    return 'center';
  }
  // A bar on the screen is about nobody's head: one that rides on an actor
  // is that actor's child, made by its code, and never placed here.
  return lineage.some(path => BARS.includes(path)) ? 'right' : undefined;
}

/** Write the strip's kind, if the project has not got one. */
function writeStrip(source: MultiFileSource): MultiFileSource {
  if (fileIdAt(source, `${HUD_PATH}.actor`)) {
    return source;
  }
  // The Label it acts like, which the score brings and its health does not.
  const withLabel = importStockActor(source, stockActorById('label')!).source;
  const placedIn = folderIn(withLabel, 'actors');
  const fileId = newFileId(placedIn.source);
  const width = () => labelSizeOf('Width');
  const height = () => labelSizeOf('Height');
  const contents = actorDocument({
    name: HUD_NAME,
    for: 'interface',
    // The Label's box, so the strip is as big as its placement says.
    actsLike: 'actors/label',
    values: [
      boxValue('Width', 320),
      boxValue('Height', 32),
      labelValue('TextProperty', {type: 'string', value: ''}),
    ],
    drawing: drawing({
      width: width(),
      height: height(),
      commands: [
        fill({shadow: {type: 'world_color_alpha', fields: {COLOUR: STRIP}}}),
        rectangle(0, 0, width(), height()),
      ],
    }),
  });
  return {
    ...placedIn.source,
    files: {
      ...placedIn.source.files,
      [fileId]: {
        id: fileId,
        name: 'hud.actor',
        language: 'actor',
        contents,
        folderId: placedIn.folderId,
      },
    },
  };
}

/**
 * The screen with the strip and everything on it where it goes, the strip
 * drawn under them; with nothing on it, no strip.
 */
export function withHudLaidOut(
  source: MultiFileSource,
  screen: ScreenData,
): ScreenData {
  const tile = screen.tile?.height ?? 32;
  const half = tile / 2;
  const screenWidth = (screen.size?.width ?? 10) * (screen.tile?.width ?? 32);
  const actors = (screen.actors ?? []) as Placement[];
  const sides: Record<Side, Placement[]> = {left: [], center: [], right: []};
  for (const placement of actors) {
    const side = sideOf(source, placement);
    if (side) {
      sides[side].push(placement);
    }
  }
  const others = actors.filter(
    one => one.id !== HUD_NAME && !sideOf(source, one),
  );
  const most = Math.max(
    sides.left.length,
    sides.center.length,
    sides.right.length,
  );
  if (!most) {
    return actors.length === others.length
      ? screen
      : {...screen, actors: others};
  }
  const stripHeight = tile * Math.max(1, Math.ceil(most / 2));
  const strip: Placement = {
    type: refAt(source, HUD_PATH),
    id: HUD_NAME,
    properties: {
      positional: {position: {x: screenWidth / 2, y: stripHeight / 2}},
      hasABox: {width: screenWidth, height: stripHeight},
    },
  };
  const laid = (side: Side) =>
    sides[side].map((placement, at, all) => {
      const width = Number(placement.properties?.hasABox?.width) || ITEM_WIDTH;
      // The stack in the middle of the strip, the first at its top.
      const top = (stripHeight - all.length * half) / 2;
      // Words are drawn from the middle of their box, anchored to the side:
      // the middle goes at the margin. A bar's face is its box, which goes
      // inside the margin.
      const isBar = lineageOf(source, placement.type ?? '').some(path =>
        BARS.includes(path),
      );
      const inset = isBar ? MARGIN + width / 2 : MARGIN;
      const x =
        side === 'center'
          ? screenWidth / 2
          : side === 'left'
            ? inset
            : screenWidth - inset;
      return {
        ...placement,
        properties: {
          ...placement.properties,
          positional: {
            ...placement.properties?.positional,
            position: {x, y: top + half * at + half / 2},
          },
          hasABox: {width, height: half},
          Label: {
            ...placement.properties?.Label,
            text_size: TEXT_SIZE,
            text_anchor: side,
          },
        },
      };
    });
  // After everything else, so the strip covers the game and not the HUD.
  return {
    ...screen,
    actors: [
      ...others,
      strip,
      ...laid('left'),
      ...laid('center'),
      ...laid('right'),
    ],
  };
}

/** The game's screen with the strip laid out again. */
const relaidOut = (source: MultiFileSource, target: EnhanceTarget) =>
  editScreen(source, target, screen => withHudLaidOut(source, screen));

/** Whether the board is on the game's screen, by its file's id or its path. */
const boardPlaced = (source: MultiFileSource, target: EnhanceTarget) => {
  const board = refAt(source, boardPath);
  return (screenAt(source, target)?.actors ?? []).some(
    one => one.type === board || one.type === boardPath,
  );
};

/** "Has a score", as a starter level gives it: the board on the strip. */
export const hudScoreEnhancement: Enhancement = {
  id: 'hud-score',
  subject: 'game',
  name: 'A score on the HUD',
  description:
    'Puts the score at the top left of the game, on a see-through strip over it, saying what the score is whenever it changes.',
  brings: ['Keeps Score', 'a Scoreboard actor', 'a HUD actor'],
  // On the strip: the full lab's docked board is the same kind, and is
  // the other enhancement's (`scoreboard`).
  applied: (source, target) =>
    boardPlaced(source, target) &&
    (screenAt(source, target)?.actors ?? []).some(one => one.id === HUD_NAME),
  apply(source, target) {
    if (boardPlaced(source, target)) {
      return source;
    }
    const current = writeStrip(withScoreboardKind(source));
    const placed = editScreen(current, target, screen => ({
      ...screen,
      actors: [
        ...(screen.actors ?? []),
        {type: refAt(current, boardPath), id: boardName},
      ],
    }));
    return relaidOut(placed, target);
  },
  remove(source, target) {
    const board = refAt(source, boardPath);
    const taken = editScreen(source, target, screen => ({
      ...screen,
      actors: (screen.actors ?? []).filter(
        one => one.type !== board && one.type !== boardPath,
      ),
    }));
    return relaidOut(taken, target);
  },
};

/** What collects, which a bag is given to (`bag`). */
const COLLECTS = 'Collection#CollectsTrait';

/** The HUD's bag: its placement's name, and its kind. */
const HUD_BAG = 'Bag';
const HUD_BAG_PATH = 'actors/hudBag';
/** How many of the bag's things its box has room for, side by side. */
const BAG_ROOM = 6;

/** Write a HUD kind's file at `path`, or over the one already there. */
const writeKind = (
  source: MultiFileSource,
  path: string,
  contents: string,
): MultiFileSource => {
  const at = fileIdAt(source, `${path}.actor`);
  if (at) {
    return edit(source, at, () => contents);
  }
  const placedIn = folderIn(source, 'actors');
  const fileId = newFileId(placedIn.source);
  return {
    ...placedIn.source,
    files: {
      ...placedIn.source.files,
      [fileId]: {
        id: fileId,
        name: `${path.split('/').pop()}.actor`,
        language: 'actor',
        contents,
        folderId: placedIn.folderId,
      },
    },
  };
};

/** The project with a HUD placement and its kind's file taken away. */
const withoutHudThing = (
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
  path: string,
): MultiFileSource => {
  const off = editScreen(source, target, screen => ({
    ...screen,
    actors: (screen.actors ?? []).filter(one => one.id !== id),
  }));
  const fileId = fileIdAt(off, `${path}.actor`);
  if (!fileId) {
    return off;
  }
  const files = {...off.files};
  delete files[fileId];
  return {...off, files};
};

/** `when this actor is created: set ⟨setter⟩ of this actor to ⟨kind⟩`. */
const toldWhom = (setter: string, kind: string) => ({
  type: CREATED_HAT,
  next: {
    block: {
      type: setter,
      inputs: {
        ACTOR: me(),
        VALUE: {block: {type: 'world_actor_kind', fields: {ACTOR: kind}}},
      },
    },
  },
});

/**
 * The HUD Bag kind, told whose bag it shows: a box that draws the pictures
 * of what that actor carries, in a row. Told in its own code, as the HUD
 * Health is, so the game's code holds nothing about it.
 */
const writeHudBag = (source: MultiFileSource, kind: string) => {
  const current = importStockActor(
    importRules(source, ['Inventory']),
    stockActorById('label')!,
  ).source;
  const height = labelSizeOf('Height');
  return writeKind(
    current,
    HUD_BAG_PATH,
    actorDocument({
      name: 'HUD Bag',
      for: 'interface',
      // The Label's box, so the bag is as big as its placement says.
      actsLike: 'actors/label',
      traits: ['Inventory#ShowsABagTrait'],
      values: [
        boxValue('Width', BAG_ROOM * 20),
        boxValue('Height', 16),
        labelValue('TextProperty', {type: 'string', value: ''}),
      ],
      drawing: drawing({
        width: labelSizeOf('Width'),
        height,
        commands: [
          {
            type: 'world_draw_pictures',
            inputs: {
              ACTORS: {
                block: {
                  type: 'world_get_Inventory_ThingsProperty',
                  inputs: {
                    ACTOR: {
                      block: {
                        type: 'world_get_Inventory_WhoseBagProperty',
                        inputs: {ACTOR: me()},
                      },
                    },
                  },
                },
              },
              X: {shadow: {type: 'math_number', fields: {NUM: 0}}},
              Y: {shadow: {type: 'math_number', fields: {NUM: 0}}},
              SIZE: height,
            },
          },
        ],
      }),
      code: [toldWhom('world_set_Inventory_WhoseBagProperty', kind)],
    }),
  );
};

/** The kind whose bag the HUD shows, while its bag is on the screen. */
export const hudBagKind = (source: MultiFileSource): string | undefined => {
  const game = {kind: 'game' as const, path: 'screens/main', name: ''};
  if (!(screenAt(source, game)?.actors ?? []).some(one => one.id === HUD_BAG)) {
    return undefined;
  }
  return kindToldIn(source, HUD_BAG_PATH, 'WhoseBagProperty');
};

/** "Shows the bag of ⟨whom⟩": what they carry, in the middle of the HUD. */
export const hudBagEnhancement: Enhancement = {
  id: 'hud-bag',
  subject: 'game',
  name: 'The bag on the HUD',
  description:
    'Shows what one kind of actor carries in the middle of the game, on the HUD: a picture of each thing in its bag.',
  brings: ['a HUD Bag', 'a HUD actor'],
  // Whatever carries, or collects: a collector is given a bag the moment
  // something goes in one (`bag`), so its bag may be shown before then.
  asks: {
    label: 'Whose',
    options: source => {
      const carriers = kindsWearing(source, CARRIES);
      return [
        ...carriers,
        ...kindsWearing(source, COLLECTS).filter(
          one => !carriers.some(carrier => carrier.value === one.value),
        ),
      ];
    },
  },
  applied(source, _target, answer) {
    const kind = hudBagKind(source);
    return answer === undefined
      ? kind !== undefined
      : kind === answer || kind === refAt(source, answer);
  },
  apply(source, target, answer) {
    if (!answer) {
      return source;
    }
    let current = hudBagEnhancement.remove!(source, target);
    current = writeStrip(writeHudBag(current, refAt(current, answer)));
    // A bag to show: a collector has none until something is given the
    // ability to go in one, which a stock Key never was.
    current = editActor(
      current,
      {kind: 'actor', path: pathAt(current, answer), name: ''},
      data => electTraits(data, [CARRIES]),
    );
    current = editScreen(current, target, screen => ({
      ...screen,
      actors: [
        ...(screen.actors ?? []),
        {type: refAt(current, HUD_BAG_PATH), id: HUD_BAG},
      ],
    }));
    return relaidOut(current, target);
  },
  remove(source, target) {
    if (hudBagKind(source) === undefined) {
      return source;
    }
    return relaidOut(
      withoutHudThing(source, target, HUD_BAG, HUD_BAG_PATH),
      target,
    );
  },
};

/** The HUD's Health Bar taken off the screen, and its kind with it. */
const withoutHudHealth = (
  source: MultiFileSource,
  target: EnhanceTarget,
): MultiFileSource => {
  const off = editScreen(source, target, screen => ({
    ...screen,
    actors: (screen.actors ?? []).filter(one => one.id !== HUD_HEALTH),
  }));
  const id = fileIdAt(off, `${HUD_HEALTH_PATH}.actor`);
  if (!id) {
    return off;
  }
  const files = {...off.files};
  delete files[id];
  return {...off, files};
};

/**
 * The HUD Health kind, told whose health it shows: a Health Bar drawn from
 * the Health rule's `shown health`, which Shows Health keeps true each frame.
 * Told in its own code, since a placement cannot name a kind of actor in
 * another scene, and so no handler is in the game's.
 */
const writeHudHealth = (
  source: MultiFileSource,
  kind: string,
): MultiFileSource => {
  const withBar = importStockActor(
    importRules(source, ['Health']),
    stockActorById('healthBar')!,
  ).source;
  const shown = JSON.parse(
    JSON.stringify(progressBarDrawing()).replaceAll(
      'world_get_ActorsProgressBar_FractionProperty',
      'world_get_Health_ShownHealthProperty',
    ),
  );
  const contents = actorDocument({
    name: 'HUD Health',
    for: 'interface',
    actsLike: 'actors/healthBar',
    traits: ['Health#ShowsHealthTrait'],
    drawing: drawing(shown),
    code: [
      {
        type: CREATED_HAT,
        next: {
          block: {
            type: 'world_set_Health_WhoseHealthProperty',
            inputs: {
              ACTOR: me(),
              VALUE: {block: {type: 'world_actor_kind', fields: {ACTOR: kind}}},
            },
          },
        },
      },
    ],
  });
  const at = fileIdAt(withBar, `${HUD_HEALTH_PATH}.actor`);
  if (at) {
    return edit(withBar, at, () => contents);
  }
  const placedIn = folderIn(withBar, 'actors');
  const fileId = newFileId(placedIn.source);
  return {
    ...placedIn.source,
    files: {
      ...placedIn.source.files,
      [fileId]: {
        id: fileId,
        name: 'hudHealth.actor',
        language: 'actor',
        contents,
        folderId: placedIn.folderId,
      },
    },
  };
};

/** An actor kind, as the enhancement that edits its file names it. */
const kindTarget = (source: MultiFileSource, kind: string): EnhanceTarget => ({
  kind: 'actor',
  path: pathAt(source, kind),
  name: '',
});

/**
 * "Shows ⟨whom⟩'s health": a Health Bar at the top right of the HUD, which
 * fills itself (`writeHudHealth`), for one kind at a time. That kind's own bar
 * over its head is left off while it is shown, so nobody wears two
 * (`health.withoutRidingBar`); taking this away puts it back.
 */
export const hudHealthEnhancement: Enhancement = {
  id: 'hud-health',
  subject: 'game',
  name: 'Health on the HUD',
  description:
    'Shows one kind of actor’s health in a bar at the top right of the game, on the HUD, in place of the bar over its head.',
  brings: ['a Health Bar on the HUD', 'a HUD actor'],
  asks: {
    label: 'Whose',
    options: source => kindsWearing(source, hasHealthTrait),
  },
  applied(source, _target, answer) {
    const kind = hudHealthKind(source);
    return answer === undefined
      ? kind !== undefined
      : kind === answer || kind === refAt(source, answer);
  },
  apply(source, target, answer) {
    if (!answer) {
      return source;
    }
    // One at a time: whoever was shown gets their own bar back first.
    let current = hudHealthEnhancement.remove!(source, target);
    current = writeStrip(writeHudHealth(current, refAt(current, answer)));
    current = editScreen(current, target, screen => ({
      ...screen,
      actors: [
        ...(screen.actors ?? []),
        {type: refAt(current, HUD_HEALTH_PATH), id: HUD_HEALTH},
      ],
    }));
    current = withoutRidingBar(current, kindTarget(current, answer));
    return relaidOut(current, target);
  },
  remove(source, target) {
    const kind = hudHealthKind(source);
    if (kind === undefined) {
      return source;
    }
    const taken = withRidingBar(
      withoutHudHealth(source, target),
      kindTarget(source, kind),
    );
    return relaidOut(taken, target);
  },
};
