import Checkbox from '@code-dot-org/component-library/checkbox';
import {useDropdownContext} from '@code-dot-org/component-library/common/contexts';
import {MuiCustomDropdown as CustomDropdown} from '@code-dot-org/component-library/dropdown';
import {MuiTextField} from '@code-dot-org/component-library/textField';
import {Button} from '@mui/material';
import {visuallyHidden} from '@mui/utils';
import React, {useEffect, useId, useRef, useState} from 'react';

import {networkErrorMessage} from '@cdo/apps/quiz/networkError';
import HttpClient from '@cdo/apps/util/HttpClient';
import {AutocompleteMaxLimit} from '@cdo/generated-scripts/sharedConstants';

import {SEARCH_DELAY_MS} from '../constants';
import {StandardSummary} from '../types';

import styles from './standards-field.module.scss';

const MAX_RESULTS = AutocompleteMaxLimit;

interface StandardsFieldProps {
  standards: StandardSummary[];
  onChange: (standards: StandardSummary[]) => void;
  disabled?: boolean;
  'aria-describedby'?: string;
}

// Shortcodes repeat across frameworks.
function standardKey(standard: StandardSummary): string {
  return `${standard.frameworkShortcode}/${standard.shortcode}`;
}

// One order for a set, so unchecking and rechecking a standard is no change.
export function sortStandards(standards: StandardSummary[]): StandardSummary[] {
  return [...standards].sort((a, b) =>
    standardKey(a).localeCompare(standardKey(b))
  );
}

function groupByFramework(
  standards: StandardSummary[]
): {frameworkName: string; standards: StandardSummary[]}[] {
  const groups = new Map<string, StandardSummary[]>();
  standards.forEach(standard => {
    const group = groups.get(standard.frameworkName) ?? [];
    group.push(standard);
    groups.set(standard.frameworkName, group);
  });
  return [...groups].map(([frameworkName, standards]) => ({
    frameworkName,
    standards,
  }));
}

interface StandardsMenuProps extends StandardsFieldProps {
  dropdownName: string;
}

// Must render inside CustomDropdown to reach the context that opens and closes it.
const StandardsMenu: React.FunctionComponent<StandardsMenuProps> = ({
  standards,
  onChange,
  disabled,
  dropdownName,
}) => {
  const {activeDropdownName, setActiveDropdownName} = useDropdownContext();
  const isOpen = activeDropdownName === dropdownName;
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<StandardSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = search.trim();

  useEffect(() => {
    if (isOpen) {
      searchRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!query) {
      setResults([]);
      setError(null);
      setIsLoading(false);
      return;
    }
    // Set when a newer search replaces this one, so its response is dropped.
    let isStale = false;
    setIsLoading(true);
    const timeout = setTimeout(async () => {
      setError(null);
      const params = new URLSearchParams({
        query,
        limit: String(MAX_RESULTS),
      });
      try {
        const response = await HttpClient.get(`/standards/search?${params}`);
        const body: StandardSummary[] = await response.json();
        if (!isStale) {
          setResults(body);
        }
      } catch (e) {
        const message = await networkErrorMessage(e);
        if (!isStale) {
          setError(message);
        }
      } finally {
        if (!isStale) {
          setIsLoading(false);
        }
      }
    }, SEARCH_DELAY_MS);
    return () => {
      isStale = true;
      clearTimeout(timeout);
    };
  }, [query]);

  const selectedKeys = new Set(standards.map(standardKey));
  const toggle = (standard: StandardSummary) => {
    const isSelected = selectedKeys.has(standardKey(standard));
    onChange(
      isSelected
        ? standards.filter(s => standardKey(s) !== standardKey(standard))
        : sortStandards([...standards, standard])
    );
    // Unchecking with no query removes the focused row from the list.
    if (isSelected && !query) {
      searchRef.current?.focus();
    }
  };

  const clearAll = () => {
    onChange([]);
    // Clear all disables itself, so it can't keep focus.
    searchRef.current?.focus();
  };

  const close = () => {
    setActiveDropdownName('');
    document.getElementById(`${dropdownName}-dropdown-button`)?.focus();
  };

  // CustomDropdown's own Escape handler lets the key reach the page.
  const closeOnEscape = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };

  // With no query, the selected standards, so they can be unchecked.
  const shown = query ? results : standards;
  let message: string | null = null;
  if (error) {
    message = error;
  } else if (query && isLoading) {
    message = 'Searching…';
  } else if (query && results.length === 0) {
    message = 'No results';
  } else if (!query && standards.length === 0) {
    message = 'Search by shortcode or description to find standards.';
  }
  const status =
    message ??
    (query
      ? results.length >= MAX_RESULTS
        ? `First ${MAX_RESULTS} results. Search to narrow the list.`
        : `${results.length} result${results.length === 1 ? '' : 's'}`
      : '');

  return (
    <div className={styles.menu} onKeyDown={closeOnEscape}>
      <div className={styles.searchRow}>
        <MuiTextField
          ref={searchRef}
          name={`${dropdownName}-search`}
          inputType="text"
          size="s"
          color="gray"
          className={styles.search}
          placeholder="Search by shortcode or description"
          aria-label="Search standards"
          value={search}
          onChange={e => setSearch(e.target.value)}
          disabled={disabled}
        />
      </div>
      <span role="status" style={visuallyHidden}>
        {status}
      </span>
      {message ? (
        <p className={styles.message}>{message}</p>
      ) : (
        <ul className={styles.list}>
          {groupByFramework(shown).map(group => (
            <React.Fragment key={group.frameworkName}>
              <li className={styles.groupLabel} aria-hidden>
                {group.frameworkName}
              </li>
              {group.standards.map(standard => (
                <li key={standardKey(standard)}>
                  <Checkbox
                    name={standardKey(standard)}
                    value={standardKey(standard)}
                    size="xs"
                    checked={selectedKeys.has(standardKey(standard))}
                    onChange={() => toggle(standard)}
                    disabled={disabled}
                    aria-label={`${standard.shortcode}: ${standard.description} (${group.frameworkName})`}
                    label={
                      <span className={styles.standardLabel}>
                        <span className={styles.shortcode}>
                          {standard.shortcode}
                        </span>{' '}
                        <span className={styles.description}>
                          {standard.description}
                        </span>
                      </span>
                    }
                  />
                </li>
              ))}
            </React.Fragment>
          ))}
        </ul>
      )}
      <div className={styles.actionRow}>
        <Button
          variant="text"
          color="secondary"
          size="extraSmall"
          onClick={clearAll}
          disabled={disabled || standards.length === 0}
        >
          Clear all
        </Button>
        <Button
          variant="contained"
          color="secondary"
          size="extraSmall"
          onClick={close}
        >
          Done
        </Button>
      </div>
    </div>
  );
};

// Tags a quiz question with the standards it assesses.
const StandardsField: React.FunctionComponent<StandardsFieldProps> = props => {
  // useId's colons would need escaping in the element ids CustomDropdown derives.
  const dropdownName = `standards${useId().replace(/:/g, '')}`;
  const {standards, disabled} = props;

  return (
    <CustomDropdown
      name={dropdownName}
      labelText="Standard(s)"
      size="s"
      color="gray"
      styleAsFormField
      className={styles.dropdown}
      disabled={disabled}
      isSomeValueSelected={standards.length > 0}
      selectedValueText={
        standards.length > 0 ? (
          standards.map(standard => standard.shortcode).join(', ')
        ) : (
          <span className={styles.placeholder}>Select standards</span>
        )
      }
      aria-label={
        standards.length > 0
          ? `Standards: ${standards.map(s => s.shortcode).join(', ')}`
          : 'Standards: none selected'
      }
      aria-describedby={props['aria-describedby']}
    >
      <StandardsMenu {...props} dropdownName={dropdownName} />
    </CustomDropdown>
  );
};

export default StandardsField;
