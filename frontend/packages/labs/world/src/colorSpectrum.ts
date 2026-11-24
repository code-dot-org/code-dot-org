// The whole color range in one rectangle, and the reading of a point in it.
//
// Three places let somebody choose a color by eye: the image editor's swatch
// (`imageEditor/ColorPicker`), a color field on a block
// (`blockly/fields/FieldColorPicker`) and a color in a side panel
// (`colorPicker/ColorField`). They differ in everything around the picking and
// agree exactly here, which is why this is a module of its own.
//
// Hue runs left to right; lightness runs top to bottom, white through the pure
// hue to black, at full saturation. `spectrumColor` is the one definition: the
// canvas is painted from it and a pick is read from it, so a pointer, a key
// and the picture all name the same color.

/** The rectangle's size in CSS pixels; also the canvas's own resolution. */
export const SPECTRUM_WIDTH = 240;
export const SPECTRUM_HEIGHT = 150;

/** A place on the range: hue in degrees, 0 to 360, and lightness, 0 to 1. */
export interface SpectrumPlace {
  hue: number;
  lightness: number;
}

/** The color at a hue and lightness, as three bytes. */
export function spectrumColor({
  hue,
  lightness,
}: SpectrumPlace): [number, number, number] {
  const h = (((hue % 360) + 360) % 360) / 60;
  const l = Math.min(1, Math.max(0, lightness));
  const chroma = 1 - Math.abs(2 * l - 1);
  const second = chroma * (1 - Math.abs((h % 2) - 1));
  const [r, g, b] =
    h < 1
      ? [chroma, second, 0]
      : h < 2
        ? [second, chroma, 0]
        : h < 3
          ? [0, chroma, second]
          : h < 4
            ? [0, second, chroma]
            : h < 5
              ? [second, 0, chroma]
              : [chroma, 0, second];
  const floor = l - chroma / 2;
  const byte = (channel: number) => Math.round((channel + floor) * 255);
  return [byte(r), byte(g), byte(b)];
}

/**
 * Where a color sits on the range: its hue and lightness. A gray has no hue
 * of its own and is placed at 0.
 */
export function spectrumPlace([r, g, b]: readonly number[]): SpectrumPlace {
  const [red, green, blue] = [r, g, b].map(byte => byte / 255);
  const high = Math.max(red, green, blue);
  const low = Math.min(red, green, blue);
  const lightness = (high + low) / 2;
  const span = high - low;
  if (span === 0) {
    return {hue: 0, lightness};
  }
  const sector =
    high === red
      ? ((green - blue) / span + 6) % 6
      : high === green
        ? (blue - red) / span + 2
        : (red - green) / span + 4;
  return {hue: sector * 60, lightness};
}

/** The place under a point of the rectangle, in its own pixels. */
export const placeAt = (x: number, y: number): SpectrumPlace => ({
  hue: (Math.min(SPECTRUM_WIDTH, Math.max(0, x)) / SPECTRUM_WIDTH) * 360,
  lightness: 1 - Math.min(SPECTRUM_HEIGHT, Math.max(0, y)) / SPECTRUM_HEIGHT,
});

/** The point a place is drawn at, in the rectangle's own pixels. */
export const pointOf = ({hue, lightness}: SpectrumPlace) => ({
  x: (hue / 360) * SPECTRUM_WIDTH,
  y: (1 - lightness) * SPECTRUM_HEIGHT,
});

/** Paint the range into `canvas`, which must already be the size above. */
export function paintSpectrum(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const [r, g, b] = spectrumColor(placeAt(x + 0.5, y + 0.5));
      const at = (y * canvas.width + x) * 4;
      image.data[at] = r;
      image.data[at + 1] = g;
      image.data[at + 2] = b;
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** The color under a pointer over `canvas`, as three bytes. */
export function pickSpectrum(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): [number, number, number] {
  const rect = canvas.getBoundingClientRect();
  const scale = rect.width > 0 ? SPECTRUM_WIDTH / rect.width : 1;
  return spectrumColor(
    placeAt((clientX - rect.left) * scale, (clientY - rect.top) * scale),
  );
}
