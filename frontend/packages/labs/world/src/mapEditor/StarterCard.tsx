// A starter level's card for the actor in hand: what it looks like and what
// it can do (specs/STARTER_MODE_PLAN.md). In place of the Actor Editor.
//
// Under Can, only what the actor has, each with a way to take it back. What
// it could be given is behind Add, where each has a picture and a line
// about it (`StarterVerbDialog`).

import {Button, IconButton, Tooltip, Typography} from '@mui/material';
import {useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './mapEditor.module.css';
import {StarterVerbDialog} from './StarterVerbDialog';
import type {StarterVerb} from './starterVerbs';

export interface StarterCardProps {
  /** What the actor is called. */
  name: string;
  picture?: string;
  /** The verbs it has and could be given; none on a level with no Can list. */
  verbs: readonly StarterVerb[];
  /** Give the actor a verb, told `answer` where the verb asks. */
  onGive: (id: string, answer?: string) => void;
  onTake: (id: string) => void;
  /** Choose what it looks like. Absent leaves the way to out. */
  onPicture?: () => void;
  isReadOnly: boolean;
}

export const StarterCard = ({
  name,
  picture,
  verbs,
  onGive,
  onTake,
  onPicture,
  isReadOnly,
}: StarterCardProps) => {
  const [adding, setAdding] = useState(false);
  const held = verbs.filter(verb => verb.has);
  const offered = verbs.filter(verb => !verb.has);
  return (
    <section className={styles.starterCard} aria-label={name}>
      <div className={styles.starterCardHead}>
        <span className={styles.starterCardPicture}>
          {picture && <img src={picture} alt="" />}
        </span>
        <Typography variant="subtitle2" component="h2">
          {name}
        </Typography>
      </div>
      {onPicture && !isReadOnly && (
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          fullWidth
          aria-haspopup="dialog"
          startIcon={<FontAwesomeV6Icon iconName="image" iconStyle="solid" />}
          onClick={onPicture}
        >
          Change picture
        </Button>
      )}
      {verbs.length > 0 && (
        <>
          <Typography variant="overline1" component="h3">
            Can
          </Typography>
          {held.length > 0 ? (
            <ul
              className={styles.starterVerbs}
              aria-label={`What ${name} can do`}
            >
              {held.map(verb => (
                <li key={verb.id} className={styles.starterVerb}>
                  <Typography variant="body3" component="span">
                    {verb.sentence}
                  </Typography>
                  {!isReadOnly && (
                    <Tooltip title="Take away">
                      <IconButton
                        size="small"
                        aria-label={`Take away ${verb.sentence}`}
                        onClick={() => onTake(verb.id)}
                      >
                        <FontAwesomeV6Icon iconName="xmark" iconStyle="solid" />
                      </IconButton>
                    </Tooltip>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Typography variant="body3" component="p" className={styles.note}>
              Nothing yet.
            </Typography>
          )}
          {!isReadOnly && offered.length > 0 && (
            <Button
              variant="outlined"
              color="secondary"
              size="small"
              fullWidth
              aria-haspopup="dialog"
              startIcon={
                <FontAwesomeV6Icon iconName="plus" iconStyle="solid" />
              }
              onClick={() => setAdding(true)}
            >
              Add
            </Button>
          )}
        </>
      )}
      {adding && (
        <StarterVerbDialog
          name={name}
          verbs={offered}
          onGive={(id, answer) => {
            setAdding(false);
            onGive(id, answer);
          }}
          onCancel={() => setAdding(false)}
        />
      )}
    </section>
  );
};
