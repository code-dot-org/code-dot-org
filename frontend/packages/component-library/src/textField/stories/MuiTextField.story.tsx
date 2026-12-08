import {Meta, StoryFn} from '@storybook/react-vite';

import {MuiTextField, MuiTextFieldProps} from '../index';

/**
 * Twins of the DesignSystem/TextField stories: same export names, args and
 * templates, on the MUI wrapper, except that the white field sits on a dark
 * surface.
 */
export default {
  title: 'DesignSystem/TextField/MuiTextField',
  component: MuiTextField,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<MuiTextFieldProps> = args => (
  <MuiTextField {...args} />
);
const MultipleTemplate: StoryFn<{
  components: MuiTextFieldProps[];
}> = args => (
  <>
    {args.components?.map(componentArg => (
      <MuiTextField key={componentArg.name} {...componentArg} />
    ))}
  </>
);

// The white field is drawn for dark surfaces; on the page background its
// label fails contrast.
const ColorsTemplate: StoryFn<{
  components: MuiTextFieldProps[];
}> = args => (
  <>
    {args.components?.map(componentArg =>
      componentArg.color === 'white' ? (
        <div
          key={componentArg.name}
          style={{
            padding: '1rem',
            background: 'var(--background-neutral-primary-inverse)',
          }}
        >
          <MuiTextField {...componentArg} />
        </div>
      ) : (
        <MuiTextField key={componentArg.name} {...componentArg} />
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
