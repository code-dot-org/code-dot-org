import {Button, formHelperTextClasses, formLabelClasses} from '@mui/material';
import {Meta, StoryFn, StoryObj} from '@storybook/react-vite';
import {useEffect, useRef} from 'react';
import {expect, userEvent, waitFor} from 'storybook/test';

import CustomDialog from '@/dialog/CustomDialog';
import FontAwesomeV6Icon from '@/fontAwesomeV6Icon';
import Link from '@/link/Link';

import CustomDropdown, {CustomDropdownProps} from '../CustomDropdown';
import {ActionDropdown, CheckboxDropdown} from '../index';

import {
  decorated,
  menuOf,
  openMenus,
  pinPointer,
  rem,
  rootNamed,
  rowsOf,
  settled,
  token,
  triggerOf,
} from './menuStoryHelpers';

import dropdownStyles from '../customDropdown.module.scss';
import styles from './menuDropdownStories.module.scss';

export default {
  title: 'DesignSystem/Dropdown/CustomDropdown',
  component: CustomDropdown,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<CustomDropdownProps> = args => {
  return (
    <CustomDropdown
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
    </CustomDropdown>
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

type PointerState = 'hover' | 'active';
type Sample = Omit<CustomDropdownProps, 'children'> & {darkSurface?: boolean};
type SamplesArgs = {
  samples: Sample[];
  pointers?: Record<string, PointerState[]>;
};

const sample = (
  name: string,
  labelText: string,
  props: Partial<Sample> = {},
): Sample => ({name, labelText, size: 'm', ...props});

// Rows styled as the family's own, which take the module's row class.
const SampleMenu = () => (
  <ul>
    {['Item 1', 'Item 2'].map(item => (
      <li key={item}>
        <button type="button" className={dropdownStyles.dropdownMenuItem}>
          <span>{item}</span>
        </button>
      </li>
    ))}
  </ul>
);

const Samples: React.FC<SamplesArgs & {className?: string}> = ({
  samples,
  className = styles.wrappingRow,
}) => (
  <div className={className}>
    {samples.map(({darkSurface, ...props}) => {
      const dropdown = (
        <CustomDropdown key={props.name} {...props}>
          <SampleMenu />
        </CustomDropdown>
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

// Pins pointer states on the named triggers; a play function cannot move the real pointer.
const PinnedTriggerTemplate: StoryFn<SamplesArgs> = ({samples, pointers}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    Object.entries(pointers ?? {}).forEach(([name, states]) =>
      pinPointer(triggerOf(rootNamed(container, name)), states),
    );
  });

  return (
    <div ref={ref}>
      <Samples samples={samples} />
    </div>
  );
};

export const FieldTriggerHoverAndPressedInEachColor: StoryObj<SamplesArgs> = {
  render: PinnedTriggerTemplate,
  args: {
    samples: [
      sample('hover-black', 'Hover black'),
      sample('hover-gray', 'Hover gray', {color: 'gray'}),
      sample('hover-white', 'Hover white', {color: 'white', darkSurface: true}),
      sample('pressed-black', 'Pressed black'),
      sample('pressed-gray', 'Pressed gray', {color: 'gray'}),
      sample('pressed-white', 'Pressed white', {
        color: 'white',
        darkSurface: true,
      }),
    ],
    pointers: {
      'hover-black': ['hover'],
      'hover-gray': ['hover'],
      'hover-white': ['hover'],
      'pressed-black': ['hover', 'active'],
      'pressed-gray': ['hover', 'active'],
      'pressed-white': ['hover', 'active'],
    },
  },
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    const trigger = (name: string) => triggerOf(rootNamed(canvasElement, name));
    for (const name of ['hover-black', 'hover-gray']) {
      await settled(trigger(name), {
        color: token('--text-neutral-primary'),
        backgroundColor: token('--background-neutral-tertiary'),
      });
    }
    for (const name of ['pressed-black', 'pressed-gray']) {
      await settled(trigger(name), {
        color: token('--text-neutral-primary'),
        backgroundColor: token('--background-neutral-primary'),
      });
    }
    // Pressed white sets only the text, so the hover fill stays.
    for (const name of ['hover-white', 'pressed-white']) {
      await settled(trigger(name), {
        color: token('--neutral-base-white'),
        backgroundColor: token('--neutral-gray-90'),
      });
    }
  },
};

const ACTION_OPTIONS = [
  {
    value: 'edit',
    label: 'Edit',
    icon: {iconName: 'pencil'},
    onClick: () => {},
  },
  {
    value: 'copy',
    label: 'Copy',
    icon: {iconName: 'copy'},
    onClick: () => {},
  },
];

const CHECKBOX_OPTIONS = [
  {value: 'one', label: 'One'},
  {value: 'two', label: 'Two'},
];

const tabUntilFocused = async (element: HTMLElement) => {
  for (let i = 0; i < 10 && document.activeElement !== element; i++) {
    await userEvent.tab();
  }
  await expect(element).toHaveFocus();
  await expect(element.matches(':focus-visible')).toBe(true);
};

const focusRing = (offset: string) => ({
  outlineStyle: 'solid',
  outlineWidth: '2px',
  outlineOffset: offset,
  outlineColor: token('--border-focused-primary'),
});

export const KeyboardFocusOnTriggersAndRows: StoryObj = {
  // The codeai-next sheet fills a focused unselected row.
  globals: {brand: 'codeai-next'},
  render: () => (
    <div className={styles.row}>
      <div className={styles.openCell}>
        <CustomDropdown name="focus-field" labelText="Field trigger" size="m">
          <SampleMenu />
        </CustomDropdown>
      </div>
      <div className={styles.openCell}>
        <CustomDropdown
          name="focus-button"
          labelText="Button trigger"
          size="m"
          useMuiButtonAsTrigger
          triggerButtonProps={{children: 'Button trigger', variant: 'outlined'}}
        >
          <SampleMenu />
        </CustomDropdown>
      </div>
      <div className={styles.openCell}>
        <ActionDropdown
          name="focus-action"
          labelText="Action rows"
          options={ACTION_OPTIONS}
          triggerButtonProps={{
            color: 'primary',
            variant: 'contained',
            children: (
              <FontAwesomeV6Icon iconName="ellipsis" iconStyle="solid" />
            ),
          }}
        />
      </div>
      <div className={styles.openCell}>
        <CheckboxDropdown
          name="focus-checkbox"
          labelText="Checkbox rows"
          allOptions={CHECKBOX_OPTIONS}
          checkedOptions={[]}
          onChange={() => {}}
          hideControls
        />
      </div>
    </div>
  ),
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    const field = triggerOf(rootNamed(canvasElement, 'focus-field'));
    await tabUntilFocused(field);
    // The ring only: the border keeps its resting colour.
    await settled(field, {
      ...focusRing(rem(0.125)),
      borderColor: token('--borders-neutral-solid'),
    });

    const button = triggerOf(rootNamed(canvasElement, 'focus-button'));
    await tabUntilFocused(button);
    await settled(button, focusRing('2px'));

    const action = rootNamed(canvasElement, 'focus-action');
    await tabUntilFocused(triggerOf(action));
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(menuOf(action)).toBeVisible());
    const row = rowsOf(action)[0].querySelector('button') as HTMLElement;
    await tabUntilFocused(row);
    await settled(row, {
      ...focusRing('-2px'),
      backgroundColor: token('--background-brand-light'),
    });

    const checkbox = rootNamed(canvasElement, 'focus-checkbox');
    await tabUntilFocused(triggerOf(checkbox));
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(menuOf(checkbox)).toBeVisible());
    const [firstRow] = rowsOf(checkbox);
    await tabUntilFocused(firstRow.querySelector('input') as HTMLElement);
    // The fill falls on the row, since the focused input is hidden.
    await settled(firstRow, {
      backgroundColor: token('--background-brand-light'),
    });
  },
};

const OpenInDialogTemplate: StoryFn = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) openMenus(ref.current);
  }, []);

  return (
    <CustomDialog aria-label="Menus in a dialog">
      <div ref={ref} className={styles.dialogContent}>
        <p id="dsco-dialog-description">Three open menus, in place.</p>
        <div className={styles.topPlacementCell}>
          <CustomDropdown
            name="top-placement"
            labelText="Top placement"
            size="m"
            styleAsFormField
            selectedValueText="Item 1"
            helperMessage="Helper message"
            menuVerticalPlacement="top"
          >
            <SampleMenu />
          </CustomDropdown>
        </div>
        <div className={styles.overflowBox}>
          <CustomDropdown name="clipped" labelText="Clipped" size="m">
            <SampleMenu />
          </CustomDropdown>
        </div>
        <CustomDropdown name="past-panel" labelText="Past the panel" size="m">
          <SampleMenu />
        </CustomDropdown>
      </div>
    </CustomDialog>
  );
};

export const TopPlacementOverflowHiddenAndDialog: StoryObj = {
  // An open dialog would cover the docs page.
  tags: ['!autodocs'],
  render: OpenInDialogTemplate,
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    const dialog = canvasElement.querySelector('[role="dialog"]') as Element;
    const rect = (element: Element) => element.getBoundingClientRect();
    const top = rootNamed(canvasElement, 'top-placement');
    const clipped = rootNamed(canvasElement, 'clipped');
    const pastPanel = rootNamed(canvasElement, 'past-panel');

    for (const root of [top, clipped, pastPanel]) {
      await waitFor(() => expect(menuOf(root)).toBeVisible());
      await expect(dialog.contains(menuOf(root))).toBe(true);
    }
    // Above the whole root, label included, less the menu's margin.
    await expect(Math.round(rect(top).top - rect(menuOf(top)).bottom)).toBe(
      Math.round(parseFloat(rem(0.25))),
    );
    const box = clipped.parentElement as Element;
    await expect(rect(menuOf(clipped)).bottom).toBeGreaterThan(
      rect(box).bottom,
    );
    const below = rect(menuOf(pastPanel));
    await expect(below.bottom).toBeGreaterThan(rect(dialog).bottom);
    // Painted over the backdrop where it leaves the panel.
    await expect(
      menuOf(pastPanel).contains(
        document.elementFromPoint(below.left + 4, below.bottom - 4),
      ),
    ).toBe(true);
  },
};

export const ButtonTriggerWithLabelHelperOrError: StoryObj<SamplesArgs> = {
  render: args => <Samples {...args} />,
  args: {
    samples: [
      sample('button-label', 'Label', {
        useMuiButtonAsTrigger: true,
        styleAsFormField: true,
        triggerButtonProps: {children: 'With a label', variant: 'outlined'},
      }),
      sample('button-helper', 'Helper', {
        useMuiButtonAsTrigger: true,
        helperMessage: 'Helper message',
        helperIcon: {iconName: 'info-circle'},
        triggerButtonProps: {children: 'With a helper', variant: 'outlined'},
      }),
      sample('button-error', 'Error', {
        useMuiButtonAsTrigger: true,
        errorMessage: 'Error message',
        triggerButtonProps: {children: 'With an error', variant: 'outlined'},
      }),
    ],
  },
  play: async ({canvasElement, globals}) => {
    await decorated(globals);
    const rect = (element: Element) => element.getBoundingClientRect();
    const part = (root: Element, className: string) =>
      root.querySelector(`.${className}`) as HTMLElement;

    const labelled = rootNamed(canvasElement, 'button-label');
    const label = part(labelled, formLabelClasses.root);
    await expect(label).toHaveTextContent('Label');
    await expect(rect(label).bottom).toBeLessThanOrEqual(
      rect(triggerOf(labelled)).top,
    );

    const helped = rootNamed(canvasElement, 'button-helper');
    const helper = part(helped, formHelperTextClasses.root);
    await expect(helper).toHaveTextContent('Helper message');
    await settled(helper, {color: token('--text-neutral-primary')});
    await expect(rect(helper).top).toBeGreaterThanOrEqual(
      rect(triggerOf(helped)).bottom,
    );

    const failed = rootNamed(canvasElement, 'button-error');
    const error = part(failed, formHelperTextClasses.root);
    await expect(error).toHaveTextContent('Error message');
    await settled(error, {color: token('--text-error-primary')});
    await expect(rect(error).top).toBeGreaterThanOrEqual(
      rect(triggerOf(failed)).bottom,
    );
  },
};
