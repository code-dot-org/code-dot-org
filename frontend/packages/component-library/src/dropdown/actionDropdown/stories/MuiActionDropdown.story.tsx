import {Meta, StoryFn} from '@storybook/react-vite';

import FontAwesomeV6Icon from '@/fontAwesomeV6Icon';

import {MuiActionDropdown, MuiActionDropdownProps} from '../index';

import styles from './../../stories/muiMenuDropdownStories.module.scss';

/**
 * Twins of the DesignSystem/Dropdown/Action Dropdown stories: same export
 * names, args, templates and play functions, on the MUI wrapper.
 * The row layout takes a class where the legacy template has an inline
 * style.
 */
export default {
  title: 'DesignSystem/Dropdown/MuiActionDropdown',
  component: MuiActionDropdown,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<MuiActionDropdownProps> = args => {
  return <MuiActionDropdown {...args} />;
};

const MultipleTemplate: StoryFn<{
  components: MuiActionDropdownProps[];
}> = args => {
  return (
    <>
      <p>
        * Margins on this screen does not represent Component's margins, and are
        only added to improve storybook view *
      </p>
      <p>Multiple Dropdown:</p>
      <div className={styles.row}>
        {args.components?.map(componentArg => {
          return (
            <MuiActionDropdown key={`${componentArg.name}`} {...componentArg} />
          );
        })}
      </div>
    </>
  );
};

export const DefaultActionDropdown = SingleTemplate.bind({});
DefaultActionDropdown.args = {
  name: 'default-dropdown',
  triggerButtonProps: {
    color: 'primary',
    variant: 'contained',
    children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
  },
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
      onClick: () => console.log('option 1'),
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
      onClick: () => console.log('option 2'),
    },
  ],
  labelText: 'Default Dropdown',
  disabled: false,
  size: 'm',
};

export const DisabledActionDropdown = SingleTemplate.bind({});
DisabledActionDropdown.args = {
  name: 'disabled-dropdown',
  triggerButtonProps: {
    color: 'primary',
    variant: 'contained',
    children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
  },
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
      onClick: () => null,
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
      onClick: () => null,
    },
  ],
  labelText: 'Disabled Dropdown',
  disabled: true,
  size: 'm',
};

export const WithDisabledOptionActionDropdown = SingleTemplate.bind({});
WithDisabledOptionActionDropdown.args = {
  name: 'withDisabledOption-dropdown',
  triggerButtonProps: {
    color: 'primary',
    variant: 'contained',
    children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
  },
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
      onClick: () => null,
    },
    {
      isOptionDisabled: true,
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
      onClick: () => null,
    },
    {
      value: 'option-3',
      label: 'Option 3',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
      onClick: () => null,
    },
  ],
  disabled: false,
  labelText: 'Default Dropdown',
  size: 'm',
};

export const WithTaggedOptionActionDropdown = SingleTemplate.bind({});
WithTaggedOptionActionDropdown.args = {
  name: 'withTaggedOption-dropdown',
  triggerButtonProps: {
    color: 'primary',
    variant: 'contained',
    children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
  },
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
      onClick: () => null,
    },
    {
      value: 'option-2',
      label: 'Option 2',
      tag: 'Beta',
      icon: {iconName: 'flask', iconStyle: 'solid'},
      onClick: () => null,
    },
  ],
  disabled: false,
  labelText: 'Default Dropdown',
  size: 'm',
};

export const WithDestructiveOptionActionDropdown = SingleTemplate.bind({});
WithDestructiveOptionActionDropdown.args = {
  name: 'withDisabledOption-dropdown',
  triggerButtonProps: {
    color: 'primary',
    variant: 'contained',
    children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
  },
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
      onClick: () => null,
    },
    {
      isOptionDestructive: true,
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
      onClick: () => null,
    },
    {
      value: 'option-3',
      label: 'Option 3',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
      onClick: () => null,
    },
  ],
  disabled: false,
  labelText: 'Default Dropdown',
  size: 'm',
};

export const WithButtonTrigger = SingleTemplate.bind({});
WithButtonTrigger.args = {
  name: 'button-trigger-dropdown',
  useIconButton: false,
  triggerButtonProps: {
    color: 'primary',
    variant: 'contained',
    children: 'Actions',
    startIcon: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
  },
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
      onClick: () => console.log('option 1'),
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
      onClick: () => console.log('option 2'),
    },
  ],
  labelText: 'Button Trigger Dropdown',
  disabled: false,
  size: 'm',
};

export const GroupOfActionDropdownColors = MultipleTemplate.bind({});
GroupOfActionDropdownColors.args = {
  components: [
    {
      name: 'default-dropdown-light',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Light Dropdown',
      size: 'm',
      disabled: false,
    },
    {
      name: 'default-dropdown-dark',
      triggerButtonProps: {
        color: 'white',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Black Dropdown',
      size: 'm',
      disabled: false,
    },
  ],
};

export const GroupOfActionDropdownMenuPlacements = MultipleTemplate.bind({});
GroupOfActionDropdownMenuPlacements.args = {
  components: [
    {
      name: 'default-dropdown-left',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Light Dropdown',
      size: 'm',
      menuPlacement: 'left',
    },
    {
      name: 'default-dropdown-right',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Black Dropdown',
      size: 'm',
      menuPlacement: 'right',
    },
  ],
};

export const GroupOfSizesOfActionDropdown = MultipleTemplate.bind({});
GroupOfSizesOfActionDropdown.args = {
  components: [
    {
      name: 'default-dropdown-xs',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'XS Dropdown',
      size: 'xs',
      disabled: false,
    },
    {
      name: 'default-dropdown-s',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'S Dropdown',
      size: 's',
      disabled: false,
    },
    {
      name: 'default-dropdown-m',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'M Dropdown',
      size: 'm',
      disabled: false,
    },
    {
      name: 'default-dropdown-l',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],

      labelText: 'L Dropdown',
      size: 'l',
      disabled: false,
    },
  ],
};

export const GroupOfMenuPlacementOptions = MultipleTemplate.bind({});
GroupOfMenuPlacementOptions.args = {
  components: [
    {
      name: 'menu-placement-left',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Placement Left',
      size: 'm',
      menuPlacement: 'left',
    },
    {
      name: 'menu-placement-right',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Placement Right',
      size: 'm',
      menuPlacement: 'right',
    },
  ],
};

export const GroupOfMenuVerticalPlacementOptions = MultipleTemplate.bind({});
GroupOfMenuVerticalPlacementOptions.args = {
  components: [
    {
      name: 'menu-vertical-top',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Vertical Top',
      size: 'm',
      menuVerticalPlacement: 'top',
    },
    {
      name: 'menu-vertical-bottom',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Vertical Bottom',
      size: 'm',
      menuVerticalPlacement: 'bottom',
    },
  ],
};

export const GroupOfAllPlacements = MultipleTemplate.bind({});
GroupOfAllPlacements.args = {
  components: [
    {
      name: 'placement-left-bottom',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Left + Bottom',
      size: 'm',
      menuPlacement: 'left',
      menuVerticalPlacement: 'bottom',
    },
    {
      name: 'placement-right-bottom',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Right + Bottom',
      size: 'm',
      menuPlacement: 'right',
      menuVerticalPlacement: 'bottom',
    },
    {
      name: 'placement-left-top',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Left + Top',
      size: 'm',
      menuPlacement: 'left',
      menuVerticalPlacement: 'top',
    },
    {
      name: 'placement-right-top',
      triggerButtonProps: {
        color: 'primary',
        variant: 'contained',
        children: <FontAwesomeV6Icon iconName="smile" iconStyle="solid" />,
      },
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
          onClick: () => null,
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
          onClick: () => null,
        },
      ],
      labelText: 'Right + Top',
      size: 'm',
      menuPlacement: 'right',
      menuVerticalPlacement: 'top',
    },
  ],
};
