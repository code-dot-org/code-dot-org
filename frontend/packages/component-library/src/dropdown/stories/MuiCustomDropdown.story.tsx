import {Button} from '@mui/material';
import {Meta, StoryFn} from '@storybook/react-vite';

import Link from '@/link/Link';

import MuiCustomDropdown, {MuiCustomDropdownProps} from '../MuiCustomDropdown';

/**
 * Twins of the DesignSystem/Dropdown/Custom Dropdown stories: same export
 * names, args, templates and play functions, on the MUI wrapper.
 */
export default {
  title: 'DesignSystem/Dropdown/MuiCustomDropdown',
  component: MuiCustomDropdown,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<MuiCustomDropdownProps> = args => {
  return (
    <MuiCustomDropdown
      {...args}
      name={args.name || 'custom-dropdown'}
      labelText={args.labelText || 'Custom Dropdown'}
    >
      <ul>
        <li key="1">
          <Button
            variant="contained"
            onClick={() => console.log('Item 1 clicked')}
          >
            MUI Button
          </Button>
        </li>
        <li key="2">
          <button onClick={() => console.log('Item 2 clicked')}>
            Native button
          </button>
        </li>
        <li key="button-3">
          <Link text="DSCO Link" href="http://example.com" />
        </li>
      </ul>
    </MuiCustomDropdown>
  );
};

export const DefaultCustomDropdown = SingleTemplate.bind({});
DefaultCustomDropdown.args = {
  name: 'default-dropdown',
  labelText: 'Default Dropdown',
  disabled: false,
  size: 'm',
  color: 'black',
};

export const DisabledCustomDropdown = SingleTemplate.bind({});
DisabledCustomDropdown.args = {
  name: 'disabled-dropdown',
  labelText: 'Disabled Dropdown',
  disabled: true,
  size: 'm',
};

export const WithIconCustomDropdown = SingleTemplate.bind({});
WithIconCustomDropdown.args = {
  name: 'with-icon-dropdown',
  labelText: 'Dropdown with Icon',
  icon: {
    iconName: 'filter',
    iconStyle: 'solid',
  },
  size: 'm',
};

export const WithSelectedValueCustomDropdown = SingleTemplate.bind({});
WithSelectedValueCustomDropdown.args = {
  name: 'with-selected-value-dropdown',
  labelText: 'Dropdown with Selected Value',
  isSomeValueSelected: true,
  size: 'm',
};

export const StyledAsFormFieldCustomDropdown = SingleTemplate.bind({});
StyledAsFormFieldCustomDropdown.args = {
  name: 'form-field-dropdown',
  labelText: 'Form Field Dropdown',
  styleAsFormField: true,
  selectedValueText: 'Selected Option',
  size: 'm',
};

export const WithHelperMessageCustomDropdown = SingleTemplate.bind({});
WithHelperMessageCustomDropdown.args = {
  name: 'with-helper-message-dropdown',
  labelText: 'Dropdown with Helper',
  helperMessage: 'This is a helper message',
  helperIcon: {
    iconName: 'info-circle',
    iconStyle: 'solid',
  },
  size: 'm',
};

export const WithErrorMessageCustomDropdown = SingleTemplate.bind({});
WithErrorMessageCustomDropdown.args = {
  name: 'with-error-message-dropdown',
  labelText: 'Dropdown with Error',
  errorMessage: 'This is an error message',
  size: 'm',
};

export const WithMuiButtonTriggerCustomDropdown = SingleTemplate.bind({});
WithMuiButtonTriggerCustomDropdown.args = {
  name: 'with-mui-button-dropdown',
  labelText: 'Dropdown with MUI Button',
  useMuiButtonAsTrigger: true,
  triggerButtonProps: {
    children: 'Open Dropdown',
    color: 'primary',
    variant: 'contained',
  },
  size: 'm',
};

export const WithMenuPlacementCustomDropdown = SingleTemplate.bind({});
WithMenuPlacementCustomDropdown.args = {
  name: 'with-menu-placement-dropdown',
  labelText: 'Dropdown with Menu Placement',
  menuPlacement: 'right',
  menuVerticalPlacement: 'bottom',
  size: 'm',
};
