import {formHelperTextClasses} from '@mui/material';
import {Meta, StoryFn, StoryObj} from '@storybook/react-vite';
import {useState, useCallback, useEffect, useRef} from 'react';

import {IconDropdown, IconDropdownOption, IconDropdownProps} from '../index';

import {dropdownColors} from './../../index';
import {
  decorated,
  openMenus,
  pinPointer,
  rem,
  rootNamed,
  rowsOf,
  settled,
  token,
  triggerOf,
} from './../../stories/menuStoryHelpers';

import styles from './../../stories/menuDropdownStories.module.scss';

export default {
  title: 'DesignSystem/Dropdown/IconDropdown',
  component: IconDropdown,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<IconDropdownProps> = args => {
  const [selectedValue, setValue] = useState(
    args.selectedOption as IconDropdownOption,
  );
  const onChange = useCallback(
    (option: IconDropdownOption) => {
      setValue(option);
      args.onChange(option);
    },
    [args, setValue],
  );

  return (
    <IconDropdown
      {...args}
      selectedOption={selectedValue}
      onChange={onChange}
    />
  );
};

const MultipleTemplate: StoryFn<{
  components: IconDropdownProps[];
}> = args => {
  const [values, setValues] = useState(
    {} as Record<string, IconDropdownOption>,
  );

  return (
    <>
      <p>
        * Margins on this screen does not represent Component's margins, and are
        only added to improve storybook view *
      </p>
      <p>Multiple Dropdown:</p>
      <div className={styles.row}>
        {args.components?.map(componentArg => {
          if (values[componentArg.name] === undefined) {
            setValues({
              ...values,
              [componentArg.name]: componentArg.selectedOption,
            });
          }

          const onChange = (option: IconDropdownOption) => {
            setValues({
              ...values,
              [componentArg.name]: option,
            });
            componentArg.onChange(option);
          };

          return (
            <IconDropdown
              key={`${componentArg.name}`}
              {...componentArg}
              selectedOption={values[componentArg.name]}
              onChange={onChange}
            />
          );
        })}
      </div>
    </>
  );
};

export const DefaultIconDropdown = SingleTemplate.bind({});
DefaultIconDropdown.args = {
  name: 'default-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
  ],
  labelText: 'Default Dropdown',
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'check', iconStyle: 'solid'},
  },
  disabled: false,
  color: dropdownColors.black,
  onChange: () => null,
  size: 'm',
};

export const ReadOnlyIconDropdown = SingleTemplate.bind({});
ReadOnlyIconDropdown.args = {
  name: 'readOnly-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
  ],
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'check', iconStyle: 'solid'},
  },
  labelText: 'ReadOnly Dropdown',
  onChange: () => null,
  readOnly: true,
  color: dropdownColors.black,
  size: 'm',
};

export const DisabledIconDropdown = SingleTemplate.bind({});
DisabledIconDropdown.args = {
  name: 'disabled-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
  ],
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'check', iconStyle: 'solid'},
  },
  labelText: 'Disabled Dropdown',
  onChange: () => null,
  disabled: true,
  color: dropdownColors.black,
  size: 'm',
};

export const WithDisabledOptionIconDropdown = SingleTemplate.bind({});
WithDisabledOptionIconDropdown.args = {
  name: 'withDisabledOption-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      isOptionDisabled: true,
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-3',
      label: 'Option 3',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
  ],
  disabled: false,
  color: dropdownColors.black,
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'xmark', iconStyle: 'solid'},
  },
  labelText: 'Dropdown with disabled option',
  onChange: () => null,
  size: 'm',
};

export const StyledAsFieldIconDropdown = SingleTemplate.bind({});
StyledAsFieldIconDropdown.args = {
  name: 'styled-as-field-icon-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
  ],
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'check', iconStyle: 'solid'},
  },
  labelText: 'Styled as Field Icon Dropdown',
  onChange: args => console.log(args),
  helperMessage: 'Helper message',
  styleAsFormField: true,
  size: 'm',
};

export const WithErrorDropdown = SingleTemplate.bind({});
WithErrorDropdown.args = {
  name: 'error-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
  ],
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'check', iconStyle: 'solid'},
  },
  labelText: 'Error Dropdown',
  onChange: args => console.log(args),
  errorMessage: 'Error message',
  size: 'm',
};

export const WithHelperMessageDropdown = SingleTemplate.bind({});
WithHelperMessageDropdown.args = {
  name: 'helper-message-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
  ],
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'check', iconStyle: 'solid'},
  },
  labelText: 'Helper Message Dropdown',
  onChange: args => console.log(args),
  helperMessage: 'Helper message',
  size: 'm',
};

export const WithHelperMessageAndIconDropdown = SingleTemplate.bind({});
WithHelperMessageAndIconDropdown.args = {
  name: 'helper-icon-dropdown',
  options: [
    {
      value: 'option-1',
      label: 'Option 1',
      icon: {iconName: 'check', iconStyle: 'solid'},
    },
    {
      value: 'option-2',
      label: 'Option 2',
      icon: {iconName: 'xmark', iconStyle: 'solid'},
    },
  ],
  selectedOption: {
    value: 'option-1',
    label: 'Option 1',
    icon: {iconName: 'check', iconStyle: 'solid'},
  },
  labelText: 'Helper Icon Dropdown',
  onChange: args => console.log(args),
  helperIcon: {
    iconName: 'info-circle',
  },
  helperMessage: 'Helper message',
  size: 'm',
};

export const ThickAndThinIconDropdowns = MultipleTemplate.bind({});
ThickAndThinIconDropdowns.args = {
  components: [
    {
      name: 'thick-iconDropdown',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Thick Dropdown',
      labelType: 'thick',
      onChange: () => null,
      size: 'm',
      disabled: false,
    },
    {
      name: 'thin-iconDropdown',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Thin Dropdown',
      labelType: 'thin',
      onChange: () => null,
      size: 'm',
      disabled: false,
    },
  ],
};

export const GroupOfIconDropdownColors = MultipleTemplate.bind({});
GroupOfIconDropdownColors.args = {
  components: [
    {
      name: 'default-dropdown-white',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'White Dropdown',
      onChange: () => null,
      size: 'm',
      disabled: false,
      color: dropdownColors.white,
    },
    {
      name: 'default-dropdown-black',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Black Dropdown',
      onChange: () => null,
      size: 'm',
      color: dropdownColors.black,
      disabled: false,
    },
    {
      name: 'default-dropdown-gray',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Gray Dropdown',
      onChange: () => null,
      size: 'm',
      color: dropdownColors.gray,
      disabled: false,
    },
  ],
};
export const GroupOfSizesOfIconDropdown = MultipleTemplate.bind({});
GroupOfSizesOfIconDropdown.args = {
  components: [
    {
      name: 'default-dropdown-xs',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'XS Dropdown',
      onChange: () => null,
      size: 'xs',
      disabled: false,
      color: dropdownColors.black,
    },
    {
      name: 'default-dropdown-s',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'S Dropdown',
      onChange: () => null,
      size: 's',
      disabled: false,
      color: dropdownColors.black,
    },
    {
      name: 'default-dropdown-m',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'smile', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'M Dropdown',
      onChange: () => null,
      size: 'm',
      disabled: false,
      color: dropdownColors.black,
    },
    {
      name: 'default-dropdown-white',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'smile', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'L Dropdown',
      onChange: () => null,
      size: 'l',
      disabled: false,
      color: dropdownColors.black,
    },
  ],
};

export const GroupOfMenuPlacementOptions = MultipleTemplate.bind({});
GroupOfMenuPlacementOptions.args = {
  components: [
    {
      name: 'menu-placement-left',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Placement Left',
      onChange: () => null,
      menuPlacement: 'left',
      size: 'm',
      color: dropdownColors.black,
    },
    {
      name: 'menu-placement-right',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Placement Right',
      onChange: () => null,
      menuPlacement: 'right',
      size: 'm',
      color: dropdownColors.black,
    },
  ],
};

export const GroupOfMenuVerticalPlacementOptions = MultipleTemplate.bind({});
GroupOfMenuVerticalPlacementOptions.args = {
  components: [
    {
      name: 'menu-vertical-top',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Vertical Top',
      onChange: () => null,
      menuVerticalPlacement: 'top',
      size: 'm',
      color: dropdownColors.black,
    },
    {
      name: 'menu-vertical-bottom',
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      labelText: 'Vertical Bottom',
      onChange: () => null,
      menuVerticalPlacement: 'bottom',
      size: 'm',
      color: dropdownColors.black,
    },
  ],
};

export const GroupOfAllPlacements = MultipleTemplate.bind({});
GroupOfAllPlacements.args = {
  components: [
    {
      name: 'placement-left-bottom',
      labelText: 'Left + Bottom',
      menuPlacement: 'left',
      menuVerticalPlacement: 'bottom',
      size: 'm',
      color: dropdownColors.black,
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      onChange: () => null,
    },
    {
      name: 'placement-right-bottom',
      labelText: 'Right + Bottom',
      menuPlacement: 'right',
      menuVerticalPlacement: 'bottom',
      size: 'm',
      color: dropdownColors.black,
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      onChange: () => null,
    },
    {
      name: 'placement-left-top',
      labelText: 'Left + Top',
      menuPlacement: 'left',
      menuVerticalPlacement: 'top',
      size: 'm',
      color: dropdownColors.black,
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      onChange: () => null,
    },
    {
      name: 'placement-right-top',
      labelText: 'Right + Top',
      menuPlacement: 'right',
      menuVerticalPlacement: 'top',
      size: 'm',
      color: dropdownColors.black,
      options: [
        {
          value: 'option-1',
          label: 'Option 1',
          icon: {iconName: 'check', iconStyle: 'solid'},
        },
        {
          value: 'option-2',
          label: 'Option 2',
          icon: {iconName: 'xmark', iconStyle: 'solid'},
        },
      ],
      selectedOption: {
        value: 'option-1',
        label: 'Option 1',
        icon: {iconName: 'check', iconStyle: 'solid'},
      },
      onChange: () => null,
    },
  ],
};

const OPTIONS: IconDropdownOption[] = [
  {value: 'circle', label: 'Circle', icon: {iconName: 'circle'}},
  {value: 'square', label: 'Square', icon: {iconName: 'square'}},
  {value: 'star', label: 'Star', icon: {iconName: 'star'}},
];

type Sample = Omit<IconDropdownProps, 'onChange' | 'selectedOption'> & {
  darkSurface?: boolean;
};
type SamplesArgs = {samples: Sample[]};

const sample = (
  name: string,
  labelText: string,
  props: Partial<Sample> = {},
): Sample => ({name, labelText, options: OPTIONS, size: 'm', ...props});

const Samples: React.FC<SamplesArgs> = ({samples}) => (
  <div className={styles.wrappingRow}>
    {samples.map(({darkSurface, ...props}) => {
      const dropdown = (
        <IconDropdown
          key={props.name}
          {...props}
          selectedOption={OPTIONS[0]}
          onChange={() => {}}
        />
      );
      return darkSurface ? (
        <div key={props.name} className={styles.darkSurface}>
          {dropdown}
        </div>
      ) : (
        dropdown
      );
    })}
  </div>
);

const helperOf = (root: Element) =>
  root.querySelector(`.${formHelperTextClasses.root}`) as HTMLElement;
const labelOf = (row: Element) =>
  row.querySelector('button > span') as HTMLElement;

const BRAND_PANELS = [
  {name: 'rows-code', brand: undefined},
  {name: 'rows-codeai-next', brand: 'codeai-next'},
];

// Opens each menu and pins hover on the second row and a press on the third; a play function cannot move the real pointer.
const RowStatesTemplate: StoryFn = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    openMenus(container);
    BRAND_PANELS.forEach(({name}) => {
      const [, hovered, pressed] = rowsOf(rootNamed(container, name));
      pinPointer(hovered, ['hover']);
      pinPointer(pressed.querySelector('button') as Element, [
        'hover',
        'active',
      ]);
    });
  }, []);

  return (
    <div ref={ref} className={styles.row}>
      {BRAND_PANELS.map(({name, brand}) => (
        <div
          key={name}
          data-brand={brand}
          data-theme="Light"
          className={styles.themePanel}
        >
          <div className={styles.openCell}>
            <IconDropdown
              name={name}
              labelText={brand ?? 'Default brand'}
              size="m"
              options={OPTIONS}
              selectedOption={OPTIONS[0]}
              onChange={() => {}}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export const RowHoverPressedAndSelectedInEachBrand: StoryObj = {
  // The page brand has no token block, so the first panel shows the default rules and the second nests codeai-next.
  globals: {brand: 'code'},
  render: RowStatesTemplate,
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    const panel = (name: string) =>
      rootNamed(canvasElement, name).closest('[data-theme]') as Element;

    const code = panel('rows-code');
    const [selected, hovered, pressed] = rowsOf(
      rootNamed(canvasElement, 'rows-code'),
    );
    const teal = token('--background-brand-teal-primary', code);
    const onTeal = token('--text-neutral-white-fixed', code);
    await settled(selected, {backgroundColor: teal});
    await settled(labelOf(selected), {color: onTeal});
    await settled(hovered, {
      backgroundColor: token('--background-neutral-tertiary', code),
    });
    await settled(pressed, {backgroundColor: teal});
    await settled(labelOf(pressed), {color: onTeal});

    const cads = panel('rows-codeai-next');
    const [cadsSelected, cadsHovered, cadsPressed] = rowsOf(
      rootNamed(canvasElement, 'rows-codeai-next'),
    );
    await settled(cadsSelected, {
      backgroundColor: token('--background-selected-primary', cads),
    });
    await settled(labelOf(cadsSelected), {
      color: token('--text-selected-primary', cads),
    });
    for (const row of [cadsHovered, cadsPressed]) {
      await settled(row, {
        backgroundColor: token('--background-neutral-tertiary', cads),
      });
    }
    await settled(labelOf(cadsPressed), {
      color: token('--text-neutral-primary', cads),
    });
  },
};

export const ErrorOnGrayAndWhite: StoryObj<SamplesArgs> = {
  parameters: {
    a11y: {
      // The white dropdown's error text is --text-error-primary, 4.14:1 on the dark surface as in legacy; RE-211 audits the white colours.
      context: {exclude: ['#error-white-dropdown .MuiFormHelperText-root']},
    },
  },
  render: args => <Samples {...args} />,
  args: {
    samples: [
      sample('error-gray', 'Gray error', {
        color: 'gray',
        errorMessage: 'Error message',
      }),
      sample('error-white', 'White error', {
        color: 'white',
        errorMessage: 'Error message',
        darkSurface: true,
      }),
    ],
  },
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    const gray = rootNamed(canvasElement, 'error-gray');
    const white = rootNamed(canvasElement, 'error-white');

    // Gray draws no error border.
    await settled(triggerOf(gray), {
      borderColor: token('--borders-neutral-strong'),
    });
    await settled(helperOf(gray), {
      color: token('--text-error-primary'),
    });
    await settled(triggerOf(white), {
      borderColor: token('--sentiment-error-50'),
    });
    // The shared white field would draw it in the inverse text colour.
    await settled(helperOf(white), {
      color: token('--text-error-primary'),
    });
  },
};

export const DisabledAndReadOnlyOnGrayAndWhite: StoryObj<SamplesArgs> = {
  parameters: {
    a11y: {
      // WCAG exempts a disabled control's text from contrast, but axe cannot tie the helper to the disabled trigger.
      context: {exclude: ['.MuiFormHelperText-root.Mui-disabled']},
    },
  },
  render: args => <Samples {...args} />,
  args: {
    samples: [
      sample('disabled-gray', 'Gray disabled', {
        color: 'gray',
        disabled: true,
        helperMessage: 'Helper message',
      }),
      sample('read-only-gray', 'Gray read-only', {
        color: 'gray',
        readOnly: true,
        helperMessage: 'Helper message',
      }),
      sample('disabled-white', 'White disabled', {
        color: 'white',
        disabled: true,
        helperMessage: 'Helper message',
        darkSurface: true,
      }),
      sample('read-only-white', 'White read-only', {
        color: 'white',
        readOnly: true,
        helperMessage: 'Helper message',
        darkSurface: true,
      }),
    ],
  },
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    const root = (name: string) => rootNamed(canvasElement, name);

    await settled(triggerOf(root('disabled-gray')), {
      color: token('--text-neutral-disabled'),
      borderColor: token('--borders-neutral-disabled'),
    });
    await settled(helperOf(root('disabled-gray')), {
      color: token('--text-neutral-disabled'),
    });

    const grayShade = {
      color: token('--text-neutral-primary'),
      backgroundColor: token('--background-neutral-secondary'),
    };
    await settled(triggerOf(root('read-only-gray')), {
      ...grayShade,
      borderColor: token('--borders-neutral-disabled'),
    });
    await settled(helperOf(root('read-only-gray')), grayShade);

    await settled(triggerOf(root('disabled-white')), {
      color: token('--neutral-gray-90'),
      borderColor: token('--neutral-gray-90'),
    });
    await settled(helperOf(root('disabled-white')), {
      color: token('--neutral-gray-70'),
    });

    const whiteShade = {
      color: token('--text-neutral-inverse'),
      backgroundColor: token('--neutral-white-alpha-10'),
    };
    await settled(triggerOf(root('read-only-white')), {
      ...whiteShade,
      borderColor: token('--neutral-gray-70'),
    });
    await settled(helperOf(root('read-only-white')), whiteShade);
  },
};

const THIN_FONT_SIZES = {xs: 0.75, s: 0.875, l: 1.125};

export const ThinAtEachSize: StoryObj<SamplesArgs> = {
  render: args => <Samples {...args} />,
  args: {
    samples: (['xs', 's', 'l'] as const).map(size =>
      sample(`thin-${size}`, `Thin ${size}`, {size, labelType: 'thin'}),
    ),
  },
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    for (const size of ['xs', 's', 'l'] as const) {
      const text = triggerOf(
        rootNamed(canvasElement, `thin-${size}`),
      ).querySelector(':scope > span') as HTMLElement;

      await settled(text, {
        fontWeight: '400',
        fontSize: rem(THIN_FONT_SIZES[size]),
      });
    }
  },
};
