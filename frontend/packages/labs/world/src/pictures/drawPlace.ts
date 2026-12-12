// A scene's or a screen's picture, made of its placements' pictures.
//
// The sandbox draws each placement as it draws an actor, wearing that
// placement's own values (`ActorInfo.placements`); this lays them out where
// the place puts them, back layer first, over the place's own color.
// Docking, backgrounds and effects are not drawn: this is the picture of a
// place nobody has opened, and the scene editor's own is kept once somebody
// does (specs/THUMBNAIL_CACHE_PLAN.md).

import type {PlacementRequest} from '../runtime/messages';
import type {ActorInfo} from '../runtime/sandbox/worldPreviewManager';
import {thumbnailArea} from '../runtime/thumbnailFit';
import {TILE_SIZE, VIEWPORT_TILES} from '../runtime/viewport';

/** The widest and tallest a place's picture is kept at. */
const MOST = {width: 320, height: 240};

interface Placed {
  type?: string;
  layer?: string;
  properties?: Record<string, Record<string, unknown>>;
}

interface Place {
  size?: {width: number; height: number};
  tile?: {width: number; height: number};
  backgroundColor?: string;
  layers?: Array<{id: string}>;
  actors?: Placed[];
}

const parse = (contents: string): Place | undefined => {
  try {
    const place = JSON.parse(contents) as Place;
    return place && typeof place === 'object' ? place : undefined;
  } catch {
    return undefined;
  }
};

/** What the sandbox is asked to draw for the place in `fileId`. */
export function placeRequests(
  fileId: string,
  contents: string,
): PlacementRequest[] {
  return (parse(contents)?.actors ?? []).flatMap((actor, index) =>
    typeof actor.type === 'string'
      ? [
          {
            key: `${fileId}#${index}`,
            type: actor.type,
            properties: actor.properties ?? {},
          },
        ]
      : [],
  );
}

const loaded = (src: string): Promise<HTMLImageElement | undefined> =>
  new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = src;
  });

/** The place's picture as a PNG data URL, or nothing where none can be drawn. */
export async function drawPlace(
  fileId: string,
  contents: string,
  info: ActorInfo,
): Promise<string | undefined> {
  const place = parse(contents);
  if (!place) {
    return undefined;
  }
  const tile = place.tile ?? {width: TILE_SIZE, height: TILE_SIZE};
  const tiles = place.size ?? {width: VIEWPORT_TILES, height: VIEWPORT_TILES};
  const width = tiles.width * tile.width;
  const height = tiles.height * tile.height;
  const scale = Math.min(MOST.width / width, MOST.height / height, 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    return undefined;
  }
  context.fillStyle = place.backgroundColor ?? '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);

  const order = (place.layers ?? []).map(layer => layer.id);
  const depth = (actor: Placed) => {
    const at = order.indexOf(actor.layer ?? 'main');
    return at < 0 ? order.length : at;
  };
  const drawn = (place.actors ?? [])
    .map((actor, index) => ({actor, key: `${fileId}#${index}`}))
    .filter(({actor}) => typeof actor.type === 'string')
    .sort((a, b) => depth(a.actor) - depth(b.actor));
  for (const {actor, key} of drawn) {
    const type = actor.type as string;
    const src = info.placements[key] ?? info.thumbnails[type];
    const image = src ? await loaded(src) : undefined;
    const at = actor.properties?.positional?.position as
      | {x?: number; y?: number}
      | undefined;
    if (!image || typeof at?.x !== 'number' || typeof at.y !== 'number') {
      continue;
    }
    const size = info.placementSizes[key] ??
      info.sizes[type] ?? {width: tile.width, height: tile.height};
    const from = thumbnailArea(image, size);
    context.drawImage(
      image,
      from.x,
      from.y,
      from.width,
      from.height,
      at.x - size.width / 2,
      at.y - size.height / 2,
      size.width,
      size.height,
    );
  }
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return undefined; // a canvas tainted by an image from elsewhere
  }
}
