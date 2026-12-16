import {collapseClasses} from '@mui/material';
import {createTheme} from '@mui/material/styles';
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';

import * as accordionEntry from './../index';
import {Accordion, AccordionProps} from './../index';

const mockAccordionItems: AccordionProps['items'] = [
  {
    id: 'first',
    label: 'First Accordion',
    content: 'This is the first accordion content.',
  },
  {
    id: 'second',
    label: 'Second Accordion',
    content: 'This is the second accordion content.',
  },
  {
    id: 'third',
    label: 'Third Accordion',
    content: 'This is the third accordion content.',
  },
];

const getSummary = (name: string) => screen.getByRole('button', {name});

describe('Accordion Component', () => {
  it('renders all accordion items', () => {
    render(<Accordion items={mockAccordionItems} />);

    mockAccordionItems.forEach(({label}) => {
      expect(screen.getByText(`${label}`)).toBeVisible();
    });
  });

  it('should not show content initially', () => {
    render(<Accordion items={mockAccordionItems} />);

    mockAccordionItems.forEach(({content}) => {
      expect(screen.getByText(`${content}`)).toBeInTheDocument();
      expect(screen.getByText(`${content}`)).not.toBeVisible();
    });
  });

  it('should expand and collapse the accordion items', async () => {
    render(<Accordion items={mockAccordionItems} />);

    const firstAccordion = screen.getByText('First Accordion');
    expect(
      screen.getByText('This is the first accordion content.'),
    ).not.toBeVisible();

    fireEvent.click(firstAccordion);
    expect(
      screen.getByText('This is the first accordion content.'),
    ).toBeVisible();

    fireEvent.click(firstAccordion);
    await waitFor(() =>
      expect(
        screen.getByText('This is the first accordion content.'),
      ).not.toBeVisible(),
    );
  });

  it('should allow multiple accordions to be opened separately', () => {
    render(<Accordion items={mockAccordionItems} />);

    fireEvent.click(screen.getByText('First Accordion'));
    expect(
      screen.getByText('This is the first accordion content.'),
    ).toBeVisible();

    fireEvent.click(screen.getByText('Second Accordion'));
    expect(
      screen.getByText('This is the second accordion content.'),
    ).toBeVisible();
    expect(
      screen.getByText('This is the first accordion content.'),
    ).toBeVisible();
    expect(getSummary('First Accordion')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(getSummary('Third Accordion')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('should render rich content correctly', () => {
    const richContentItems: AccordionProps['items'] = [
      {
        id: 'rich-text',
        label: 'Rich Content',
        content: (
          <p>
            This is <strong>bold</strong> text inside the accordion.
          </p>
        ),
      },
    ];

    render(<Accordion items={richContentItems} />);

    fireEvent.click(screen.getByText('Rich Content'));

    expect(screen.getByText(/This is/i)).toBeVisible();
    expect(screen.getByText(/text inside the accordion/i)).toBeVisible();
    expect(screen.getByText('bold')).toBeVisible();
  });

  it('renders a ReactNode label as given, inside the summary button', () => {
    render(
      <Accordion
        items={[
          {
            id: 'node-label',
            label: <span>Node label</span>,
            content: 'Node content',
          },
        ]}
      />,
    );

    fireEvent.click(getSummary('Node label'));
    expect(screen.getByText('Node content')).toBeVisible();
  });

  it('renders each summary as a button named by its label, collapsed', () => {
    render(<Accordion items={mockAccordionItems} />);

    const summaries = screen.getAllByRole('button');
    expect(summaries).toHaveLength(mockAccordionItems.length);
    mockAccordionItems.forEach(({label}) => {
      const summary = getSummary(label as string);
      expect(summary).toHaveAttribute('type', 'button');
      expect(summary).toHaveAttribute('aria-expanded', 'false');
    });

    fireEvent.click(getSummary('Second Accordion'));
    expect(getSummary('Second Accordion')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('toggles an item with Enter and with Space', async () => {
    const user = userEvent.setup();
    render(<Accordion items={mockAccordionItems} />);

    const summary = getSummary('First Accordion');
    summary.focus();

    await user.keyboard('{Enter}');
    expect(summary).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByText('This is the first accordion content.'),
    ).toBeVisible();

    await user.keyboard(' ');
    expect(summary).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() =>
      expect(
        screen.getByText('This is the first accordion content.'),
      ).not.toBeVisible(),
    );
  });

  it('animates each panel over the height-based duration MUI computes', () => {
    const panelHeight = 100;
    const duration =
      createTheme().transitions.getAutoHeightDuration(panelHeight);
    // jsdom lays nothing out; at 0px MUI computes a zero duration.
    const clientHeight = vi
      .spyOn(Element.prototype, 'clientHeight', 'get')
      .mockReturnValue(panelHeight);
    vi.useFakeTimers();

    try {
      render(<Accordion items={mockAccordionItems} />);
      const summary = getSummary('First Accordion');
      const content = screen.getByText('This is the first accordion content.');
      const collapse = content.closest<HTMLElement>(
        `.${collapseClasses.root}`,
      )!;
      expect(duration).toBeGreaterThan(0);

      fireEvent.click(summary);
      expect(summary).toHaveAttribute('aria-expanded', 'true');
      expect(content).toBeVisible();
      expect(collapse.style.transitionDuration).toBe(`${duration}ms`);
      expect(collapse.style.height).toBe(`${panelHeight}px`);
      act(() => vi.advanceTimersByTime(duration));
      expect(collapse).toHaveClass(collapseClasses.entered);
      expect(collapse.style.height).toBe('auto');

      fireEvent.click(summary);
      expect(summary).toHaveAttribute('aria-expanded', 'false');
      expect(collapse.style.transitionDuration).toBe(`${duration}ms`);
      expect(collapse.style.height).toBe('0px');
      act(() => vi.advanceTimersByTime(duration - 1));
      expect(content).toBeVisible();
      act(() => vi.advanceTimersByTime(1));
      expect(content).not.toBeVisible();
    } finally {
      vi.useRealTimers();
      clientHeight.mockRestore();
    }
  });

  it('opens and closes at once under prefers-reduced-motion: reduce', async () => {
    const clientHeight = vi
      .spyOn(Element.prototype, 'clientHeight', 'get')
      .mockReturnValue(100);
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));

    try {
      render(<Accordion items={mockAccordionItems} />);
      const summary = getSummary('First Accordion');
      const content = screen.getByText('This is the first accordion content.');
      const collapse = content.closest<HTMLElement>(
        `.${collapseClasses.root}`,
      )!;

      fireEvent.click(summary);
      expect(collapse.style.transitionDuration).toBe('0ms');
      await waitFor(() =>
        expect(collapse).toHaveClass(collapseClasses.entered),
      );

      fireEvent.click(summary);
      expect(collapse.style.transitionDuration).toBe('0ms');
      await waitFor(() => expect(content).not.toBeVisible());
    } finally {
      vi.unstubAllGlobals();
      clientHeight.mockRestore();
    }
  });

  it('stops Tab once per item and skips links in closed content', async () => {
    const user = userEvent.setup();
    render(
      <Accordion
        items={[
          {
            id: 'with-link',
            label: 'With link',
            content: <a href="#target">Hidden link</a>,
          },
          {id: 'plain', label: 'Plain', content: 'Plain content'},
        ]}
      />,
    );

    await user.tab();
    expect(getSummary('With link')).toHaveFocus();
    await user.tab();
    expect(getSummary('Plain')).toHaveFocus();
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  it('reaches a link in open content with Tab', async () => {
    const user = userEvent.setup();
    render(
      <Accordion
        items={[
          {
            id: 'with-link',
            label: 'With link',
            content: <a href="#target">Shown link</a>,
          },
          {id: 'plain', label: 'Plain', content: 'Plain content'},
        ]}
      />,
    );

    await user.click(getSummary('With link'));
    await user.tab();
    expect(screen.getByRole('link', {name: 'Shown link'})).toHaveFocus();
    await user.tab();
    expect(getSummary('Plain')).toHaveFocus();
  });

  it('puts each summary alone in a level-3 heading named by its label', () => {
    render(<Accordion items={mockAccordionItems} />);

    const headings = screen.getAllByRole('heading');
    expect(headings).toHaveLength(mockAccordionItems.length);
    mockAccordionItems.forEach(({label}, index) => {
      const heading = headings[index];
      expect(heading.tagName).toBe('H3');
      expect(heading).toHaveAccessibleName(label as string);
      expect(Array.from(heading.children)).toEqual([
        getSummary(label as string),
      ]);
    });
  });

  it('names the heading from a ReactNode label', () => {
    render(
      <Accordion
        items={[
          {
            id: 'node-label',
            label: (
              <span>
                Unit 3: <em>Loops</em>
              </span>
            ),
            content: 'Node content',
          },
        ]}
      />,
    );

    expect(
      screen.getByRole('heading', {level: 3, name: 'Unit 3: Loops'}),
    ).toContainElement(getSummary('Unit 3: Loops'));
  });

  it('makes each panel a region labelled by its summary', () => {
    render(<Accordion items={mockAccordionItems} />);

    const regions = screen.getAllByRole('region', {hidden: true});
    expect(regions).toHaveLength(mockAccordionItems.length);
    mockAccordionItems.forEach(({label, content}, index) => {
      const summary = getSummary(label as string);
      expect(summary).toHaveAttribute('aria-controls', regions[index].id);
      expect(regions[index]).toHaveAttribute('aria-labelledby', summary.id);
      expect(regions[index]).toHaveTextContent(content as string);
    });
  });

  it('exposes only open panels as regions, named by their labels', async () => {
    render(<Accordion items={mockAccordionItems} />);

    expect(screen.queryByRole('region')).not.toBeInTheDocument();

    fireEvent.click(getSummary('First Accordion'));
    fireEvent.click(getSummary('Third Accordion'));
    const open = screen.getAllByRole('region');
    expect(open).toHaveLength(2);
    expect(open[0]).toHaveAccessibleName('First Accordion');
    expect(open[1]).toHaveAccessibleName('Third Accordion');

    fireEvent.click(getSummary('First Accordion'));
    await waitFor(() =>
      expect(
        screen.queryByRole('region', {name: 'First Accordion'}),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('region')).toHaveAccessibleName('Third Accordion');
  });

  it('names the region from a ReactNode label', () => {
    render(
      <Accordion
        items={[
          {
            id: 'node-label',
            label: (
              <span>
                Unit 3: <em>Loops</em>
              </span>
            ),
            content: 'Node content',
          },
        ]}
      />,
    );

    fireEvent.click(getSummary('Unit 3: Loops'));
    expect(
      screen.getByRole('region', {name: 'Unit 3: Loops'}),
    ).toContainElement(screen.getByText('Node content'));
  });

  it('keeps ids unique across accordions that share item ids', () => {
    const {container} = render(
      <>
        <Accordion id="root-a" items={mockAccordionItems} />
        <Accordion id="root-b" items={mockAccordionItems} />
      </>,
    );

    const ids = Array.from(container.querySelectorAll('[id]')).map(
      element => element.id,
    );
    expect(ids).toHaveLength(2 + 2 * 2 * mockAccordionItems.length);
    expect(new Set(ids).size).toBe(ids.length);
    mockAccordionItems.forEach(({id}) => {
      expect(ids.filter(domId => domId.includes(id))).toEqual([]);
    });
    screen.getAllByRole('button').forEach(summary => {
      const panel = document.getElementById(
        summary.getAttribute('aria-controls')!,
      );
      expect(panel).toHaveAttribute('role', 'region');
      expect(panel).toHaveAttribute('aria-labelledby', summary.id);
    });
  });

  it('hides the chevron from assistive technology', () => {
    render(<Accordion items={mockAccordionItems} />);

    const summary = getSummary('First Accordion');
    expect(summary).toHaveAccessibleName('First Accordion');
    expect(within(summary).getByTestId('font-awesome-v6-icon')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('puts no <p> inside the summary button for a string label', () => {
    render(<Accordion items={mockAccordionItems} />);

    expect(
      getSummary('First Accordion').querySelector('p'),
    ).not.toBeInTheDocument();
  });

  it('renders a string content as a paragraph', () => {
    render(<Accordion items={mockAccordionItems} />);

    expect(
      screen.getByText('This is the first accordion content.').tagName,
    ).toBe('P');
  });

  it('applies className, id, data-* and style to the root', () => {
    render(
      <Accordion
        items={mockAccordionItems}
        className="consumer-class"
        id="consumer-id"
        data-testid="accordion-root"
        style={{marginTop: '12px'}}
        aria-label="Course questions"
      />,
    );

    const root = screen.getByTestId('accordion-root');
    expect(root).toHaveClass('consumer-class');
    expect(root).toHaveAttribute('id', 'consumer-id');
    expect(root).toHaveAttribute('aria-label', 'Course questions');
    expect(root).toHaveStyle({marginTop: '12px'});
    expect(within(root).getAllByRole('button')).toHaveLength(3);
  });

  it('renders in place and leaves no global listener or body state', () => {
    // React registers its document listener on the first render in a document.
    render(<div />);
    const spies = [document, window].flatMap(target => [
      vi.spyOn(target, 'addEventListener'),
      vi.spyOn(target, 'removeEventListener'),
    ]);
    const bodyStyle = document.body.getAttribute('style');

    try {
      const {container} = render(<Accordion items={mockAccordionItems} />);
      fireEvent.click(getSummary('First Accordion'));
      getSummary('Second Accordion').focus();

      expect(
        within(container).getByText('This is the first accordion content.'),
      ).toBeVisible();
      expect(document.body.getAttribute('style')).toBe(bodyStyle);
      expect(document.querySelectorAll('[aria-hidden="true"]')).toHaveLength(
        mockAccordionItems.length,
      );
      // React's development build adds and removes a window 'error' listener per event.
      for (const [added, removed] of [spies.slice(0, 2), spies.slice(2)]) {
        expect(removed.mock.calls).toEqual(added.mock.calls);
      }
    } finally {
      spies.forEach(spy => spy.mockRestore());
    }
  });

  it('exports the wrappers under their plain names only', () => {
    expect(Object.keys(accordionEntry).sort()).toEqual([
      'Accordion',
      'FAQAccordion',
      'default',
    ]);
    expect(accordionEntry.default).toBe(Accordion);
  });
});
