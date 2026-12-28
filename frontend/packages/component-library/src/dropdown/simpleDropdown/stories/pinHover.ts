const HOVER = /:hover(?![\w-])/;
const HOVER_ALL = /:hover(?![\w-])/g;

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

const matchesHovered = (element: Element, selector: string) => {
  try {
    return element.matches(selector.replace(HOVER_ALL, ''));
  } catch {
    return false;
  }
};

function copyRules(parent: CSSStyleSheet | CSSGroupingRule, element: Element) {
  const rules = Array.from(parent.cssRules);
  // Backwards, so an insert does not shift the rules still to visit.
  for (let i = rules.length - 1; i >= 0; i--) {
    const rule = rules[i];
    // Style rule first: Firefox and Safari make CSSStyleRule a CSSGroupingRule.
    if (!(rule instanceof CSSStyleRule)) {
      if (rule instanceof CSSGroupingRule) copyRules(rule, element);
      continue;
    }
    const done = copied.get(rule) ?? new Set<string>();
    const selectors = splitSelectorList(rule.selectorText).filter(
      selector =>
        !done.has(selector) &&
        HOVER.test(selector) &&
        matchesHovered(element, selector),
    );
    if (selectors.length > 0) {
      selectors.forEach(selector => done.add(selector));
      copied.set(rule, done);
      const pinned = selectors.map(selector =>
        selector.replace(HOVER_ALL, '[data-pseudo-hover]'),
      );
      parent.insertRule(`${pinned.join(', ')} {${rule.style.cssText}}`, i + 1);
    }
  }
}

/**
 * Pins `:hover` on `element` for a screenshot. Every `:hover` rule that would
 * match the element under a real pointer is copied with the pseudo-class
 * swapped for a `data-pseudo-hover` attribute, which the element then gets.
 * Each copy sits right after its original with the same specificity, so the
 * cascade resolves as it would under the pointer. The select's hover rules
 * are emotion classes with no stable name, so rules are matched by element.
 */
export function pinHover(element: Element) {
  Array.from(document.styleSheets).forEach(sheet => {
    try {
      copyRules(sheet, element);
    } catch {
      // A cross-origin sheet (web fonts) does not expose its rules.
    }
  });
  element.setAttribute('data-pseudo-hover', '');
}
