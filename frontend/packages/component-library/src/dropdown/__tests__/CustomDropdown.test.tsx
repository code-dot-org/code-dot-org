/**
 * CustomDropdown behavior: the DSCO CustomDropdown tests, ported, then the
 * DOM and ARIA contract consumers, app code and UI tests rely on, including
 * what the deleted DSCO component rendered. Open state is read from inside
 * the menu through the public `useDropdownContext`, as ThemeDropdown's
 * ThemeMenu reads it. Styling is checked by the stories.
 */
import {ThemeProvider} from '@mui/material';
import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ReactNode} from 'react';
import {vi} from 'vitest';

import {useDropdownContext} from '@/common/contexts';
import CdoTheme from '@/themes/code.org';

import {CustomDropdown, CustomDropdownProps} from './../index';
import {MenuContract, menuContract} from './dscoContract';

const OpenState: React.FC<{name: string}> = ({name}) => {
  const {activeDropdownName} = useDropdownContext();
  return (
    <output data-testid={`${name}-state`}>
      {activeDropdownName === name ? 'open' : 'closed'}
    </output>
  );
};

const openState = (name = 'test-dropdown') =>
  screen.getByTestId(`${name}-state`).textContent;

const renderCustomDropdown = (
  props: Partial<CustomDropdownProps> = {},
  children: ReactNode = <div>Dropdown content</div>,
) => {
  const name = props.name || 'test-dropdown';
  return render(
    <ThemeProvider theme={CdoTheme}>
      <CustomDropdown
        name={name}
        labelText="Dropdown label"
        size="m"
        {...props}
      >
        {children}
        <OpenState name={name} />
      </CustomDropdown>
    </ThemeProvider>,
  );
};

const getTrigger = (name = 'test-dropdown') =>
  screen.getByRole('button', {name: `${name} filter dropdown`});

const getRoot = (name = 'test-dropdown') =>
  getTrigger(name).closest('[data-dropdown-root]') as HTMLElement;

describe('Design System - CustomDropdown', () => {
  describe('DSCO CustomDropdown tests, ported', () => {
    it('renders with correct text and children', () => {
      renderCustomDropdown();

      expect(screen.getByText('Dropdown label')).toBeInTheDocument();
      expect(screen.getByText('Dropdown content')).toBeInTheDocument();
    });

    it('opens and closes when clicked', async () => {
      const user = userEvent.setup();
      renderCustomDropdown();

      expect(openState()).toBe('closed');
      await user.click(getTrigger());
      expect(openState()).toBe('open');
      await user.click(getTrigger());
      expect(openState()).toBe('closed');
    });

    it("doesn't open when disabled", async () => {
      const user = userEvent.setup();
      renderCustomDropdown({disabled: true});

      expect(getTrigger()).toBeDisabled();
      await user.click(getTrigger());
      expect(openState()).toBe('closed');
    });

    it('renders with a custom icon', () => {
      renderCustomDropdown({
        icon: {iconName: 'filter', iconStyle: 'solid', title: 'Filter Icon'},
      });

      expect(screen.getByTitle('Filter Icon')).toBeInTheDocument();
    });

    it('renders with MUI button as trigger', () => {
      renderCustomDropdown({
        useMuiButtonAsTrigger: true,
        triggerButtonProps: {
          children: 'MUI Button',
          color: 'primary',
          variant: 'contained',
        },
      });

      expect(getTrigger()).toHaveTextContent('MUI Button');
    });

    it('renders with helper message and icon', () => {
      renderCustomDropdown({
        helperMessage: 'This is a helper message',
        helperIcon: {iconName: 'info-circle', iconStyle: 'solid'},
      });

      expect(screen.getByText('This is a helper message')).toBeInTheDocument();
      expect(document.querySelector('i.fa-info-circle')).toBeInTheDocument();
    });

    it('renders with error message', () => {
      renderCustomDropdown({
        helperMessage: 'This is a helper message',
        errorMessage: 'This is an error message',
      });

      expect(screen.getByText('This is an error message')).toBeInTheDocument();
      expect(
        document.querySelector('i.fa-circle-exclamation'),
      ).toBeInTheDocument();
      expect(screen.queryByText('This is a helper message')).toBeNull();
    });

    it('renders as form field with selected value', () => {
      renderCustomDropdown({
        styleAsFormField: true,
        selectedValueText: 'Selected Option',
      });

      expect(screen.getByText('Dropdown label')).toBeInTheDocument();
      expect(getTrigger()).toHaveTextContent('Selected Option');
      expect(getTrigger()).not.toHaveTextContent('Dropdown label');
    });
  });

  describe('DOM and ARIA contract', () => {
    it('renders the root with its id, hook attribute and className', () => {
      renderCustomDropdown({
        className: 'consumer-class',
        'aria-describedby': 'hint',
      });

      const root = getRoot();
      expect(root).toHaveAttribute('id', 'test-dropdown-dropdown');
      expect(root).toHaveAttribute('data-dropdown-root');
      expect(root).toHaveClass('consumer-class');
      expect(root).not.toHaveAttribute('aria-describedby');
    });

    it('renders the field trigger with the legacy attributes', () => {
      renderCustomDropdown({
        'aria-describedby': 'hint',
        'aria-controls': 'menu-id',
      });

      const trigger = getTrigger();
      expect(trigger.tagName).toBe('BUTTON');
      expect(trigger).toHaveAttribute('id', 'test-dropdown-dropdown-button');
      expect(trigger).toHaveAttribute('type', 'button');
      expect(trigger).toHaveAttribute('data-toggle', 'dropdown');
      expect(trigger).toHaveAttribute('aria-haspopup', 'true');
      expect(trigger).toHaveAttribute('aria-describedby', 'hint');
      expect(trigger).toHaveAttribute('aria-controls', 'menu-id');
      expect(trigger).not.toHaveAttribute('aria-invalid');
      expect(trigger).not.toHaveAttribute('readonly');
      expect(trigger).not.toHaveAttribute('aria-expanded');
    });

    it('takes a caller aria-label in place of the default', () => {
      renderCustomDropdown({'aria-label': 'Filter units'});

      expect(
        screen.getByRole('button', {name: 'Filter units'}),
      ).toHaveAttribute('id', 'test-dropdown-dropdown-button');
      expect(
        screen.queryByRole('button', {name: 'test-dropdown filter dropdown'}),
      ).toBeNull();
    });

    it('keeps aria-invalid off the trigger with an error', () => {
      renderCustomDropdown({errorMessage: 'Error'});

      expect(getTrigger()).not.toHaveAttribute('aria-invalid');
    });

    it('renders the field trigger content in the legacy order', () => {
      renderCustomDropdown({
        isSomeValueSelected: true,
        icon: {iconName: 'filter', iconStyle: 'solid', title: 'Filter Icon'},
      });

      const children = Array.from(getTrigger().children);
      expect(children.map(child => child.tagName)).toEqual([
        'I',
        'I',
        'SPAN',
        'I',
      ]);
      expect(children[0]).toHaveClass('fa-check-circle');
      expect(children[1]).toHaveAttribute('title', 'Filter Icon');
      expect(children[2]).toHaveTextContent('Dropdown label');
      expect(children[3]).toHaveClass('fa-chevron-down');
    });

    it('draws no check-circle without a selected value', () => {
      renderCustomDropdown();

      expect(document.querySelector('i.fa-check-circle')).toBeNull();
    });

    it('renders a node as the selected value', () => {
      renderCustomDropdown({
        styleAsFormField: true,
        selectedValueText: <strong>Bold value</strong>,
      });

      expect(within(getTrigger()).getByText('Bold value').tagName).toBe(
        'STRONG',
      );
    });

    it('shows the field label only with styleAsFormField', () => {
      const {unmount} = renderCustomDropdown();
      expect(screen.getAllByText('Dropdown label')).toHaveLength(1);
      unmount();

      renderCustomDropdown({styleAsFormField: true});
      const label = screen.getByText('Dropdown label');
      expect(getTrigger()).not.toContainElement(label);
      expect(getRoot()).toContainElement(label);
      expect(label.closest('label')).toBeNull();
    });

    it('keeps the menu mounted inside the root while closed', () => {
      renderCustomDropdown();

      expect(openState()).toBe('closed');
      expect(getRoot()).toContainElement(screen.getByText('Dropdown content'));
    });

    it('closes on a mousedown outside the root', async () => {
      const user = userEvent.setup();
      renderCustomDropdown();

      await user.click(getTrigger());
      fireEvent.mouseDown(screen.getByText('Dropdown content'));
      expect(openState()).toBe('open');

      fireEvent.mouseDown(document.body);
      expect(openState()).toBe('closed');
    });

    it('closes on a keydown outside the root', async () => {
      const user = userEvent.setup();
      renderCustomDropdown();

      await user.click(getTrigger());
      fireEvent.keyDown(document.body, {key: 'a'});
      expect(openState()).toBe('closed');
    });

    it('closes on Escape, refocuses the trigger and lets the key propagate', async () => {
      const user = userEvent.setup();
      const onParentKeyDown = vi.fn();
      render(
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div onKeyDown={onParentKeyDown}>
          <ThemeProvider theme={CdoTheme}>
            <CustomDropdown name="test-dropdown" labelText="Label" size="m">
              <button type="button">Menu item</button>
              <OpenState name="test-dropdown" />
            </CustomDropdown>
          </ThemeProvider>
        </div>,
      );

      await user.click(getTrigger());
      screen.getByRole('button', {name: 'Menu item'}).focus();
      await user.keyboard('{Escape}');

      expect(openState()).toBe('closed');
      expect(getTrigger()).toHaveFocus();
      expect(onParentKeyDown).toHaveBeenCalledWith(
        expect.objectContaining({key: 'Escape'}),
      );

      await user.click(getTrigger());
      expect(openState()).toBe('open');
    });

    it('closes when a child sets the context', async () => {
      const user = userEvent.setup();
      const CloseButton = () => {
        const {setActiveDropdownName} = useDropdownContext();
        return (
          <button type="button" onClick={() => setActiveDropdownName('')}>
            Close
          </button>
        );
      };
      renderCustomDropdown({}, <CloseButton />);

      await user.click(getTrigger());
      await user.click(screen.getByRole('button', {name: 'Close'}));
      expect(openState()).toBe('closed');
    });

    it('closes when another dropdown beside it is pressed', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider theme={CdoTheme}>
          <CustomDropdown name="first" labelText="First" size="m">
            <OpenState name="first" />
          </CustomDropdown>
          <CustomDropdown name="second" labelText="Second" size="m">
            <OpenState name="second" />
          </CustomDropdown>
        </ThemeProvider>,
      );

      await user.click(getTrigger('second'));
      expect(openState('second')).toBe('open');

      await user.click(getTrigger('first'));
      expect(openState('second')).toBe('closed');
      expect(openState('first')).toBe('open');

      await user.click(getTrigger('second'));
      expect(openState('first')).toBe('closed');
      expect(openState('second')).toBe('open');
    });

    it('leaves the page alone while open', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider theme={CdoTheme}>
          <p>Sibling</p>
          <CustomDropdown name="test-dropdown" labelText="Label" size="m">
            <div>Dropdown content</div>
          </CustomDropdown>
        </ThemeProvider>,
      );

      await user.click(getTrigger());
      expect(screen.getByText('Sibling').closest('[aria-hidden]')).toBeNull();
      expect(document.body.style.overflow).toBe('');
      expect(getRoot()).toContainElement(screen.getByText('Dropdown content'));
    });

    it('renders a read-only dropdown as a disabled trigger', async () => {
      const user = userEvent.setup();
      renderCustomDropdown({readOnly: true, errorMessage: 'Error'});

      expect(getTrigger()).toBeDisabled();
      expect(screen.getByText('Error')).toBeInTheDocument();
      await user.click(getTrigger());
      expect(openState()).toBe('closed');
    });

    it('does not dim the helper text of a read-only field', () => {
      renderCustomDropdown({
        readOnly: true,
        disabled: true,
        helperMessage: 'Locked',
      });

      expect(
        screen.getByText('Locked').closest('.MuiFormHelperText-root'),
      ).not.toHaveClass('Mui-disabled');
    });

    it('does not forward required', () => {
      renderCustomDropdown({...({required: true} as object)});

      expect(getTrigger()).not.toBeRequired();
    });

    it('warns once for the white color', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const {rerender} = renderCustomDropdown({color: 'white'});
      rerender(
        <ThemeProvider theme={CdoTheme}>
          <CustomDropdown
            name="test-dropdown"
            labelText="Other label"
            size="m"
            color="white"
          >
            <div />
          </CustomDropdown>
        </ThemeProvider>,
      );

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('`white` variant is deprecated'),
      );
      warn.mockRestore();
    });
  });

  describe('button triggers', () => {
    it('marks the button trigger hovered while open', async () => {
      const user = userEvent.setup();
      renderCustomDropdown({
        useMuiButtonAsTrigger: true,
        triggerButtonProps: {children: 'Open'},
      });

      expect(getTrigger()).not.toHaveAttribute('data-force-hover');
      await user.click(getTrigger());
      expect(getTrigger()).toHaveAttribute('data-force-hover', 'true');
      expect(openState()).toBe('open');
      await user.click(getTrigger());
      expect(getTrigger()).not.toHaveAttribute('data-force-hover');
    });

    it('gives the button trigger the legacy attributes', () => {
      renderCustomDropdown({
        useMuiButtonAsTrigger: true,
        triggerButtonProps: {children: 'Open', 'aria-hidden': false},
      });

      const trigger = getTrigger();
      expect(trigger).toHaveAttribute('id', 'test-dropdown-dropdown-button');
      expect(trigger).toHaveAttribute('data-toggle', 'dropdown');
      expect(trigger).toHaveAttribute('aria-haspopup', 'true');
      expect(trigger).toHaveAttribute('aria-hidden', 'false');
      expect(getRoot().firstElementChild).toBe(trigger);
    });

    it('names an IconButton trigger by labelText', () => {
      renderCustomDropdown({
        useMuiIconButtonAsTrigger: true,
        labelText: 'More actions',
        triggerButtonProps: {children: <i />},
      });

      expect(
        screen.getByRole('button', {name: 'More actions'}),
      ).toHaveAttribute('id', 'test-dropdown-dropdown-button');
    });

    it('prefers the triggerButtonProps aria-label', () => {
      renderCustomDropdown({
        useMuiIconButtonAsTrigger: true,
        triggerButtonProps: {children: <i />, 'aria-label': 'Options'},
      });

      expect(screen.getByRole('button', {name: 'Options'})).toBeInTheDocument();
    });

    it('renders a MUI Button for the deprecated DSCO trigger', async () => {
      const user = userEvent.setup();
      renderCustomDropdown({
        useDSCOButtonAsTrigger: true,
        triggerButtonProps: {children: 'DSCO'},
      });

      expect(getTrigger()).toHaveTextContent('DSCO');
      await user.click(getTrigger());
      expect(openState()).toBe('open');
    });

    it('disables the button trigger when read-only', () => {
      renderCustomDropdown({
        useMuiButtonAsTrigger: true,
        readOnly: true,
        triggerButtonProps: {children: 'Open'},
      });

      expect(getTrigger()).toBeDisabled();
    });
  });

  describe('matches what the DSCO CustomDropdown rendered', () => {
    const fieldTrigger = {
      tag: 'BUTTON',
      id: 'dd-dropdown-button',
      type: 'button',
      'data-toggle': 'dropdown',
      'aria-haspopup': 'true',
      'aria-label': 'dd filter dropdown',
    };
    const buttonTrigger = {...fieldTrigger, tabindex: '0'};
    const chevron = 'I.fa-solid.fa-chevron-down';

    // Recorded from the DSCO component before its source was deleted.
    const DSCO: MenuContract = {
      root: {id: 'dd-dropdown', 'data-dropdown-root': 'true'},
      trigger: fieldTrigger,
      triggerName: 'dd filter dropdown',
      triggerContent: ['SPAN|Label', chevron],
      focusable: true,
      text: 'LabelMenu',
      rows: [],
      actions: [],
    };

    it.each<
      [string, Partial<CustomDropdownProps>, Partial<MenuContract>, boolean?]
    >([
      ['default', {}, {}],
      ['open', {}, {}, true],
      [
        'selected, with an icon',
        {
          isSomeValueSelected: true,
          icon: {iconName: 'filter', iconStyle: 'solid', title: 'Filter'},
        },
        {
          triggerContent: [
            'I.fa-solid.fa-check-circle',
            'I.fa-solid.fa-filter[Filter]',
            'SPAN|Label',
            chevron,
          ],
        },
      ],
      [
        'styleAsFormField, with a helper',
        {
          styleAsFormField: true,
          selectedValueText: 'Chosen',
          helperMessage: 'Help',
          helperIcon: {iconName: 'info-circle'},
        },
        {triggerContent: ['SPAN|Chosen', chevron], text: 'LabelChosenMenuHelp'},
      ],
      [
        'error and helper',
        {errorMessage: 'Err', helperMessage: 'Help'},
        {text: 'LabelMenuErr'},
      ],
      [
        'disabled',
        {disabled: true, helperMessage: 'Help'},
        {
          trigger: {...fieldTrigger, disabled: ''},
          focusable: false,
          text: 'LabelMenuHelp',
        },
      ],
      [
        'read-only',
        {readOnly: true, errorMessage: 'Err'},
        {
          trigger: {...fieldTrigger, disabled: ''},
          focusable: false,
          text: 'LabelMenuErr',
        },
      ],
      [
        'aria props',
        {
          'aria-label': 'Named',
          'aria-describedby': 'hint',
          'aria-controls': 'menu',
        },
        {
          trigger: {
            ...fieldTrigger,
            'aria-label': 'Named',
            'aria-describedby': 'hint',
            'aria-controls': 'menu',
          },
          triggerName: 'Named',
        },
      ],
      [
        'everything else',
        {
          className: 'c',
          color: 'gray',
          size: 'xs',
          labelType: 'thin',
          menuPlacement: 'right',
          menuVerticalPlacement: 'top',
        },
        {},
      ],
      [
        'Button trigger',
        {useMuiButtonAsTrigger: true, triggerButtonProps: {children: 'Open'}},
        {trigger: buttonTrigger, triggerContent: [], text: 'OpenMenu'},
      ],
      [
        'Button trigger, open',
        {
          useMuiButtonAsTrigger: true,
          triggerButtonProps: {children: 'Open', className: 'x'},
        },
        {
          trigger: {...buttonTrigger, 'data-force-hover': 'true'},
          triggerContent: [],
          text: 'OpenMenu',
        },
        true,
      ],
      [
        'IconButton trigger',
        {
          useMuiIconButtonAsTrigger: true,
          triggerButtonProps: {children: <i />},
        },
        {
          trigger: {...buttonTrigger, 'aria-label': 'Label'},
          triggerName: 'Label',
          triggerContent: ['I'],
          text: 'Menu',
        },
      ],
      [
        'DSCO Button trigger, read-only',
        {
          useDSCOButtonAsTrigger: true,
          readOnly: true,
          triggerButtonProps: {children: 'Open', 'aria-label': 'Opener'},
        },
        {
          trigger: {
            ...buttonTrigger,
            tabindex: '-1',
            disabled: '',
            'aria-label': 'Opener',
          },
          triggerName: 'Opener',
          triggerContent: [],
          focusable: false,
          text: 'OpenMenu',
        },
      ],
    ])('%s', (_, props, dsco, open) => {
      const {container} = render(
        <ThemeProvider theme={CdoTheme}>
          <CustomDropdown name="dd" labelText="Label" size="m" {...props}>
            <p>Menu</p>
          </CustomDropdown>
        </ThemeProvider>,
      );
      if (open) {
        fireEvent.click(
          screen.getByRole('button', {
            name: dsco.triggerName ?? DSCO.triggerName,
          }),
        );
      }

      expect(menuContract(container)).toEqual({...DSCO, ...dsco});
    });
  });

  describe('exports', () => {
    it('exports the wrapper under its plain names only', async () => {
      const entry = await import('./../index');

      expect(Object.keys(entry).sort()).toEqual([
        'ActionDropdown',
        'CheckboxDropdown',
        'CustomDropdown',
        'IconDropdown',
        'SimpleDropdown',
        'dropdownColors',
      ]);
      expect(entry.CustomDropdown).toBe(CustomDropdown);
    });
  });
});
