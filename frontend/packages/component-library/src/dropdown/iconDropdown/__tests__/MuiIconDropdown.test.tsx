/**
 * MuiIconDropdown behavior: the legacy IconDropdown tests, ported, and the
 * selected and disabled rows. Open state is read through the public
 * `useDropdownContext`, from a probe the mock puts inside each dropdown's
 * provider, where the legacy tests read the root's `open` class.
 */
import {ThemeProvider} from '@mui/material';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createElement, ReactNode, useState} from 'react';
import {vi} from 'vitest';

import type * as DropdownContextModule from '@/common/contexts/DropdownContext';
import CdoTheme from '@/themes/code.org';

import {
  MuiIconDropdown,
  MuiIconDropdownOption,
  MuiIconDropdownProps,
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

const allOptions: MuiIconDropdownOption[] = [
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

describe('Design System - MuiIconDropdown', () => {
  const TestIconDropdown: React.FC<Partial<MuiIconDropdownProps>> = props => {
    const [selectedOption, setSelectedOption] = useState<MuiIconDropdownOption>(
      props.selectedOption || ({} as MuiIconDropdownOption),
    );

    const handleChange = (option: MuiIconDropdownOption) => {
      setSelectedOption(option);
      props.onChange?.(option);
    };

    return (
      <ThemeProvider theme={CdoTheme}>
        <MuiIconDropdown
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
        <MuiIconDropdown
          name="test-dropdown"
          labelText="No selection"
          options={allOptions}
          selectedOption={undefined as unknown as MuiIconDropdownOption}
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
});
