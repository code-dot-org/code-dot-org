/** A color as the picker holds it: three bytes and an opacity, 0 to 1. */
export interface PickedColor {
  rgb: [number, number, number];
  alpha: number;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** A typed or stored color, or nothing when it is not `#rgb`, `#rrggbb` or `#rrggbbaa`. */
export function parseColor(text: string): PickedColor | undefined {
  const value = text.trim();
  if (!HEX.test(value)) {
    return undefined;
  }
  const digits =
    value.length === 4
      ? [...value.slice(1)].map(digit => digit + digit).join('')
      : value.slice(1);
  const byte = (at: number) => parseInt(digits.slice(at, at + 2), 16);
  return {
    rgb: [byte(0), byte(2), byte(4)],
    alpha: digits.length === 8 ? byte(6) / 255 : 1,
  };
}

/** `#rrggbb`, or `#rrggbbaa` when the color carries an opacity. */
export function formatColor(color: PickedColor, withAlpha: boolean): string {
  const pair = (byte: number) =>
    Math.min(255, Math.max(0, Math.round(byte)))
      .toString(16)
      .padStart(2, '0');
  const rgb = color.rgb.map(pair).join('');
  return withAlpha ? `#${rgb}${pair(color.alpha * 255)}` : `#${rgb}`;
}

/** The color as CSS, see-through as far as its opacity says. */
export const cssOf = (color: PickedColor): string =>
  `rgba(${color.rgb.join(', ')}, ${Number(color.alpha.toFixed(3))})`;
