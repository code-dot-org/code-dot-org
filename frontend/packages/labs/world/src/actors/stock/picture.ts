// The picture a stock actor is shown by where nothing has drawn it yet: its
// first sprite, and the first cell of that when it is a sheet.

import {stockAnimation, stockSprite} from '../../appearance/stock';

import type {StockActor} from '.';

export interface StockPicture {
  url: string;
  /** The first cell, when the picture is a sheet of them. */
  cell?: {width: number; height: number; inset: number};
}

export function stockActorPicture(
  actor: Pick<StockActor, 'sprites' | 'animations'>,
): StockPicture | undefined {
  // An animated one is shown by the first picture its animation draws.
  const id =
    actor.sprites?.[0] ??
    (actor.animations?.[0] && stockAnimation(actor.animations[0])?.sprites[0]);
  const sprite = id && stockSprite(id);
  if (!sprite) {
    return undefined;
  }
  return {
    url: sprite.dataUrl,
    ...(sprite.sheet
      ? {
          cell: {
            ...sprite.sheet.cell,
            inset: Math.max(0, sprite.sheet.padding ?? 0),
          },
        }
      : {}),
  };
}

/** The inline style that shows a picture's first cell on a `span`. */
export const cellStyle = (picture: StockPicture) =>
  picture.cell && {
    width: picture.cell.width,
    height: picture.cell.height,
    backgroundImage: `url(${picture.url})`,
    backgroundPosition: `-${picture.cell.inset}px -${picture.cell.inset}px`,
  };
