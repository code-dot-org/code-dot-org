import {Meta, StoryFn} from '@storybook/react-vite';
import {useState} from 'react';

import {MuiSimpleDropdown, MuiSimpleDropdownProps} from './../index';

import styles from './muiSimpleDropdownStories.module.scss';

/**
 * Twins of the DesignSystem/Dropdown/Simple Dropdown stories: same export
 * names, args and templates, on the MUI wrapper. The row layout takes a class
 * where the legacy template has an inline style.
 */
export default {
  title: 'DesignSystem/Dropdown/MuiSimpleDropdown',
  component: MuiSimpleDropdown,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<MuiSimpleDropdownProps> = args => {
  const [value, setValues] = useState('');
  return (
    <MuiSimpleDropdown
      {...args}
      selectedValue={value || args.selectedValue}
      onChange={e => {
        setValues(e.target.value);
        args.onChange(e);
      }}
    />
  );
};

const MultipleTemplate: StoryFn<{
  components: MuiSimpleDropdownProps[];
}> = args => {
  const [values, setValues] = useState({} as Record<string, string>);

  return (
    <>
      <p>
        * Margins on this screen does not represent Component's margins, and are
        only added to improve storybook view *
      </p>
      <p>Multiple Dropdowns:</p>
      <div className={styles.row}>
        {args.components?.map(componentArg => (
          <MuiSimpleDropdown
            key={componentArg.name}
            {...componentArg}
            selectedValue={
              values[componentArg.name] || componentArg.selectedValue
            }
            onChange={e => {
              setValues({
                ...values,
                [componentArg.name]: e.target.value,
              });
              componentArg.onChange(e);
            }}
          />
        ))}
      </div>
    </>
  );
};

export const DefaultDropdown = SingleTemplate.bind({});
DefaultDropdown.args = {
  name: 'default-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2'},
  ],
  labelText: 'Default Dropdown',
  isLabelVisible: false,
  selectedValue: 'option-1',
  onChange: args => console.log(args, args.target.value),
  size: 'm',
};

export const ReadOnlyDropdown = SingleTemplate.bind({});
ReadOnlyDropdown.args = {
  name: 'disabled-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2'},
  ],
  selectedValue: 'option-1',
  labelText: 'ReadOnly Dropdown',
  onChange: args => console.log(args),
  readOnly: true,
  size: 'm',
};

export const DisabledDropdown = SingleTemplate.bind({});
DisabledDropdown.args = {
  name: 'disabled-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2'},
  ],
  selectedValue: 'option-1',
  labelText: 'Disabled Dropdown',
  onChange: args => console.log(args),
  disabled: true,
  size: 'm',
};

export const DisabledOptionDropdown = SingleTemplate.bind({});
DisabledOptionDropdown.args = {
  name: 'disabled-option-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2', disabled: true},
  ],
  selectedValue: 'option-1',
  labelText: 'Disabled Option Dropdown',
  onChange: args => console.log(args),
  size: 'm',
};

export const StyledAsFormFieldSimpleDropdown = SingleTemplate.bind({});
StyledAsFormFieldSimpleDropdown.args = {
  name: 'styled-as-field-simple-dropdown',
  items: [
    {
      value: 'option-1',
      text: 'Option 1 Long Description that should be truncated',
    },
    {value: 'option-2', text: 'Option 2'},
  ],
  selectedValue: 'option-1',
  labelText: 'Styled as Field SimpleDropdown',
  onChange: args => console.log(args),
  helperMessage: 'Helper message',
  size: 'm',
  styleAsFormField: true,
};

export const WithIconLeftSimpleDropdown = SingleTemplate.bind({});
WithIconLeftSimpleDropdown.args = {
  name: 'with-icon-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2'},
  ],
  selectedValue: 'option-1',
  labelText: 'Dropdown with IconLeft',
  onChange: args => console.log(args),
  iconLeft: {iconName: 'smile', iconStyle: 'solid'},
  size: 'm',
};

export const WithErrorDropdown = SingleTemplate.bind({});
WithErrorDropdown.args = {
  name: 'error-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2'},
  ],
  selectedValue: 'option-1',
  labelText: 'Error Dropdown',
  onChange: args => console.log(args),
  errorMessage: 'Error message',
  size: 'm',
};

export const WithHelperMessageDropdown = SingleTemplate.bind({});
WithHelperMessageDropdown.args = {
  name: 'helper-message-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2'},
  ],
  selectedValue: 'option-1',
  labelText: 'Helper Message Dropdown',
  onChange: args => console.log(args),
  helperMessage: 'Helper message',
  size: 'm',
};

export const WithHelperMessageAndIconDropdown = SingleTemplate.bind({});
WithHelperMessageAndIconDropdown.args = {
  name: 'helper-icon-dropdown',
  items: [
    {value: 'option-1', text: 'Option 1'},
    {value: 'option-2', text: 'Option 2'},
  ],
  selectedValue: 'option-1',
  labelText: 'Helper Icon Dropdown',
  onChange: args => console.log(args),
  helperIcon: {
    iconName: 'info-circle',
  },
  helperMessage: 'Helper message',
  size: 'm',
};

export const GroupedOptionsDropdown = SingleTemplate.bind({});
GroupedOptionsDropdown.args = {
  name: 'grouped-options-dropdown',
  itemGroups: [
    {
      label: 'Group 1',
      groupItems: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
    },
    {label: 'Group 2', groupItems: [{value: 'option-3', text: 'Option 3'}]},
  ],
  labelText: 'Grouped Options Dropdown',
  isLabelVisible: false,
  selectedValue: 'option-1',
  onChange: args => console.log(args, args.target.value),
  size: 'm',
};

export const ThickAndThinDropdowns = MultipleTemplate.bind({});
ThickAndThinDropdowns.args = {
  components: [
    {
      name: 'default-dropdown-white',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'Thick Dropdown',
      dropdownTextThickness: 'thick',
      onChange: args => console.log(args),
      size: 'm',
    },
    {
      name: 'default-dropdown-black',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'Thin Dropdown',
      dropdownTextThickness: 'thin',
      onChange: args => console.log(args),
      size: 'm',
    },
  ],
};

export const GroupOfDropdownColors = MultipleTemplate.bind({});
GroupOfDropdownColors.args = {
  components: [
    {
      name: 'default-dropdown-white',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'White Dropdown',
      onChange: args => console.log(args),
      size: 'm',
      color: 'white',
    },
    {
      name: 'default-dropdown-black',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'Black Dropdown',
      onChange: args => console.log(args),
      size: 'm',
      color: 'black',
    },
    {
      name: 'default-dropdown-gray',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'Gray Dropdown',
      onChange: args => console.log(args),
      size: 'm',
      color: 'gray',
    },
  ],
};
export const GroupOfSizesOfDropdown = MultipleTemplate.bind({});
GroupOfSizesOfDropdown.args = {
  components: [
    {
      name: 'default-dropdown-xs',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'XS Dropdown',
      onChange: args => console.log(args),
      size: 'xs',
    },
    {
      name: 'default-dropdown-s',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'S Dropdown',
      onChange: args => console.log(args),
      size: 's',
    },
    {
      name: 'default-dropdown-m',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'M Dropdown',
      onChange: args => console.log(args),
      size: 'm',
    },
    {
      name: 'default-dropdown-white',
      items: [
        {value: 'option-1', text: 'Option 1'},
        {value: 'option-2', text: 'Option 2'},
      ],
      selectedValue: 'option-1',
      labelText: 'L Dropdown',
      onChange: args => console.log(args),
      size: 'l',
    },
  ],
};
