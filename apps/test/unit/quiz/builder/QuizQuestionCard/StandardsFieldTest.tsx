import {act, fireEvent, render, screen, within} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import {SEARCH_DELAY_MS} from '@cdo/apps/quiz/builder/constants';
import StandardsField from '@cdo/apps/quiz/builder/QuizQuestionCard/StandardsField';
import {StandardSummary} from '@cdo/apps/quiz/builder/types';
import HttpClient from '@cdo/apps/util/HttpClient';
import {AutocompleteMaxLimit} from '@cdo/generated-scripts/sharedConstants';

const CS_01: StandardSummary = {
  frameworkShortcode: 'csta',
  frameworkName: 'CSTA K-12 Computer Science Standards (2017)',
  shortcode: '3A-CS-01',
  description: 'Explain how abstractions hide implementation details.',
};

const CS_02: StandardSummary = {
  ...CS_01,
  shortcode: '3A-CS-02',
  description: 'Compare levels of abstraction.',
};

const AP_01: StandardSummary = {
  frameworkShortcode: 'csa',
  frameworkName: 'CSA Conceptual Framework',
  shortcode: '3A-AP-01',
  description: 'Evaluate tradeoffs in how data is organized.',
};

function mockSearch(body: StandardSummary[]) {
  return jest
    .spyOn(HttpClient, 'get')
    .mockResolvedValue({json: async () => body} as Response);
}

const FRAMEWORKS = [
  {name: 'CSA Conceptual Framework', shortcode: 'csa'},
  {name: 'CSTA K-12 Computer Science Standards (2017)', shortcode: 'csta'},
];

function mockFrameworksAndSearch(body: StandardSummary[]) {
  return jest.spyOn(HttpClient, 'get').mockImplementation(
    async url =>
      ({
        json: async () => (url === '/standards/frameworks' ? FRAMEWORKS : body),
      } as Response)
  );
}

async function openMenu() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', {name: /^Standards:/}));
  });
}

async function chooseFramework(shortcode: string) {
  fireEvent.change(screen.getByRole('combobox', {name: 'Framework'}), {
    target: {value: shortcode},
  });
  await act(async () => {
    jest.advanceTimersByTime(SEARCH_DELAY_MS);
  });
}

function renderField(standards: StandardSummary[] = []) {
  const onChange = jest.fn();
  render(<StandardsField standards={standards} onChange={onChange} />);
  return {onChange};
}

async function search(text: string) {
  fireEvent.change(screen.getByRole('textbox', {name: 'Search standards'}), {
    target: {value: text},
  });
  await act(async () => {
    jest.advanceTimersByTime(SEARCH_DELAY_MS);
  });
}

describe('StandardsField', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows a placeholder when no standard is selected', () => {
    renderField();

    expect(screen.getByText('Select standards')).toBeInTheDocument();
  });

  it("shows the selected standards' shortcodes", () => {
    renderField([CS_01, AP_01]);

    expect(screen.getByText('3A-CS-01, 3A-AP-01')).toBeInTheDocument();
  });

  it('searches standards and groups the results by framework', async () => {
    const getSpy = mockSearch([CS_01, CS_02, AP_01]);
    renderField();

    await search('3A-');

    expect(getSpy).toHaveBeenCalledWith(
      `/standards/search?query=3A-&limit=${AutocompleteMaxLimit}`
    );
    expect(
      screen.getByText('CSTA K-12 Computer Science Standards (2017)')
    ).toBeInTheDocument();
    expect(screen.getByText('CSA Conceptual Framework')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  });

  it('adds a checked search result to the selected standards', async () => {
    mockSearch([CS_01, CS_02]);
    const {onChange} = renderField([CS_01]);

    await search('3A-CS');
    fireEvent.click(screen.getByRole('checkbox', {name: /3A-CS-02/}));

    expect(onChange).toHaveBeenCalledWith([CS_01, CS_02]);
  });

  it('lists the selected standards before any search, to uncheck them', () => {
    const {onChange} = renderField([CS_01, AP_01]);

    const checkbox = screen.getByRole('checkbox', {name: /3A-CS-01/});
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);

    expect(onChange).toHaveBeenCalledWith([AP_01]);
    expect(
      screen.getByRole('textbox', {name: 'Search standards'})
    ).toHaveFocus();
  });

  it('tells apart standards that share a shortcode across frameworks', async () => {
    const otherFramework = {...AP_01, shortcode: CS_01.shortcode};
    mockSearch([CS_01, otherFramework]);
    renderField([CS_01]);

    await search('3A-CS-01');
    const [csta, csa] = screen.getAllByRole('checkbox');

    expect(csta).toBeChecked();
    expect(csa).not.toBeChecked();
  });

  it('says so when a search finds nothing', async () => {
    mockSearch([]);
    renderField();

    await search('3B-AP-110');

    expect(screen.getByRole('status')).toHaveTextContent('No results');
    expect(screen.getByText('No results', {selector: 'p'})).toBeInTheDocument();
  });

  it('closes and returns focus to the field when Escape is pressed', () => {
    renderField();

    fireEvent.keyDown(screen.getByRole('textbox', {name: 'Search standards'}), {
      key: 'Escape',
    });

    expect(
      screen.getByRole('button', {name: 'Standards: none selected'})
    ).toHaveFocus();
  });

  it('lists the frameworks once the menu opens', async () => {
    const getSpy = mockFrameworksAndSearch([]);
    renderField();

    await openMenu();

    expect(getSpy).toHaveBeenCalledWith('/standards/frameworks');
    expect(
      screen.getByRole('option', {name: 'CSA Conceptual Framework'})
    ).toBeInTheDocument();
  });

  it("lists a chosen framework's standards before any search", async () => {
    const getSpy = mockFrameworksAndSearch([CS_01, CS_02]);
    renderField();
    await openMenu();

    await chooseFramework('csta');

    expect(getSpy).toHaveBeenCalledWith(
      `/standards/search?query=&limit=${AutocompleteMaxLimit}&framework=csta`
    );
    expect(
      screen.getByRole('checkbox', {name: /3A-CS-02/})
    ).toBeInTheDocument();
  });

  it("lists a chosen framework's selected standards first, even past the first results", async () => {
    mockFrameworksAndSearch([CS_01]);
    renderField([CS_02, AP_01]);
    await openMenu();

    await chooseFramework('csta');

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.map(c => c.getAttribute('value'))).toEqual([
      'csta/3A-CS-02',
      'csta/3A-CS-01',
    ]);
    expect(checkboxes[0]).toBeChecked();
  });

  it('starts a fresh search each time the menu opens', async () => {
    mockFrameworksAndSearch([CS_01]);
    renderField();
    await openMenu();
    await chooseFramework('csta');
    await search('3A');

    fireEvent.click(screen.getByRole('button', {name: 'Done'}));
    await openMenu();

    expect(screen.getByRole('combobox', {name: 'Framework'})).toHaveValue('');
    expect(screen.getByRole('textbox', {name: 'Search standards'})).toHaveValue(
      ''
    );
  });

  it('narrows a search to the chosen framework', async () => {
    const getSpy = mockFrameworksAndSearch([CS_01]);
    renderField();
    await openMenu();
    await chooseFramework('csta');

    await search('3A');

    expect(getSpy).toHaveBeenLastCalledWith(
      `/standards/search?query=3A&limit=${AutocompleteMaxLimit}&framework=csta`
    );
  });

  it('clears every selected standard', () => {
    const {onChange} = renderField([CS_01, AP_01]);

    fireEvent.click(screen.getByRole('button', {name: 'Clear all'}));

    expect(onChange).toHaveBeenCalledWith([]);
    expect(
      screen.getByRole('textbox', {name: 'Search standards'})
    ).toHaveFocus();
  });

  it('names the field after its selection for screen readers', () => {
    renderField([CS_01]);

    const trigger = screen.getByRole('button', {name: 'Standards: 3A-CS-01'});
    expect(within(trigger).getByText('3A-CS-01')).toBeInTheDocument();
  });
});
