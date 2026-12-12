// The name in `the ⟨placement⟩`: typed, and completed to a placement's id.
//
// A text field rather than a dropdown, so a long screen's ids are found by
// typing rather than by scrolling. While it is edited the input carries a
// native `<datalist>` of the ids of the screen or scene the code belongs to
// (`moduleOptions.setCurrentPlacements`), which the browser offers as the
// learner types and a screen reader reads as a combobox. When editing ends the
// text completes to an id: itself, the one it spells in other case, or the
// first that starts with it. Text that starts no id is kept as typed and names
// nobody.

import * as Blockly from 'blockly/core';

import {currentPlacementIds} from '../moduleOptions';

/**
 * The id `text` completes to among `ids`, or `text` trimmed when it starts
 * none of them.
 */
export function completePlacement(
  text: string,
  ids: readonly string[],
): string {
  const typed = text.trim();
  if (!typed || ids.includes(typed)) {
    return typed;
  }
  const lower = typed.toLowerCase();
  return (
    ids.find(id => id.toLowerCase() === lower) ??
    ids.find(id => id.toLowerCase().startsWith(lower)) ??
    typed
  );
}

let lists = 0;

const STYLE_ID = 'world-placement-name-style';

/**
 * Hide the arrow Chrome draws inside an input that has a list. Blockly sizes
 * its input to the text alone, so the arrow took room from the text and
 * scrolled its first character out of sight. Added when an editor first
 * opens rather than through `Blockly.Css.register`, which is read only at the
 * first injection.
 */
function hideListArrow(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent =
    'input.blocklyHtmlInput[list]::-webkit-calendar-picker-indicator' +
    ' { display: none !important; }';
  document.head.appendChild(style);
}

export class FieldPlacementName extends Blockly.FieldTextInput {
  private list: HTMLDataListElement | null = null;

  static override fromJson(
    options: Blockly.FieldTextInputFromJsonConfig,
  ): FieldPlacementName {
    return new FieldPlacementName(options.text ?? '');
  }

  protected override widgetCreate_(): HTMLInputElement {
    const input = super.widgetCreate_() as HTMLInputElement;
    hideListArrow();
    const list = document.createElement('datalist');
    list.id = `world-placement-ids-${++lists}`;
    for (const id of currentPlacementIds()) {
      const option = document.createElement('option');
      option.value = id;
      list.appendChild(option);
    }
    document.body.appendChild(list);
    input.setAttribute('list', list.id);
    this.list = list;
    return input;
  }

  protected override widgetDispose_(): void {
    super.widgetDispose_();
    this.list?.remove();
    this.list = null;
  }

  override onFinishEditing_(value: unknown): void {
    const completed = completePlacement(
      String(value ?? ''),
      currentPlacementIds(),
    );
    if (completed !== value) {
      this.setValue(completed);
    }
  }
}

/** The name a block's JSON asks for this field by. */
export const PLACEMENT_NAME_FIELD = 'field_placement_name';

let registered = false;

/** Register the field, once. */
export function registerPlacementName(): void {
  if (registered) {
    return;
  }
  registered = true;
  Blockly.fieldRegistry.register(
    PLACEMENT_NAME_FIELD,
    FieldPlacementName as never,
  );
}
