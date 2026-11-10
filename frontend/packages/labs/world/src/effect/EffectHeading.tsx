// The head of the Effect Editor (`layout/PageHeading`), with the effect
// picker and Rename, Clone and Delete.

import {requestFileAct} from '../files/fileActs';
import {PageHeading} from '../layout/PageHeading';

import {EffectSwitcher} from './EffectSwitcher';

export interface EffectHeadingProps {
  fileId: string;
  /** What the effect is called, as its document says. */
  name: string;
  isReadOnly: boolean;
}

export const EffectHeading = ({
  fileId,
  name,
  isReadOnly,
}: EffectHeadingProps) => (
  <PageHeading
    name={name}
    picker={onClose => (
      <EffectSwitcher
        currentId={fileId}
        onClose={onClose}
        isReadOnly={isReadOnly}
      />
    )}
    actionsLabel="Effect actions"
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
