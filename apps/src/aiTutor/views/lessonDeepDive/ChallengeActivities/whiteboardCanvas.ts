// The picture a whiteboard challenge opens on. The board is transparent and
// the editor shows it over WHITEBOARD_GROUND, so the eraser and the bucket
// treat empty board and erased marks alike.

// Brushes are measured in picture pixels; at this size the board renders
// near 1:1 in the activity column, so a brush reads as its nominal width.
export const WHITEBOARD_WIDTH = 960;
export const WHITEBOARD_HEIGHT = 600;
export const WHITEBOARD_GROUND = '#202124';

function boardCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const canvas = document.createElement('canvas');
  canvas.width = WHITEBOARD_WIDTH;
  canvas.height = WHITEBOARD_HEIGHT;
  return {canvas, ctx: canvas.getContext('2d')};
}

export function blankWhiteboard(): string {
  return boardCanvas().canvas.toDataURL('image/png');
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load starter image.'));
    };
    image.src = url;
  });
}

/**
 * The board with the starter image scaled to fit and centered on it, or
 * null if the image can't be fetched or decoded. Fetched same-origin so the
 * canvas is not tainted and the editor can read and save it.
 */
export async function whiteboardWithStarter(
  url: string
): Promise<string | null> {
  const response = await fetch(url, {credentials: 'same-origin'});
  if (!response.ok) {
    return null;
  }
  const image = await loadImage(await response.blob());
  const {canvas, ctx} = boardCanvas();
  if (!ctx || !image.naturalWidth || !image.naturalHeight) {
    return null;
  }
  const scale = Math.min(
    WHITEBOARD_WIDTH / image.naturalWidth,
    WHITEBOARD_HEIGHT / image.naturalHeight
  );
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image,
    (WHITEBOARD_WIDTH - width) / 2,
    (WHITEBOARD_HEIGHT - height) / 2,
    width,
    height
  );
  return canvas.toDataURL('image/png');
}

export function dataUriToBlob(dataUri: string): Blob {
  const [header, base64] = dataUri.split(',');
  const type = /^data:([^;]+)/.exec(header)?.[1] ?? 'image/png';
  const bytes = atob(base64);
  const array = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    array[i] = bytes.charCodeAt(i);
  }
  return new Blob([array], {type});
}
