// Who can do what a kind is waiting for (specs/EXPECTS_PLAN.md): "Before
// you can fully use Pad, it needs to know what can interact with it. Which
// actor can use teleport pads?" Pick one of the other actors and it is
// given that, or make a new one, or leave it for now.

import {Button, Typography} from '@mui/material';
import {useState} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';

import {DEFAULT_BACKDROP_COLOR} from '../engine';

import styles from './sceneEditor.module.css';

export interface ExpectsDialogProps {
  /** The kind that waits: "Pad". */
  kindName: string;
  /** What another must be able to do, as its trait is named. */
  expectsName: string;
  /** The game's other actors, any of which could be given it. */
  actors: ReadonlyArray<{path: string; name: string; picture?: string}>;
  onGive: (path: string) => void;
  /** Stock actors that can already, each added at a press: a Ladder. */
  stock?: ReadonlyArray<{id: string; name: string; picture?: string}>;
  onStock?: (id: string) => void;
  /** Make a new actor, and give it this once it is made. */
  onNew?: () => void;
  onClose: () => void;
}

/** "Uses Teleport Pads" as the end of a question: "use teleport pads". */
export const asAbility = (traitName: string): string =>
  traitName
    .toLowerCase()
    .replace(/^uses\b/, 'use')
    .replace(/^collects\b/, 'collect')
    .replace(/^climbs\b/, 'climb')
    .replace(/^carries\b/, 'carry')
    .replace(/^stomps\b/, 'stomp')
    .replace(/^deals\b/, 'deal')
    .replace(/^is\b/, 'be')
    .replace(/^can be\b/, 'be');

export const ExpectsDialog = ({
  kindName,
  expectsName,
  actors,
  stock = [],
  onStock,
  onGive,
  onNew,
  onClose,
}: ExpectsDialogProps) => {
  const [chosen, setChosen] = useState<string | null>(null);
  const can = asAbility(expectsName);
  const offers = !!onStock && stock.length > 0;
  return (
    <Dialog
      role="dialog"
      title={`What can ${can}?`}
      description={`Before you can fully use ${kindName}, it needs to know what can interact with it. Which actor can ${can}?`}
      onClose={onClose}
      closeLabel="Close"
      primaryButtonProps={{
        children: 'Give it that',
        disabled: !chosen,
        onClick: () => chosen && onGive(chosen),
      }}
      secondaryButtonProps={{children: 'Not now', onClick: onClose}}
      customContent={
        <div className={styles.expects}>
          {actors.length || offers ? (
            <ul
              className={styles.expectsActors}
              aria-label={`Actors that could ${can}`}
            >
              {offers &&
                stock.map(actor => (
                  <li key={actor.id}>
                    <button
                      type="button"
                      className={styles.expectsActor}
                      onClick={() => onStock?.(actor.id)}
                    >
                      <span
                        className={styles.expectsThumb}
                        style={{background: DEFAULT_BACKDROP_COLOR}}
                      >
                        {actor.picture && <img src={actor.picture} alt="" />}
                      </span>
                      Add a {actor.name}
                    </button>
                  </li>
                ))}
              {actors.map(actor => (
                <li key={actor.path}>
                  <button
                    type="button"
                    className={
                      actor.path === chosen
                        ? `${styles.expectsActor} ${styles.expectsActorPicked}`
                        : styles.expectsActor
                    }
                    aria-pressed={actor.path === chosen}
                    onClick={() => setChosen(actor.path)}
                    onDoubleClick={() => onGive(actor.path)}
                  >
                    <span
                      className={styles.expectsThumb}
                      style={{background: DEFAULT_BACKDROP_COLOR}}
                    >
                      {actor.picture && <img src={actor.picture} alt="" />}
                    </span>
                    {actor.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Typography variant="body2" component="p">
              There is no other actor yet.
            </Typography>
          )}
          {onNew && (
            <Button variant="text" size="small" onClick={onNew}>
              Make a new actor that can {can}
            </Button>
          )}
        </div>
      }
    />
  );
};
