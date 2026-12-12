// The "+" in each gap between sections, and after the last
// (specs/LAZY_WORKSPACE_PLAN.md, "Adding a section"); in a starter level,
// one dashed box after the last, the size of an event, and nothing between
// (specs/STARTER_MODE_PLAN.md).
//
// Drawn as SVG inside the workspace's own canvas, so they scroll and zoom
// with the blocks and need no positioning of their own. A press opens the
// list of events a section can start with (`eventChoices`); it is taken off
// Blockly's gesture handling first, or a press on a "+" would start a pan.

import type {Blockly} from '@code-dot-org/blockly';

import styles from './sectionWorkspace.module.css';
import {COLUMN_X} from './tidyLayout';

const CLASS = 'worldAddSection';
const RADIUS = 9;
/** What a press reaches: 24 pixels across at full zoom (WCAG 2.5.8). */
const REACH = 12;
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Take every "+" off the workspace. */
export function clearAddButtons(workspace: Blockly.WorkspaceSvg): void {
  workspace
    .getCanvas()
    .querySelectorAll(`.${CLASS}`)
    .forEach(node => node.remove());
}

/** One press target on the canvas: a button to the keyboard and the pointer. */
function pressable(
  group: SVGGElement,
  label: string,
  y: number,
  onPress: (y: number, clientX: number, clientY: number) => void,
): void {
  group.setAttribute('class', CLASS);
  group.setAttribute('role', 'button');
  group.setAttribute('aria-label', label);
  // In the Tab order: Blockly's own arrow-key walk visits blocks only.
  group.setAttribute('tabindex', '0');
  group.style.cursor = 'pointer';
  // Off Blockly's gesture handling: a press here is not the start of a
  // pan, and not a click on the workspace that would close the menu.
  group.addEventListener('pointerdown', event => event.stopPropagation());
  group.addEventListener('click', event => {
    event.stopPropagation();
    onPress(y, event.clientX, event.clientY);
  });
  // Kept from Blockly's shortcuts, which would act on the workspace.
  group.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const box = group.getBoundingClientRect();
      onPress(y, box.left + box.width / 2, box.bottom);
    }
  });
}

/**
 * Put a "+" at each of `centers` (workspace y), down the column's left edge.
 *
 * `onPress` hears which gap — its y — and where on the screen the press was,
 * for the menu to open beside it.
 */
export function drawAddButtons(
  workspace: Blockly.WorkspaceSvg,
  centers: readonly number[],
  onPress: (y: number, clientX: number, clientY: number) => void,
): void {
  clearAddButtons(workspace);
  const canvas = workspace.getCanvas();
  for (const y of centers) {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('transform', `translate(${COLUMN_X - 4}, ${y})`);
    pressable(group, 'Handle a new event here', y, onPress);
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('r', String(RADIUS));
    circle.setAttribute('fill', 'var(--background-neutral-primary, #fff)');
    circle.setAttribute('stroke', 'var(--borders-neutral-strong, #9aa0a6)');
    circle.setAttribute('stroke-width', '1.5');
    const plus = document.createElementNS(SVG_NS, 'path');
    plus.setAttribute('d', 'M -4 0 H 4 M 0 -4 V 4');
    plus.setAttribute('stroke', 'var(--text-neutral-secondary, #5b5f66)');
    plus.setAttribute('stroke-width', '1.8');
    plus.setAttribute('stroke-linecap', 'round');
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = 'Handle a new event here';
    const reach = document.createElementNS(SVG_NS, 'circle');
    reach.setAttribute('r', String(REACH));
    reach.setAttribute('fill', 'transparent');
    group.append(title, reach, circle, plus);
    canvas.appendChild(group);
  }
}

/** The box's size: about an event's, empty. */
const BOX = {width: 150, height: 40};

/**
 * An empty block's outline, `width` by `height`, with the dimple in its foot
 * that the renderer draws under any block another can follow.
 */
function blockOutline(
  workspace: Blockly.WorkspaceSvg,
  width: number,
  height: number,
): string {
  const c = workspace.getRenderer().getConstants();
  const r = c.CORNER_RADIUS;
  const notch = c.NOTCH as {pathRight?: string} | undefined;
  const dimple = notch?.pathRight ?? '';
  return (
    `M ${r} 0 H ${width - r} a ${r} ${r} 0 0 1 ${r} ${r}` +
    ` V ${height - r} a ${r} ${r} 0 0 1 ${-r} ${r}` +
    ` H ${c.NOTCH_OFFSET_LEFT + c.NOTCH_WIDTH} ${dimple}` +
    ` H ${r} a ${r} ${r} 0 0 1 ${-r} ${-r} V ${r}` +
    ` a ${r} ${r} 0 0 1 ${r} ${-r} Z`
  );
}

/**
 * A dashed outline of an empty block saying "+ Add Event", its top at `y`
 * (workspace y) on the column's left edge. A press opens the same list a
 * "+" does, and the event picked is added where the outline is.
 *
 * The words are HTML in a `foreignObject`, so the "+" is the lab's icon font
 * and the words the lab's type, as on any other button.
 */
export function drawAddEventBox(
  workspace: Blockly.WorkspaceSvg,
  y: number,
  onPress: (y: number, clientX: number, clientY: number) => void,
): void {
  clearAddButtons(workspace);
  const {width, height} = BOX;
  const group = document.createElementNS(SVG_NS, 'g');
  group.setAttribute('transform', `translate(${COLUMN_X}, ${y})`);
  pressable(group, 'Add Event', y, onPress);
  const outline = document.createElementNS(SVG_NS, 'path');
  outline.setAttribute('class', styles.addEventOutline);
  outline.setAttribute('d', blockOutline(workspace, width, height));
  const holder = document.createElementNS(SVG_NS, 'foreignObject');
  holder.setAttribute('width', String(width));
  holder.setAttribute('height', String(height));
  const words = document.createElement('div');
  words.className = styles.addEventWords;
  words.setAttribute('aria-hidden', 'true');
  const icon = document.createElement('i');
  icon.className = 'fa-solid fa-plus';
  words.append(icon, 'Add Event');
  holder.append(words);
  group.append(outline, holder);
  workspace.getCanvas().appendChild(group);
}
