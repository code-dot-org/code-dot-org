/** Whether a key press may act as one of the editor's single-key shortcuts:
    its target is in the editor, or focus is on nothing, so that other
    controls on the page keep their keys. A target that is not an element,
    such as the window, is outside the editor. */
export function isShortcutTarget(target: EventTarget | null): boolean {
  if (!target || target === document.body) {
    return true;
  }
  return target instanceof Element && !!target.closest('[data-pixel-editor]');
}
