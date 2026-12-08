/**
 * MuiActionDropdown behavior: the legacy ActionDropdown tests, ported. The
 * button trigger carries `data-force-hover` exactly while the menu is open,
 * which stands in for the legacy root's `open` class.
 */
import {ThemeProvider} from '@mui/material';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {type Mock, vi} from 'vitest';

import FontAwesomeV6Icon from '@/fontAwesomeV6Icon';
import CdoTheme from '@/themes/code.org';

import {
  MuiActionDropdown,
  MuiActionDropdownOption,
  MuiActionDropdownProps,
} from './../index';

const allOptions: MuiActionDropdownOption[] = [
  {
    value: 'option-1',
    label: 'option1',
    icon: {iconName: 'check', iconStyle: 'solid', title: 'Option 1 Icon'},
    onClick: vi.fn(),
  },
  {
    value: 'option-2',
    label: 'option2',
    icon: {iconName: 'check', iconStyle: 'solid', title: 'Option 2 Icon'},
    onClick: vi.fn(),
  },
  {
    value: 'option-3',
    label: 'option3',
    icon: {iconName: 'check', iconStyle: 'solid', title: 'Option 3 Icon'},
    onClick: vi.fn(),
  },
];

const triggerButtonProps = {
  children: (
    <FontAwesomeV6Icon
      iconName="check"
      iconStyle="solid"
      title="Trigger Icon"
    />
  ),
};

const ActionDropdown: React.FC<MuiActionDropdownProps> = props => (
  <ThemeProvider theme={CdoTheme}>
    <MuiActionDropdown {...props} />
  </ThemeProvider>
);

const isOpen = (trigger: HTMLElement) =>
  trigger.getAttribute('data-force-hover') === 'true';

describe('Design System - MuiActionDropdown', () => {
  beforeEach(() => {
    allOptions.forEach(option => (option.onClick as Mock).mockClear());
  });

  it('renders with correct label and options', () => {
    render(
      <ActionDropdown
        name="test1-dropdown"
        options={allOptions}
        labelText="Dropdown label"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    expect(
      screen.getByRole('button', {name: 'Dropdown label'}),
    ).toBeInTheDocument();
    expect(screen.getByText('option1')).toBeInTheDocument();
    expect(screen.getByText('option2')).toBeInTheDocument();
    expect(screen.getByText('option3')).toBeInTheDocument();
  });

  it('calls onClick when an option is selected', async () => {
    const user = userEvent.setup();
    render(
      <ActionDropdown
        name="test2-dropdown"
        options={allOptions}
        labelText="Dropdown2 label"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    await user.click(screen.getByRole('button', {name: 'Dropdown2 label'}));
    await user.click(screen.getByText('option1'));
    expect(allOptions[0].onClick).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText('option2'));
    expect(allOptions[1].onClick).toHaveBeenCalledTimes(1);
  });

  it('closes the menu and refocuses the trigger after an option is selected', async () => {
    const user = userEvent.setup();
    render(
      <ActionDropdown
        name="close-dropdown"
        options={allOptions}
        labelText="Close label"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    const triggerButton = screen.getByRole('button', {name: 'Close label'});
    await user.click(triggerButton);
    expect(isOpen(triggerButton)).toBe(true);

    await user.click(screen.getByText('option1'));
    expect(isOpen(triggerButton)).toBe(false);
    expect(triggerButton).toHaveFocus();
  });

  it('closes and refocuses the trigger when an option is chosen by keyboard', async () => {
    const user = userEvent.setup();
    render(
      <ActionDropdown
        name="keyboard-dropdown"
        options={allOptions}
        labelText="Keyboard label"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    const triggerButton = screen.getByRole('button', {name: 'Keyboard label'});
    await user.click(triggerButton);
    screen.getByText('option2').closest('button')?.focus();
    await user.keyboard('{Enter}');

    expect(allOptions[1].onClick).toHaveBeenCalledTimes(1);
    expect(isOpen(triggerButton)).toBe(false);
    expect(triggerButton).toHaveFocus();
  });

  // Safari does not focus a clicked button, so focus is on body at that point.
  it('refocuses the trigger when focus is on body after the click', async () => {
    const user = userEvent.setup();
    render(
      <ActionDropdown
        name="body-focus-dropdown"
        options={[
          {
            ...allOptions[0],
            onClick: () => (document.activeElement as HTMLElement).blur(),
          },
        ]}
        labelText="Body focus label"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    const triggerButton = screen.getByRole('button', {
      name: 'Body focus label',
    });
    await user.click(triggerButton);
    await user.click(screen.getByText('option1'));
    expect(triggerButton).toHaveFocus();
  });

  it('refocuses its own trigger when several dropdowns share a name', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ActionDropdown
          name="row-dropdown"
          options={allOptions}
          labelText="Row 1"
        />
        <ActionDropdown
          name="row-dropdown"
          options={allOptions}
          labelText="Row 2"
        />
      </>,
    );

    const secondTrigger = screen.getByRole('button', {name: 'Row 2'});
    await user.click(secondTrigger);
    await user.click(screen.getAllByText('option1')[1]);
    expect(secondTrigger).toHaveFocus();
  });

  it('refocuses a trigger whose id is overridden', async () => {
    const user = userEvent.setup();
    render(
      <ActionDropdown
        name="custom-id-dropdown"
        options={allOptions}
        labelText="Custom id"
        triggerButtonProps={{...triggerButtonProps, id: 'custom-trigger'}}
      />,
    );

    const triggerButton = screen.getByRole('button', {name: 'Custom id'});
    expect(triggerButton).toHaveAttribute('id', 'custom-trigger');
    await user.click(triggerButton);
    await user.click(screen.getByText('option1'));
    expect(triggerButton).toHaveFocus();
  });

  it('leaves focus where the option handler moved it', async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="Elsewhere" />
        <ActionDropdown
          name="focus-dropdown"
          options={[
            {
              ...allOptions[0],
              onClick: () => screen.getByLabelText('Elsewhere').focus(),
            },
          ]}
          labelText="Focus label"
          triggerButtonProps={triggerButtonProps}
        />
      </>,
    );

    await user.click(screen.getByRole('button', {name: 'Focus label'}));
    await user.click(screen.getByText('option1'));
    expect(screen.getByLabelText('Elsewhere')).toHaveFocus();
  });

  it("doesn't call onClick when dropdown is disabled", async () => {
    // MUI disabled IconButton sets pointer-events: none, so we need to
    // bypass the pointer-events check to test click behavior.
    const user = userEvent.setup({pointerEventsCheck: 0});
    render(
      <ActionDropdown
        name="test2-dropdown"
        disabled={true}
        options={allOptions}
        labelText="Dropdown2 label"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    const triggerButton = screen.getByRole('button', {name: 'Dropdown2 label'});
    expect(triggerButton).toBeDisabled();
    await user.click(triggerButton);

    await user.click(screen.getByText('option1'));
    expect(allOptions[0].onClick).not.toHaveBeenCalled();

    await user.click(screen.getByText('option2'));
    expect(allOptions[1].onClick).not.toHaveBeenCalled();
  });

  it('does nothing when a disabled option is clicked', async () => {
    const user = userEvent.setup();
    render(
      <ActionDropdown
        name="disabled-option-dropdown"
        options={[{...allOptions[0], isOptionDisabled: true}, allOptions[1]]}
        labelText="Disabled option label"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    const triggerButton = screen.getByRole('button', {
      name: 'Disabled option label',
    });
    await user.click(triggerButton);
    expect(screen.getByRole('button', {name: 'option1'})).toBeDisabled();
    expect(screen.getByText('option1').closest('li')).toHaveClass(
      'disabledRow',
    );
    expect(screen.getByText('option2').closest('li')).not.toHaveClass(
      'disabledRow',
    );
    await user.click(screen.getByText('option1'));
    expect(allOptions[0].onClick).not.toHaveBeenCalled();
    expect(isOpen(triggerButton)).toBe(true);
  });

  it('renders trigger button with custom props', () => {
    render(
      <ActionDropdown
        name="test3-dropdown"
        options={allOptions}
        labelText="Dropdown3 label"
        triggerButtonProps={{
          ...triggerButtonProps,
          className: 'custom-trigger-button',
          'aria-hidden': false,
        }}
      />,
    );

    const triggerButton = screen.getByRole('button', {name: 'Dropdown3 label'});
    expect(triggerButton).toHaveAttribute('aria-hidden', 'false');
  });

  it('renders a MUI Button trigger when useIconButton is false', () => {
    render(
      <ActionDropdown
        name="button-dropdown"
        options={allOptions}
        labelText="Actions"
        useIconButton={false}
        triggerButtonProps={{children: 'Actions menu'}}
      />,
    );

    const triggerButton = screen.getByRole('button', {
      name: 'button-dropdown filter dropdown',
    });
    expect(triggerButton).toHaveTextContent('Actions menu');
  });

  it('renders the correct icons for options', () => {
    render(
      <ActionDropdown
        name="test4-dropdown"
        options={allOptions}
        labelText="Dropdown with icons"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    expect(screen.getByTitle('Option 1 Icon')).toBeInTheDocument();
    expect(screen.getByTitle('Option 2 Icon')).toBeInTheDocument();
    expect(screen.getByTitle('Option 3 Icon')).toBeInTheDocument();
  });

  it('renders a tag after an option label', () => {
    render(
      <ActionDropdown
        name="test5-dropdown"
        options={[{...allOptions[0], tag: 'Beta'}, allOptions[1]]}
        labelText="Dropdown with tag"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    expect(
      screen.getByRole('button', {name: 'option1 Beta'}),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'option2'})).toBeInTheDocument();
  });

  it('renders rows as list items of native buttons', () => {
    render(
      <ActionDropdown
        name="test6-dropdown"
        options={allOptions}
        labelText="Rows"
        triggerButtonProps={triggerButtonProps}
      />,
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    rows.forEach(row =>
      expect(row.firstElementChild).toHaveAttribute('type', 'button'),
    );
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
