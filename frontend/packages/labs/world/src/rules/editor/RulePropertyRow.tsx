// One of a rule's properties in the Rule Editor's side panel: where it
// starts, with an edit and a delete beside it (specs/RULE_EDITOR_PLAN.md, step 2).
//
// Said in place, as an actor's own property is (`SelfProperty`), and in the
// same form (`PropertyForm`): a name, a kind, and here whether only the rule
// sets it. A rename rewrites every block that reads or sets the property, in
// every file; a delete first says which files' code uses it.

import {Button, IconButton, Tooltip, Typography} from '@mui/material';
import {useEffect, useRef, useState, type ChangeEvent} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import type {MultiFileSource} from '@code-dot-org/core/api';

import {PropertyForm} from '../../actors/editor/SelfProperty';
import {ValueField} from '../../actors/editor/ValueField';
import {fileLabel} from '../../files/fileLabel';
import type {RuleData, RuleProperty} from '../ruleData';
import {
  defaultText,
  deletePropertyInProject,
  memberUses,
  PROPERTY_TYPES,
  propertyKey,
  propertyProblem,
  renameProperty,
  setPropertyDefault,
  setPropertyReadOnly,
  setPropertyType,
  takesDefault,
  type Owner,
} from '../ruleEdits';

import styles from './ruleEditor.module.css';

export interface RulePropertyRowProps {
  property: RuleProperty;
  owner: Owner;
  data: RuleData;
  fileId: string;
  source: MultiFileSource;
  /** A change to this rule's file alone. */
  onEdit: (data: RuleData) => void;
  /** A change to the whole project: a rename reaches other files. */
  onProject: (source: MultiFileSource) => void;
  isReadOnly: boolean;
  pictures?: readonly string[];
}

/** What the crossed-out eye says, and the Edit form's checkbox. */
const ONLY_RULE = 'Only this rule sets it';

const capitalize = (text: string) =>
  text ? text[0].toUpperCase() + text.slice(1) : text;

export const RulePropertyRow = ({
  property,
  owner,
  data,
  fileId,
  source,
  onEdit,
  onProject,
  isReadOnly,
  pictures,
}: RulePropertyRowProps) => {
  const [mode, setMode] = useState<'show' | 'edit' | 'delete'>('show');
  const [onlyRule, setOnlyRule] = useState(property.access === 'readonly');
  const id = `rule-${owner ?? 'own'}-${property.name}`;
  // Each mode draws the row anew, so focus is put where it belongs after:
  // into the name, on Cancel, or back on the button that was pressed.
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<string>();
  useEffect(() => {
    if (focus) {
      root.current?.querySelector<HTMLElement>(focus)?.focus();
      setFocus(undefined);
    }
  }, [focus]);
  const back = (from: 'edit' | 'delete') => {
    setMode('show');
    setFocus(`[data-act="${from}"]`);
  };

  if (mode === 'edit') {
    const update = (name: string, type: string) => {
      let next =
        type === property.type
          ? data
          : setPropertyType(data, owner, property.name, type);
      if (onlyRule !== (property.access === 'readonly')) {
        next = setPropertyReadOnly(next, owner, property.name, onlyRule);
      }
      setMode('show');
      if (name === property.name) {
        if (next !== data) {
          onEdit(next);
        }
        setFocus('[data-act="edit"]');
        return;
      }
      const own = source.files[fileId];
      const held: MultiFileSource =
        next === data
          ? source
          : {
              ...source,
              files: {
                ...source.files,
                [fileId]: {...own, contents: JSON.stringify(next, null, 2)},
              },
            };
      onProject(renameProperty(held, fileId, owner, property.name, name));
    };
    return (
      <div ref={root}>
        <PropertyForm
          name={id}
          label={`Edit ${property.name}`}
          initialName={property.name}
          initialType={property.type}
          kinds={PROPERTY_TYPES}
          submit="Update"
          problem={name =>
            name.trim() === property.name
              ? undefined
              : propertyProblem(data, name, property.name)
          }
          extra={
            <Checkbox
              name={`${id}-readonly`}
              label={ONLY_RULE}
              size="s"
              checked={onlyRule}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setOnlyRule(event.target.checked)
              }
            />
          }
          onSubmit={update}
          onCancel={() => back('edit')}
        />
      </div>
    );
  }

  if (mode === 'delete') {
    const uses = memberUses(
      source,
      fileId,
      data.name,
      propertyKey(property.name),
    ).map(file => fileLabel(source.files[file]));
    return (
      <div
        ref={root}
        className={styles.add}
        role="group"
        aria-label={`Delete ${property.name}`}
      >
        <Typography variant="body3" component="p" className={styles.note}>
          {uses.length
            ? `Delete ${property.name}? The code in ${uses.join(', ')} uses it, and will stop working where it does.`
            : `Delete ${property.name}? No other file uses it.`}
        </Typography>
        <div className={styles.acts}>
          <Button
            variant="outlined"
            color="secondary"
            size="small"
            onClick={() => {
              setMode('show');
              // Through the project: a placement may override it.
              onProject(
                deletePropertyInProject(source, fileId, owner, property.name),
              );
            }}
          >
            Delete
          </Button>
          <Button
            variant="text"
            size="small"
            data-cancel
            onClick={() => back('delete')}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  const onlyRuleSets = property.access === 'readonly';
  return (
    <div ref={root} className={styles.property}>
      <div className={styles.propertyValue}>
        {takesDefault(property.type) ? (
          <ValueField
            name={id}
            label={capitalize(property.name)}
            type={property.type}
            value={defaultText(property)}
            isReadOnly={isReadOnly}
            pictures={pictures}
            onValue={text =>
              onEdit(setPropertyDefault(data, owner, property.name, text))
            }
          />
        ) : (
          <Typography variant="body3" component="p">
            {capitalize(property.name)}, starts empty
          </Typography>
        )}
        {onlyRuleSets && (
          // Said, not pressed: Edit is where it changes.
          <Tooltip title={ONLY_RULE}>
            <span role="img" aria-label={ONLY_RULE} className={styles.onlyRule}>
              <FontAwesomeV6Icon iconName="eye-slash" iconStyle="solid" />
            </span>
          </Tooltip>
        )}
      </div>
      {!isReadOnly && (
        <div className={styles.propertyActs}>
          <Tooltip title="Edit">
            <IconButton
              size="small"
              aria-label={`Edit ${property.name}`}
              data-act="edit"
              onClick={() => {
                setOnlyRule(onlyRuleSets);
                setMode('edit');
                setFocus('input');
              }}
            >
              <FontAwesomeV6Icon iconName="pen" iconStyle="solid" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton
              size="small"
              aria-label={`Delete ${property.name}`}
              data-act="delete"
              onClick={() => {
                setMode('delete');
                setFocus('[data-cancel]');
              }}
            >
              <FontAwesomeV6Icon iconName="trash" iconStyle="solid" />
            </IconButton>
          </Tooltip>
        </div>
      )}
    </div>
  );
};
