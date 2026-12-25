import {Meta, StoryFn} from '@storybook/react-vite';

import CloseButton, {CloseButtonProps} from '../index';

export default {
  title: 'DesignSystem/CloseButton',
  component: CloseButton,
} as Meta;

//
// TEMPLATE
//
const SingleTemplate: StoryFn<CloseButtonProps> = args => (
  <CloseButton {...args} />
);

const MultipleTemplate: StoryFn<{
  components: CloseButtonProps[];
}> = args => (
  <>
    <p>
      * Margins on this screen do not represent Component's margins, and are
      only added to improve storybook view *
    </p>
    <p>Multiple CloseButtons:</p>
    <div style={{display: 'flex', gap: '20px'}}>
      {args.components?.map((componentArg, index) => (
        <CloseButton key={index} {...componentArg} />
      ))}
    </div>
  </>
);

export const DefaultCloseButton = SingleTemplate.bind({});
DefaultCloseButton.args = {
  onClick: () => null,
  'aria-label': 'Close',
};

export const GroupOfColorsOfCloseButton = MultipleTemplate.bind({});
GroupOfColorsOfCloseButton.args = {
  components: (
    [
      'primary',
      'secondary',
      'brand',
      'pink',
      'orange',
      'success',
      'error',
      'warning',
      'info',
    ] as const
  ).map(color => ({
    onClick: () => null,
    color,
    'aria-label': `Close ${color}`,
  })),
};

export const GroupOfSizesOfCloseButton = MultipleTemplate.bind({});
GroupOfSizesOfCloseButton.args = {
  components: [
    {onClick: () => null, size: 'xs', 'aria-label': 'Close xs'},
    {onClick: () => null, size: 's', 'aria-label': 'Close s'},
    {onClick: () => null, size: 'm', 'aria-label': 'Close m'},
    {onClick: () => null, size: 'l', 'aria-label': 'Close l'},
  ],
};
