import classNames from 'classnames';
import {HTMLAttributes} from 'react';

import {ComponentSizeXSToL} from '@/common/types';
import FontAwesomeV6Icon from '@/fontAwesomeV6Icon';

import moduleStyles from './closeButton.module.scss';

export type CloseButtonColor =
  | 'primary'
  | 'secondary'
  | 'brand'
  | 'pink'
  | 'orange'
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'dark'
  | 'light';

export interface CloseButtonProps extends HTMLAttributes<HTMLButtonElement> {
  /** Close Button onClick */
  onClick: (
    e?:
      | React.MouseEvent<HTMLButtonElement>
      | React.KeyboardEvent<HTMLButtonElement>,
  ) => void;
  /** Close Button size */
  size?: ComponentSizeXSToL;
  /** Close Button color. `dark` renders as `primary` and `light` as `secondary`. */
  color?: CloseButtonColor;
  /** Close Button Custom class name */
  className?: string;
  /** Close Button id */
  id?: string;
  /** Close Button an accessible label indicating invisible label for the Close Button */
  'aria-label': string;
}

/**
 * ### Production-ready Checklist:
 * * (✔) implementation of component approved by design team;
 * * (✔) has storybook, covered with stories and documentation;
 * * (✔) has tests: test every prop, every state and every interaction that's js related;
 * * (see apps/test/unit/componentLibrary/CloseButton.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: Close Button Component.
 * Used to render a close button. Mostly needed for internal Design System use in Alert, Popover,
 * Modal, Dialog, etc. Can be used in other anywhere else outside Design System as well.
 */
const CloseButton: React.FunctionComponent<CloseButtonProps> = ({
  onClick,
  size = 'm',
  'aria-label': ariaLabel,
  color = 'primary',
  id,
  className,
  ...HTMLAttributes
}) => (
  <button
    type="button"
    id={id}
    aria-label={ariaLabel}
    className={classNames(
      moduleStyles.closeButton,
      moduleStyles[`closeButton-${color}`],
      moduleStyles[`closeButton-${size}`],
      className,
    )}
    onClick={onClick}
    {...HTMLAttributes}
  >
    <FontAwesomeV6Icon iconName={'xmark'} />
  </button>
);

export default CloseButton;
