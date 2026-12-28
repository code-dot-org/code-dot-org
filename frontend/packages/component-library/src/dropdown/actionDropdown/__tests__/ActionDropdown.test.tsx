/**
 * ActionDropdown behavior: the DSCO ActionDropdown tests, ported, then what
 * the deleted DSCO component rendered. The button trigger carries
 * `data-force-hover` exactly while the menu is open, which stands in for the
 * DSCO root's `open` class.
 */
import {ThemeProvider} from '@mui/material';
import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {type Mock, vi} from 'vitest';

import FontAwesomeV6Icon from '@/fontAwesomeV6Icon';
import CdoTheme from '@/themes/code.org';

import {MenuContract, menuContract} from '../../__tests__/dscoContract';

import {
  ActionDropdown,
  ActionDropdownOption,
  ActionDropdownProps,
} from './../index';

const allOptions: ActionDropdownOption[] = [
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

const ThemedActionDropdown: React.FC<ActionDropdownProps> = props => (
  <ThemeProvider theme={CdoTheme}>
    <ActionDropdown {...props} />
  </ThemeProvider>
);

const isOpen = (trigger: HTMLElement) =>
  trigger.getAttribute('data-force-hover') === 'true';

describe('Design System - ActionDropdown', () => {
  beforeEach(() => {
    allOptions.forEach(option => (option.onClick as Mock).mockClear());
  });

  it('renders with correct label and options', () => {
    render(
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
        <ThemedActionDropdown
          name="row-dropdown"
          options={allOptions}
          labelText="Row 1"
        />
        <ThemedActionDropdown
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
      <ThemedActionDropdown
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
        <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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
      <ThemedActionDropdown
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

  describe('matches what the DSCO ActionDropdown rendered', () => {
    const OPTIONS: ActionDropdownOption[] = [
      {value: 'a', label: 'Edit', icon: {iconName: 'pen'}, onClick: () => {}},
      {
        value: 'b',
        label: 'Share',
        icon: {iconName: 'share', title: 'Share icon'},
        onClick: () => {},
        isOptionDisabled: true,
        tag: 'Beta',
      },
      {
        value: 'c',
        label: 'Delete',
        icon: {iconName: 'trash'},
        onClick: () => {},
        isOptionDestructive: true,
      },
    ];
    const trigger = {
      tag: 'BUTTON',
      id: 'dd-dropdown-button',
      type: 'button',
      tabindex: '0',
      'data-toggle': 'dropdown',
      'aria-haspopup': 'true',
      'aria-label': 'Actions',
    };
    const rows: MenuContract['rows'] = [
      {
        control: {tag: 'BUTTON', type: 'button'},
        parts: ['I.fa-pen.fa-solid', 'SPAN|Edit'],
      },
      {
        control: {tag: 'BUTTON', type: 'button', disabled: ''},
        parts: ['I.fa-share.fa-solid[Share icon]', 'SPAN|Share', 'DIV|Beta'],
      },
      {
        control: {tag: 'BUTTON', type: 'button'},
        parts: ['I.fa-trash.fa-solid', 'SPAN|Delete'],
      },
    ];

    // Recorded from the DSCO component before its source was deleted.
    const DSCO: MenuContract = {
      root: {id: 'dd-dropdown', 'data-dropdown-root': 'true'},
      trigger,
      triggerName: 'Actions',
      triggerContent: [],
      focusable: true,
      text: 'EditShareBetaDelete',
      rows,
      actions: [],
    };

    it.each<
      [string, Partial<ActionDropdownProps>, Partial<MenuContract>, boolean?]
    >([
      ['default', {}, {}],
      ['open', {}, {trigger: {...trigger, 'data-force-hover': 'true'}}, true],
      [
        'Button trigger',
        {useIconButton: false, triggerButtonProps: {children: 'More'}},
        {
          trigger: {...trigger, 'aria-label': 'dd filter dropdown'},
          triggerName: 'dd filter dropdown',
          text: 'MoreEditShareBetaDelete',
        },
      ],
      [
        'disabled',
        {disabled: true, size: 's'},
        {
          trigger: {...trigger, tabindex: '-1', disabled: ''},
          focusable: false,
          rows: rows.map(row => ({
            ...row,
            control: {...row.control, disabled: ''},
          })),
        },
      ],
    ])('%s', (_, props, dsco, open) => {
      const {container} = render(
        <ThemedActionDropdown
          name="dd"
          labelText="Actions"
          options={OPTIONS}
          {...props}
        />,
      );
      if (open) {
        fireEvent.click(screen.getByRole('button', {name: 'Actions'}));
      }

      expect(menuContract(container)).toEqual({...DSCO, ...dsco});
    });
  });

  describe('exports', () => {
    it('exports the wrapper under its plain names only', async () => {
      const subpath = await import('./../index');
      const entry = await import('./../../index');

      expect(Object.keys(subpath).sort()).toEqual([
        'ActionDropdown',
        'default',
      ]);
      expect(subpath.default).toBe(ActionDropdown);
      expect(entry.ActionDropdown).toBe(ActionDropdown);
    });
  });
});
