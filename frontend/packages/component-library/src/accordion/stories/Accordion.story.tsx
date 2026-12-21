import {
  accordionClasses,
  accordionSummaryClasses,
  collapseClasses,
} from '@mui/material';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {within, expect, userEvent, waitFor} from 'storybook/test';

import {Accordion} from '../index';

import styles from './accordionStories.module.scss';

export default {
  title: 'DesignSystem/Accordion/Accordion',
  component: Accordion,
} as Meta;

type Story = StoryObj<typeof Accordion>;

//
// STORIES
//

const playGroundItems = [
  {
    id: 'introduction',
    label: 'Introduction to Code.org',
    content:
      'Code.org is a nonprofit dedicated to expanding access to computer science in schools.',
  },
  {
    id: 'learning-resources',
    label: 'Learning Resources Available',
    content:
      'Code.org offers free online courses, Hour of Code activities, and professional learning programs.',
  },
  {
    id: 'curriculum-access',
    label: 'Is the Curriculum Free?',
    content:
      'Yes! Code.org provides free curriculum and tools for teachers worldwide.',
  },
];

export const Playground: Story = {
  args: {
    items: playGroundItems,
  },
};

export const WithRichContent: Story = {
  args: {
    items: [
      {
        id: 'coding-beginners',
        label: 'Getting Started with Coding',
        content: (
          <p>
            Start with the <strong>Hour of Code</strong> activities, designed
            for complete beginners.
          </p>
        ),
      },
      {
        id: 'teacher-resources',
        label: 'Resources for Teachers',
        content: (
          <ul>
            <li>Free curriculum</li>
            <li>Lesson plans</li>
            <li>Workshops & webinars</li>
          </ul>
        ),
      },
      {
        id: 'student-engagement',
        label: 'How to Engage Students?',
        content: (
          <p>
            Use interactive <strong>block-based coding</strong> and real-world
            projects to make learning fun.
          </p>
        ),
      },
    ],
  },
};

export const MultipleAccordions: Story = {
  args: {
    items: [
      {
        id: 'first-accordion',
        label: 'First Accordion',
        content: 'This is the first accordion content.',
      },
      {
        id: 'second-accordion',
        label: 'Second Accordion',
        content: 'This is the second accordion content.',
      },
      {
        id: 'third-accordion',
        label: 'Third Accordion',
        content: 'This is the third accordion content.',
      },
    ],
  },
};
MultipleAccordions.play = async ({canvasElement}) => {
  const canvas = within(canvasElement);
  const labels = ['First Accordion', 'Second Accordion', 'Third Accordion'];

  for (const label of labels) {
    const labelElement = await canvas.findByText(label);
    expect(labelElement).toBeInTheDocument();
  }
};

const itemOf = (summary: HTMLElement) =>
  summary.closest<HTMLElement>(`.${accordionClasses.root}`)!;
const iconWrapperOf = (summary: HTMLElement) =>
  summary.querySelector<HTMLElement>(
    `.${accordionSummaryClasses.expandIconWrapper}`,
  )!;
const collapseOf = (summary: HTMLElement) =>
  itemOf(summary).querySelector<HTMLElement>(`.${collapseClasses.root}`)!;

const STRING_CONTENT =
  'Code.org offers free online courses, Hour of Code activities, and professional learning programs.';
const RICH_CONTENT = /designed for complete beginners/;

export const ExpandedLightAndDark: Story = {
  args: {
    items: [
      {id: 'string-content', label: 'String content', content: STRING_CONTENT},
      {
        id: 'rich-content',
        label: 'Rich content',
        content: (
          <p>
            Start with the <strong>Hour of Code</strong> activities, designed
            for complete beginners.
          </p>
        ),
      },
    ],
  },
  parameters: {
    a11y: {
      config: {
        rules: [
          // The Light and Dark panels repeat one accordion, so their open regions share names.
          {id: 'landmark-unique', enabled: false},
        ],
      },
    },
  },
  render: args => (
    <div className={styles.themes}>
      {['Light', 'Dark'].map(theme => (
        <div key={theme} data-theme={theme} className={styles.themePanel}>
          <Accordion {...args} />
        </div>
      ))}
    </div>
  ),
  play: async ({canvasElement}) => {
    const [light, dark] = Array.from(
      canvasElement.querySelectorAll<HTMLElement>('[data-theme]'),
    );
    // HTMLElement.click() opens an item without leaving the pointer over it.
    within(canvasElement)
      .getAllByRole('button')
      .forEach(summary => summary.click());

    for (const panel of [light, dark]) {
      for (const summary of within(panel).getAllByRole('button')) {
        await waitFor(() =>
          expect(summary).toHaveAttribute('aria-expanded', 'true'),
        );
        // The capture follows the play, so it must not catch a panel mid-animation.
        await waitFor(() =>
          expect(collapseOf(summary)).toHaveClass(collapseClasses.entered),
        );
        expect(collapseOf(summary).style.transitionDuration).toMatch(
          /^[1-9]\d*ms$/,
        );
        expect(getComputedStyle(summary).borderBottom).toMatch(/^1px solid /);
        // The theme flips the chevron with scaleY(-1), not MUI's rotate(180deg).
        await waitFor(() =>
          expect(getComputedStyle(iconWrapperOf(summary)).transform).toBe(
            'matrix(1, 0, 0, -1, 0, 0)',
          ),
        );
      }
      const stringText = within(panel).getByText(STRING_CONTENT);
      const richText = within(panel).getByText(RICH_CONTENT);
      for (const paragraph of [stringText, richText]) {
        expect(paragraph).toBeVisible();
        expect(getComputedStyle(paragraph).padding).toBe('20px');
      }
      expect(getComputedStyle(richText).display).toBe('block');
      expect(getComputedStyle(richText).color).toBe(
        getComputedStyle(stringText).color,
      );
    }
    expect(
      getComputedStyle(within(dark).getByText(RICH_CONTENT)).color,
    ).not.toBe(getComputedStyle(within(light).getByText(RICH_CONTENT)).color);
  },
};

// A play function cannot move the real pointer, so this reads the :hover rules in the page.
const hoverValue = (element: Element, property: string) => {
  const values: string[] = [];
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (
        rule instanceof CSSStyleRule &&
        rule.selectorText.includes(':hover')
      ) {
        const hovered = rule.selectorText.split(',').some(selector => {
          try {
            return element.matches(selector.replace(/:hover/g, ''));
          } catch {
            return false;
          }
        });
        const value = rule.style.getPropertyValue(property);
        if (hovered && value) {
          values.push(value);
        }
      }
      if ('cssRules' in rule) {
        visit((rule as CSSGroupingRule).cssRules);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      visit(sheet.cssRules);
    } catch {
      // A cross-origin sheet (the web fonts) does not expose its rules.
    }
  }
  return values[values.length - 1];
};

export const HoveredSummary: Story = {
  args: {items: playGroundItems},
  play: async ({canvasElement}) => {
    const summary = within(canvasElement).getAllByRole('button')[0];

    expect(hoverValue(summary, 'background')).toBe(
      'var(--background-neutral-secondary)',
    );
    expect(hoverValue(iconWrapperOf(summary), 'color')).toBe(
      'var(--text-neutral-quaternary)',
    );
    // MUI's background-color transition stays off, so hover is instant.
    expect(getComputedStyle(summary).transitionDuration).toBe('0s');
  },
};

export const FocusVisibleSummary: Story = {
  args: {items: playGroundItems},
  play: async ({canvasElement}) => {
    const [first, second] = within(canvasElement).getAllByRole('button');
    for (let i = 0; i < 5 && document.activeElement !== first; i++) {
      await userEvent.tab();
    }

    expect(first).toHaveFocus();
    expect(first).toHaveClass(accordionSummaryClasses.focusVisible);
    const ring = getComputedStyle(itemOf(first));
    expect(ring.outlineStyle).toBe('solid');
    expect(ring.outlineWidth).toBe('2px');
    expect(ring.outlineOffset).toBe('2px');
    expect(getComputedStyle(itemOf(second)).outlineStyle).toBe('none');
    // MUI's palette.action.focus background stays cancelled.
    expect(getComputedStyle(first).backgroundColor).toBe(
      getComputedStyle(second).backgroundColor,
    );
  },
};

export const ReactNodeLabel: Story = {
  args: {
    items: [
      {
        id: 'node-label',
        label: (
          <span>
            Unit 3: <em>Loops</em> with the <code>repeat</code> block
          </span>
        ),
        content: 'A loop runs the blocks inside it again and again.',
      },
      {
        id: 'string-label',
        label: 'A string label',
        content: 'A string label sets its own font.',
      },
    ],
  },
  play: async ({canvasElement}) => {
    const summary = within(canvasElement).getByRole('button', {name: /Unit 3/});
    const root = itemOf(summary).parentElement!;
    const heading = within(canvasElement).getByRole('heading', {
      level: 3,
      name: /Unit 3/,
    });

    expect(heading).toContainElement(summary);
    // MUI's all: unset keeps the UA's h3 margin and bold 1.17em off the item.
    expect(getComputedStyle(heading).margin).toBe('0px');
    // A <button> keeps the UA font unless the theme sets font: inherit.
    for (const element of [heading, summary]) {
      for (const property of [
        'fontFamily',
        'fontSize',
        'fontWeight',
        'lineHeight',
      ] as const) {
        expect(getComputedStyle(element)[property]).toBe(
          getComputedStyle(root)[property],
        );
      }
    }
  },
};

export const WrappingLabel: Story = {
  args: {
    items: [
      {
        id: 'long-label',
        label:
          'What do students need to know before they start Computer Science Discoveries?',
        content:
          'Nothing: the course assumes no prior computer science experience.',
      },
      {id: 'short-label', label: 'Is it free?', content: 'Yes.'},
    ],
  },
  render: args => (
    <div className={styles.narrow}>
      <Accordion {...args} />
    </div>
  ),
  play: async ({canvasElement}) => {
    const [long, short] = within(canvasElement).getAllByRole('button');
    const box = (summary: HTMLElement, className: string) =>
      summary.querySelector(`.${className}`)!.getBoundingClientRect();
    const longLabel = box(long, accordionSummaryClasses.content);
    const shortLabel = box(short, accordionSummaryClasses.content);
    const chevron = box(long, accordionSummaryClasses.expandIconWrapper);

    expect(longLabel.height).toBeGreaterThan(1.5 * shortLabel.height);
    // Centered on the wrapped label: neither stretched to its height nor pinned to its top.
    expect(chevron.height).toBeLessThan(longLabel.height / 1.5);
    expect(
      Math.abs(
        chevron.top +
          chevron.height / 2 -
          (longLabel.top + longLabel.height / 2),
      ),
    ).toBeLessThan(1);
  },
};
