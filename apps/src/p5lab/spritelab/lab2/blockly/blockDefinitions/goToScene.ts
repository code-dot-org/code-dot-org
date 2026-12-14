import * as BlocklyCore from 'blockly/core';

import {BlockStyles} from '@cdo/apps/blockly/constants';
import {BlockJson, GeneratorFunction} from '@cdo/apps/blockly/types';
import {BLOCK_LABELS} from '@cdo/apps/blockly/utils/localization/blockDefinitions';
import {translateFilled} from '@cdo/apps/localization/templates';
import {getStore} from '@cdo/apps/redux';

import {SceneMetadata} from '../../redux/spriteLab2Redux';

import moduleStyles from '../scene-dropdown.module.scss';

export const GO_TO_SCENE_BLOCK_TYPE = 'spritelab2_goToScene';
export const FIELD_SCENE_DROPDOWN_TYPE = 'field_spritelab2_scene';

// The scene whose code is being edited (the lab's active scene). The menu
// leaves it out, since a jump from a scene to itself would only restart it.
let activeSceneId: string | null = null;

export function setSceneMenuActiveId(id: string | null): void {
  activeSceneId = id;
}

/** Run `fn` with `id` as the scene the menu leaves out, then put the
    editor's scene back. A scene compiled off screen loads its blocks
    against the menu, and a jump to the editor's scene would be refused
    and fall back to the first option. */
export function withSceneMenuActive<T>(id: string, fn: () => T): T {
  const previous = activeSceneId;
  activeSceneId = id;
  try {
    return fn();
  } finally {
    activeSceneId = previous;
  }
}

// Dropdown options: [friendly name, scene id]. The id is the saved value.
// Reads the redux mirror so the menu stays current as scenes are added.
function sceneMenuOptions(): [string, string][] {
  const scenes: {id: string; name: string}[] =
    getStore().getState().spriteLab2?.scenes || [];
  const others = scenes.filter(s => s.id !== activeSceneId);
  if (others.length === 0) {
    return [[translateFilled('no scenes', {}, BLOCK_LABELS), '']];
  }
  return others.map(s => [s.name, s.id]);
}

// Scene id → the picture the scene picker shows for it, when it has one.
function sceneThumbnails(): Map<string, string> {
  const scenes: SceneMetadata[] =
    getStore().getState().spriteLab2?.scenes || [];
  return new Map(
    scenes.flatMap(s => (s.thumbnail ? [[s.id, s.thumbnail]] : []))
  );
}

// The picture on the block face, and its gap before the text. The picture
// is the size of the thumbnails in the image dropdowns, so this block is as
// tall as the blocks that carry one, such as set as player.
const FACE_THUMB_PX = 32;
const FACE_THUMB_GAP_PX = 6;
// Room above and below the picture, inside the field.
const FACE_THUMB_PAD_PX = 5;

/**
 * Registered field type (see setup.ts) so the JSON definition gets a dropdown
 * with dynamic options. Shows each scene's picture beside its name: on the
 * block, an image slotted in ahead of the text (the text and arrow shift
 * right); in the menu, an image prepended to each item. Blockly's dropdown
 * options are text or image, never both, hence the post-render work.
 */
export class SceneDropdown extends BlocklyCore.FieldDropdown {
  private thumbElement: SVGImageElement | null = null;

  static fromJson(_options: BlocklyCore.FieldConfig) {
    return new SceneDropdown(sceneMenuOptions);
  }

  override initView() {
    super.initView();
    if (this.fieldGroup_) {
      this.thumbElement = BlocklyCore.utils.dom.createSvgElement(
        BlocklyCore.utils.Svg.IMAGE,
        {
          width: FACE_THUMB_PX,
          height: FACE_THUMB_PX,
          preserveAspectRatio: 'xMidYMid slice',
        },
        this.fieldGroup_
      );
    }
  }

  protected override render_() {
    super.render_();
    const thumb = this.thumbElement;
    const group = this.fieldGroup_;
    if (!thumb || !group) {
      return;
    }
    const url = sceneThumbnails().get(this.getValue() ?? '');
    const dx = url ? FACE_THUMB_PX + FACE_THUMB_GAP_PX : 0;
    // The field is made tall enough for the picture whether or not this
    // scene has one yet, so the block does not change height when a
    // picture arrives. The text and the arrow move down to stay centered.
    const textHeight = this.size_.height;
    this.size_.height = Math.max(
      textHeight,
      FACE_THUMB_PX + 2 * FACE_THUMB_PAD_PX
    );
    const dy = (this.size_.height - textHeight) / 2;
    thumb.style.display = url ? '' : 'none';
    if (url) {
      thumb.setAttributeNS(BlocklyCore.utils.dom.XLINK_NS, 'xlink:href', url);
      thumb.setAttribute('href', url);
      thumb.setAttribute(
        'x',
        String(this.getConstants()?.FIELD_BORDER_RECT_X_PADDING ?? 5)
      );
      thumb.setAttribute('y', String((this.size_.height - FACE_THUMB_PX) / 2));
    }
    // The text and the arrow (everything but the border and the picture)
    // make room for the picture. Set fresh each time, not added to: render_
    // runs often.
    Array.from(group.children).forEach(child => {
      if (child !== this.borderRect_ && child !== thumb) {
        child.setAttribute('transform', `translate(${dx}, ${dy})`);
      }
    });
    this.size_.width += dx;
    this.positionBorderRect_();
  }

  protected override showEditor_(e?: MouseEvent) {
    super.showEditor_(e);
    const thumbnails = sceneThumbnails();
    const options = this.getOptions();
    // Blockly exposes no menu item API; items render in option order.
    const items =
      BlocklyCore.DropDownDiv.getContentDiv().querySelectorAll(
        '.blocklyMenuItem'
      );
    let decorated = false;
    items.forEach((item, index) => {
      const url = thumbnails.get(options[index]?.[1] as string);
      const content = item.querySelector<HTMLElement>(
        '.blocklyMenuItemContent'
      );
      if (!url || !content) {
        return;
      }
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.className = moduleStyles.menuThumb;
      content.classList.add(moduleStyles.menuItemContent);
      // After the checkmark (see the stylesheet for why it gets a class).
      const checkmark = content.querySelector('.blocklyMenuItemCheckbox');
      checkmark?.classList.add(moduleStyles.menuCheck);
      content.insertBefore(img, checkmark?.nextSibling ?? content.firstChild);
      decorated = true;
    });
    // The panel was sized before the pictures went in: Blockly pins the
    // content div to the menu's measured height, so re-measure and reposition.
    if (decorated) {
      const content = BlocklyCore.DropDownDiv.getContentDiv();
      const menu = content.querySelector<HTMLElement>('.blocklyMenu');
      if (menu) {
        content.style.height = `${menu.scrollHeight}px`;
      }
      BlocklyCore.DropDownDiv.repositionForWindowResize();
    }
  }
}

/** Re-render every scene dropdown, on the workspace and in the flyout, so
    a picture that landed after a block rendered shows up. */
export function refreshSceneDropdowns(): void {
  const workspace =
    BlocklyCore.getMainWorkspace() as BlocklyCore.WorkspaceSvg | null;
  if (!workspace) {
    return;
  }
  const flyouts = [workspace.getFlyout(), workspace.getToolbox()?.getFlyout()];
  [workspace, ...flyouts.map(flyout => flyout?.getWorkspace())].forEach(ws =>
    ws?.getAllBlocks(false).forEach(block =>
      block.inputList.forEach(input =>
        input.fieldRow.forEach(field => {
          if (field instanceof SceneDropdown) {
            field.forceRerender();
          }
        })
      )
    )
  );
}

const definition: BlockJson = {
  type: GO_TO_SCENE_BLOCK_TYPE,
  message0: 'go to scene %1',
  args0: [{type: FIELD_SCENE_DROPDOWN_TYPE, name: 'SCENE'}],
  previousStatement: null,
  nextStatement: null,
  style: BlockStyles.DEFAULT,
  tooltip:
    'Stop this scene and start the chosen one. Its "when run" code runs ' +
    'after a quick fade from black.',
};

const generator: GeneratorFunction = block =>
  `goToScene(${JSON.stringify(block.getFieldValue('SCENE'))});\n`;

/**
 * Returns `code` with the scene id in each goToScene call replaced by the
 * scene's name. The result is for display: a scene is looked up by its id
 * when the code runs.
 */
export function withSceneNames(
  code: string,
  scenes: {id: string; name: string}[]
): string {
  return code.replace(/goToScene\(("(?:[^"\\]|\\.)*")\)/g, (call, quoted) => {
    const scene = scenes.find(({id}) => JSON.stringify(id) === quoted);
    return scene ? `goToScene(${JSON.stringify(scene.name)})` : call;
  });
}

export default {definition, generator};
