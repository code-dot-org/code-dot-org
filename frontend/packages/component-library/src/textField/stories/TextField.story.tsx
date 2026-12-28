import {Meta, StoryFn, StoryObj} from '@storybook/react-vite';
import {expect, userEvent, within} from 'storybook/test';

import TextField, {TextFieldProps} from '../index';

import storyStyles from './textFieldStories.module.scss';

export default {
  title: 'DesignSystem/TextField',
  component: TextField,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<TextFieldProps> = args => <TextField {...args} />;
const MultipleTemplate: StoryFn<{
  components: TextFieldProps[];
}> = args => (
  <>
    {args.components?.map(componentArg => (
      <TextField key={componentArg.name} {...componentArg} />
    ))}
  </>
);

// The white field is drawn for dark surfaces; on the page background its
// label fails contrast.
const ColorsTemplate: StoryFn<{
  components: TextFieldProps[];
}> = args => (
  <>
    {args.components?.map(componentArg =>
      componentArg.color === 'white' ? (
        <div key={componentArg.name} className={storyStyles.darkSurface}>
          <TextField {...componentArg} />
        </div>
      ) : (
        <TextField key={componentArg.name} {...componentArg} />
      ),
    )}
  </>
);

const defaultArgs = {
  onChange: () => null,
};

export const DefaultTextField = SingleTemplate.bind({});
DefaultTextField.args = {
  ...defaultArgs,
  name: 'textfield_default',
  label: 'TextField Label',
};

export const WithErrorTextField = SingleTemplate.bind({});
WithErrorTextField.args = {
  ...defaultArgs,
  name: 'textfield_error',
  label: 'TextField Label',
  errorMessage: 'Error message',
};

export const PasswordTextField = SingleTemplate.bind({});
PasswordTextField.args = {
  ...defaultArgs,
  name: 'textfield_password',
  label: 'Password TextField Label',
  inputType: 'password',
};

export const NumberTextField = SingleTemplate.bind({});
NumberTextField.args = {
  ...defaultArgs,
  name: 'textfield_number',
  label: 'Number TextField Label',
  inputType: 'number',
};

export const EmailTextField = SingleTemplate.bind({});
EmailTextField.args = {
  ...defaultArgs,
  name: 'textfield_email',
  label: 'Email TextField Label',
  inputType: 'email',
};

export const DateTextField = SingleTemplate.bind({});
DateTextField.args = {
  ...defaultArgs,
  name: 'textfield_date',
  label: 'Date TextField Label',
  inputType: 'date',
};

export const WithHelperMessageTextField = SingleTemplate.bind({});
WithHelperMessageTextField.args = {
  ...defaultArgs,
  name: 'textfield_helper_message',
  label: 'TextField Label',
  helperMessage: 'Helper message',
};

export const WithHelperMessageAndIconTextField = SingleTemplate.bind({});
WithHelperMessageAndIconTextField.args = {
  ...defaultArgs,
  name: 'textfield_helper_icon',
  label: 'TextField Label',
  helperIcon: {
    iconName: 'info-circle',
  },
  helperMessage: 'Helper message',
};

export const WithPlaceholderTextField = SingleTemplate.bind({});
WithPlaceholderTextField.args = {
  ...defaultArgs,
  name: 'textfield_placeholder',
  label: 'TextField Label',
  placeholder: 'Placeholder',
};

export const DisabledTextField = SingleTemplate.bind({});
DisabledTextField.args = {
  ...defaultArgs,
  name: 'textfield_disabled',
  label: 'TextField Label',
  disabled: true,
};

export const ReadOnlyTextField = SingleTemplate.bind({});
ReadOnlyTextField.args = {
  ...defaultArgs,
  name: 'textfield_readOnly',
  label: 'TextField Label',
  readOnly: true,
};

export const GroupOfTextFieldColors = ColorsTemplate.bind({});
GroupOfTextFieldColors.args = {
  components: [
    {
      ...defaultArgs,
      name: 'textfield_color_black',
      label: 'Black TextField',
      color: 'black',
    },
    {
      ...defaultArgs,
      name: 'textfield_color_gray',
      label: 'Gray TextField',
      color: 'gray',
    },
    {
      ...defaultArgs,
      name: 'textfield_color_white',
      label: 'White TextField',
      color: 'white',
    },
  ],
};

export const GroupOfTextFieldSizes = MultipleTemplate.bind({});
GroupOfTextFieldSizes.args = {
  components: [
    {
      ...defaultArgs,
      name: 'textfield_size_l',
      label: 'L TextField',
      helperIcon: {
        iconName: 'info-circle',
      },
      helperMessage: 'Helper message',
      size: 'l',
    },
    {
      ...defaultArgs,
      name: 'textfield_size_m',
      label: 'M TextField',
      helperIcon: {
        iconName: 'info-circle',
      },
      helperMessage: 'Helper message',
      size: 'm',
    },
    {
      ...defaultArgs,
      name: 'textfield_size_s',
      label: 'S TextField',
      helperIcon: {
        iconName: 'info-circle',
      },
      helperMessage: 'Helper message',
      size: 's',
    },
  ],
};

type FieldsArgs = {components: TextFieldProps[]};

const inputNamed = (canvasElement: HTMLElement, name: string) => {
  const input = canvasElement.querySelector(`input[name="${name}"]`);
  if (!input) throw new Error(`No input named ${name}`);
  return input as HTMLInputElement;
};

const labelOf = (input: HTMLElement) =>
  input.closest('label') as HTMLLabelElement;

const labelTextOf = (input: HTMLElement) =>
  labelOf(input).querySelector('.MuiFormLabel-root') as HTMLElement;

const helperOf = (input: HTMLElement) =>
  labelOf(input).querySelector('.MuiFormHelperText-root') as HTMLElement;

// Resolves each expected value on a probe, so tokens follow the current brand and theme.
const expectComputed = async (
  element: Element,
  declarations: Record<string, string>,
  pseudoElement?: string,
) => {
  const probe = document.createElement('div');
  probe.style.borderStyle = 'solid';
  probe.style.outlineStyle = 'solid';
  document.body.append(probe);
  try {
    for (const [property, value] of Object.entries(declarations)) {
      probe.style.setProperty(property, value);
      await expect(
        getComputedStyle(element, pseudoElement).getPropertyValue(property),
        `${property} of ${element.tagName.toLowerCase()}${pseudoElement ?? ''}`,
      ).toBe(getComputedStyle(probe).getPropertyValue(property));
    }
  } finally {
    probe.remove();
  }
};

const RING = {
  'outline-style': 'solid',
  'outline-width': '2px',
  'outline-offset': '0.125rem',
  'outline-color': 'var(--border-focused-primary)',
};

export const FilledTextFields: StoryObj<FieldsArgs> = {
  render: ColorsTemplate,
  args: {
    components: (['black', 'gray', 'white'] as const).map(color => ({
      ...defaultArgs,
      name: `textfield_filled_${color}`,
      label: `Filled ${color} TextField`,
      value: 'Filled value',
      color,
    })),
  },
  play: async ({canvasElement}) => {
    for (const [color, border, background, text] of [
      [
        'black',
        '--borders-neutral-solid',
        '--background-neutral-primary',
        '--text-neutral-primary',
      ],
      [
        'gray',
        '--borders-neutral-strong',
        '--background-neutral-primary',
        '--text-neutral-primary',
      ],
      [
        'white',
        '--neutral-base-white',
        '--background-neutral-primary-inverse',
        '--text-neutral-inverse',
      ],
    ]) {
      const input = inputNamed(canvasElement, `textfield_filled_${color}`);
      await expect(input).toHaveValue('Filled value');
      await expectComputed(input, {
        color: `var(${text})`,
        'caret-color':
          color === 'white'
            ? 'var(--text-neutral-inverse)'
            : 'var(--text-brand-secondary)',
        'font-size': 'var(--font-size-body-md)',
        'font-weight': 'var(--font-weight-regular)',
        'border-color': `var(${border})`,
        'background-color': `var(${background})`,
      });
    }
  },
};

export const FocusVisibleTextFields: StoryObj<FieldsArgs> = {
  render: ColorsTemplate,
  args: {
    components: (['black', 'gray', 'white'] as const).map(color => ({
      ...defaultArgs,
      name: `textfield_focus_${color}`,
      label: `Focused ${color} TextField`,
      color,
    })),
  },
  play: async ({canvasElement}) => {
    for (const [color, border, text] of [
      ['black', '--borders-neutral-solid', '--text-neutral-primary'],
      ['gray', '--borders-neutral-strong', '--text-neutral-primary'],
      ['white', '--neutral-base-white', '--text-neutral-inverse'],
    ]) {
      await userEvent.tab();
      const input = inputNamed(canvasElement, `textfield_focus_${color}`);

      await expect(input).toHaveFocus();
      await expect(input.matches(':focus-visible')).toBe(true);
      await expectComputed(input, {
        ...RING,
        'border-color': `var(${border})`,
      });
      // MUI marks the label focused; its focused colour must not apply.
      await expect(labelTextOf(input)).toHaveClass('Mui-focused');
      await expectComputed(labelTextOf(input), {color: `var(${text})`});
    }
  },
};

export const ErrorWithDisabledTextFields: StoryObj<FieldsArgs> = {
  render: ColorsTemplate,
  args: {
    components: [
      {color: 'black', disabled: true},
      {color: 'gray'},
      {color: 'gray', disabled: true},
      {color: 'white'},
      {color: 'white', disabled: true},
    ].map(({color, disabled}) => ({
      ...defaultArgs,
      name: `textfield_error_${color}${disabled ? '_disabled' : ''}`,
      label: `${color} error${disabled ? ', disabled' : ''}`,
      errorMessage: 'Error message',
      color: color as TextFieldProps['color'],
      disabled,
    })),
  },
  play: async ({canvasElement}) => {
    for (const [name, border, helper] of [
      // Disabled is declared after the black error rule, so it wins.
      [
        'textfield_error_black_disabled',
        '--borders-neutral-disabled',
        '--text-neutral-disabled',
      ],
      [
        'textfield_error_gray',
        '--borders-error-primary',
        '--text-error-primary',
      ],
      // Gray's error rule is declared after disabled, so its border wins.
      [
        'textfield_error_gray_disabled',
        '--borders-error-primary',
        '--text-neutral-disabled',
      ],
      [
        'textfield_error_white',
        '--neutral-base-white',
        '--text-neutral-inverse',
      ],
      // A disabled input also matches :read-only, declared last for white.
      [
        'textfield_error_white_disabled',
        '--neutral-gray-70',
        '--text-neutral-tertiary',
      ],
    ]) {
      const input = inputNamed(canvasElement, name);
      await expect(input).toBeInvalid();
      await expectComputed(input, {'border-color': `var(${border})`});
      await expectComputed(helperOf(input), {color: `var(${helper})`});
    }
  },
};

export const DisabledAndReadOnlyTextFields: StoryObj<FieldsArgs> = {
  render: ColorsTemplate,
  args: {
    components: [
      {color: 'gray', disabled: true},
      {color: 'gray', readOnly: true},
      {color: 'white', disabled: true},
      {color: 'white', readOnly: true},
    ].map(({color, disabled, readOnly}) => ({
      ...defaultArgs,
      name: `textfield_${color}_${disabled ? 'disabled' : 'read_only'}`,
      label: `${color} ${disabled ? 'disabled' : 'read-only'}`,
      value: disabled ? 'Disabled value' : 'Read-only value',
      color: color as TextFieldProps['color'],
      disabled,
      readOnly,
    })),
  },
  play: async ({canvasElement}) => {
    const grayDisabled = inputNamed(canvasElement, 'textfield_gray_disabled');
    const grayReadOnly = inputNamed(canvasElement, 'textfield_gray_read_only');
    const whiteDisabled = inputNamed(canvasElement, 'textfield_white_disabled');
    const whiteReadOnly = inputNamed(
      canvasElement,
      'textfield_white_read_only',
    );

    await expectComputed(grayDisabled, {
      'border-color': 'var(--borders-neutral-disabled)',
      'background-color': 'var(--background-neutral-secondary)',
      color: 'var(--text-neutral-disabled)',
      cursor: 'not-allowed',
    });
    await expectComputed(labelTextOf(grayDisabled), {
      color: 'var(--text-neutral-disabled)',
    });
    await expectComputed(grayReadOnly, {
      'border-color': 'var(--borders-neutral-disabled)',
      'background-color': 'var(--background-neutral-secondary)',
      cursor: 'not-allowed',
    });
    await expectComputed(whiteDisabled, {
      'border-color': 'var(--neutral-gray-70)',
      'background-color': 'var(--neutral-gray-90)',
      color: 'var(--text-neutral-tertiary)',
    });
    await expectComputed(labelTextOf(whiteDisabled), {
      color: 'var(--text-neutral-tertiary)',
    });
    await expectComputed(whiteReadOnly, {
      'border-color': 'var(--neutral-gray-70)',
      'background-color': 'var(--neutral-gray-90)',
    });

    // White's read-only border is declared after its focus border, so it stays.
    await userEvent.tab();
    await userEvent.tab();
    await expect(whiteReadOnly).toHaveFocus();
    await expectComputed(whiteReadOnly, {
      ...RING,
      'border-color': 'var(--neutral-gray-70)',
    });

    // Gray's focus border is declared after read-only, so it wins.
    await userEvent.tab({shift: true});
    await expect(grayReadOnly).toHaveFocus();
    await expectComputed(grayReadOnly, {
      ...RING,
      'border-color': 'var(--borders-neutral-strong)',
    });
  },
};

export const NoLabelTextField: StoryObj<TextFieldProps> = {
  render: SingleTemplate,
  args: {
    ...defaultArgs,
    name: 'textfield_no_label',
    'aria-label': 'Family name',
  },
  play: async ({canvasElement}) => {
    const input = within(canvasElement).getByRole('textbox', {
      name: 'Family name',
    });

    await expect(labelOf(input).querySelector('.MuiFormLabel-root')).toBe(null);
    await expect(labelOf(input)).toHaveTextContent('');
    await expect(input.getBoundingClientRect().top).toBe(
      labelOf(input).getBoundingClientRect().top,
    );
  },
};

export const SizesWithPlaceholderErrorAndIconTextFields: StoryObj<FieldsArgs> =
  {
    render: MultipleTemplate,
    args: {
      components: (['l', 's'] as const).flatMap(size => [
        {
          ...defaultArgs,
          name: `textfield_size_${size}_helper`,
          label: `${size.toUpperCase()} TextField`,
          placeholder: 'Placeholder',
          helperIcon: {iconName: 'info-circle'},
          helperMessage: 'Helper message',
          size,
        },
        {
          ...defaultArgs,
          name: `textfield_size_${size}_error`,
          label: `${size.toUpperCase()} TextField with error`,
          placeholder: 'Placeholder',
          errorMessage: 'Error message',
          size,
        },
      ]),
    },
    play: async ({canvasElement}) => {
      for (const [size, inputFont, padding, helperFont, gap] of [
        [
          'l',
          '--font-size-body-lg',
          '0.625rem 0.875rem',
          '--font-size-body-md',
          '0.375rem',
        ],
        [
          's',
          '--font-size-body-sm',
          '0.3125rem 0.625rem',
          '--font-size-body-xs',
          '0.25rem',
        ],
      ]) {
        const [paddingBlock, paddingInline] = padding.split(' ');
        for (const kind of ['helper', 'error']) {
          const input = inputNamed(
            canvasElement,
            `textfield_size_${size}_${kind}`,
          );
          await expectComputed(input, {
            'font-size': `var(${inputFont})`,
            'padding-top': paddingBlock,
            'padding-left': paddingInline,
            'border-color':
              kind === 'error'
                ? 'var(--borders-error-primary)'
                : 'var(--borders-neutral-solid)',
          });
          await expectComputed(
            input,
            {color: 'var(--text-neutral-placeholder)'},
            '::placeholder',
          );
          await expectComputed(helperOf(input), {
            'font-size': `var(${helperFont})`,
            'column-gap': gap,
            color:
              kind === 'error'
                ? 'var(--text-error-primary)'
                : 'var(--text-neutral-primary)',
          });
        }
      }
    },
  };

export const NarrowContainerTextField: StoryObj<TextFieldProps> = {
  render: args => (
    <div className={storyStyles.narrowContainer} data-testid="container">
      <TextField {...args} />
    </div>
  ),
  args: {
    ...defaultArgs,
    name: 'textfield_narrow',
    label: 'TextField Label',
    helperMessage: 'Helper message',
  },
  play: async ({canvasElement}) => {
    const container = within(canvasElement).getByTestId('container');
    const label = labelOf(inputNamed(canvasElement, 'textfield_narrow'));

    // The minimum width overflows the container; see Deferred changes row 8.
    await expectComputed(label, {'min-width': '18.75rem'});
    await expect(label.getBoundingClientRect().width).toBeGreaterThan(
      container.getBoundingClientRect().width,
    );
  },
};

export const RequiredTextField: StoryObj<TextFieldProps> = {
  render: SingleTemplate,
  args: {
    ...defaultArgs,
    name: 'textfield_required',
    label: 'TextField Label',
    required: true,
  },
  play: async ({canvasElement}) => {
    const input = inputNamed(canvasElement, 'textfield_required');

    await expect(input).toBeRequired();
    await expect(labelOf(input)).toHaveTextContent(/^TextField Label$/);
    await expect(canvasElement.querySelector('.Mui-required')).toBe(null);
    await expect(canvasElement.querySelector('.MuiFormLabel-asterisk')).toBe(
      null,
    );
  },
};
