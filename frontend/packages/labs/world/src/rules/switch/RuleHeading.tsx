// The head of the Rule Editor (`layout/PageHeading`), with the rule picker
// and Rename, Clone and Delete. Delete is refused for a rule another rule
// needs (`rules/deleteGuard`).

import {requestFileAct} from '../../files/fileActs';
import {PageHeading} from '../../layout/PageHeading';

import {RuleSwitcher} from './RuleSwitcher';

export interface RuleHeadingProps {
  fileId: string;
  /** What the rule is called, as its definition says. */
  name: string;
  isReadOnly: boolean;
}

export const RuleHeading = ({fileId, name, isReadOnly}: RuleHeadingProps) => (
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
