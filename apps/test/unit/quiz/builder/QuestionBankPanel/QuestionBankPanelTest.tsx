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

import {SEARCH_DELAY_MS} from '@cdo/apps/quiz/builder/constants';
import QuestionBankPanel from '@cdo/apps/quiz/builder/QuestionBankPanel';
import {QuizBuilderQuestion} from '@cdo/apps/quiz/builder/types';
import HttpClient, {NetworkError} from '@cdo/apps/util/HttpClient';

const STORED: QuizBuilderQuestion = {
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
  const panel = (refreshKey?: number) => (
    <QuestionBankPanel
      levelId={42}
      quizQuestionIds={new Set()}
      pageCount={2}
      onAdd={onAdd}
      {...props}
      refreshKey={refreshKey ?? props.refreshKey}
    />
  );
  const {rerender} = render(panel());
  await waitFor(() =>
    expect(screen.queryByText('Loading questions…')).not.toBeInTheDocument()
  );
  return {onAdd, setRefreshKey: (key: number) => rerender(panel(key))};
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
    expect(screen.getByRole('status')).toHaveTextContent('1 result');
    expect(screen.getByText('Neural Net Activation FR')).toBeInTheDocument();
    expect(
      screen.getByText('Explain the role of an activation function.')
    ).toBeInTheDocument();
  });

  it('searches after a pause in typing', async () => {
    const getSpy = respondWith([RESULT]);
    await renderPanel();

    fireEvent.change(screen.getByLabelText('Search for a question'), {
      target: {value: 'neural'},
    });
    expect(getSpy).toHaveBeenCalledTimes(1);
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS);
    });

    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));
    const url = new URL(getSpy.mock.calls[1][0], 'http://x');
    expect(url.searchParams.get('search')).toBe('neural');
  });

  it('asks for 3 characters instead of sending a shorter search', async () => {
    const getSpy = respondWith([RESULT]);
    await renderPanel();

    fireEvent.change(screen.getByLabelText('Search for a question'), {
      target: {value: ' ne '},
    });
    act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS);
    });

    expect(getSpy).toHaveBeenCalledTimes(1);
    const hint = 'Type at least 3 characters to search.';
    expect(screen.getByRole('note')).toHaveTextContent(hint);
    expect(screen.getByRole('status')).toHaveTextContent(hint);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', {name: 'No results'})
    ).not.toBeInTheDocument();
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

  it('refetches when the refresh key changes', async () => {
    const getSpy = respondWith([RESULT]);
    const {setRefreshKey} = await renderPanel({refreshKey: 0});
    getSpy.mockResolvedValue({json: async () => []} as Response);

    setRefreshKey(1);
    await waitFor(() =>
      expect(
        screen.getByRole('heading', {name: 'No results'})
      ).toBeInTheDocument()
    );

    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('turns off adding while the results reload', async () => {
    const getSpy = respondWith([RESULT]);
    const {setRefreshKey} = await renderPanel({refreshKey: 0});
    getSpy.mockReturnValue(new Promise(() => {}));

    setRefreshKey(1);

    expect(
      screen.getByRole('button', {name: 'Add Neural Net Activation FR to quiz'})
    ).toHaveAttribute(
      'aria-description',
      'The question bank is still loading.'
    );
  });

  it('marks questions already on the quiz', async () => {
    respondWith([RESULT]);
    await renderPanel({quizQuestionIds: new Set([9])});

    expect(
      screen.getByRole('button', {
        name: 'Neural Net Activation FR is in this quiz',
      })
    ).toBeInTheDocument();
  });

  it('shows and announces No results when the bank returns none', async () => {
    respondWith([]);
    await renderPanel();

    expect(
      screen.getByRole('heading', {name: 'No results'})
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('No results');
  });

  it('announces the result count', async () => {
    respondWith([RESULT]);
    await renderPanel();

    expect(screen.getByRole('status')).toHaveTextContent('1 result');
  });

  it('says only the first 80 are shown when the results are full', async () => {
    respondWith(Array.from({length: 80}, (_, i) => ({...RESULT, id: i + 1})));
    await renderPanel();

    const text = 'First 80 results. Search to narrow the list.';
    expect(screen.getByText(text, {selector: 'p'})).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(text);
  });

  it('shows an error when the search fails', async () => {
    jest.spyOn(HttpClient, 'get').mockRejectedValue(new Error('offline'));
    await renderPanel();

    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('drops the error of a search replaced while its message was read', async () => {
    const getSpy = respondWith([RESULT]);
    await renderPanel();
    let finishReading: (body: object) => void = () => {};
    getSpy.mockRejectedValueOnce(
      new NetworkError('500 Internal Server Error', {
        json: () =>
          new Promise(resolve => {
            finishReading = resolve;
          }),
      } as Response)
    );
    const search = (value: string) => {
      fireEvent.change(screen.getByLabelText('Search for a question'), {
        target: {value},
      });
      act(() => {
        jest.advanceTimersByTime(SEARCH_DELAY_MS);
      });
    };

    search('neu');
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));
    await act(async () => {});
    search('neural');
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(3));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('1 result')
    );
    await act(async () => finishReading({error: 'Old failure'}));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 result');
  });
});
