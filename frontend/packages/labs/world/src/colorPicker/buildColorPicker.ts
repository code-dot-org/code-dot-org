// The lab's color picker: named swatches, the whole range in one rectangle, an
// opacity for a color that has one, and a box for an exact hex.
//
// Plain DOM rather than React because a block's field opens it in Blockly's
// dropdown, which hands over a bare element; the side panel's `ColorField`
// mounts the same element in a popover, so the two cannot drift apart.
//
// A simple picker is the swatches alone (`levelData.simpleColors`). A color
// with an opacity adds a see-through swatch to them, so a simple picker can
// still choose nothing.
//
// Keyboard: the swatches are one radio group, Tab to enter and arrows to move
// and choose. The range is a slider whose left and right turn the hue and up
// and down the lightness. The opacity is a native range input.

import {COLOR_SWATCHES, SWATCHES_PER_ROW} from '../colorPalette';
import {
  paintSpectrum,
  placeAt,
  pointOf,
  SPECTRUM_HEIGHT,
  SPECTRUM_WIDTH,
  spectrumColor,
  spectrumPlace,
  type SpectrumPlace,
} from '../colorSpectrum';

import styles from './colorPicker.module.css';
import {formatColor, parseColor, type PickedColor} from './colorValue';

export interface ColorPickerOptions {
  /** `#rrggbb`, or `#rrggbbaa` for a color with an opacity. */
  value: string;
  /** The color has an opacity: an opacity slider and a see-through swatch. */
  alpha: boolean;
  /** The swatches alone. */
  simple: boolean;
  /** What the color is for, which names the picker's parts. */
  label: string;
  onChange: (value: string) => void;
  /** A choice that ends picking: a swatch or the range, without an opacity to follow. */
  onDone?: () => void;
}

export interface ColorPicker {
  element: HTMLElement;
  /** Focus the chosen swatch, or the first. */
  focus: () => void;
}

const SEE_THROUGH = 'see-through';
/** Arrow and Shift-arrow steps on the range. */
const HUE_STEP = 5;
const HUE_STRIDE = 30;
const LIGHTNESS_STEP = 0.05;
const LIGHTNESS_STRIDE = 0.2;

let pickers = 0;

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (className) {
    made.className = className;
  }
  return made;
};

export function buildColorPicker(options: ColorPickerOptions): ColorPicker {
  const id = `color-picker-${++pickers}`;
  let color: PickedColor = parseColor(options.value) ?? {
    rgb: [255, 255, 255],
    alpha: 1,
  };
  if (!options.alpha) {
    color = {...color, alpha: 1};
  }
  let place: SpectrumPlace = spectrumPlace(color.rgb);
  const value = () => formatColor(color, options.alpha);
  const ending = () => {
    if (!options.alpha) {
      options.onDone?.();
    }
  };

  const root = element('div', styles.picker);
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', `${options.label} color`);

  // ── Swatches ──
  const grid = element('div', styles.swatches);
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-label', 'Named colors');
  grid.style.gridTemplateColumns = `repeat(${SWATCHES_PER_ROW}, auto)`;
  const swatches = [
    ...COLOR_SWATCHES,
    ...(options.alpha ? [{hex: '', name: SEE_THROUGH}] : []),
  ].map(({hex, name}) => {
    const button = element('button', styles.swatch);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', name);
    button.title = name;
    if (hex) {
      button.style.background = hex;
    } else {
      button.classList.add(styles.seeThrough);
    }
    const choose = () => {
      if (hex) {
        const {rgb} = parseColor(hex)!;
        color = {rgb, alpha: color.alpha > 0 ? color.alpha : 1};
        place = spectrumPlace(rgb);
      } else {
        color = {...color, alpha: 0};
      }
      update();
    };
    return {button, hex, choose};
  });
  const checkedIndex = () =>
    swatches.findIndex(({hex}) =>
      hex
        ? color.alpha > 0 && formatColor(color, false) === hex
        : color.alpha === 0,
    );
  swatches.forEach(({button, choose}, index) => {
    button.addEventListener('click', () => {
      choose();
      options.onChange(value());
      ending();
    });
    button.addEventListener('keydown', event => {
      const last = swatches.length - 1;
      const to =
        event.key === 'ArrowRight'
          ? index + 1
          : event.key === 'ArrowLeft'
            ? index - 1
            : event.key === 'ArrowDown'
              ? index + SWATCHES_PER_ROW
              : event.key === 'ArrowUp'
                ? index - SWATCHES_PER_ROW
                : event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? last
                    : undefined;
      if (to === undefined) {
        return;
      }
      event.preventDefault();
      const next = swatches[(to + swatches.length) % swatches.length];
      next.choose();
      options.onChange(value());
      next.button.focus();
    });
    grid.appendChild(button);
  });
  root.appendChild(grid);

  // ── The range ──
  let region: HTMLElement | undefined;
  let marker: HTMLElement | undefined;
  if (!options.simple) {
    region = element('div', styles.region);
    region.tabIndex = 0;
    region.setAttribute('role', 'slider');
    region.setAttribute('aria-label', 'Color range');
    region.setAttribute('aria-valuemin', '0');
    region.setAttribute('aria-valuemax', '360');
    const hint = element('span', styles.hint);
    hint.id = `${id}-range-hint`;
    hint.textContent =
      'Left and right arrows change the hue; up and down change the lightness.';
    region.setAttribute('aria-describedby', hint.id);
    const canvas = element('canvas', styles.canvas);
    canvas.width = SPECTRUM_WIDTH;
    canvas.height = SPECTRUM_HEIGHT;
    canvas.setAttribute('aria-hidden', 'true');
    marker = element('span', styles.marker);
    marker.setAttribute('aria-hidden', 'true');
    region.append(canvas, marker, hint);
    paintSpectrum(canvas);

    const pickAt = (next: SpectrumPlace) => {
      place = next;
      color = {
        rgb: spectrumColor(next),
        alpha: color.alpha > 0 ? color.alpha : 1,
      };
      update();
      options.onChange(value());
    };
    const pointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const scale = rect.width > 0 ? SPECTRUM_WIDTH / rect.width : 1;
      pickAt(
        placeAt(
          (event.clientX - rect.left) * scale,
          (event.clientY - rect.top) * scale,
        ),
      );
    };
    region.addEventListener('pointerdown', event => {
      region!.setPointerCapture?.(event.pointerId);
      region!.focus();
      pointer(event);
    });
    region.addEventListener('pointermove', event => {
      if (event.buttons & 1) {
        pointer(event);
      }
    });
    region.addEventListener('pointerup', ending);
    region.addEventListener('keydown', event => {
      const hue = event.shiftKey ? HUE_STRIDE : HUE_STEP;
      const light = event.shiftKey ? LIGHTNESS_STRIDE : LIGHTNESS_STEP;
      const moves: Record<string, SpectrumPlace> = {
        ArrowRight: {...place, hue: (place.hue + hue) % 360},
        ArrowLeft: {...place, hue: (place.hue - hue + 360) % 360},
        ArrowUp: {...place, lightness: Math.min(1, place.lightness + light)},
        ArrowDown: {...place, lightness: Math.max(0, place.lightness - light)},
      };
      const next = moves[event.key];
      if (next) {
        event.preventDefault();
        pickAt(next);
      }
    });
    root.appendChild(region);
  }

  // ── Opacity ──
  let opacity: HTMLInputElement | undefined;
  let opacityText: HTMLElement | undefined;
  if (options.alpha && !options.simple) {
    const row = element('div', styles.row);
    const label = element('label', styles.rowLabel);
    label.htmlFor = `${id}-opacity`;
    label.textContent = 'Opacity';
    opacity = element('input', styles.opacity);
    opacity.type = 'range';
    opacity.id = `${id}-opacity`;
    opacity.min = '0';
    opacity.max = '100';
    opacity.step = '1';
    opacityText = element('span', styles.rowValue);
    opacityText.setAttribute('aria-hidden', 'true');
    opacity.addEventListener('input', () => {
      color = {...color, alpha: Number(opacity!.value) / 100};
      update();
      options.onChange(value());
    });
    row.append(label, opacity, opacityText);
    root.appendChild(row);
  }

  // ── Hex ──
  let hex: HTMLInputElement | undefined;
  if (!options.simple) {
    const row = element('div', styles.row);
    const label = element('label', styles.rowLabel);
    label.htmlFor = `${id}-hex`;
    label.textContent = 'Hex';
    hex = element('input', styles.hex);
    hex.type = 'text';
    hex.id = `${id}-hex`;
    hex.spellcheck = false;
    hex.autocomplete = 'off';
    const error = element('span', styles.error);
    error.id = `${id}-hex-error`;
    error.textContent = options.alpha
      ? 'Type # and six digits, or eight with the opacity, from 0 to 9 and a to f.'
      : 'Type # and six digits from 0 to 9 and a to f.';
    error.hidden = true;
    const commit = (): boolean => {
      const typed = parseColor(hex!.value);
      const fits = typed && (options.alpha || hex!.value.trim().length !== 9);
      hex!.setAttribute('aria-invalid', String(!fits));
      error.hidden = Boolean(fits);
      if (fits) {
        hex!.removeAttribute('aria-describedby');
      } else {
        hex!.setAttribute('aria-describedby', error.id);
      }
      if (!typed || !fits) {
        return false;
      }
      color = {
        rgb: typed.rgb,
        alpha: options.alpha
          ? hex!.value.trim().length === 9
            ? typed.alpha
            : color.alpha
          : 1,
      };
      place = spectrumPlace(typed.rgb);
      update();
      hex!.value = value();
      options.onChange(value());
      return true;
    };
    hex.addEventListener('change', commit);
    hex.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (commit()) {
          options.onDone?.();
        }
      }
    });
    row.append(label, hex);
    root.append(row, error);
  }

  /** Bring every part in line with the color. */
  function update() {
    const checked = checkedIndex();
    swatches.forEach(({button}, index) => {
      button.setAttribute('aria-checked', String(index === checked));
      button.tabIndex = index === Math.max(0, checked) ? 0 : -1;
    });
    if (region && marker) {
      const {x, y} = pointOf(place);
      marker.style.left = `${(x / SPECTRUM_WIDTH) * 100}%`;
      marker.style.top = `${(y / SPECTRUM_HEIGHT) * 100}%`;
      region.setAttribute('aria-valuenow', String(Math.round(place.hue)));
      region.setAttribute(
        'aria-valuetext',
        `${formatColor(color, false)}, hue ${Math.round(place.hue)} degrees, ` +
          `lightness ${Math.round(place.lightness * 100)} percent`,
      );
    }
    if (opacity && opacityText) {
      const percent = Math.round(color.alpha * 100);
      opacity.value = String(percent);
      opacity.setAttribute('aria-valuetext', `${percent} percent`);
      opacityText.textContent = `${percent}%`;
      opacity.style.setProperty('--opaque', formatColor(color, false));
    }
    if (hex && document.activeElement !== hex) {
      hex.value = value();
    }
  }
  update();

  return {
    element: root,
    focus: () => swatches[Math.max(0, checkedIndex())].button.focus(),
  };
}
