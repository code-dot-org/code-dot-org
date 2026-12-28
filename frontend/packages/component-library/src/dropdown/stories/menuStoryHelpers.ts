import {expect, waitFor} from 'storybook/test';

import dropdownStyles from '../customDropdown.module.scss';

type PointerState = 'hover' | 'active';

const POINTER = /:(hover|active)(?![\w-])/;
const POINTER_ALL = /:(hover|active)(?![\w-])/g;

// The selectors of each rule already copied, so pinning a second element adds only its own.
const copied = new WeakMap<CSSStyleRule, Set<string>>();

// Splits a selector list at the commas outside parentheses and brackets.
function splitSelectorList(list: string): string[] {
  const selectors: string[] = [];
  let depth = 0;
  let start = 0;
  Array.from(list).forEach((char, i) => {
    if ('(['.includes(char)) depth++;
    else if (')]'.includes(char)) depth--;
    else if (char === ',' && depth === 0) {
      selectors.push(list.slice(start, i).trim());
      start = i + 1;
    }
  });
  selectors.push(list.slice(start).trim());
  return selectors;
}

const PSEUDO_ELEMENT_ALL = /::?(before|after)(?![\w-])/g;

// Matched without its pseudo-elements, which element.matches() never matches.
const matchesUnderPointer = (elements: Element[], selector: string) => {
  const stripped = selector
    .replace(POINTER_ALL, '')
    .replace(PSEUDO_ELEMENT_ALL, '');
  try {
    return elements.some(element => element.matches(stripped));
  } catch {
    return false;
  }
};

function copyRules(
  parent: CSSStyleSheet | CSSGroupingRule,
  elements: Element[],
) {
  const rules = Array.from(parent.cssRules);
  // Backwards, so an insert does not shift the rules still to visit.
  for (let i = rules.length - 1; i >= 0; i--) {
    const rule = rules[i];
    // Style rule first: Firefox and Safari make CSSStyleRule a CSSGroupingRule.
    if (!(rule instanceof CSSStyleRule)) {
      if (rule instanceof CSSGroupingRule) copyRules(rule, elements);
      continue;
    }
    const done = copied.get(rule) ?? new Set<string>();
    const selectors = splitSelectorList(rule.selectorText).filter(
      selector =>
        !done.has(selector) &&
        POINTER.test(selector) &&
        matchesUnderPointer(elements, selector),
    );
    if (selectors.length > 0) {
      selectors.forEach(selector => done.add(selector));
      copied.set(rule, done);
      const pinned = selectors.map(selector =>
        selector.replace(POINTER_ALL, '[data-pseudo-$1]'),
      );
      parent.insertRule(`${pinned.join(', ')} {${rule.style.cssText}}`, i + 1);
    }
  }
}

// Copies each :hover and :active rule that reaches the dropdown onto data-pseudo-* attributes at equal specificity, then sets them on the element and its ancestors up to the dropdown root, as a real pointer would; pressing also hovers, so pass both.
export function pinPointer(element: Element, states: PointerState[]) {
  const root = element.closest('[data-dropdown-root]') ?? element;
  const reached = [root, ...Array.from(root.querySelectorAll('*'))];
  Array.from(document.styleSheets).forEach(sheet => {
    try {
      copyRules(sheet, reached);
    } catch {
      // A cross-origin sheet (web fonts) does not expose its rules.
    }
  });
  for (let node: Element | null = element; node; node = node.parentElement) {
    const target = node;
    states.forEach(state => target.setAttribute(`data-pseudo-${state}`, ''));
    if (node === root) break;
  }
}

// A click event, not a mousedown, so it does not close the menus already open.
export function openMenus(container: Element) {
  container
    .querySelectorAll<HTMLElement>('[data-dropdown-root]')
    .forEach(root => {
      if (!root.classList.contains(dropdownStyles.open)) {
        root.querySelector<HTMLElement>('[data-toggle="dropdown"]')?.click();
      }
    });
}

export const rootNamed = (container: Element, name: string) => {
  const root = container.querySelector<HTMLElement>(`#${name}-dropdown`);
  if (!root) throw new Error(`No dropdown named ${name}`);
  return root;
};

export const triggerOf = (root: Element) =>
  root.querySelector<HTMLElement>('[data-toggle="dropdown"]') as HTMLElement;

export const menuOf = (root: Element) =>
  root.querySelector<HTMLElement>(
    `.${dropdownStyles.dropdownMenuContainer}`,
  ) as HTMLElement;

export const rowsOf = (root: Element) =>
  Array.from(menuOf(root).querySelectorAll<HTMLLIElement>('li'));

// A custom property computes to its value with every var() resolved, under the element's data-brand and data-theme.
export const token = (name: string, element: Element = document.body) => {
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  if (!value) throw new Error(`${name} does not resolve`);
  return value;
};

export const rem = (value: number) =>
  `${value * parseFloat(getComputedStyle(document.documentElement).fontSize)}px`;

export const style = (element: Element) => getComputedStyle(element);

// Triggers and rows transition their colours, and the brand decorator retokens the page after mount.
export const settled = (element: Element | null, css: Record<string, string>) =>
  waitFor(() => expect(element).toHaveStyle(css));

// The brand decorator sets data-brand in an effect, which can land after play starts; a token read earlier resolves to the default brand.
export const decorated = (globals: {brand?: string}) =>
  waitFor(() =>
    expect(document.documentElement).toHaveAttribute(
      'data-brand',
      globals.brand,
    ),
  );
