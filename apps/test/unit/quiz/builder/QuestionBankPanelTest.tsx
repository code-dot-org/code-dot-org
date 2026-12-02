import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import QuestionBankPanel from '@cdo/apps/quiz/builder/QuestionBankPanel';
import {QuizBuilderQuestion} from '@cdo/apps/quiz/builder/types';
import HttpClient from '@cdo/apps/util/HttpClient';

const STORED: QuizBuilderQuestion = {
  id: 9,
  type: 'FreeResponseQuestion',
  questionName: 'Neural Net Activation FR',
  questionTitle: 'Explain the role of an activation function.',
  description: null,
  explanation: null,
  standards: [
    {frameworkShortcode: 'csta', shortcode: '3B-AP-22', description: 'A'},
    {frameworkShortcode: 'csta', shortcode: '3A-DA-11', description: 'B'},
    {frameworkShortcode: 'csta', shortcode: '3A-DA-12', description: 'C'},
  ],
  attachedToOtherQuizzes: true,
  deletable: false,
  usedInPublishedUnit: false,
};

// As GET /quiz_questions returns it.
const RESULT = {...STORED, page: null, attached: false};

const respondWith = (body: object[]) =>
  jest
    .spyOn(HttpClient, 'get')
    .mockResolvedValue({json: async () => body} as Response);

async function renderPanel(
  props: Partial<React.ComponentProps<typeof QuestionBankPanel>> = {}
) {
  const onAdd = jest.fn();
  render(
    <QuestionBankPanel
      levelId={42}
      quizQuestionIds={new Set()}
      pageCount={2}
      onAdd={onAdd}
      {...props}
    />
  );
  await waitFor(() =>
    expect(screen.queryByText('Loading questions…')).not.toBeInTheDocument()
  );
  return {onAdd};
}

const addMenu = (id: number) =>
  within(document.getElementById(`bank-add-${id}-dropdown`)!);

describe('QuestionBankPanel', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('lists the bank alphabetically on mount', async () => {
    const getSpy = respondWith([RESULT]);
    await renderPanel();

    const url = new URL(getSpy.mock.calls[0][0], 'http://x');
    expect(url.pathname).toBe('/quiz_questions');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      quizLevelId: '42',
      search: '',
      sort: 'name',
      limit: '80',
    });
    expect(screen.getByText('1 result')).toBeInTheDocument();
    expect(screen.getByText('Neural Net Activation FR')).toBeInTheDocument();
    expect(
      screen.getByText('Explain the role of an activation function.')
    ).toBeInTheDocument();
  });

  it('shows the type, two standards and a count of the rest', async () => {
    respondWith([RESULT]);
    await renderPanel();

    expect(screen.getByText('Free response')).toBeInTheDocument();
    expect(screen.getByText('3B-AP-22')).toBeInTheDocument();
    expect(screen.getByText('3A-DA-11')).toBeInTheDocument();
    expect(screen.queryByText('3A-DA-12')).not.toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
  });

  it('searches after a pause in typing', async () => {
    const getSpy = respondWith([RESULT]);
    await renderPanel();

    fireEvent.change(screen.getByLabelText('Search for a question'), {
      target: {value: 'neural'},
    });
    expect(getSpy).toHaveBeenCalledTimes(1);
    act(() => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));
    const url = new URL(getSpy.mock.calls[1][0], 'http://x');
    expect(url.searchParams.get('search')).toBe('neural');
  });

  it('adds the question, without its page or attached flag, to the chosen page', async () => {
    respondWith([RESULT]);
    const {onAdd} = await renderPanel();

    fireEvent.click(
      screen.getByRole('button', {name: 'Add Neural Net Activation FR to quiz'})
    );
    fireEvent.click(addMenu(9).getByRole('button', {name: 'Add to page 2'}));

    expect(onAdd).toHaveBeenCalledWith(STORED, 2);
  });

  it('adds to a new page after the last', async () => {
    respondWith([RESULT]);
    const {onAdd} = await renderPanel();

    fireEvent.click(
      screen.getByRole('button', {name: 'Add Neural Net Activation FR to quiz'})
    );
    fireEvent.click(
      addMenu(9).getByRole('button', {name: 'Add to a new page'})
    );

    expect(onAdd).toHaveBeenCalledWith(STORED, 3);
  });

  it('offers only a new page for an empty quiz', async () => {
    respondWith([RESULT]);
    await renderPanel({pageCount: 0});

    fireEvent.click(
      screen.getByRole('button', {name: 'Add Neural Net Activation FR to quiz'})
    );

    expect(
      addMenu(9).queryByRole('button', {name: /Add to page/})
    ).not.toBeInTheDocument();
    expect(
      addMenu(9).getByRole('button', {name: 'Add to a new page'})
    ).toBeInTheDocument();
  });

  it('marks a question already on the quiz instead of offering to add it', async () => {
    respondWith([RESULT]);
    await renderPanel({quizQuestionIds: new Set([9])});

    expect(
      screen.queryByRole('button', {
        name: 'Add Neural Net Activation FR to quiz',
      })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Neural Net Activation FR is in this quiz',
      })
    ).toBeDisabled();
  });

  it('says so when nothing matches', async () => {
    respondWith([]);
    await renderPanel();

    expect(screen.getByText('No results')).toBeInTheDocument();
  });

  it('shows an error when the search fails', async () => {
    jest.spyOn(HttpClient, 'get').mockRejectedValue(new Error('offline'));
    await renderPanel();

    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
