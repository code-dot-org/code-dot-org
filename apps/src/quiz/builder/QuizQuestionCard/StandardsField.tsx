import Checkbox from '@code-dot-org/component-library/checkbox';
import {useDropdownContext} from '@code-dot-org/component-library/common/contexts';
import {
  MuiCustomDropdown as CustomDropdown,
  MuiSimpleDropdown,
} from '@code-dot-org/component-library/dropdown';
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

interface Framework {
  name: string;
  shortcode: string;
}

const ALL_FRAMEWORKS = '';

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
  const [frameworks, setFrameworks] = useState<Framework[] | null>(null);
  const [framework, setFramework] = useState(ALL_FRAMEWORKS);
  const query = search.trim();
  // A chosen framework lists its standards even with no query.
  const isSearching = query !== '' || framework !== ALL_FRAMEWORKS;

  useEffect(() => {
    if (isOpen) {
      searchRef.current?.focus();
    } else {
      // Each opening starts a fresh search.
      setSearch('');
      setFramework(ALL_FRAMEWORKS);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || frameworks) {
      return;
    }
    (async () => {
      try {
        const response = await HttpClient.get('/standards/frameworks');
        const body: Framework[] = await response.json();
        setFrameworks(body);
      } catch {
        // Search still works across all frameworks without the list.
      }
    })();
  }, [isOpen, frameworks]);

  useEffect(() => {
    if (!isSearching) {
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
      if (framework !== ALL_FRAMEWORKS) {
        params.set('framework', framework);
      }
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
  }, [query, framework, isSearching]);

  const selectedKeys = new Set(standards.map(standardKey));
  const toggle = (standard: StandardSummary) => {
    const isSelected = selectedKeys.has(standardKey(standard));
    onChange(
      isSelected
        ? standards.filter(s => standardKey(s) !== standardKey(standard))
        : sortStandards([...standards, standard])
    );
    // Unchecking outside a search removes the focused row from the list.
    if (isSelected && !isSearching) {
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

  // A framework's selected standards lead its list, even past the first results.
  const pinned =
    framework !== ALL_FRAMEWORKS && !query
      ? standards.filter(s => s.frameworkShortcode === framework)
      : [];
  const pinnedKeys = new Set(pinned.map(standardKey));
  // Outside a search, the selected standards, so they can be unchecked.
  const shown = isSearching
    ? [...pinned, ...results.filter(s => !pinnedKeys.has(standardKey(s)))]
    : standards;
  let message: string | null = null;
  if (error) {
    message = error;
  } else if (isSearching && isLoading) {
    message = 'Searching…';
  } else if (isSearching && shown.length === 0) {
    message = 'No results';
  } else if (!isSearching && standards.length === 0) {
    message =
      'Choose a framework or search by shortcode or description to find standards.';
  }
  const status =
    message ??
    (isSearching
      ? results.length >= MAX_RESULTS
        ? `First ${MAX_RESULTS} results. Search to narrow the list.`
        : `${results.length} result${results.length === 1 ? '' : 's'}`
      : '');

  return (
    <div className={styles.menu} onKeyDown={closeOnEscape}>
      <div className={styles.searchRow}>
        <MuiSimpleDropdown
          name={`${dropdownName}-framework`}
          labelText="Framework"
          isLabelVisible={false}
          size="xs"
          color="gray"
          dropdownTextThickness="thin"
          className={styles.frameworkSelect}
          items={[
            {value: ALL_FRAMEWORKS, text: 'All frameworks'},
            ...(frameworks ?? []).map(f => ({
              value: f.shortcode,
              text: f.name,
            })),
          ]}
          selectedValue={framework}
          onChange={e => setFramework(e.target.value)}
          disabled={disabled}
        />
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
