// The abilities step: the actor on the left, what it could do on the right.
//
// A press moves a row across. One that asks whom it is told shows its
// question on the left the moment it lands there, already answered with the
// likeliest choice and focused, so the asking happens in place.

import {Typography} from '@mui/material';
import {useEffect, useRef, useState, type ReactNode} from 'react';

import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import type {AbilityRow} from './abilityRows';
import styles from './actorCreator.module.css';

export interface AbilityPickerProps {
  rows: readonly AbilityRow[];
  onAdd: (row: AbilityRow) => void;
  onTake: (row: AbilityRow) => void;
  onTell: (row: AbilityRow, answer: string) => void;
  /** What sits above the actor's abilities: its name and its picture. */
  aside: ReactNode;
}

/** The rows by heading, in the order the headings first appear. */
const byGroup = (rows: readonly AbilityRow[]) => {
  const groups = new Map<string, AbilityRow[]>();
  for (const row of rows) {
    groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  }
  return [...groups];
};

export const AbilityPicker = ({
  rows,
  onAdd,
  onTake,
  onTell,
  aside,
}: AbilityPickerProps) => {
  const held = rows.filter(row => row.has);
  const free = rows.filter(row => !row.has);
  const fits = free.filter(row => row.fits);
  const rest = free.filter(row => !row.fits);
  const [more, setMore] = useState(fits.length === 0);
  const [said, setSaid] = useState('');
  /** Where focus goes once the move has drawn: a row's question, or a list. */
  const [focus, setFocus] = useState<string>();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focus) {
      return;
    }
    const at = root.current?.querySelector<HTMLElement>(
      `[data-focus="${focus}"]`,
    );
    // Kept until the row has moved, which can wait on a rule being fetched.
    if (!at) {
      return;
    }
    (at.querySelector<HTMLElement>('select') ?? at).focus();
    setFocus(undefined);
  }, [focus, rows]);

  const add = (row: AbilityRow) => {
    onAdd(row);
    setSaid(`Added: ${row.name}`);
    setFocus(row.choices ? `ask:${row.id}` : 'free');
  };
  const take = (row: AbilityRow) => {
    onTake(row);
    setSaid(`Taken off: ${row.name}`);
    setFocus('held');
  };

  const freeShelf = (list: readonly AbilityRow[]) =>
    byGroup(list).map(([group, members]) => (
      <section key={group} className={styles.abilityGroup}>
        <Typography variant="overline1" component="h4">
          {group}
        </Typography>
        <ul className={styles.abilityList} aria-label={group}>
          {members.map(row => (
            <li key={row.id}>
              <button
                type="button"
                className={styles.abilityRow}
                disabled={row.withheld !== undefined}
                aria-label={`Add: ${row.name}`}
                onClick={() => add(row)}
              >
                <span className={styles.abilityWords}>
                  <Typography variant="body3" component="span">
                    {row.name}
                  </Typography>
                  <Typography
                    variant="body4"
                    component="span"
                    className={styles.abilityAbout}
                  >
                    {row.withheld ?? row.about}
                  </Typography>
                </span>
                <FontAwesomeV6Icon iconName="plus" iconStyle="solid" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    ));

  return (
    <div className={styles.abilities} ref={root}>
      <div className={styles.abilitiesHeld}>
        {aside}
        <Typography
          variant="overline1"
          component="h3"
          tabIndex={-1}
          data-focus="held"
        >
          What it can do
        </Typography>
        {held.length === 0 ? (
          <Typography variant="body4" className={styles.abilityAbout}>
            Nothing yet. Pick from the list on the right.
          </Typography>
        ) : (
          <ul className={styles.abilityList} aria-label="What it can do">
            {held.map(row => (
              <li key={row.id} className={styles.abilityHeld}>
                <button
                  type="button"
                  className={styles.abilityRow}
                  disabled={row.required !== undefined}
                  aria-label={`Take off: ${row.name}`}
                  title={row.required}
                  onClick={() => take(row)}
                >
                  <span className={styles.abilityWords}>
                    <Typography variant="body3" component="span">
                      {row.name}
                    </Typography>
                    {row.required && (
                      <Typography
                        variant="body4"
                        component="span"
                        className={styles.abilityAbout}
                      >
                        {row.required}
                      </Typography>
                    )}
                  </span>
                  {!row.required && (
                    <FontAwesomeV6Icon iconName="xmark" iconStyle="solid" />
                  )}
                </button>
                {row.choices && (
                  <div
                    className={styles.abilityAsk}
                    data-focus={`ask:${row.id}`}
                  >
                    <SimpleDropdown
                      name={`ability-${row.id}-whom`}
                      labelText={row.question ?? 'Whom?'}
                      size="s"
                      selectedValue={row.answer ?? row.choices[0]?.value}
                      items={row.choices.map(choice => ({
                        value: choice.value,
                        text: choice.name,
                      }))}
                      onChange={event => onTell(row, event.target.value)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.abilitiesFree}>
        <Typography
          variant="overline1"
          component="h3"
          tabIndex={-1}
          data-focus="free"
        >
          Add an ability
        </Typography>
        {freeShelf(fits)}
        {rest.length > 0 && (
          <>
            <button
              type="button"
              className={styles.abilityMore}
              aria-expanded={more}
              onClick={() => setMore(open => !open)}
            >
              <FontAwesomeV6Icon
                iconName={more ? 'chevron-down' : 'chevron-right'}
                iconStyle="solid"
              />
              More abilities
            </button>
            {more && freeShelf(rest)}
          </>
        )}
      </div>
      <div className={styles.said} role="status" aria-live="polite">
        {said}
      </div>
    </div>
  );
};
