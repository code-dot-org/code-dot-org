import {fireEvent, render, screen, within} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import QuestionBankCard from '@cdo/apps/quiz/builder/QuestionBankPanel/QuestionBankCard';
import {BankQuestion} from '@cdo/apps/quiz/builder/types';

const QUESTION: BankQuestion = {
  id: 9,
  type: 'FreeResponseQuestion',
  questionName: 'Neural Net Activation FR',
  questionTitle: 'Explain the role of an activation function.',
  description: null,
  explanation: null,
  standards: [
    {
      frameworkShortcode: 'csta',
      frameworkName: 'CSTA',
      shortcode: '3B-AP-22',
      description: 'A',
    },
    {
      frameworkShortcode: 'csta',
      frameworkName: 'CSTA',
      shortcode: '3A-DA-11',
      description: 'B',
    },
    {
      frameworkShortcode: 'csta',
      frameworkName: 'CSTA',
      shortcode: '3A-DA-12',
      description: 'C',
    },
  ],
  attachedToOtherQuizzes: true,
  deletable: false,
  usedInPublishedUnit: false,
  page: null,
  attached: false,
};

const ADD_BUTTON = {name: 'Add Neural Net Activation FR to quiz'};

function renderCard(
  props: Partial<React.ComponentProps<typeof QuestionBankCard>> = {}
) {
  const onAddToPage = jest.fn();
  const card = (overrides: typeof props = {}) => (
    <QuestionBankCard
      question={QUESTION}
      isInQuiz={false}
      pageCount={2}
      onAddToPage={onAddToPage}
      {...props}
      {...overrides}
    />
  );
  const {rerender} = render(card());
  return {
    onAddToPage,
    rerenderWith: (overrides: typeof props) => rerender(card(overrides)),
  };
}

const openAddMenu = () => {
  fireEvent.click(screen.getByRole('button', ADD_BUTTON));
  return within(document.getElementById('bank-add-9-dropdown')!);
};

describe('QuestionBankCard', () => {
  it('shows the name and title', () => {
    renderCard();

    expect(screen.getByText('Neural Net Activation FR')).toBeInTheDocument();
    expect(
      screen.getByText('Explain the role of an activation function.')
    ).toBeInTheDocument();
  });

  it('shows the type, two standards and a count of the rest', () => {
    renderCard();

    expect(screen.getByText('Free response')).toBeInTheDocument();
    expect(screen.getByText('3B-AP-22')).toBeInTheDocument();
    expect(screen.getByText('3A-DA-11')).toBeInTheDocument();
    expect(screen.queryByText('3A-DA-12')).not.toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
  });

  it('shows no count when every standard fits', () => {
    renderCard({
      question: {...QUESTION, standards: QUESTION.standards.slice(0, 2)},
    });

    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it('adds to the chosen page', () => {
    const {onAddToPage} = renderCard();

    fireEvent.click(openAddMenu().getByRole('button', {name: 'Add to page 2'}));

    expect(onAddToPage).toHaveBeenCalledWith(2);
  });

  it('adds to a new page after the last', () => {
    const {onAddToPage} = renderCard();

    fireEvent.click(
      openAddMenu().getByRole('button', {name: 'Add to a new page'})
    );

    expect(onAddToPage).toHaveBeenCalledWith(3);
  });

  it('offers only a new page for an empty quiz', () => {
    renderCard({pageCount: 0});

    const menu = openAddMenu();
    expect(
      menu.queryByRole('button', {name: /Add to page/})
    ).not.toBeInTheDocument();
    expect(
      menu.getByRole('button', {name: 'Add to a new page'})
    ).toBeInTheDocument();
  });

  it('shows a disabled check instead of the add menu when in the quiz', () => {
    renderCard({isInQuiz: true});

    expect(screen.queryByRole('button', ADD_BUTTON)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Neural Net Activation FR is in this quiz',
      })
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('turns off the add menu with a reason', () => {
    renderCard({addDisabledReason: 'The quiz is still loading.'});

    const trigger = screen.getByRole('button', ADD_BUTTON);
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    expect(trigger).toHaveAttribute(
      'aria-description',
      'The quiz is still loading.'
    );
  });

  it('ignores a pick from a menu left open after adding was turned off', () => {
    const {onAddToPage, rerenderWith} = renderCard();
    const menu = openAddMenu();
    rerenderWith({addDisabledReason: 'The quiz is still saving.'});

    fireEvent.click(menu.getByRole('button', {name: 'Add to page 1'}));

    expect(onAddToPage).not.toHaveBeenCalled();
  });

  it('moves focus to the check after adding', () => {
    const {rerenderWith} = renderCard();
    fireEvent.click(openAddMenu().getByRole('button', {name: 'Add to page 1'}));
    rerenderWith({isInQuiz: true});

    expect(
      screen.getByRole('button', {
        name: 'Neural Net Activation FR is in this quiz',
      })
    ).toHaveFocus();
  });

  it('leaves focus alone when the card starts in the quiz', () => {
    renderCard({isInQuiz: true});

    expect(
      screen.getByRole('button', {
        name: 'Neural Net Activation FR is in this quiz',
      })
    ).not.toHaveFocus();
  });
});
