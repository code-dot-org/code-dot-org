// A scene or a screen, chosen: the place's picture and its name inside one
// field, taller than a line of words so the picture can be seen. Pressing
// anywhere on it opens the Scenes or Screens picker (`placePick`) in place of
// a menu; where nothing answers the picker, a test or a thumbnail, the menu
// opens as a dropdown's does (specs/THUMBNAIL_CACHE_PLAN.md).
//
// Still a dropdown underneath: that is what validates and serializes the
// value, the place's id, and what says its name.

import * as Blockly from 'blockly/core';

import {onPictures, pictureOf} from '../../pictures/pictureRegistry';
import {IMPORT_SCREEN_VALUE} from '../../scenes/screenImport';
import {NONE_VALUE, placeAspect, placeName} from '../moduleOptions';
import {canPickPlace, requestPlacePick, type PlaceKind} from '../placePick';

/** How tall the picture is drawn; its width follows the place's shape. */
const PICTURE = 32;
/** How tall the field is, the picture with room around it. */
const HEIGHT = PICTURE + 8;
/** The room between the picture and the name. */
const GAP = 6;

/** Drawn for a place with no picture yet: a grid, the Scenes icon's shape. */
const PLACE_ICON =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
      '<rect width="24" height="24" rx="3" fill="#3a3f52"/>' +
      '<path d="M4 9h16M4 15h16M9 4v16M15 4v16" stroke="#aab" ' +
      'stroke-width="1.5"/></svg>',
  );

interface Config extends Blockly.FieldDropdownConfig {
  /** Which places it chooses among. */
  places?: PlaceKind;
}

export class PlaceField extends Blockly.FieldDropdown {
  private readonly places: PlaceKind;
  private image: SVGImageElement | null = null;
  private stopListening: (() => void) | null = null;

  constructor(options: Blockly.MenuGenerator, config: Config = {}) {
    super(options, undefined, config);
    this.places = config.places ?? 'scenes';
  }

  static override fromJson(
    options: Blockly.FieldDropdownFromJsonConfig & Config,
  ): PlaceField {
    return new PlaceField(options.options ?? [['', '']], options);
  }

  override initView(): void {
    super.initView();
    // A picture arriving after the field was drawn redraws it.
    this.stopListening = onPictures(() => {
      if (this.getSourceBlock()?.isDisposed() ?? true) {
        this.stopListening?.();
        return;
      }
      this.forceRerender();
    });
  }

  override dispose(): void {
    this.stopListening?.();
    super.dispose();
  }

  protected override showEditor_(event?: MouseEvent): void {
    if (!canPickPlace()) {
      super.showEditor_(event);
      return;
    }
    void requestPlacePick(this.places, String(this.getValue() ?? '')).then(
      chosen => {
        if (!this.getSourceBlock()) {
          return;
        }
        if (chosen !== undefined) {
          this.setValue(chosen);
        }
        // Chosen or canceled, the keyboard carries on from the field.
        const focus = Blockly.getFocusManager();
        // A workspace closed meanwhile, or a headless one, takes no focus.
        if (focus.isRegistered(this.getFocusableTree())) {
          focus.focusNode(this);
        }
      },
    );
  }

  /** The picture and its width, or nothing for no place chosen. */
  private picture(): {src: string; width: number; name: string} | undefined {
    const ref = String(this.getValue() ?? '');
    if (!ref || ref === NONE_VALUE || ref === IMPORT_SCREEN_VALUE) {
      return undefined;
    }
    const width = Math.round(
      Math.min(
        Math.max(PICTURE * placeAspect(ref), PICTURE * 0.75),
        PICTURE * 3,
      ),
    );
    return {src: pictureOf(ref) ?? PLACE_ICON, width, name: placeName(ref)};
  }

  protected override render_(): void {
    super.render_();
    const group = this.fieldGroup_;
    const text = this.textElement_;
    if (!group || !text) {
      return;
    }
    const picture = this.picture();
    if (!picture) {
      this.image?.remove();
      this.image = null;
      return;
    }
    const constants = this.getConstants()!;
    const pad = this.borderRect_ ? constants.FIELD_BORDER_RECT_X_PADDING : 0;
    const oldHeight = this.size_.height;
    const middle = HEIGHT / 2;
    if (!this.image) {
      this.image = Blockly.utils.dom.createSvgElement(
        Blockly.utils.Svg.IMAGE,
        {},
        group,
      );
    }
    this.image.setAttributeNS(
      Blockly.utils.dom.XLINK_NS,
      'xlink:href',
      picture.src,
    );
    this.image.setAttribute('width', String(picture.width));
    this.image.setAttribute('height', String(PICTURE));
    this.image.setAttribute('x', String(pad));
    this.image.setAttribute('y', String(middle - PICTURE / 2));
    this.image.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    // The name and the arrow move over for the picture, and down to its middle.
    const shift = picture.width + GAP;
    text.setAttribute('transform', `translate(${shift}, 0)`);
    text.setAttribute('y', String(middle));
    const arrow = (this as unknown as {svgArrow?: SVGElement | null}).svgArrow;
    if (arrow) {
      arrow.setAttribute(
        'transform',
        `translate(${shift}, ${middle - oldHeight / 2}) ${
          arrow.getAttribute('transform') ?? ''
        }`,
      );
    }
    this.size_.width += shift;
    this.size_.height = HEIGHT;
    this.positionBorderRect_();
  }
}

/** The name a block's JSON asks for this field by. */
export const PLACE_FIELD = 'field_place';

let registered = false;

/** Register the field, once. */
export function registerPlaceField(): void {
  if (registered) {
    return;
  }
  registered = true;
  Blockly.fieldRegistry.register(PLACE_FIELD, PlaceField as never);
}
