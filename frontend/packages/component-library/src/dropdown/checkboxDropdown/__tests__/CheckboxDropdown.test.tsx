/**
 * CheckboxDropdown behavior: the DSCO CheckboxDropdown tests, ported, the
 * trigger text and disabled rows, and what the deleted DSCO component
 * rendered. Open state is read through the public `useDropdownContext`, from
 * a probe the mock puts inside each dropdown's provider, where the DSCO tests
 * read the root's `open` class.
 */
import {ThemeProvider} from '@mui/material';
import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createElement, ReactNode, useState} from 'react';
import {vi} from 'vitest';

import type * as DropdownContextModule from '@/common/contexts/DropdownContext';
import CdoTheme from '@/themes/code.org';

import {MenuContract, menuContract} from '../../__tests__/dscoContract';

import {
  CheckboxDropdown,
  CheckboxDropdownOption,
  CheckboxDropdownProps,
} from './../index';

vi.mock('@/common/contexts/DropdownContext', async importOriginal => {
  const actual = await importOriginal<typeof DropdownContextModule>();
  const OpenState = () =>
    createElement(
      'output',
      {'data-testid': 'open-dropdown'},
      actual.useDropdownContext().activeDropdownName,
    );
  return {
    ...actual,
    DropdownProviderWrapper: ({children}: {children: ReactNode}) =>
      createElement(
        actual.DropdownProviderWrapper,
        null,
        children,
        createElement(OpenState),
      ),
  };
});

const isOpen = () =>
  screen.getByTestId('open-dropdown').textContent === 'test-dropdown';

const allOptions = [
  {value: 'option-1', label: 'option1'},
  {value: 'option-2', label: 'option2'},
  {value: 'option-3', label: 'option3'},
];

describe('Design System - CheckboxDropdown', () => {
  const TestCheckboxDropdown: React.FC<
    Partial<CheckboxDropdownProps> & {initialValues?: string[]}
  > = ({initialValues = [], ...props}) => {
    const [selectedValues, setSelectedValues] =
      useState<string[]>(initialValues);

    const onCheckboxDropdownChange = (value: string, isChecked: boolean) => {
      setSelectedValues(prev =>
        isChecked ? [...prev, value] : prev.filter(v => v !== value),
      );
    };

    const handleSelectAll = () => {
      setSelectedValues(allOptions.map(option => option.value));
    };

    const handleClearAll = () => {
      setSelectedValues([]);
    };

    return (
      <ThemeProvider theme={CdoTheme}>
        {!props.hideControls ? (
          <CheckboxDropdown
            name="test-dropdown"
            allOptions={allOptions}
            checkedOptions={selectedValues}
            onChange={e =>
              onCheckboxDropdownChange(e.target.value, e.target.checked)
            }
            onSelectAll={handleSelectAll}
            onClearAll={handleClearAll}
            selectAllText="Select all"
            clearAllText="Clear all"
            doneText="Done"
            labelText="Dropdown label"
            {...props}
          />
        ) : (
          <CheckboxDropdown
            name="test-dropdown"
            hideControls
            allOptions={allOptions}
            checkedOptions={selectedValues}
            onChange={e =>
              onCheckboxDropdownChange(e.target.value, e.target.checked)
            }
            labelText="Dropdown label"
            {...props}
          />
        )}
      </ThemeProvider>
    );
  };

  const getTrigger = () =>
    screen.getByRole('button', {name: /test-dropdown filter dropdown/i});

  it('renders with correct text and options', () => {
    render(<TestCheckboxDropdown />);

    expect(screen.getByText('Dropdown label')).toBeInTheDocument();
    allOptions.forEach(option =>
      expect(screen.getByText(option.label)).toBeInTheDocument(),
    );
  });

  it('changes selected value when an option is selected', async () => {
    const user = userEvent.setup();
    render(<TestCheckboxDropdown />);

    const option1 = screen.getByLabelText('option1') as HTMLInputElement;
    const option2 = screen.getByLabelText('option2') as HTMLInputElement;

    expect(option1.checked).toBe(false);
    expect(option2.checked).toBe(false);

    await user.click(option1);
    expect(option1.checked).toBe(true);
    expect(option2.checked).toBe(false);

    await user.click(option2);
    expect(option1.checked).toBe(true);
    expect(option2.checked).toBe(true);
  });

  it("doesn't change selected value when disabled", async () => {
    const user = userEvent.setup();
    render(<TestCheckboxDropdown disabled />);

    const option1 = screen.getByLabelText('option1') as HTMLInputElement;
    const option2 = screen.getByLabelText('option2') as HTMLInputElement;

    await user.click(option1);

    expect(option1.checked).toBe(false);
    expect(option2.checked).toBe(false);
    expect(getTrigger()).toBeDisabled();
  });

  it('toggles between Select all and Clear all and counts selections on Done', async () => {
    const user = userEvent.setup();
    render(<TestCheckboxDropdown />);

    await user.click(getTrigger());

    const option1 = screen.getByLabelText('option1') as HTMLInputElement;
    const option2 = screen.getByLabelText('option2') as HTMLInputElement;
    const option3 = screen.getByLabelText('option3') as HTMLInputElement;

    expect(
      screen.getByRole('button', {name: 'Select all'}),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Clear all'})).toBeNull();
    expect(screen.getByRole('button', {name: 'Done'})).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Select all'}));

    expect(option1.checked).toBe(true);
    expect(option2.checked).toBe(true);
    expect(option3.checked).toBe(true);
    expect(screen.getByRole('button', {name: 'Clear all'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Done (3)'})).toBeInTheDocument();

    await user.click(option1);

    expect(option1.checked).toBe(false);
    expect(screen.getByRole('button', {name: 'Done (2)'})).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Clear all'}));

    expect(option1.checked).toBe(false);
    expect(option2.checked).toBe(false);
    expect(option3.checked).toBe(false);
    expect(
      screen.getByRole('button', {name: 'Select all'}),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Done'})).toBeInTheDocument();
  });

  it('closes the menu from Done and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<TestCheckboxDropdown />);

    const trigger = getTrigger();
    await user.click(trigger);
    expect(isOpen()).toBe(true);

    await user.click(screen.getByLabelText('option1'));
    expect(isOpen()).toBe(true);
    await user.click(screen.getByRole('button', {name: 'Done (1)'}));

    expect(isOpen()).toBe(false);
    expect(trigger).toHaveFocus();
  });

  it('returns focus to the trigger when Done fires with a checkbox focused', async () => {
    const user = userEvent.setup();
    render(<TestCheckboxDropdown />);

    const trigger = getTrigger();
    await user.click(trigger);
    const checkbox = screen.getByLabelText('option1');
    await user.click(checkbox);
    checkbox.focus();
    fireEvent.click(screen.getByRole('button', {name: 'Done (1)'}));

    expect(isOpen()).toBe(false);
    expect(trigger).toHaveFocus();
  });

  it('returns focus from Done to its own trigger when names repeat', async () => {
    const user = userEvent.setup();
    render(
      <>
        <TestCheckboxDropdown />
        <TestCheckboxDropdown />
      </>,
    );

    const secondTrigger = screen.getAllByRole('button', {
      name: /test-dropdown filter dropdown/i,
    })[1];
    await user.click(secondTrigger);
    await user.click(screen.getAllByLabelText('option1')[1]);
    await user.click(screen.getByRole('button', {name: 'Done (1)'}));

    expect(secondTrigger).toHaveFocus();
  });

  it('renders with no action row when controls are hidden', () => {
    render(<TestCheckboxDropdown hideControls />);

    expect(screen.getByText('Dropdown label')).toBeDefined();
    expect(screen.getByDisplayValue('option-1')).toBeDefined();
    expect(
      screen.queryByRole('button', {name: 'Select all', hidden: true}),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {name: 'Clear all', hidden: true}),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {name: 'Done', hidden: true}),
    ).toBeNull();
  });

  it('marks a selection in the trigger', () => {
    const {unmount} = render(<TestCheckboxDropdown />);
    expect(getTrigger().querySelector('i.fa-check-circle')).toBeNull();
    unmount();

    render(<TestCheckboxDropdown initialValues={['option-1']} />);
    expect(getTrigger().querySelector('i.fa-check-circle')).not.toBeNull();
  });

  it('shows the checked labels in a field trigger', () => {
    render(
      <TestCheckboxDropdown
        styleAsFormField
        initialValues={['option-1', 'option-3']}
      />,
    );

    expect(getTrigger()).toHaveTextContent('option1, option3');
    expect(getTrigger()).not.toHaveTextContent('Dropdown label');
  });

  it('disables a disabled option only', () => {
    render(
      <TestCheckboxDropdown
        allOptions={[{...allOptions[0], isOptionDisabled: true}, allOptions[1]]}
      />,
    );

    expect(screen.getByLabelText('option1')).toBeDisabled();
    expect(screen.getByLabelText('option2')).toBeEnabled();
    expect(screen.getByLabelText('option1').closest('li')).toHaveClass(
      'disabledCheckboxRow',
    );
    expect(screen.getByLabelText('option2').closest('li')).not.toHaveClass(
      'disabledCheckboxRow',
    );
  });

  it('marks checked rows', () => {
    render(<TestCheckboxDropdown initialValues={['option-2']} />);

    expect(screen.getByLabelText('option1').closest('li')).not.toHaveClass(
      'checkedRow',
    );
    expect(screen.getByLabelText('option2').closest('li')).toHaveClass(
      'checkedRow',
    );
  });

  it('pins the action row only when controls are shown', () => {
    const root = () => document.getElementById('test-dropdown-dropdown');
    const {unmount} = render(<TestCheckboxDropdown />);
    expect(root()).toHaveClass('pinnedActions');
    unmount();

    render(<TestCheckboxDropdown hideControls />);
    expect(root()).not.toHaveClass('pinnedActions');
  });

  it('names each checkbox by its value', () => {
    render(<TestCheckboxDropdown />);

    expect(screen.getByLabelText('option2')).toHaveAttribute(
      'name',
      'option-2',
    );
  });

  describe('matches what the DSCO CheckboxDropdown rendered', () => {
    const OPTIONS: CheckboxDropdownOption[] = [
      {value: 'a', label: 'Alpha'},
      {value: 'b', label: 'Beta', isOptionDisabled: true},
      {value: 'c', label: 'Gamma'},
    ];
    const trigger = {
      tag: 'BUTTON',
      id: 'dd-dropdown-button',
      type: 'button',
      'data-toggle': 'dropdown',
      'aria-haspopup': 'true',
      'aria-label': 'dd filter dropdown',
    };
    const checkCircle = 'I.fa-solid.fa-check-circle';
    const chevron = 'I.fa-solid.fa-chevron-down';
    const row = (value: string, label: string, checked: boolean) => ({
      control: {tag: 'INPUT', type: 'checkbox', name: value, value, checked},
      parts: ['INPUT|', 'I.fa-solid', `SPAN|${label}`],
    });
    const rows: MenuContract['rows'] = [
      row('a', 'Alpha', true),
      {
        ...row('b', 'Beta', false),
        control: {...row('b', 'Beta', false).control, disabled: ''},
      },
      row('c', 'Gamma', true),
    ];

    // Recorded from the DSCO component before its source was deleted.
    const DSCO: MenuContract = {
      root: {id: 'dd-dropdown', 'data-dropdown-root': 'true'},
      trigger,
      triggerName: 'dd filter dropdown',
      triggerContent: [checkCircle, 'SPAN|Label', chevron],
      focusable: true,
      text: 'LabelAlphaBetaGammaClear allDone (2)',
      rows,
      actions: ['Clear all', 'Done (2)'],
    };

    it.each<[string, object, Partial<MenuContract>]>([
      ['default', {}, {}],
      [
        'nothing checked',
        {checkedOptions: []},
        {
          triggerContent: ['SPAN|Label', chevron],
          text: 'LabelAlphaBetaGammaSelect allDone',
          rows: rows.map(r => ({
            ...r,
            control: {...r.control, checked: false},
          })),
          actions: ['Select all', 'Done'],
        },
      ],
      [
        'hideControls',
        {hideControls: true},
        {text: 'LabelAlphaBetaGamma', actions: []},
      ],
      [
        'styleAsFormField, with an error',
        {styleAsFormField: true, errorMessage: 'Err'},
        {
          triggerContent: [checkCircle, 'SPAN|Alpha, Gamma', chevron],
          text: 'LabelAlpha, GammaAlphaBetaGammaClear allDone (2)Err',
        },
      ],
      [
        'disabled',
        {disabled: true, size: 'l'},
        {
          trigger: {...trigger, disabled: ''},
          focusable: false,
          rows: rows.map(r => ({...r, control: {...r.control, disabled: ''}})),
        },
      ],
      [
        'read-only, with a helper',
        {readOnly: true, helperMessage: 'Help'},
        {
          trigger: {...trigger, disabled: ''},
          focusable: false,
          text: 'LabelAlphaBetaGammaClear allDone (2)Help',
        },
      ],
    ])('%s', (_, props, dsco) => {
      const {container} = render(
        <ThemeProvider theme={CdoTheme}>
          <CheckboxDropdown
            name="dd"
            labelText="Label"
            allOptions={OPTIONS}
            checkedOptions={['a', 'c']}
            onChange={() => {}}
            onSelectAll={() => {}}
            onClearAll={() => {}}
            selectAllText="Select all"
            clearAllText="Clear all"
            doneText="Done"
            {...props}
          />
        </ThemeProvider>,
      );

      expect(menuContract(container)).toEqual({...DSCO, ...dsco});
    });
  });

  describe('exports', () => {
    it('exports the wrapper under its plain names only', async () => {
      const subpath = await import('./../index');
      const entry = await import('./../../index');

      expect(Object.keys(subpath).sort()).toEqual([
        'CheckboxDropdown',
        'default',
      ]);
      expect(subpath.default).toBe(CheckboxDropdown);
      expect(entry.CheckboxDropdown).toBe(CheckboxDropdown);
    });
  });
});
