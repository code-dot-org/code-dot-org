// The Quests tab: rewards waiting, then the quests unlocked with the newest
// first, then the locked, then the completed (specs/QUESTS_PLAN.md).

import {Button} from '@mui/material';
import classNames from 'classnames';
import {useId, useState} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './quests.module.css';
import {useQuests} from './questsContext';
import {QuestSteps} from './QuestSteps';
import type {QuestState} from './record';
import {rewardPictures, rewardWords} from './rewardWords';

const when = (at: number | undefined): string =>
  at === undefined
    ? ''
    : new Date(at).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

const Reward = ({state}: {state: QuestState}) => {
  const words = rewardWords(state.quest.reward);
  // Decoration: the words beside them name each one.
  const pictures = rewardPictures(state.quest.reward);
  return words ? (
    <div className={styles.reward}>
      <p className={styles.says}>
        <FontAwesomeV6Icon iconName="gift" iconStyle="solid" /> Reward: {words}
      </p>
      {pictures.length > 0 && (
        <div className={styles.rewardPictures} aria-hidden="true">
          {pictures.map(picture => (
            <span
              key={picture.name}
              className={styles.rewardPicture}
              title={picture.name}
            >
              {picture.cell ? (
                <span
                  style={{
                    width: picture.cell.width,
                    height: picture.cell.height,
                    backgroundImage: `url(${picture.url})`,
                    backgroundPosition: `-${picture.cell.inset}px -${picture.cell.inset}px`,
                  }}
                />
              ) : (
                <img src={picture.url} alt="" />
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  ) : null;
};

const Past = ({state}: {state: QuestState}) => {
  const [open, setOpen] = useState(false);
  const body = useId();
  return (
    <li>
      <button
        type="button"
        className={styles.disclosure}
        aria-expanded={open}
        aria-controls={body}
        onClick={() => setOpen(!open)}
      >
        <FontAwesomeV6Icon
          iconName={open ? 'chevron-down' : 'chevron-right'}
          iconStyle="solid"
        />
        <span className={styles.disclosureTitle}>{state.quest.title}</span>
        <span className={styles.disclosureWhen}>{when(state.completedAt)}</span>
      </button>
      {open && (
        <div id={body} className={styles.pastBody}>
          <p className={styles.says}>{state.quest.says}</p>
          <QuestSteps state={state} />
          <Reward state={state} />
        </div>
      )}
    </li>
  );
};

export const QuestsPanel = () => {
  const quests = useQuests();
  const [paid, setPaid] = useState<QuestState>();
  if (!quests) {
    return null;
  }
  const {states, activate, accept} = quests;
  const waiting = states.filter(state => state.status === 'complete');
  const unlocked = states
    .filter(state => state.status === 'unlocked')
    .sort((a, b) => (b.unlockedAt ?? 0) - (a.unlockedAt ?? 0));
  const locked = states.filter(state => state.status === 'locked');
  const past = states
    .filter(state => state.status === 'accepted')
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));

  return (
    <div className={styles.panel}>
      {states.length === 0 && <p className={styles.empty}>No quests yet.</p>}
      {(waiting.length > 0 || unlocked.length > 0) && (
        <ul className={styles.list} aria-label="Quests to do">
          {waiting.map(state => (
            <li
              key={state.quest.id}
              className={classNames(styles.card, styles.cardDone)}
            >
              <div className={styles.head}>
                <h3 className={styles.title}>{state.quest.title}</h3>
                <span>Complete</span>
              </div>
              <QuestSteps state={state} />
              <Reward state={state} />
              <div className={styles.actions}>
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => {
                    accept(state.quest.id);
                    setPaid(state);
                  }}
                >
                  Accept reward
                </Button>
              </div>
            </li>
          ))}
          {unlocked.map(state => (
            <li
              key={state.quest.id}
              className={classNames(
                styles.card,
                state.active && styles.cardActive,
              )}
            >
              <div className={styles.head}>
                <h3 className={styles.title}>{state.quest.title}</h3>
                {state.isNew && <span className={styles.tag}>New</span>}
                {state.active && <span>Active</span>}
              </div>
              <p className={styles.says}>{state.quest.says}</p>
              <QuestSteps state={state} />
              <Reward state={state} />
              <div className={styles.actions}>
                {state.active ? (
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => activate(undefined)}
                  >
                    Put down
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    size="small"
                    onClick={() => activate(state.quest.id)}
                  >
                    Accept
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {locked.length > 0 && (
        <ul className={styles.list} aria-label="Locked quests">
          {locked.map(state => (
            <li
              key={state.quest.id}
              className={classNames(styles.card, styles.cardLocked)}
            >
              <div className={styles.head}>
                <FontAwesomeV6Icon iconName="lock" iconStyle="solid" />
                <h3 className={styles.title}>{state.quest.title}</h3>
                <span>Locked</span>
              </div>
              <p className={styles.needs}>{state.quest.needs}</p>
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <div className={styles.past}>
          <h3 className={styles.pastHeading}>Completed</h3>
          <ul className={styles.list}>
            {past.map(state => (
              <Past key={state.quest.id} state={state} />
            ))}
          </ul>
        </div>
      )}
      {paid && (
        <Dialog
          role="dialog"
          title={`Quest complete: ${paid.quest.title}`}
          description={[
            rewardWords(paid.quest.reward) &&
              `You earned ${rewardWords(paid.quest.reward)}.`,
            paid.quest.rewardSays,
          ]
            .filter(Boolean)
            .join(' ')}
          onClose={() => setPaid(undefined)}
          closeLabel="Close"
          primaryButtonProps={{
            children: 'Got it',
            onClick: () => setPaid(undefined),
          }}
        />
      )}
    </div>
  );
};
