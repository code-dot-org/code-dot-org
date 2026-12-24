import {
  formHelperTextClasses,
  formLabelClasses,
  nativeSelectClasses,
} from '@mui/material';
import {Meta, StoryFn, StoryObj} from '@storybook/react-vite';
import {useLayoutEffect, useRef, useState} from 'react';
import {expect, userEvent, waitFor} from 'storybook/test';

import {SimpleDropdown, SimpleDropdownProps} from './../index';
import {pinHover} from './pinHover';

import styles from './simpleDropdownStories.module.scss';

export default {
  title: 'DesignSystem/Dropdown/SimpleDropdown',
  component: SimpleDropdown,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<SimpleDropdownProps> = args => {
  const [value, setValues] = useState('');
  return (
    <SimpleDropdown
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
  components: SimpleDropdownProps[];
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
          <SimpleDropdown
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

type Sample = SimpleDropdownProps & {darkSurface?: boolean};
type SamplesArgs = {samples: Sample[]};

const OPTIONS = [
  {value: 'option-1', text: 'Option 1'},
  {value: 'option-2', text: 'Option 2'},
];

const LONG_OPTIONS = [
  {
    value: 'option-1',
    text: 'Option 1 Long Description that should be truncated',
  },
  {value: 'option-2', text: 'Option 2'},
];

const sample = (
  name: string,
  labelText: string,
  props: Partial<Sample> = {},
): Sample => ({
  name,
  labelText,
  items: OPTIONS,
  selectedValue: 'option-1',
  onChange: () => {},
  ...props,
});

const StatefulDropdown: React.FC<SimpleDropdownProps> = ({
  selectedValue,
  onChange,
  ...props
}) => {
  const [value, setValue] = useState(selectedValue);

  return (
    <SimpleDropdown
      {...props}
      selectedValue={value}
      onChange={e => {
        setValue(e.target.value);
        onChange(e);
      }}
    />
  );
};

const Samples: React.FC<SamplesArgs & {className?: string}> = ({
  samples,
  className = styles.wrappingRow,
}) => (
  <div className={className}>
    {samples.map(({darkSurface, ...props}) =>
      darkSurface ? (
        <div key={props.name} className={styles.darkSurface}>
          <StatefulDropdown {...props} />
        </div>
      ) : (
        <StatefulDropdown key={props.name} {...props} />
      ),
    )}
  </div>
);

const SamplesTemplate: StoryFn<SamplesArgs> = args => <Samples {...args} />;

const ColumnTemplate: StoryFn<SamplesArgs> = args => (
  <Samples {...args} className={styles.column} />
);

const selectNamed = (canvasElement: HTMLElement, name: string) => {
  const select = canvasElement.querySelector<HTMLSelectElement>(
    `select[name="${name}"]`,
  );
  if (!select) throw new Error(`No select named ${name}`);
  return select;
};

const partOf = (select: HTMLSelectElement, className: string) => {
  const part = select
    .closest('label')
    ?.querySelector<HTMLElement>(`.${className}`);
  if (!part) throw new Error(`No .${className} in ${select.name}`);
  return part;
};

const chevronOf = (select: HTMLSelectElement) =>
  partOf(select, nativeSelectClasses.icon);
const labelOf = (select: HTMLSelectElement) =>
  partOf(select, formLabelClasses.root);
const helperOf = (select: HTMLSelectElement) =>
  partOf(select, formHelperTextClasses.root);
const iconLeftOf = (select: HTMLSelectElement) =>
  select.parentElement?.querySelector<HTMLElement>('i') as HTMLElement;

// A custom property computes to its value with every var() resolved, under the element's data-brand and data-theme.
const token = (name: string, element: Element = document.body) => {
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  if (!value) throw new Error(`${name} does not resolve`);
  return value;
};

const rem = (value: number) =>
  `${value * parseFloat(getComputedStyle(document.documentElement).fontSize)}px`;

const style = (element: Element) => getComputedStyle(element);

export const FocusVisibleInEachColor: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: [
      sample('focus-black', 'Black'),
      sample('focus-gray', 'Gray', {color: 'gray'}),
      sample('focus-white', 'White', {color: 'white', darkSurface: true}),
    ],
  },
  play: async ({canvasElement}) => {
    for (const name of ['focus-black', 'focus-gray', 'focus-white']) {
      const select = selectNamed(canvasElement, name);
      const resting = {
        border: style(select).borderColor,
        label: style(labelOf(select)).color,
        chevron: style(chevronOf(select)).color,
      };
      await userEvent.tab();

      await expect(select).toHaveFocus();
      await expect(select.matches(':focus-visible')).toBe(true);
      // Restated above InputBaseInput's :focus {outline: 0}.
      await waitFor(() =>
        expect(select).toHaveStyle({
          outlineStyle: 'solid',
          outlineWidth: '2px',
          outlineOffset: '2px',
          outlineColor: token('--border-focused-primary'),
        }),
      );
      // MUI's focused colours stay off.
      await expect(style(select).borderColor).toBe(resting.border);
      await expect(style(labelOf(select)).color).toBe(resting.label);
      await expect(style(chevronOf(select)).color).toBe(resting.chevron);
    }
  },
};

// Pins :hover on every select; a play function cannot move the real pointer.
const PinnedHoverTemplate: StoryFn<SamplesArgs> = args => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    ref.current?.querySelectorAll('select').forEach(pinHover);
  });

  return (
    <div ref={ref}>
      <Samples {...args} />
    </div>
  );
};

export const HoverInEachColor: StoryObj<SamplesArgs> = {
  render: PinnedHoverTemplate,
  args: {
    samples: [
      sample('hover-black', 'Black'),
      sample('hover-gray', 'Gray', {color: 'gray'}),
      sample('hover-white', 'White', {color: 'white', darkSurface: true}),
    ],
  },
  play: async ({canvasElement}) => {
    for (const name of ['hover-black', 'hover-gray']) {
      await waitFor(() =>
        expect(selectNamed(canvasElement, name)).toHaveStyle({
          color: token('--text-neutral-primary'),
          backgroundColor: token('--background-neutral-tertiary'),
        }),
      );
    }
    await waitFor(() =>
      expect(selectNamed(canvasElement, 'hover-white')).toHaveStyle({
        color: token('--neutral-base-white'),
        backgroundColor: token('--neutral-gray-90'),
      }),
    );
  },
};

export const ErrorWithDisabled: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: [
      sample('error-disabled-black', 'Black', {
        errorMessage: 'Error message',
        disabled: true,
      }),
      sample('error-disabled-gray', 'Gray', {
        color: 'gray',
        errorMessage: 'Error message',
        disabled: true,
      }),
    ],
  },
  play: async ({canvasElement}) => {
    for (const name of ['error-disabled-black', 'error-disabled-gray']) {
      const select = selectNamed(canvasElement, name);

      // inputBase.ts puts the error border above disabled on gray.
      await expect(select).toHaveStyle({
        borderColor: token('--borders-neutral-disabled'),
        color: token('--text-neutral-disabled'),
      });
      await expect(helperOf(select)).toHaveStyle({
        color: token('--text-neutral-disabled'),
      });
    }
  },
};

export const ErrorOnGrayAndWhite: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: [
      sample('error-gray', 'Gray', {
        color: 'gray',
        errorMessage: 'Error message',
      }),
      sample('error-white', 'White', {
        color: 'white',
        errorMessage: 'Error message',
        darkSurface: true,
      }),
    ],
  },
  play: async ({canvasElement}) => {
    const gray = selectNamed(canvasElement, 'error-gray');
    const white = selectNamed(canvasElement, 'error-white');

    await expect(gray).toHaveStyle({
      borderColor: token('--borders-error-primary'),
    });
    await expect(helperOf(gray)).toHaveStyle({
      color: token('--sentiment-error-50'),
    });
    // The white select has no error border.
    await expect(white).toHaveStyle({
      borderColor: token('--neutral-base-white'),
    });
    await expect(helperOf(white)).toHaveStyle({
      color: token('--text-neutral-white-fixed'),
    });
  },
};

export const DisabledAndReadOnlyOnGrayAndWhite: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: [
      sample('disabled-gray', 'Disabled gray', {color: 'gray', disabled: true}),
      sample('read-only-gray', 'Read-only gray', {
        color: 'gray',
        readOnly: true,
      }),
      sample('disabled-white', 'Disabled white', {
        color: 'white',
        disabled: true,
        darkSurface: true,
      }),
      sample('read-only-white', 'Read-only white', {
        color: 'white',
        readOnly: true,
        darkSurface: true,
      }),
    ],
  },
  play: async ({canvasElement}) => {
    await expect(selectNamed(canvasElement, 'disabled-gray')).toHaveStyle({
      color: token('--text-neutral-disabled'),
      borderColor: token('--borders-neutral-disabled'),
    });
    await expect(selectNamed(canvasElement, 'read-only-gray')).toHaveStyle({
      color: token('--text-neutral-primary'),
      borderColor: token('--borders-neutral-disabled'),
      backgroundColor: token('--background-neutral-secondary'),
    });
    await expect(selectNamed(canvasElement, 'disabled-white')).toHaveStyle({
      color: token('--neutral-gray-90'),
      borderColor: token('--neutral-gray-90'),
    });
    await expect(selectNamed(canvasElement, 'read-only-white')).toHaveStyle({
      color: token('--text-neutral-inverse'),
      borderColor: token('--neutral-gray-70'),
      backgroundColor: token('--neutral-white-alpha-10'),
    });
  },
};

export const ReadOnlyWithHelperMessage: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: [
      sample('read-only-helper-black', 'Black', {
        readOnly: true,
        helperMessage: 'Helper message',
        helperIcon: {iconName: 'info-circle'},
      }),
      sample('read-only-helper-white', 'White', {
        color: 'white',
        readOnly: true,
        helperMessage: 'Helper message',
        helperIcon: {iconName: 'info-circle'},
        darkSurface: true,
      }),
    ],
  },
  play: async ({canvasElement}) => {
    const black = selectNamed(canvasElement, 'read-only-helper-black');
    const white = selectNamed(canvasElement, 'read-only-helper-white');
    const blackShade = token('--background-neutral-secondary');
    const whiteShade = token('--neutral-white-alpha-10');

    // The read-only shade also fills the helper row and the chevron's box.
    await expect(helperOf(black)).toHaveStyle({backgroundColor: blackShade});
    await expect(chevronOf(black)).toHaveStyle({backgroundColor: blackShade});
    await expect(helperOf(white)).toHaveStyle({
      backgroundColor: whiteShade,
      color: token('--text-neutral-inverse'),
    });
    await expect(chevronOf(white)).toHaveStyle({backgroundColor: whiteShade});
  },
};

const SIZE_METRICS = {
  xs: {height: 1.5, iconStart: 0.5, iconTop: 0.3125, padStart: 1.75},
  s: {height: 2, iconStart: 1, iconTop: 0.5, padStart: 2.625},
  l: {height: 3, iconStart: 1, iconTop: 0.75, padStart: 3},
};

// The label's and the helper's font sizes; they differ only at xs.
const FIELD_TYPE = {
  xs: {label: 0.625, helper: 0.75},
  s: {label: 0.75, helper: 0.75},
  l: {label: 1, helper: 1},
};

export const SizesWithLabelHelperErrorAndIconLeft: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: (['xs', 's', 'l'] as const).flatMap(size => [
      sample(`size-${size}-helper`, `Size ${size}`, {
        size,
        iconLeft: {iconName: 'smile', iconStyle: 'solid'},
        helperMessage: 'Helper message',
        helperIcon: {iconName: 'info-circle'},
      }),
      sample(`size-${size}-error`, `Size ${size} error`, {
        size,
        iconLeft: {iconName: 'smile', iconStyle: 'solid'},
        errorMessage: 'Error message',
      }),
    ]),
  },
  play: async ({canvasElement}) => {
    for (const size of ['xs', 's', 'l'] as const) {
      const metrics = SIZE_METRICS[size];
      for (const kind of ['helper', 'error']) {
        const select = selectNamed(canvasElement, `size-${size}-${kind}`);

        await expect(select).toHaveStyle({
          height: rem(metrics.height),
          paddingLeft: rem(metrics.padStart),
        });
        await expect(iconLeftOf(select)).toHaveStyle({
          left: rem(metrics.iconStart),
          top: rem(metrics.iconTop),
        });
        await expect(labelOf(select)).toHaveStyle({
          fontSize: rem(FIELD_TYPE[size].label),
        });
        await expect(helperOf(select)).toHaveStyle({
          fontSize: rem(FIELD_TYPE[size].helper),
        });
      }
    }
  },
};

export const StyleAsFormFieldLongValueAtEachSize: StoryObj<SamplesArgs> = {
  render: ColumnTemplate,
  args: {
    samples: (['xs', 's', 'm', 'l'] as const).map(size =>
      sample(`form-field-${size}`, `Styled as form field ${size}`, {
        size,
        items: LONG_OPTIONS,
        styleAsFormField: true,
      }),
    ),
  },
  play: async ({canvasElement}) => {
    for (const size of ['xs', 's', 'm', 'l']) {
      const select = selectNamed(canvasElement, `form-field-${size}`);

      await expect(
        (select.closest('label') as HTMLElement).getBoundingClientRect().width,
      ).toBe(parseFloat(rem(18.75)));
      await expect(select.getBoundingClientRect().width).toBe(
        parseFloat(rem(18.75)),
      );
      // Chrome computes a menulist select's overflow as visible and still draws the ellipsis.
      await expect(select).toHaveStyle({
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      });
    }
  },
};

const THIN_FONT_SIZES = {xs: 0.75, s: 0.875, m: 1, l: 1.125};

export const ThinAtEachSize: StoryObj<SamplesArgs> = {
  render: args => (
    <div className={styles.accentText}>
      <Samples {...args} />
    </div>
  ),
  args: {
    samples: (['xs', 's', 'm', 'l'] as const).map(size =>
      sample(`thin-${size}`, `Thin ${size}`, {
        size,
        dropdownTextThickness: 'thin',
      }),
    ),
  },
  play: async ({canvasElement}) => {
    const surrounding = style(
      canvasElement.querySelector(`.${styles.accentText}`) as Element,
    ).color;
    for (const size of ['xs', 's', 'm', 'l'] as const) {
      const select = selectNamed(canvasElement, `thin-${size}`);

      await expect(select).toHaveStyle({
        fontWeight: '400',
        fontSize: rem(THIN_FONT_SIZES[size]),
      });
      // Only thin m takes the surrounding text colour.
      if (size === 'm') {
        await expect(style(select).color).toBe(surrounding);
        await expect(select).not.toHaveStyle({
          color: token('--text-neutral-primary'),
        });
      } else {
        await expect(select).toHaveStyle({
          color: token('--text-neutral-primary'),
        });
      }
    }
  },
};

export const GroupedOptionsWithLabelAndDisabledOption: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: [
      sample('grouped-labelled', 'Grouped options', {
        items: [],
        itemGroups: [
          {
            label: 'Group 1',
            groupItems: [
              {value: 'option-1', text: 'Option 1'},
              {value: 'option-2', text: 'Option 2', disabled: true},
            ],
          },
          {
            label: 'Group 2',
            groupItems: [{value: 'option-3', text: 'Option 3'}],
          },
        ],
      }),
    ],
  },
  play: async ({canvasElement}) => {
    const select = selectNamed(canvasElement, 'grouped-labelled');
    const groups = Array.from(select.querySelectorAll('optgroup'));
    const options = Array.from(select.querySelectorAll('option'));

    await expect(labelOf(select)).toHaveTextContent('Grouped options');
    await expect(groups.map(group => group.label)).toEqual([
      'Group 1',
      'Group 2',
    ]);
    await expect(options.map(option => option.disabled)).toEqual([
      false,
      true,
      false,
    ]);
    // NativeSelect's background.paper rule is reverted, so the page's colours draw the popup.
    for (const part of [...groups, ...options]) {
      await expect(part).toHaveStyle({backgroundColor: 'rgba(0, 0, 0, 0)'});
    }
  },
};

export const DarkThemeInEachColor: StoryObj<SamplesArgs> = {
  parameters: {
    a11y: {
      // The error text keeps the DSCO red in Dark, under 4.5:1 on the panel; see Deviations in DROPDOWN_MIGRATION_TO_MUI.md.
      context: {exclude: ['.MuiFormHelperText-root.Mui-error']},
    },
  },
  render: args => (
    <div data-theme="Dark" className={styles.themePanel}>
      <Samples {...args} />
    </div>
  ),
  args: {
    samples: [
      sample('dark-black', 'Black', {errorMessage: 'Error message'}),
      sample('dark-gray', 'Gray', {
        color: 'gray',
        helperMessage: 'Helper message',
      }),
      sample('dark-white', 'White', {
        color: 'white',
        errorMessage: 'Error message',
        darkSurface: true,
      }),
    ],
  },
  play: async ({canvasElement}) => {
    const panel = canvasElement.querySelector('[data-theme="Dark"]') as Element;
    const black = selectNamed(canvasElement, 'dark-black');
    const gray = selectNamed(canvasElement, 'dark-gray');
    const white = selectNamed(canvasElement, 'dark-white');

    // The select and its label follow the theme.
    await expect(black).toHaveStyle({
      color: token('--text-neutral-primary', panel),
      backgroundColor: token('--background-neutral-primary', panel),
      borderColor: token('--borders-error-primary', panel),
    });
    await expect(labelOf(gray)).toHaveStyle({
      color: token('--text-neutral-primary', panel),
    });
    await expect(gray).toHaveStyle({
      borderColor: token('--borders-neutral-strong', panel),
    });
    // The error text and the white label keep their Light colours.
    await expect(helperOf(black)).toHaveStyle({
      color: token('--sentiment-error-50', panel),
    });
    await expect(labelOf(white)).toHaveStyle({
      color: token('--text-neutral-white-fixed', panel),
    });
    await expect(helperOf(white)).toHaveStyle({
      color: token('--text-neutral-white-fixed', panel),
    });
    await expect(white).toHaveStyle({
      color: token('--neutral-base-white', panel),
      backgroundColor: token('--neutral-base-black', panel),
    });
  },
};

export const RightToLeft: StoryObj<SamplesArgs> = {
  render: args => (
    <div dir="rtl">
      <Samples {...args} />
    </div>
  ),
  args: {
    samples: [
      sample('rtl-icon-left', 'With iconLeft', {
        iconLeft: {iconName: 'smile', iconStyle: 'solid'},
      }),
      sample('rtl-large', 'Large', {size: 'l'}),
    ],
  },
  play: async ({canvasElement}) => {
    const adorned = selectNamed(canvasElement, 'rtl-icon-left');
    const large = selectNamed(canvasElement, 'rtl-large');
    const boxOf = (element: Element) => element.getBoundingClientRect();
    const inset = parseFloat(rem(1));

    // The chevron sits at the left edge, the end of an RTL line.
    for (const select of [adorned, large]) {
      await expect(boxOf(chevronOf(select)).left - boxOf(select).left).toBe(
        inset,
      );
    }
    await expect(boxOf(adorned).right - boxOf(iconLeftOf(adorned)).right).toBe(
      inset,
    );
    // MUI's physical padding-right is neutralised: each side takes its logical value.
    await expect(adorned).toHaveStyle({
      paddingLeft: rem(2.75),
      paddingRight: rem(2.75),
    });
    await expect(large).toHaveStyle({
      paddingLeft: rem(3),
      paddingRight: rem(1),
    });
  },
};

export const Required: StoryObj<SamplesArgs> = {
  render: SamplesTemplate,
  args: {
    samples: [
      sample('required', 'Required', {
        required: true,
        helperMessage: 'Helper message',
      }),
    ],
  },
  play: async ({canvasElement}) => {
    const select = selectNamed(canvasElement, 'required');

    await expect(select).toBeRequired();
    await expect(labelOf(select)).toHaveTextContent(/^Required$/);
    await expect(canvasElement.querySelector('.Mui-required')).toBeNull();
    await expect(
      canvasElement.querySelector(`.${formLabelClasses.asterisk}`),
    ).toBeNull();
  },
};
