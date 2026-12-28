import {within} from '@testing-library/react';

type Attributes = Record<string, string>;

export interface MenuContract {
  root: Attributes;
  trigger: Attributes;
  triggerName: string;
  triggerContent: string[];
  focusable: boolean;
  text: string | null;
  rows: {control: Record<string, string | boolean>; parts: string[]}[];
  actions: (string | null)[];
}

const attributes = (element: Element, skip: string[] = []): Attributes =>
  Object.fromEntries(
    [...element.attributes]
      .filter(attribute => ![...skip, 'class'].includes(attribute.name))
      .map(attribute => [attribute.name, attribute.value]),
  );

// An icon by its Font Awesome classes and title; anything else by tag and text.
const part = (element: Element) => {
  if (element.tagName !== 'I') {
    return `${element.tagName}|${element.textContent}`;
  }
  const classes = [...element.classList]
    .filter(name => name.startsWith('fa-'))
    .map(name => `.${name}`)
    .join('');
  const title = element.getAttribute('title');
  return `I${classes}${title ? `[${title}]` : ''}`;
};

/**
 * What a menu dropdown renders that consumers, app code and UI tests reach:
 * ids, attributes, accessible names, content order and the rows. Class names
 * are left out. So is the root's `aria-describedby`, which the legacy
 * component copied there and the wrapper drops (a fixed defect).
 */
export const menuContract = (container: HTMLElement): MenuContract => {
  const root = container.querySelector('[data-dropdown-root]') as HTMLElement;
  const trigger = root.querySelector(
    '[data-toggle="dropdown"]',
  ) as HTMLButtonElement;
  const menu = root.querySelector(
    '[class~="dropdownMenuContainer"]',
  ) as HTMLElement;
  let triggerName = '';
  within(root).getAllByRole('button', {
    hidden: true,
    name: (name, element) => {
      if (element === trigger) triggerName = name;
      return true;
    },
  });
  return {
    root: attributes(root, ['aria-describedby']),
    trigger: {tag: trigger.tagName, ...attributes(trigger)},
    triggerName,
    triggerContent: [...trigger.children].map(part),
    focusable: trigger.tabIndex >= 0 && !trigger.disabled,
    text: root.textContent,
    rows: [...menu.querySelectorAll('li')].map(row => {
      const control = row.querySelector('button, input') as HTMLInputElement;
      const isCheckbox = control.type === 'checkbox';
      return {
        control: {
          tag: control.tagName,
          ...attributes(control),
          ...(isCheckbox ? {checked: control.checked} : {}),
        },
        parts: [
          ...(isCheckbox ? (row.firstElementChild as Element) : control)
            .children,
        ].map(part),
      };
    }),
    actions: [...menu.querySelectorAll(':scope > div button')].map(
      button => button.textContent,
    ),
  };
};
