import FormFieldWrapper from '@code-dot-org/component-library/formFieldWrapper';
import React from 'react';

import styles from './text-area-field.module.scss';

interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

const TextAreaField: React.FunctionComponent<TextAreaFieldProps> = ({
  label,
  value,
  onChange,
}) => (
  <FormFieldWrapper label={label} size="s" className={styles.field}>
    <textarea
      rows={3}
      value={value}
      onChange={event => onChange(event.target.value)}
      className={styles.textArea}
    />
  </FormFieldWrapper>
);

export default TextAreaField;
