import {describe, expect, it, vi} from 'vitest';

import {spectrumColor, spectrumPlace} from '../../colorSpectrum';
import {buildColorPicker, type ColorPickerOptions} from '../buildColorPicker';
import {formatColor, parseColor} from '../colorValue';

const open = (options: Partial<ColorPickerOptions> = {}) => {
  const onChange = vi.fn<(value: string) => void>();
  const onDone = vi.fn();
  const picker = buildColorPicker({
    value: '#e0484a',
    alpha: false,
    simple: false,
    label: 'Paper',
    onChange,
    onDone,
    ...options,
  });
  document.body.replaceChildren(picker.element);
  const radios = [
    ...picker.element.querySelectorAll<HTMLButtonElement>('[role=radio]'),
  ];
  const named = (name: string) =>
    radios.find(radio => radio.getAttribute('aria-label') === name)!;
  return {picker, onChange, onDone, radios, named};
};

const key = (target: Element, name: string, shiftKey = false) =>
  target.dispatchEvent(
    new KeyboardEvent('keydown', {key: name, shiftKey, bubbles: true}),
  );

describe('a color value', () => {
  it('reads three, six and eight digits', () => {
    expect(parseColor('#f80')).toEqual({rgb: [255, 136, 0], alpha: 1});
    expect(parseColor('#ff8800')).toEqual({rgb: [255, 136, 0], alpha: 1});
    expect(parseColor('#ff880080')?.alpha).toBe(0x80 / 255);
    expect(parseColor('ff8800')).toBeUndefined();
    expect(parseColor('#ff88')).toBeUndefined();
  });

  it('writes an opacity only when it carries one', () => {
    const color = {rgb: [255, 136, 0] as [number, number, number], alpha: 0.5};
    expect(formatColor(color, false)).toBe('#ff8800');
    expect(formatColor(color, true)).toBe('#ff880080');
  });
});

describe('the color range', () => {
  it('runs white through the hue to black', () => {
    expect(spectrumColor({hue: 0, lightness: 1})).toEqual([255, 255, 255]);
    expect(spectrumColor({hue: 120, lightness: 0.5})).toEqual([0, 255, 0]);
    expect(spectrumColor({hue: 240, lightness: 0})).toEqual([0, 0, 0]);
  });

  it('places a color where it is drawn', () => {
    const place = spectrumPlace([255, 128, 0]);
    expect(spectrumColor(place)).toEqual([255, 128, 0]);
  });
});

describe('the picker', () => {
  it('is one radio group of named colors, the chosen one checked', () => {
    const {named, radios} = open();
    expect(named('red').getAttribute('aria-checked')).toBe('true');
    // One stop in the tab order, on the chosen color.
    expect(radios.filter(radio => radio.tabIndex === 0)).toEqual([
      named('red'),
    ]);
  });

  it('moves and chooses with the arrows, wrapping and by rows', () => {
    const {named, onChange, onDone} = open();
    key(named('red'), 'ArrowRight');
    expect(onChange).toHaveBeenLastCalledWith('#ff8a3d');
    expect(document.activeElement).toBe(named('orange'));
    key(named('orange'), 'ArrowDown');
    expect(onChange).toHaveBeenLastCalledWith('#9657c7');
    key(named('purple'), 'End');
    expect(document.activeElement).toBe(named('midnight'));
    key(named('midnight'), 'ArrowRight');
    expect(document.activeElement).toBe(named('black'));
    // Browsing is not choosing: the picker stays open.
    expect(onDone).not.toHaveBeenCalled();
  });

  it('ends on a click when there is no opacity to follow', () => {
    const {named, onDone} = open();
    named('blue').click();
    expect(onDone).toHaveBeenCalled();
  });

  it('turns the range with the arrows, Shift for a longer stride', () => {
    const {picker, onChange} = open({value: '#ff0000'});
    const range = picker.element.querySelector('[role=slider]')!;
    expect(range.getAttribute('aria-valuenow')).toBe('0');
    key(range, 'ArrowRight');
    expect(range.getAttribute('aria-valuenow')).toBe('5');
    key(range, 'ArrowRight', true);
    expect(range.getAttribute('aria-valuenow')).toBe('35');
    key(range, 'ArrowDown');
    expect(range.getAttribute('aria-valuetext')).toContain(
      'lightness 45 percent',
    );
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('says what is wrong with a typed hex, and takes a good one', () => {
    const {picker, onChange} = open();
    const hex =
      picker.element.querySelector<HTMLInputElement>('input[type=text]')!;
    expect(document.querySelector(`label[for="${hex.id}"]`)?.textContent).toBe(
      'Hex',
    );
    hex.value = '#12';
    hex.dispatchEvent(new Event('change'));
    expect(hex.getAttribute('aria-invalid')).toBe('true');
    const error = document.getElementById(
      hex.getAttribute('aria-describedby')!,
    )!;
    expect(error.hidden).toBe(false);
    hex.value = '#123456';
    hex.dispatchEvent(new Event('change'));
    expect(hex.getAttribute('aria-invalid')).toBe('false');
    expect(onChange).toHaveBeenLastCalledWith('#123456');
  });

  it('gives a color with an opacity a slider and a see-through swatch', () => {
    const {picker, named, onChange, onDone} = open({
      value: '#e0484a80',
      alpha: true,
    });
    const opacity =
      picker.element.querySelector<HTMLInputElement>('input[type=range]')!;
    expect(opacity.value).toBe('50');
    expect(
      document.querySelector(`label[for="${opacity.id}"]`)?.textContent,
    ).toBe('Opacity');
    opacity.value = '25';
    opacity.dispatchEvent(new Event('input'));
    expect(onChange).toHaveBeenLastCalledWith('#e0484a40');
    named('see-through').click();
    expect(onChange).toHaveBeenLastCalledWith('#e0484a00');
    // A color chosen when nothing shows becomes one that does.
    named('blue').click();
    expect(onChange).toHaveBeenLastCalledWith('#4da3ffff');
    // The opacity follows a choice, so a choice does not end it.
    expect(onDone).not.toHaveBeenCalled();
  });

  it('is the swatches alone when simple, with see-through for an opacity', () => {
    const {picker, radios} = open({simple: true, alpha: true});
    expect(picker.element.querySelector('[role=slider]')).toBeNull();
    expect(picker.element.querySelector('input')).toBeNull();
    expect(radios.at(-1)?.getAttribute('aria-label')).toBe('see-through');
  });
});
