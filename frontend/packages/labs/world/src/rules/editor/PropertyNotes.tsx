// A definition's properties, read-only, said where the rest of what it adds
// is: the trait's view and the rule's, in place of the side panel.

import {Typography} from '@mui/material';

import type {RuleProperty} from '../ruleData';
import {defaultText, takesDefault} from '../ruleEdits';

import styles from './ruleEditor.module.css';

const capitalize = (text: string) =>
  text ? text[0].toUpperCase() + text.slice(1) : text;

// Types said as words: `actors` is a list of actors, `boolean` yes or no.
const LISTS: Record<string, string> = {
  actors: 'a list of actors',
  numbers: 'a list of numbers',
  points: 'a list of points',
  vectors: 'a list of vectors',
  words: 'a list of words',
  string: 'words',
  boolean: 'yes or no',
};

const typeSaid = (type: string): string =>
  LISTS[type] ?? `${/^[aeiou]/.test(type) ? 'an' : 'a'} ${type}`;

/** "Health, a number, starts at 3". */
export const propertySaid = (property: RuleProperty): string => {
  const starts = takesDefault(property.type) ? defaultText(property) : '';
  return `${capitalize(property.name)}, ${typeSaid(property.type)}, ${
    starts === '' ? 'starts empty' : `starts at ${starts}`
  }`;
};

const List = ({properties}: {properties: readonly RuleProperty[]}) => (
  <ul className={styles.list}>
    {properties.map(property => (
      <li key={property.name} className={styles.item}>
        <Typography variant="body3" component="span">
          {propertySaid(property)}
        </Typography>
      </li>
    ))}
  </ul>
);

/**
 * Under `title`, the properties others may set, then, under a heading of
 * their own, those only the rule sets. Nothing when there are none.
 */
export const PropertyNotes = ({
  title,
  properties,
}: {
  title: string;
  properties: readonly RuleProperty[];
}) => {
  const open = properties.filter(one => one.access !== 'readonly');
  const own = properties.filter(one => one.access === 'readonly');
  if (!properties.length) {
    return null;
  }
  return (
    <section aria-label={title}>
      <Typography variant="h5" component="h3">
        {title}
      </Typography>
      {open.length > 0 && <List properties={open} />}
      {own.length > 0 && (
        <>
          <Typography variant="body2" component="h4" className={styles.note}>
            Only for its own use
          </Typography>
          <List properties={own} />
        </>
      )}
    </section>
  );
};
