import Alert, {AlertProps} from '@code-dot-org/component-library/alert';
import classNames from 'classnames';
import React from 'react';

import moduleStyles from './banner-alert.module.scss';

type BannerAlertProps = Omit<AlertProps, 'size'> & {
  /** Sits flush across the top of the workspace instead of as a rounded box. */
  inWorkspaceContainer?: boolean;
};

const BannerAlert: React.FC<BannerAlertProps> = ({
  inWorkspaceContainer,
  className,
  ...alertProps
}) => (
  <Alert
    {...alertProps}
    size="xs"
    className={classNames(
      inWorkspaceContainer && moduleStyles.inWorkspaceContainer,
      className
    )}
  />
);

export default BannerAlert;
