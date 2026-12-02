import {Meta, StoryFn, StoryObj} from '@storybook/react-vite';
import {useLayoutEffect, useRef, useState} from 'react';
import {expect, userEvent, within} from 'storybook/test';

import {Chips, ChipsProps} from '../index';

import {forcePseudoStates, PseudoState} from './forcePseudoStates';

import moduleStyles from '../chips.module.scss';
import storyStyles from './chipsStories.module.scss';

export default {
  title: 'DesignSystem/Chips',
  component: Chips,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<ChipsProps> = args => {
  const [values, setValues] = useState<string[]>([]);

  return (
    <Chips
      {...args}
      values={values}
      setValues={setValues as (values: string[]) => void}
    />
  );
};

const MultipleTemplate: StoryFn<{groups: ChipsProps[]}> = args => {
  const [values, setValues] = useState([]);
  const {groups} = args;

  return (
    <>
      {groups.map(group => (
        <Chips
          key={group.name}
          {...group}
          values={values}
          setValues={setValues as (values: string[]) => void}
        />
      ))}
    </>
  );
};

export const DefaultChips = SingleTemplate.bind({});
DefaultChips.args = {
  label: 'Chips label',
  name: 'test-chips',
  required: true,
  requiredMessageText: 'Please choose at least one option',
  options: [
    {value: 'chip1', label: 'Chip1'},
    {value: 'chip2', label: 'Chip2'},
    {value: 'chip3', label: 'Chip3'},
    {value: 'chip4', label: 'Chip4'},
    {value: 'chip5', label: 'Chip5'},
  ],
};

export const DisabledChips = SingleTemplate.bind({});
DisabledChips.args = {
  name: 'test-chips',
  required: true,
  requiredMessageText: 'Please choose at least one option',
  disabled: true,
  options: [
    {value: 'chip1', label: 'Chip1'},
    {value: 'chip2', label: 'Chip2'},
    {value: 'chip3', label: 'Chip3'},
    {value: 'chip4', label: 'Chip4'},
    {value: 'chip5', label: 'Chip5'},
  ],
};

export const ThickAndThinChips = MultipleTemplate.bind({});
ThickAndThinChips.args = {
  groups: [
    {
      label: 'Thick Chips',
      name: 'thick-chips1',
      textThickness: 'thick',
      options: [
        {value: 'ThickChip1', label: 'Chip1'},
        {value: 'ThickChip2', label: 'Chip2'},
        {value: 'ThickChip3', label: 'Chip3'},
        {value: 'ThickChip4', label: 'Chip4'},
        {value: 'ThickChip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
    {
      label: 'Thin Chips',
      name: 'thin-chips1',
      textThickness: 'thin',
      options: [
        {value: 'ThinChip1', label: 'Chip1'},
        {value: 'ThinChip2', label: 'Chip2'},
        {value: 'ThinChip3', label: 'Chip3'},
        {value: 'ThinChip4', label: 'Chip4'},
        {value: 'ThinChip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
  ],
};

export const GroupOfColorsOfChips = MultipleTemplate.bind({});
GroupOfColorsOfChips.args = {
  groups: [
    {
      label: 'Black Chips',
      name: 'black-chips1',
      color: 'black',
      options: [
        {value: 'BlackChip1', label: 'Chip1'},
        {value: 'BlackChip2', label: 'Chip2'},
        {value: 'BlackChip3', label: 'Chip3'},
        {value: 'BlackChip4', label: 'Chip4'},
        {value: 'BlackChip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
    {
      label: 'Gray Chips',
      name: 'Gray-chips1',
      color: 'gray',
      options: [
        {value: 'GrayChip1', label: 'Chip1'},
        {value: 'GrayChip2', label: 'Chip2'},
        {value: 'GrayChip3', label: 'Chip3'},
        {value: 'GrayChip4', label: 'Chip4'},
        {value: 'GrayChip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
  ],
};

export const GroupOfSizesOfChips = MultipleTemplate.bind({});
GroupOfSizesOfChips.args = {
  groups: [
    {
      label: 'Chips L',
      name: 'test-chips1',
      required: true,
      requiredMessageText: 'Please choose at least one option',
      size: 'l',
      options: [
        {value: 'Lchip1', label: 'Chip1'},
        {value: 'Lchip2', label: 'Chip2'},
        {value: 'Lchip3', label: 'Chip3'},
        {value: 'Lchip4', label: 'Chip4'},
        {value: 'Lchip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
    {
      label: 'Chips M',
      name: 'test-chips2',
      required: true,
      requiredMessageText: 'Please choose at least one option',
      size: 'm',
      options: [
        {value: 'Mchip1', label: 'Chip1'},
        {value: 'Mchip2', label: 'Chip2'},
        {value: 'Mchip3', label: 'Chip3'},
        {value: 'Mchip4', label: 'Chip4'},
        {value: 'Mchip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
    {
      label: 'Chips S',
      name: 'test-chips3',
      required: true,
      requiredMessageText: 'Please choose at least one option',
      size: 's',
      options: [
        {value: 'Schip1', label: 'Chip1'},
        {value: 'Schip2', label: 'Chip2'},
        {value: 'Schip3', label: 'Chip3'},
        {value: 'Schip4', label: 'Chip4'},
        {value: 'Schip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
    {
      label: 'Chips XS',
      name: 'test-chips4',
      required: true,
      requiredMessageText: 'Please choose at least one option',
      size: 'xs',
      options: [
        {value: 'XSchip1', label: 'Chip1'},
        {value: 'XSchip2', label: 'Chip2'},
        {value: 'XSchip3', label: 'Chip3'},
        {value: 'XSchip4', label: 'Chip4'},
        {value: 'XSchip5', label: 'Chip5'},
      ],
      values: [],
      setValues: () => null,
    },
  ],
};

//
// STATES WITHOUT A DSCO TWIN
//
type GroupsArgs = {groups: ChipsProps[]};
type PinnedGroupsArgs = {groups: (ChipsProps & {states: PseudoState[]})[]};

const threeOptions = (prefix: string) =>
  [1, 2, 3].map(n => ({value: `${prefix}${n}`, label: `Chip${n}`}));

const checkedAndUnchecked = [
  {value: 'unchecked', label: 'Unchecked'},
  {value: 'checked', label: 'Checked'},
];

const StatefulChips: React.FC<ChipsProps> = ({
  values: initialValues,
  ...props
}) => {
  const [values, setValues] = useState(initialValues);

  return <Chips {...props} values={values} setValues={setValues} />;
};

const GroupsTemplate: StoryFn<GroupsArgs> = ({groups}) => (
  <>
    {groups.map(group => (
      <StatefulChips key={group.name} {...group} />
    ))}
  </>
);

// Pins the pointer states on every chip in the group; real :hover needs a real pointer.
const PinnedStateChips: React.FC<ChipsProps & {states: PseudoState[]}> = ({
  states,
  ...props
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    forcePseudoStates(moduleStyles.chip);
    ref.current
      ?.querySelectorAll('.MuiChip-root')
      .forEach(chip =>
        states.forEach(state => chip.setAttribute(`data-pseudo-${state}`, '')),
      );
  });

  return (
    <div ref={ref}>
      <StatefulChips {...props} />
    </div>
  );
};

// A custom property computes to its value with every var() resolved, under the current data-brand and data-theme.
const token = (name: string) => {
  const value = getComputedStyle(document.body).getPropertyValue(name).trim();
  if (!value) throw new Error(`${name} does not resolve`);
  return value;
};

// The module's [data-brand='codeai-next'] block restyles the selected and pressed states.
const isCodeaiNext = ({globals}: {globals: {brand?: string}}) =>
  globals.brand === 'codeai-next';

const chipIn = (canvasElement: HTMLElement, group: string, chip: string) =>
  within(within(canvasElement).getByRole('group', {name: group}))
    .getByRole('checkbox', {name: chip})
    .closest('label') as HTMLElement;

const labelSlotOf = (chip: HTMLElement) =>
  chip.querySelector('.MuiChip-label') as HTMLElement;

export const CheckedChips: StoryObj<GroupsArgs> = {
  render: GroupsTemplate,
  args: {
    groups: [
      {
        label: 'Checked',
        name: 'checked-chips',
        options: threeOptions('Checked'),
        values: ['Checked1', 'Checked3'],
        setValues: () => null,
      },
      {
        label: 'Disabled and checked',
        name: 'disabled-checked-chips',
        disabled: true,
        options: threeOptions('DisabledChecked'),
        values: ['DisabledChecked1', 'DisabledChecked3'],
        setValues: () => null,
      },
    ],
  },
  // code has no [data-brand] token block, so the :root teal tokens apply.
  globals: {brand: 'code'},
  play: async context => {
    const {canvasElement} = context;
    const cads = isCodeaiNext(context);
    const checked = chipIn(canvasElement, 'Checked', 'Chip1');
    const disabledChecked = chipIn(
      canvasElement,
      'Disabled and checked',
      'Chip1',
    );

    await expect(chipIn(canvasElement, 'Checked', 'Chip2')).toHaveStyle({
      backgroundColor: token('--background-neutral-primary'),
    });
    await expect(checked).toHaveStyle(
      cads
        ? {
            borderColor: token('--border-selected-primary'),
            backgroundColor: token('--background-selected-primary'),
          }
        : {
            borderColor: token('--borders-brand-teal-primary'),
            backgroundColor: token('--background-brand-teal-primary'),
          },
    );
    await expect(labelSlotOf(checked)).toHaveStyle({
      color: token(
        cads ? '--text-selected-primary' : '--text-neutral-white-fixed',
      ),
    });
    await expect(disabledChecked).toHaveStyle({
      backgroundColor: token(
        cads
          ? '--background-disabled-neutral'
          : '--background-neutral-disabled',
      ),
    });
    await expect(labelSlotOf(disabledChecked)).toHaveStyle({
      color: token(
        cads ? '--text-disabled-neutral-inverse' : '--text-neutral-white-fixed',
      ),
    });
  },
};

export const CheckedChipsCodeaiNext: StoryObj<GroupsArgs> = {
  ...CheckedChips,
  name: 'Checked Chips (codeai-next)',
  globals: {brand: 'codeai-next'},
};

export const FocusVisibleChip: StoryObj<ChipsProps> = {
  render: SingleTemplate,
  args: {
    label: 'Focus-visible',
    name: 'focus-chips',
    options: threeOptions('Focus'),
  },
  play: async ({canvasElement}) => {
    await userEvent.tab();
    const input = within(canvasElement).getByRole('checkbox', {name: 'Chip1'});

    await expect(input).toHaveFocus();
    await expect(input.matches(':focus-visible')).toBe(true);
    // MUI's Chip root sets outline: 0; the ring comes only from the module.
    await expect(input.closest('label')).toHaveStyle({
      outlineStyle: 'solid',
      outlineWidth: '2px',
      outlineOffset: '2px',
      outlineColor: token('--borders-brand-teal-primary'),
    });
  },
};

export const HoveredAndPressedChips: StoryObj<PinnedGroupsArgs> = {
  render: ({groups}) => (
    <>
      {groups.map(group => (
        <PinnedStateChips key={group.name} {...group} />
      ))}
    </>
  ),
  args: {
    groups: [
      {
        label: 'Hovered',
        name: 'hovered-chips',
        states: ['hover'],
        options: checkedAndUnchecked,
        values: ['checked'],
        setValues: () => null,
      },
      {
        label: 'Pressed',
        name: 'pressed-chips',
        // A pressed pointer also hovers.
        states: ['hover', 'active'],
        options: checkedAndUnchecked,
        values: ['checked'],
        setValues: () => null,
      },
    ],
  },
  play: async context => {
    const {canvasElement} = context;
    const cads = isCodeaiNext(context);
    const hovered = (chip: string) => chipIn(canvasElement, 'Hovered', chip);
    const pressed = (chip: string) => chipIn(canvasElement, 'Pressed', chip);
    const checkedFill = token(
      cads ? '--background-selected-strong' : '--background-brand-teal-strong',
    );
    const insetRing = {
      outlineStyle: 'solid',
      outlineWidth: '2px',
      outlineOffset: '-2px',
    };

    // MUI's Chip root animates background-color; legacy never did.
    for (const chip of [
      hovered('Unchecked'),
      hovered('Checked'),
      pressed('Unchecked'),
      pressed('Checked'),
    ]) {
      await expect(chip).toHaveStyle({transitionProperty: 'none'});
    }
    await expect(hovered('Unchecked')).toHaveStyle({
      backgroundColor: token('--background-neutral-tertiary'),
    });
    await expect(hovered('Checked')).toHaveStyle({
      backgroundColor: checkedFill,
    });
    await expect(pressed('Unchecked')).toHaveStyle({
      ...insetRing,
      backgroundColor: token(
        cads ? '--background-brand-light' : '--background-neutral-tertiary',
      ),
      outlineColor: token('--borders-brand-teal-primary'),
    });
    await expect(pressed('Checked')).toHaveStyle({
      ...insetRing,
      backgroundColor: checkedFill,
      outlineColor: token(
        cads ? '--border-selected-strong' : '--borders-brand-teal-primary',
      ),
    });
  },
};

const LONG_WORDS = 'A label long enough to wrap onto a second line';
const LONG_WORD = 'Hubert Wolfeschlegelsteinhausenbergerdorff';

export const ChipWiderThanItsRow: StoryObj<ChipsProps> = {
  render: args => (
    <div className={storyStyles.narrowRow}>
      <StatefulChips {...args} />
    </div>
  ),
  args: {
    label: 'Students',
    name: 'wide-chips',
    options: [
      {value: 'short', label: 'Ada'},
      {value: 'words', label: LONG_WORDS},
      {value: 'word', label: LONG_WORD},
    ],
    values: [],
    setValues: () => null,
  },
  play: async ({canvasElement}) => {
    const row = canvasElement.querySelector(
      `.${storyStyles.narrowRow}`,
    ) as HTMLElement;
    const rowBox = row.getBoundingClientRect();
    const chipOf = (name: string) =>
      within(row).getByRole('checkbox', {name}).closest('label') as HTMLElement;

    for (const name of ['Ada', LONG_WORDS, LONG_WORD]) {
      const box = chipOf(name).getBoundingClientRect();
      await expect(box.left).toBeGreaterThanOrEqual(rowBox.left - 0.5);
      await expect(box.right).toBeLessThanOrEqual(rowBox.right + 0.5);
    }
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
    // One client rect per line box: the unbroken word wrapped inside its chip.
    await expect(
      labelSlotOf(chipOf(LONG_WORD)).getClientRects().length,
    ).toBeGreaterThan(1);
  },
};
