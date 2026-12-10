/**
 * MuiTextField behavior: the legacy TextField tests, ported, then the DOM and
 * ARIA contract consumers rely on, checked against the legacy component where
 * a side-by-side comparison says more than a fixed expectation. Styling is
 * checked by the Storybook twins.
 */
import {ThemeProvider} from '@mui/material';
import TablePagination from '@mui/material/TablePagination';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ChangeEvent, createRef, useState} from 'react';
import {vi} from 'vitest';

import CdoTheme from '@/themes/code.org';

import TextField, {MuiTextField, MuiTextFieldProps} from './../index';

const renderMui = (props: Partial<MuiTextFieldProps> = {}) =>
  render(
    <ThemeProvider theme={CdoTheme}>
      <MuiTextField name="field" value="" onChange={() => {}} {...props} />
    </ThemeProvider>,
  );

describe('Design System - MuiTextField', () => {
  describe('legacy TextField tests, ported', () => {
    const renderTextField = (props: Partial<MuiTextFieldProps>) => {
      const Wrapper: React.FC = () => {
        const [value, setValue] = useState<MuiTextFieldProps['value']>(
          props.value || 'test-textfield',
        );
        const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
          setValue(e.target.value);
          if (props.onChange) {
            props?.onChange(e);
          }
        };
        return (
          <MuiTextField
            {...props}
            value={value}
            name="test-textfield-name"
            onChange={handleChange}
          />
        );
      };

      return render(
        <ThemeProvider theme={CdoTheme}>
          <Wrapper />
        </ThemeProvider>,
      );
    };

    it('renders with correct label', () => {
      renderTextField({label: 'TextField label'});

      const textField =
        screen.getByDisplayValue<HTMLInputElement>('test-textfield');
      const label = screen.getByText('TextField label');

      expect(textField).toBeInTheDocument();
      expect(label).toBeInTheDocument();
    });

    it('changes value via keyboard input', async () => {
      const user = userEvent.setup();
      const spyOnChange = vi.fn();

      renderTextField({label: 'TextField label', onChange: spyOnChange});

      const textField =
        screen.getByDisplayValue<HTMLInputElement>('test-textfield');

      await user.type(textField, '12');

      expect(spyOnChange).toHaveBeenCalledTimes(2);
      expect(textField.value).toBe('test-textfield12');
    });

    it("doesn't change value when disabled", async () => {
      const user = userEvent.setup();
      const spyOnChange = vi.fn();

      renderTextField({
        label: 'TextField label',
        disabled: true,
        onChange: spyOnChange,
      });

      const textField =
        screen.getByDisplayValue<HTMLInputElement>('test-textfield');

      await user.type(textField, '12');

      expect(spyOnChange).not.toHaveBeenCalled();
      expect(textField.value).toBe('test-textfield');
      expect(textField.disabled).toBe(true);
    });

    it("doesn't change value when readOnly", async () => {
      const user = userEvent.setup();
      const spyOnChange = vi.fn();

      renderTextField({
        label: 'TextField label',
        readOnly: true,
        onChange: spyOnChange,
      });

      const textField =
        screen.getByDisplayValue<HTMLInputElement>('test-textfield');

      await user.type(textField, '12');

      expect(spyOnChange).not.toHaveBeenCalled();
      expect(textField.value).toBe('test-textfield');
      expect(textField.readOnly).toBe(true);
    });

    it('wires the error message to the input for screen readers', () => {
      renderTextField({
        label: 'Email',
        errorMessage: 'That email is already in use.',
      });

      const input =
        screen.getByDisplayValue<HTMLInputElement>('test-textfield');
      expect(input).toHaveAttribute('aria-invalid', 'true');

      const describedBy = input.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();
      const errorEl = document.getElementById(describedBy as string);
      expect(errorEl).toHaveTextContent('That email is already in use.');
    });

    it('is not marked invalid without an error message', () => {
      renderTextField({label: 'Email'});
      const input =
        screen.getByDisplayValue<HTMLInputElement>('test-textfield');
      expect(input.getAttribute('aria-invalid')).not.toBe('true');
      expect(input).not.toHaveAttribute('aria-describedby');
    });

    it('merges a caller-supplied aria-describedby with the error id', () => {
      renderTextField({
        label: 'Email',
        errorMessage: 'Required.',
        ['aria-describedby']: 'hint-1',
      });
      const input =
        screen.getByDisplayValue<HTMLInputElement>('test-textfield');
      const describedBy = input.getAttribute('aria-describedby') ?? '';
      expect(describedBy.split(' ')).toContain('hint-1');
      const errorId = describedBy.split(' ').find(x => x !== 'hint-1');
      expect(document.getElementById(errorId as string)).toHaveTextContent(
        'Required.',
      );
    });

    it('forwards ref to the underlying input, so callers can focus it', () => {
      const ref = createRef<HTMLInputElement>();
      render(
        <MuiTextField
          ref={ref}
          name="test-textfield-name"
          value=""
          onChange={() => {}}
        />,
      );

      expect(ref.current).toBeInstanceOf(HTMLInputElement);
      expect(ref.current).toHaveAttribute('name', 'test-textfield-name');

      ref.current?.focus();
      expect(ref.current).toHaveFocus();
    });
  });

  describe('wrapping label', () => {
    it('wraps the label text, the input and the helper text in one <label>', () => {
      renderMui({label: 'Email', helperMessage: 'We never share it'});

      const input = screen.getByRole('textbox');
      const label = input.closest('label') as HTMLLabelElement;
      expect(label).toHaveTextContent('Email');
      expect(label).toHaveTextContent('We never share it');
      expect(label).not.toHaveAttribute('for');
    });

    it('wraps the error text in the same <label>', () => {
      renderMui({label: 'Email', errorMessage: 'Invalid'});

      const label = screen.getByRole('textbox').closest('label');
      expect(label).toHaveTextContent('Invalid');
    });

    it('names the input by the label and helper text, as the label wraps both', () => {
      renderMui({label: 'Email', helperMessage: 'We never share it'});

      expect(screen.getByRole('textbox')).toHaveAccessibleName(
        'Email We never share it',
      );
    });

    it('focuses the input when the label text is clicked', async () => {
      const user = userEvent.setup();
      renderMui({label: 'Email'});

      await user.click(screen.getByText('Email'));

      expect(screen.getByRole('textbox')).toHaveFocus();
    });

    it('adds no id, for or htmlFor anywhere', () => {
      const {container} = renderMui({
        label: 'Email',
        helperMessage: 'Help',
        helperIcon: {iconName: 'info-circle'},
      });

      expect(container.querySelectorAll('[id]')).toHaveLength(0);
      expect(container.querySelectorAll('[for]')).toHaveLength(0);
    });

    it('gives the input only the id the caller passes', () => {
      const {container} = renderMui({label: 'Email', id: 'email-input'});

      expect(screen.getByRole('textbox')).toHaveAttribute('id', 'email-input');
      expect(container.querySelectorAll('[id]')).toHaveLength(1);
    });

    it('draws no label text when label is not set', () => {
      renderMui({'aria-label': 'Family name'});

      const input = screen.getByRole('textbox', {name: 'Family name'});
      expect(input.closest('label')).toHaveTextContent('');
    });

    it('puts className on the wrapping <label>, not on the input', () => {
      renderMui({label: 'Email', className: 'consumer-field'});

      const input = screen.getByRole('textbox');
      expect(input.closest('label')).toHaveClass('consumer-field');
      expect(input).not.toHaveClass('consumer-field');
    });
  });

  describe('input attributes', () => {
    it('passes name, id, value, placeholder, type and autoComplete to the input', () => {
      renderMui({
        name: 'email',
        id: 'email',
        value: 'a@b.c',
        placeholder: 'you@example.com',
        inputType: 'email',
        autoComplete: 'email',
      });

      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('name', 'email');
      expect(input).toHaveAttribute('id', 'email');
      expect(input).toHaveValue('a@b.c');
      expect(input).toHaveAttribute('placeholder', 'you@example.com');
      expect(input).toHaveAttribute('type', 'email');
      expect(input).toHaveAttribute('autocomplete', 'email');
    });

    it.each(['text', 'email', 'password', 'number', 'date'] as const)(
      'renders inputType %s as the input type',
      inputType => {
        const {container} = renderMui({inputType});

        expect(container.querySelector('input')).toHaveAttribute(
          'type',
          inputType,
        );
      },
    );

    it('defaults the input type to text', () => {
      renderMui();

      expect(screen.getByRole('textbox')).toHaveAttribute('type', 'text');
    });

    it('passes maxLength, minLength, min, max and step to the input', () => {
      const {container} = renderMui({
        inputType: 'number',
        maxLength: 5,
        minLength: 1,
        min: 0,
        max: 10,
        step: 2,
      });

      const input = container.querySelector('input');
      expect(input).toHaveAttribute('maxlength', '5');
      expect(input).toHaveAttribute('minlength', '1');
      expect(input).toHaveAttribute('min', '0');
      expect(input).toHaveAttribute('max', '10');
      expect(input).toHaveAttribute('step', '2');
    });

    it('passes aria-label, aria-labelledby, style, role and data attributes to the input', () => {
      render(
        <>
          <span id="external-name">External name</span>
          <MuiTextField
            name="field"
            value=""
            onChange={() => {}}
            aria-label="Search"
            aria-labelledby="external-name"
            style={{width: '10rem'}}
            role="searchbox"
            data-1p-ignore="true"
          />
        </>,
      );

      const input = screen.getByRole('searchbox');
      expect(input).toHaveAttribute('aria-label', 'Search');
      expect(input).toHaveAccessibleName('External name');
      expect(input).toHaveStyle({width: '10rem'});
      expect(input).toHaveAttribute('data-1p-ignore', 'true');
    });

    it('passes unknown attributes through to the input unfiltered', () => {
      const unknown = {fullWidth: 'yes'} as Partial<MuiTextFieldProps>;
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      renderMui(unknown);
      consoleError.mockRestore();

      expect(screen.getByRole('textbox')).toHaveAttribute('fullwidth', 'yes');
    });

    it('marks the input required without drawing a marker', () => {
      const {container} = renderMui({label: 'Section code', required: true});

      const input = screen.getByRole('textbox', {name: 'Section code'});
      expect(input).toBeRequired();
      expect(input.closest('label')).not.toHaveTextContent('*');
      expect(container.querySelectorAll('[required]')).toHaveLength(1);
    });

    it('marks the input read-only, still focusable', async () => {
      const user = userEvent.setup();
      renderMui({label: 'Code', readOnly: true});

      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('readonly');
      await user.tab();
      expect(input).toHaveFocus();
    });

    it('sets neither size nor color on the input', () => {
      renderMui({size: 's', color: 'gray'});

      const input = screen.getByRole('textbox');
      expect(input).not.toHaveAttribute('size');
      expect(input).not.toHaveAttribute('color');
    });

    // jsdom drops var() border colours, so black and gray are told apart only
    // by the parity screenshots.
    it.each([
      ['s', 'black', '0.3125rem', 'var(--background-neutral-primary)'],
      ['m', 'gray', '0.5rem', 'var(--background-neutral-primary)'],
      ['l', 'white', '0.625rem', 'var(--background-neutral-primary-inverse)'],
    ] as const)(
      'styles size %s with color %s',
      (size, color, paddingTop, background) => {
        renderMui({size, color, label: 'Label', helperMessage: 'Help'});

        const style = getComputedStyle(screen.getByRole('textbox'));
        expect(style.paddingTop).toBe(paddingTop);
        expect(style.background).toBe(background);
      },
    );

    it('leaves an InputBase outside a FormControl unstyled', () => {
      const {container} = render(
        <ThemeProvider theme={CdoTheme}>
          <TablePagination
            component="div"
            count={30}
            rowsPerPage={10}
            page={0}
            onPageChange={() => {}}
            rowsPerPageOptions={[5, 10]}
          />
        </ThemeProvider>,
      );

      const select = container.querySelector('.MuiSelect-select') as Element;
      const style = getComputedStyle(select);
      expect(style.borderTopWidth).toBe('0px');
      expect(style.cursor).toBe('pointer');
    });
  });

  describe('events', () => {
    it('calls onChange with the native change event', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderMui({onChange});

      await user.type(screen.getByRole('textbox'), 'a');

      expect(onChange).toHaveBeenCalledTimes(1);
      const event = onChange.mock.calls[0][0];
      expect(event.target).toBe(screen.getByRole('textbox'));
    });

    it('calls onFocus, onBlur, onKeyDown, onKeyUp and onClick from the input', async () => {
      const user = userEvent.setup();
      const handlers = {
        onFocus: vi.fn(),
        onBlur: vi.fn(),
        onKeyDown: vi.fn(),
        onKeyUp: vi.fn(),
        onClick: vi.fn(),
      };
      renderMui(handlers);
      const input = screen.getByRole('textbox');

      await user.click(input);
      await user.keyboard('{Enter}');
      await user.tab();

      for (const handler of Object.values(handlers)) {
        expect(handler).toHaveBeenCalled();
        expect(handler.mock.calls[0][0].target).toBe(input);
      }
    });

    it('lets Tab reach the input and nothing else', async () => {
      const user = userEvent.setup();
      renderMui({
        label: 'Email',
        helperMessage: 'Help',
        helperIcon: {iconName: 'info-circle'},
      });

      await user.tab();
      expect(screen.getByRole('textbox')).toHaveFocus();
      await user.tab();
      expect(document.body).toHaveFocus();
    });

    it('takes initial focus only when autoFocus is set', () => {
      const {unmount} = renderMui();
      expect(screen.getByRole('textbox')).not.toHaveFocus();
      unmount();

      renderMui({autoFocus: true});
      expect(screen.getByRole('textbox')).toHaveFocus();
    });

    it('logs no warning or error on render', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});

      renderMui({
        label: 'Email',
        errorMessage: 'Invalid',
        size: 'l',
        color: 'white',
        disabled: true,
      });

      expect(warn).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      warn.mockRestore();
      error.mockRestore();
    });
  });

  describe('helper and error text', () => {
    it('shows the helper text, with its icon hidden from assistive technology', () => {
      renderMui({helperMessage: 'Help', helperIcon: {iconName: 'info-circle'}});

      expect(screen.getByText('Help')).toBeVisible();
      expect(screen.getByTestId('font-awesome-v6-icon')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
    });

    it("keeps a caller's aria-hidden on the helper icon", () => {
      renderMui({
        helperMessage: 'Help',
        helperIcon: {
          iconName: 'info-circle',
          'aria-hidden': false,
          title: 'Information',
        },
      });

      expect(screen.getByTestId('font-awesome-v6-icon')).toHaveAttribute(
        'aria-hidden',
        'false',
      );
    });

    it('replaces the helper text with the error text', () => {
      renderMui({helperMessage: 'Help', errorMessage: 'Invalid'});

      expect(screen.queryByText('Help')).not.toBeInTheDocument();
      expect(screen.getByText('Invalid')).toBeVisible();
    });

    it('hides the error icon from assistive technology', () => {
      renderMui({errorMessage: 'Invalid'});

      expect(screen.getByTestId('font-awesome-v6-icon')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
    });

    it('describes the input by the error text', () => {
      renderMui({label: 'Email', errorMessage: 'Invalid'});

      expect(screen.getByRole('textbox')).toHaveAccessibleDescription(
        'Invalid',
      );
    });

    it('lists the error id before the caller aria-describedby', () => {
      renderMui({errorMessage: 'Invalid', 'aria-describedby': 'hint'});

      const [first, second] = (
        screen.getByRole('textbox').getAttribute('aria-describedby') ?? ''
      ).split(' ');
      expect(document.getElementById(first)).toHaveTextContent('Invalid');
      expect(second).toBe('hint');
    });

    it("keeps the caller's aria-describedby and aria-invalid without an error", () => {
      renderMui({'aria-describedby': 'hint', 'aria-invalid': true});

      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('aria-describedby', 'hint');
      expect(input).toBeInvalid();
    });

    it('leaves aria-invalid off without an error', () => {
      renderMui({label: 'Email'});

      expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-invalid');
    });
  });

  describe('disabled', () => {
    it('disables the input and sets aria-disabled', () => {
      renderMui({label: 'Email', disabled: true});

      const input = screen.getByRole('textbox');
      expect(input).toBeDisabled();
      expect(input).toHaveAttribute('aria-disabled', 'true');
    });

    it('leaves aria-disabled off an enabled input', () => {
      renderMui({label: 'Email'});

      expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-disabled');
    });

    it("keeps the caller's aria-disabled on an enabled input", () => {
      renderMui({'aria-disabled': true});

      expect(screen.getByRole('textbox')).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('skips the disabled input when tabbing', async () => {
      const user = userEvent.setup();
      renderMui({disabled: true});

      await user.tab();

      expect(screen.getByRole('textbox')).not.toHaveFocus();
    });
  });

  describe('matches the legacy TextField', () => {
    // Generated ids differ between the two renders, so each id becomes the
    // text of the element it names.
    const contract = (container: HTMLElement) => {
      const input = container.querySelector('input') as HTMLInputElement;
      const attributes = Object.fromEntries(
        [...input.attributes]
          .filter(a => !['class', 'aria-describedby'].includes(a.name))
          .map(a => [a.name, a.value]),
      );
      const describedBy = (input.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter(Boolean)
        .map(id => document.getElementById(id)?.textContent ?? id);
      let name = '';
      let description = '';
      within(container).getByRole('textbox', {
        name: (computed: string) => ((name = computed), true),
        description: (computed: string) => ((description = computed), true),
      });
      const label = input.closest('label') as HTMLLabelElement;
      return {
        attributes,
        describedBy,
        name,
        description,
        labelText: label.textContent,
        labelAttributes: label.getAttributeNames(),
        ids: container.querySelectorAll('[id]').length,
      };
    };

    it.each<[string, Partial<MuiTextFieldProps>]>([
      ['default', {label: 'Label'}],
      ['no label', {'aria-label': 'Name'}],
      ['helper', {label: 'Label', helperMessage: 'Help'}],
      [
        'helper icon',
        {
          label: 'Label',
          helperMessage: 'Help',
          helperIcon: {iconName: 'info-circle'},
        },
      ],
      ['error', {label: 'Label', errorMessage: 'Err'}],
      [
        'error and describedby',
        {label: 'Label', errorMessage: 'Err', 'aria-describedby': 'x'},
      ],
      ['disabled', {label: 'Label', disabled: true}],
      ['read-only', {label: 'Label', readOnly: true}],
      ['required', {label: 'Label', required: true}],
      [
        'everything else',
        {
          id: 'f',
          label: 'Label',
          value: 'v',
          placeholder: 'p',
          inputType: 'email',
          autoComplete: 'email',
          maxLength: 9,
          minLength: 1,
          size: 'l',
          color: 'white',
          className: 'c',
          style: {width: '5rem'},
          title: 't',
        },
      ],
    ])('%s', (_, props) => {
      const shared = {name: 'field', onChange: () => {}, value: '', ...props};
      const legacy = render(<TextField {...shared} />);
      const mui = render(
        <ThemeProvider theme={CdoTheme}>
          <MuiTextField {...shared} />
        </ThemeProvider>,
      );

      expect(contract(mui.container)).toEqual(contract(legacy.container));
    });
  });

  describe('shared globals', () => {
    it('leaves <html> and <body> as it found them when legacy and MUI fields unmount out of order', () => {
      const before = {
        html: document.documentElement.getAttributeNames(),
        body: document.body.getAttributeNames(),
        bodyStyle: document.body.getAttribute('style'),
      };
      const legacy = render(
        <TextField name="a" value="" onChange={() => {}} label="A" />,
      );
      const mui = render(
        <ThemeProvider theme={CdoTheme}>
          <MuiTextField name="b" value="" onChange={() => {}} label="B" />
        </ThemeProvider>,
      );

      legacy.unmount();
      mui.unmount();

      expect({
        html: document.documentElement.getAttributeNames(),
        body: document.body.getAttributeNames(),
        bodyStyle: document.body.getAttribute('style'),
      }).toEqual(before);
    });
  });
});
