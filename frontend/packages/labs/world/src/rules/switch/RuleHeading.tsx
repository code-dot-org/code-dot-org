// The head of the Rule Editor (`layout/PageHeading`), with the rule picker
// and Rename, Clone and Delete. Delete is refused for a rule another rule
// needs (`rules/deleteGuard`).

import {createContext, useContext} from 'react';

import {requestFileAct} from '../../files/fileActs';
import {PageHeading} from '../../layout/PageHeading';

import {RuleSwitcher} from './RuleSwitcher';

export interface RuleHeadingProps {
  fileId: string;
  /** What the rule is called, as its definition says. */
  name: string;
  isReadOnly: boolean;
}

/**
 * Whether the heading is drawn. "How does it work?" shows a rule where
 * switching mode or rule would leave the page under it (`HowItWorksDialog`).
 */
export const RuleHeadingShown = createContext(true);

/**
 * Open another rule, or a trait of it, by the rule's module path. Absent, the
 * editor opens that rule's file; "How does it work?" shows it in place.
 */
export const RuleTraitOpener = createContext<
  ((rulePath: string, trait?: string) => void) | null
>(null);

export const RuleHeading = ({fileId, name, isReadOnly}: RuleHeadingProps) =>
  useContext(RuleHeadingShown) && (
    <PageHeading
      name={name}
      picker={onClose => (
        <RuleSwitcher
          currentId={fileId}
          onClose={onClose}
          isReadOnly={isReadOnly}
        />
      )}
      actionsLabel="Rule actions"
      actions={[
        {
          label: 'Rename',
          onClick: () => void requestFileAct({act: 'rename', fileId}),
        },
        {
          label: 'Clone',
          onClick: () => void requestFileAct({act: 'clone', fileId}),
        },
        {
          label: 'Delete',
          onClick: () => void requestFileAct({act: 'delete', fileId}),
        },
      ]}
      isReadOnly={isReadOnly}
    />
  );
