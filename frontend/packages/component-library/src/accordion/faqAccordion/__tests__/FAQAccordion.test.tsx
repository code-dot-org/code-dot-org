import {fireEvent, render, screen} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

import * as faqAccordionEntry from '../index';
import {FAQAccordion, FAQAccordionProps} from '../index';

const mockFAQItems: FAQAccordionProps['items'] = [
  {
    id: 'what-is-code-org',
    label: 'What is Code.org?',
    questionString: 'What is Code.org?',
    content: 'Code.org is a nonprofit organization.',
    answerString: 'Code.org is a nonprofit organization.',
  },
  {
    id: 'how-can-i-start-learning',
    label: 'How can I start learning?',
    questionString: 'How can I start learning?',
    content: 'You can start with free courses on our website.',
    answerString: 'You can start with free courses on our website.',
  },
  {
    id: 'is-the-curriculum-free',
    label: 'Is the curriculum free?',
    questionString: 'Is the curriculum free?',
    content: 'Yes! All curriculum materials are free to use.',
    answerString: 'Yes! All curriculum materials are free to use.',
  },
];

describe('FAQAccordion Component', () => {
  it('renders the FAQAccordion component with all questions', () => {
    render(<FAQAccordion items={mockFAQItems} />);

    mockFAQItems.forEach(({label}) => {
      expect(screen.getByText(`${label}`)).toBeInTheDocument();
    });
  });

  it('renders each question as a level-3 heading', () => {
    render(<FAQAccordion items={mockFAQItems} />);

    expect(
      screen
        .getAllByRole('heading', {level: 3})
        .map(({textContent}) => textContent),
    ).toEqual(mockFAQItems.map(({label}) => label));
  });

  it('opens an answer from its question', () => {
    render(<FAQAccordion items={mockFAQItems} />);

    const question = screen.getByRole('button', {name: 'What is Code.org?'});
    expect(
      screen.getByText('Code.org is a nonprofit organization.'),
    ).not.toBeVisible();

    fireEvent.click(question);
    expect(question).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByText('Code.org is a nonprofit organization.'),
    ).toBeVisible();
    expect(screen.getByRole('region')).toHaveAccessibleName(
      'What is Code.org?',
    );
  });

  it('renders the FAQPage JSON-LD script as the root next sibling', () => {
    render(
      <FAQAccordion
        items={mockFAQItems}
        className="faq"
        data-testid="faq-root"
      />,
    );

    const root = screen.getByTestId('faq-root');
    expect(root).toHaveClass('faq');
    const script = root.nextElementSibling;
    expect(script?.tagName).toBe('SCRIPT');
    expect(script).toHaveAttribute('type', 'application/ld+json');

    const data = JSON.parse(script?.textContent ?? '');
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('FAQPage');
    expect(data.mainEntity).toEqual(
      mockFAQItems.map(({questionString, answerString}) => ({
        '@type': 'Question',
        name: questionString,
        acceptedAnswer: {'@type': 'Answer', text: answerString},
      })),
    );
  });

  it('exports the faqAccordion entry under its documented path', () => {
    const {exports} = JSON.parse(
      readFileSync(resolve(__dirname, '../../../../package.json'), 'utf8'),
    );

    expect(exports['./accordion/faqAccordion']).toBeDefined();
    expect(exports['./accordrion/faqAccordion']).toBeUndefined();
  });

  it('exports the wrapper under its plain name only', () => {
    expect(Object.keys(faqAccordionEntry).sort()).toEqual([
      'FAQAccordion',
      'default',
    ]);
    expect(faqAccordionEntry.default).toBe(FAQAccordion);
  });
});
