import {isShortcutTarget} from '@cdo/apps/pixelEditor/shortcutTarget';

describe('isShortcutTarget', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('takes a key with focus on nothing', () => {
    expect(isShortcutTarget(document.body)).toBe(true);
    expect(isShortcutTarget(null)).toBe(true);
  });

  it('takes a key from inside the editor, and no other element', () => {
    document.body.innerHTML =
      '<div data-pixel-editor=""><button id="in"></button></div><button id="out"></button>';
    expect(isShortcutTarget(document.getElementById('in'))).toBe(true);
    expect(isShortcutTarget(document.getElementById('out'))).toBe(false);
  });

  it('leaves alone a key sent to the window or the document', () => {
    expect(isShortcutTarget(window)).toBe(false);
    expect(isShortcutTarget(document)).toBe(false);
  });
});
