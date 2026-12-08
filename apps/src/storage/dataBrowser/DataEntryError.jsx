import Alert from '@code-dot-org/component-library/alert';
import classNames from 'classnames';
import PropTypes from 'prop-types';
import React from 'react';

import msg from '@cdo/locale';

import SafeMarkdown from '../../templates/SafeMarkdown';

import moduleStyles from './data-entry-error.module.scss';

class DataEntryError extends React.Component {
  static propTypes = {
    isVisible: PropTypes.bool.isRequired,
    // Float the alert over the content above instead of reserving its height.
    overlay: PropTypes.bool,
  };

  render() {
    return (
      <div
        className={
          this.props.overlay
            ? moduleStyles.overlayWrapper
            : moduleStyles.wrapper
        }
      >
        {this.props.isVisible && (
          <Alert
            type="warning"
            className={classNames(
              moduleStyles.alert,
              this.props.overlay && moduleStyles.overlayAlert
            )}
            text={
              <SafeMarkdown
                markdown={msg.invalidDataEntryTypeError()}
                unwrapped
              />
            }
          />
        )}
      </div>
    );
  }
}

export default DataEntryError;
