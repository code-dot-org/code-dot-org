// Pressing an `add effect` block's effect opens the Actor Editor's picker
// (`effect/EffectPicker`), and what is chosen becomes the block's effect.

import {afterEach, describe, expect, it, vi} from 'vitest';

import {setEffectPickHandler} from '../../effectImport';
import {effectImportFieldExtension} from '../effectImportField';

/** A stand-in for the dropdown, with the menu it would have opened. */
const fakeField = (held = 'effects/glow') => {
  let value = held;
  const menu = vi.fn();
  const field = {
    menu,
    getValue: () => value,
    getValidator: () => undefined,
    setValidator: vi.fn(),
    setValue: (next: string) => {
      value = next;
    },
    showEditor_: menu as (event?: Event) => void,
  };
  return field;
};

/** Apply the extension to a block holding `field` as EFFECT. */
const install = (field: ReturnType<typeof fakeField>) => {
  const block = {
    getField: (name: string) => (name === 'EFFECT' ? field : null),
    isDisposed: () => false,
  };
  (
    effectImportFieldExtension as unknown as {
      extension(this: unknown): void;
    }
  ).extension.call(block);
};

afterEach(() => setEffectPickHandler(null));

describe('an add effect block’s effect, pressed', () => {
  it('asks the picker, with the effect it holds, and takes the one chosen', async () => {
    const field = fakeField();
    install(field);
    const pick = vi.fn(async () => 'effects/ripple');
    setEffectPickHandler(pick);

    field.showEditor_();
    await vi.waitFor(() => expect(field.getValue()).toBe('effects/ripple'));
    expect(pick).toHaveBeenCalledWith('effects/glow');
    expect(field.menu).not.toHaveBeenCalled();
  });

  it('keeps its effect when the picker is closed', async () => {
    const field = fakeField();
    install(field);
    setEffectPickHandler(async () => undefined);

    field.showEditor_();
    await new Promise(resolve => setTimeout(resolve));
    expect(field.getValue()).toBe('effects/glow');
  });

  it('opens its menu where nothing can show the picker', () => {
    const field = fakeField();
    install(field);
    field.showEditor_();
    expect(field.menu).toHaveBeenCalled();
  });
});
