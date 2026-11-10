// The head of the Actor Editor (`layout/PageHeading`), with the actor picker
// and Rename and Delete.

import {requestFileAct} from '../../files/fileActs';
import {PageHeading} from '../../layout/PageHeading';
import {requestActorDelete} from '../actorDelete';

import {ActorSwitcher} from './ActorSwitcher';

export interface ActorHeadingProps {
  fileId: string;
  /** What the actor is called, as its definition says. */
  name: string;
  /** Its module path (`actors/player`), which Delete asks after. */
  modulePath: string;
  isReadOnly: boolean;
}

export const ActorHeading = ({
  fileId,
  name,
  modulePath,
  isReadOnly,
}: ActorHeadingProps) => (
  <PageHeading
    name={name}
    picker={onClose => (
      <ActorSwitcher
        currentId={fileId}
        onClose={onClose}
        isReadOnly={isReadOnly}
      />
    )}
    actionsLabel="Actor actions"
    actions={[
      {
        label: 'Rename',
        onClick: () => void requestFileAct({act: 'rename', fileId}),
      },
      // The file menus ask first, saying where it is used.
      {label: 'Delete', onClick: () => void requestActorDelete(modulePath)},
    ]}
    isReadOnly={isReadOnly}
  />
);
