export type PseudoState = 'hover' | 'active';

const PSEUDO_STATE = /:(hover|active)(?![\w-])/;

const copied = new WeakMap<CSSStyleSheet, Set<string>>();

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

function copyRules(parent: CSSStyleSheet | CSSGroupingRule, className: string) {
  const rules = Array.from(parent.cssRules);
  // Backwards, so an insert does not shift the rules still to visit.
  for (let i = rules.length - 1; i >= 0; i--) {
    const rule = rules[i];
    // Style rule first: Firefox and Safari make CSSStyleRule a CSSGroupingRule.
    if (!(rule instanceof CSSStyleRule)) {
      if (rule instanceof CSSGroupingRule) copyRules(rule, className);
      continue;
    }
    const forced = splitSelectorList(rule.selectorText)
      .filter(
        selector =>
          selector.includes(`.${className}`) && PSEUDO_STATE.test(selector),
      )
      .map(selector =>
        selector.replace(/:(hover|active)(?![\w-])/g, '[data-pseudo-$1]'),
      );
    if (forced.length > 0) {
      parent.insertRule(`${forced.join(', ')} {${rule.style.cssText}}`, i + 1);
    }
  }
}

/**
 * Copies every `:hover` and `:active` rule whose selector names `className`,
 * with the pseudo-class swapped for a `data-pseudo-hover` or
 * `data-pseudo-active` attribute, so a story can pin those states for a
 * screenshot. Each copy sits right after its original with the same
 * specificity, so the cascade resolves as it would under a real pointer.
 */
export function forcePseudoStates(className: string) {
  Array.from(document.styleSheets).forEach(sheet => {
    const classNames = copied.get(sheet) ?? new Set<string>();
    if (classNames.has(className)) return;
    classNames.add(className);
    copied.set(sheet, classNames);
    try {
      copyRules(sheet, className);
    } catch {
      // A cross-origin sheet (web fonts) does not expose its rules.
    }
  });
}
