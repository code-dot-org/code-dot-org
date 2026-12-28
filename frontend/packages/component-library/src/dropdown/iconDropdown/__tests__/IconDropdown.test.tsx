/**
 * IconDropdown behavior: the DSCO IconDropdown tests, ported, the selected
 * and disabled rows, and what the deleted DSCO component rendered. Open state
 * is read through the public `useDropdownContext`, from a probe the mock puts
 * inside each dropdown's provider, where the DSCO tests read the root's
 * `open` class.
 */
import {ThemeProvider} from '@mui/material';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createElement, ReactNode, useState} from 'react';
import {vi} from 'vitest';

import type * as DropdownContextModule from '@/common/contexts/DropdownContext';
import CdoTheme from '@/themes/code.org';

import {MenuContract, menuContract} from '../../__tests__/dscoContract';

import {IconDropdown, IconDropdownOption, IconDropdownProps} from './../index';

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

const allOptions: IconDropdownOption[] = [
  {
    value: 'option-1',
    label: 'option1',
    icon: {iconName: 'check', iconStyle: 'solid', title: 'Option 1 Icon'},
  },
  {
    value: 'option-2',
    label: 'option2',
    icon: {iconName: 'check', iconStyle: 'solid', title: 'Option 2 Icon'},
  },
  {
    value: 'option-3',
    label: 'option3',
    icon: {iconName: 'check', iconStyle: 'solid', title: 'Option 3 Icon'},
  },
];

describe('Design System - IconDropdown', () => {
  const TestIconDropdown: React.FC<Partial<IconDropdownProps>> = props => {
    const [selectedOption, setSelectedOption] = useState<IconDropdownOption>(
      props.selectedOption || ({} as IconDropdownOption),
    );

    const handleChange = (option: IconDropdownOption) => {
      setSelectedOption(option);
      props.onChange?.(option);
    };

    return (
      <ThemeProvider theme={CdoTheme}>
        <IconDropdown
          name="test-dropdown"
          options={allOptions}
          selectedOption={selectedOption}
          onChange={handleChange}
          {...props}
          labelText={props.labelText || 'Icon Dropdown Component'}
        />
      </ThemeProvider>
    );
  };

  const getTrigger = () =>
    document.getElementById('test-dropdown-dropdown-button') as HTMLElement;

  it('renders with correct label and options', () => {
    render(<TestIconDropdown labelText="Dropdown label" />);

    expect(screen.getByText('Dropdown label')).toBeInTheDocument();
    expect(screen.getByText('option1')).toBeInTheDocument();
    expect(screen.getByText('option2')).toBeInTheDocument();
    expect(screen.getByText('option3')).toBeInTheDocument();
  });

  it('changes selected value when an option is selected', async () => {
    const user = userEvent.setup();
    const spyOnChange = vi.fn();

    render(
      <TestIconDropdown labelText="Dropdown2 label" onChange={spyOnChange} />,
    );

    await user.click(screen.getByText('option1'));
    expect(spyOnChange).toHaveBeenCalledTimes(1);
    expect(spyOnChange).toHaveBeenCalledWith(allOptions[0]);

    await user.click(screen.getByText('option2'));
    expect(spyOnChange).toHaveBeenCalledTimes(2);
    expect(spyOnChange).toHaveBeenCalledWith(allOptions[1]);
  });

  it('closes the menu and refocuses the trigger after an option is selected', async () => {
    const user = userEvent.setup();
    render(<TestIconDropdown labelText="Close label" />);

    await user.click(getTrigger());
    expect(isOpen()).toBe(true);

    await user.click(screen.getByText('option2'));
    expect(isOpen()).toBe(false);
    expect(getTrigger()).toHaveFocus();
  });

  it('stays open when a disabled option is clicked', async () => {
    const user = userEvent.setup();
    const spyOnChange = vi.fn();
    render(
      <TestIconDropdown
        labelText="Disabled option label"
        options={[{...allOptions[0], isOptionDisabled: true}]}
        onChange={spyOnChange}
      />,
    );

    await user.click(getTrigger());
    await user.click(screen.getByText('option1'));
    expect(isOpen()).toBe(true);
    expect(spyOnChange).not.toHaveBeenCalled();
  });

  it("doesn't change value when dropdown is disabled", async () => {
    const user = userEvent.setup();
    const spyOnChange = vi.fn();

    render(
      <TestIconDropdown
        labelText="Dropdown2 label"
        disabled={true}
        onChange={spyOnChange}
      />,
    );

    expect(getTrigger()).toBeDisabled();
    await user.click(screen.getByText('option1'));
    await user.click(screen.getByText('option2'));

    expect(spyOnChange).not.toHaveBeenCalled();
  });

  it('renders the correct icons for options', () => {
    render(<TestIconDropdown labelText="Dropdown with icons" />);

    expect(screen.getByTitle('Option 1 Icon')).toBeInTheDocument();
    expect(screen.getByTitle('Option 2 Icon')).toBeInTheDocument();
    expect(screen.getByTitle('Option 3 Icon')).toBeInTheDocument();
  });

  it("shows the selected option's icon in the trigger", () => {
    render(
      <TestIconDropdown
        labelText="Selected label"
        selectedOption={{
          ...allOptions[1],
          icon: {iconName: 'star', iconStyle: 'solid', title: 'Selected Icon'},
        }}
      />,
    );

    expect(getTrigger()).toContainElement(screen.getByTitle('Selected Icon'));
    expect(getTrigger()).toHaveTextContent('Selected label');
  });

  it("shows the selected option's label with styleAsFormField", () => {
    render(
      <TestIconDropdown
        labelText="Field label"
        styleAsFormField
        selectedOption={allOptions[2]}
      />,
    );

    expect(getTrigger()).toHaveTextContent('option3');
    expect(getTrigger()).not.toHaveTextContent('Field label');
    expect(screen.getByText('Field label')).toBeInTheDocument();
  });

  it('renders without a selected option', () => {
    render(
      <ThemeProvider theme={CdoTheme}>
        <IconDropdown
          name="test-dropdown"
          labelText="No selection"
          options={allOptions}
          selectedOption={undefined as unknown as IconDropdownOption}
          onChange={() => {}}
        />
      </ThemeProvider>,
    );

    expect(getTrigger()).toHaveTextContent('No selection');
  });

  it('disables a disabled option row only', () => {
    render(
      <TestIconDropdown
        labelText="Rows label"
        options={[{...allOptions[0], isOptionDisabled: true}, allOptions[1]]}
      />,
    );

    expect(screen.getByText('option1').closest('button')).toBeDisabled();
    expect(screen.getByText('option2').closest('button')).toBeEnabled();
    expect(screen.getByText('option1').closest('li')).toHaveClass(
      'disabledRow',
    );
    expect(screen.getByText('option2').closest('li')).not.toHaveClass(
      'disabledRow',
    );
  });

  it('marks the selected row', () => {
    render(
      <TestIconDropdown
        labelText="Rows label"
        selectedOption={allOptions[1]}
      />,
    );

    const rows = screen.getAllByRole('listitem', {hidden: true});
    expect(rows.map(row => row.classList.contains('selectedRow'))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('renders a read-only dropdown as a disabled trigger', () => {
    render(<TestIconDropdown labelText="Read-only label" readOnly />);

    expect(getTrigger()).toBeDisabled();
  });

  describe('matches what the DSCO IconDropdown rendered', () => {
    const OPTIONS: IconDropdownOption[] = [
      {value: 'a', label: 'Grid', icon: {iconName: 'grid'}},
      {
        value: 'b',
        label: 'List',
        icon: {iconName: 'list', title: 'List icon'},
        isOptionDisabled: true,
      },
      {value: 'c', label: 'Table', icon: {iconName: 'table'}},
    ];
    const trigger = {
      tag: 'BUTTON',
      id: 'dd-dropdown-button',
      type: 'button',
      'data-toggle': 'dropdown',
      'aria-haspopup': 'true',
      'aria-label': 'dd filter dropdown',
    };
    const chevron = 'I.fa-solid.fa-chevron-down';
    const rows: MenuContract['rows'] = [
      {
        control: {tag: 'BUTTON', type: 'button'},
        parts: ['I.fa-grid.fa-solid', 'SPAN|Grid'],
      },
      {
        control: {tag: 'BUTTON', type: 'button', disabled: ''},
        parts: ['I.fa-list.fa-solid[List icon]', 'SPAN|List'],
      },
      {
        control: {tag: 'BUTTON', type: 'button'},
        parts: ['I.fa-table.fa-solid', 'SPAN|Table'],
      },
    ];

    // The white case warns that the colour is deprecated.
    beforeEach(() => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    // Recorded from the DSCO component before its source was deleted.
    const DSCO: MenuContract = {
      root: {id: 'dd-dropdown', 'data-dropdown-root': 'true'},
      trigger,
      triggerName: 'dd filter dropdown',
      triggerContent: ['I.fa-grid.fa-solid', 'SPAN|View', chevron],
      focusable: true,
      text: 'ViewGridListTable',
      rows,
      actions: [],
    };

    it.each<[string, Partial<IconDropdownProps>, Partial<MenuContract>]>([
      ['default', {}, {}],
      [
        'another option selected',
        {selectedOption: OPTIONS[2]},
        {triggerContent: ['I.fa-table.fa-solid', 'SPAN|View', chevron]},
      ],
      [
        'styleAsFormField, with a helper',
        {styleAsFormField: true, helperMessage: 'Help'},
        {
          triggerContent: ['I.fa-grid.fa-solid', 'SPAN|Grid', chevron],
          text: 'ViewGridGridListTableHelp',
        },
      ],
      [
        'disabled',
        {disabled: true},
        {
          trigger: {...trigger, disabled: ''},
          focusable: false,
          rows: rows.map(row => ({
            ...row,
            control: {...row.control, disabled: ''},
          })),
        },
      ],
      [
        'read-only white, with an error',
        {readOnly: true, errorMessage: 'Err', color: 'white'},
        {
          trigger: {...trigger, disabled: ''},
          focusable: false,
          text: 'ViewGridListTableErr',
        },
      ],
    ])('%s', (_, props, dsco) => {
      const {container} = render(
        <ThemeProvider theme={CdoTheme}>
          <IconDropdown
            name="dd"
            labelText="View"
            options={OPTIONS}
            selectedOption={OPTIONS[0]}
            onChange={() => {}}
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

      expect(Object.keys(subpath).sort()).toEqual(['IconDropdown', 'default']);
      expect(subpath.default).toBe(IconDropdown);
      expect(entry.IconDropdown).toBe(IconDropdown);
    });
  });
});
