/**
 * MuiCustomDropdown behavior: the legacy CustomDropdown tests, ported, then
 * the DOM and ARIA contract consumers, app code and UI tests rely on. Open
 * state is read from inside the menu through the public `useDropdownContext`,
 * as ThemeDropdown's ThemeMenu reads it. Styling is checked by the Storybook
 * twins.
 */
import {ThemeProvider} from '@mui/material';
import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ReactNode} from 'react';
import {vi} from 'vitest';

import {useDropdownContext} from '@/common/contexts';
import CdoTheme from '@/themes/code.org';

import {
  CustomDropdown,
  MuiCustomDropdown,
  MuiCustomDropdownProps,
} from './../index';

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

const renderMui = (
  props: Partial<MuiCustomDropdownProps> = {},
  children: ReactNode = <div>Dropdown content</div>,
) => {
  const name = props.name || 'test-dropdown';
  return render(
    <ThemeProvider theme={CdoTheme}>
      <MuiCustomDropdown
        name={name}
        labelText="Dropdown label"
        size="m"
        {...props}
      >
        {children}
        <OpenState name={name} />
      </MuiCustomDropdown>
    </ThemeProvider>,
  );
};

const getTrigger = (name = 'test-dropdown') =>
  screen.getByRole('button', {name: `${name} filter dropdown`});

const getRoot = (name = 'test-dropdown') =>
  getTrigger(name).closest('[data-dropdown-root]') as HTMLElement;

describe('Design System - MuiCustomDropdown', () => {
  describe('legacy CustomDropdown tests, ported', () => {
    it('renders with correct text and children', () => {
      renderMui();

      expect(screen.getByText('Dropdown label')).toBeInTheDocument();
      expect(screen.getByText('Dropdown content')).toBeInTheDocument();
    });

    it('opens and closes when clicked', async () => {
      const user = userEvent.setup();
      renderMui();

      expect(openState()).toBe('closed');
      await user.click(getTrigger());
      expect(openState()).toBe('open');
      await user.click(getTrigger());
      expect(openState()).toBe('closed');
    });

    it("doesn't open when disabled", async () => {
      const user = userEvent.setup();
      renderMui({disabled: true});

      expect(getTrigger()).toBeDisabled();
      await user.click(getTrigger());
      expect(openState()).toBe('closed');
    });

    it('renders with a custom icon', () => {
      renderMui({
        icon: {iconName: 'filter', iconStyle: 'solid', title: 'Filter Icon'},
      });

      expect(screen.getByTitle('Filter Icon')).toBeInTheDocument();
    });

    it('renders with MUI button as trigger', () => {
      renderMui({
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
      renderMui({
        helperMessage: 'This is a helper message',
        helperIcon: {iconName: 'info-circle', iconStyle: 'solid'},
      });

      expect(screen.getByText('This is a helper message')).toBeInTheDocument();
      expect(document.querySelector('i.fa-info-circle')).toBeInTheDocument();
    });

    it('renders with error message', () => {
      renderMui({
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
      renderMui({styleAsFormField: true, selectedValueText: 'Selected Option'});

      expect(screen.getByText('Dropdown label')).toBeInTheDocument();
      expect(getTrigger()).toHaveTextContent('Selected Option');
      expect(getTrigger()).not.toHaveTextContent('Dropdown label');
    });
  });

  describe('DOM and ARIA contract', () => {
    it('renders the root with its id, hook attribute and className', () => {
      renderMui({className: 'consumer-class', 'aria-describedby': 'hint'});

      const root = getRoot();
      expect(root).toHaveAttribute('id', 'test-dropdown-dropdown');
      expect(root).toHaveAttribute('data-dropdown-root');
      expect(root).toHaveClass('consumer-class');
      expect(root).not.toHaveAttribute('aria-describedby');
    });

    it('renders the field trigger with the legacy attributes', () => {
      renderMui({'aria-describedby': 'hint', 'aria-controls': 'menu-id'});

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
      renderMui({'aria-label': 'Filter units'});

      expect(
        screen.getByRole('button', {name: 'Filter units'}),
      ).toHaveAttribute('id', 'test-dropdown-dropdown-button');
      expect(
        screen.queryByRole('button', {name: 'test-dropdown filter dropdown'}),
      ).toBeNull();
    });

    it('keeps aria-invalid off the trigger with an error', () => {
      renderMui({errorMessage: 'Error'});

      expect(getTrigger()).not.toHaveAttribute('aria-invalid');
    });

    it('renders the field trigger content in the legacy order', () => {
      renderMui({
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
      renderMui();

      expect(document.querySelector('i.fa-check-circle')).toBeNull();
    });

    it('renders a node as the selected value', () => {
      renderMui({
        styleAsFormField: true,
        selectedValueText: <strong>Bold value</strong>,
      });

      expect(within(getTrigger()).getByText('Bold value').tagName).toBe(
        'STRONG',
      );
    });

    it('shows the field label only with styleAsFormField', () => {
      const {unmount} = renderMui();
      expect(screen.getAllByText('Dropdown label')).toHaveLength(1);
      unmount();

      renderMui({styleAsFormField: true});
      const label = screen.getByText('Dropdown label');
      expect(getTrigger()).not.toContainElement(label);
      expect(getRoot()).toContainElement(label);
      expect(label.closest('label')).toBeNull();
    });

    it('keeps the menu mounted inside the root while closed', () => {
      renderMui();

      expect(openState()).toBe('closed');
      expect(getRoot()).toContainElement(screen.getByText('Dropdown content'));
    });

    it('closes on a mousedown outside the root', async () => {
      const user = userEvent.setup();
      renderMui();

      await user.click(getTrigger());
      fireEvent.mouseDown(screen.getByText('Dropdown content'));
      expect(openState()).toBe('open');

      fireEvent.mouseDown(document.body);
      expect(openState()).toBe('closed');
    });

    it('closes on a keydown outside the root', async () => {
      const user = userEvent.setup();
      renderMui();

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
            <MuiCustomDropdown name="test-dropdown" labelText="Label" size="m">
              <button type="button">Menu item</button>
              <OpenState name="test-dropdown" />
            </MuiCustomDropdown>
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
      renderMui({}, <CloseButton />);

      await user.click(getTrigger());
      await user.click(screen.getByRole('button', {name: 'Close'}));
      expect(openState()).toBe('closed');
    });

    it('closes when a legacy dropdown beside it is pressed', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider theme={CdoTheme}>
          <CustomDropdown name="legacy" labelText="Legacy" size="m">
            <OpenState name="legacy" />
          </CustomDropdown>
          <MuiCustomDropdown name="mui" labelText="Mui" size="m">
            <OpenState name="mui" />
          </MuiCustomDropdown>
        </ThemeProvider>,
      );

      await user.click(getTrigger('mui'));
      expect(openState('mui')).toBe('open');

      await user.click(getTrigger('legacy'));
      expect(openState('mui')).toBe('closed');
      expect(openState('legacy')).toBe('open');

      await user.click(getTrigger('mui'));
      expect(openState('legacy')).toBe('closed');
      expect(openState('mui')).toBe('open');
    });

    it('leaves the page alone while open', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider theme={CdoTheme}>
          <p>Sibling</p>
          <MuiCustomDropdown name="test-dropdown" labelText="Label" size="m">
            <div>Dropdown content</div>
          </MuiCustomDropdown>
        </ThemeProvider>,
      );

      await user.click(getTrigger());
      expect(screen.getByText('Sibling').closest('[aria-hidden]')).toBeNull();
      expect(document.body.style.overflow).toBe('');
      expect(getRoot()).toContainElement(screen.getByText('Dropdown content'));
    });

    it('renders a read-only dropdown as a disabled trigger', async () => {
      const user = userEvent.setup();
      renderMui({readOnly: true, errorMessage: 'Error'});

      expect(getTrigger()).toBeDisabled();
      expect(screen.getByText('Error')).toBeInTheDocument();
      await user.click(getTrigger());
      expect(openState()).toBe('closed');
    });

    it('does not dim the helper text of a read-only field', () => {
      renderMui({readOnly: true, disabled: true, helperMessage: 'Locked'});

      expect(
        screen.getByText('Locked').closest('.MuiFormHelperText-root'),
      ).not.toHaveClass('Mui-disabled');
    });

    it('does not forward required', () => {
      renderMui({...({required: true} as object)});

      expect(getTrigger()).not.toBeRequired();
    });

    it('warns once for the white color', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const {rerender} = renderMui({color: 'white'});
      rerender(
        <ThemeProvider theme={CdoTheme}>
          <MuiCustomDropdown
            name="test-dropdown"
            labelText="Other label"
            size="m"
            color="white"
          >
            <div />
          </MuiCustomDropdown>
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
      renderMui({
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
      renderMui({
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
      renderMui({
        useMuiIconButtonAsTrigger: true,
        labelText: 'More actions',
        triggerButtonProps: {children: <i />},
      });

      expect(
        screen.getByRole('button', {name: 'More actions'}),
      ).toHaveAttribute('id', 'test-dropdown-dropdown-button');
    });

    it('prefers the triggerButtonProps aria-label', () => {
      renderMui({
        useMuiIconButtonAsTrigger: true,
        triggerButtonProps: {children: <i />, 'aria-label': 'Options'},
      });

      expect(screen.getByRole('button', {name: 'Options'})).toBeInTheDocument();
    });

    it('renders a MUI Button for the deprecated DSCO trigger', async () => {
      const user = userEvent.setup();
      renderMui({
        useDSCOButtonAsTrigger: true,
        triggerButtonProps: {children: 'DSCO'},
      });

      expect(getTrigger()).toHaveTextContent('DSCO');
      await user.click(getTrigger());
      expect(openState()).toBe('open');
    });

    it('disables the button trigger when read-only', () => {
      renderMui({
        useMuiButtonAsTrigger: true,
        readOnly: true,
        triggerButtonProps: {children: 'Open'},
      });

      expect(getTrigger()).toBeDisabled();
    });
  });
});
