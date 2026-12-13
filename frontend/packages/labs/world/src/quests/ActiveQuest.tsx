// The active quest, one line under the preview's header: its title, how far
// along it is and what comes next. Pressed, it lists the steps over the top
// of the game (specs/QUESTS_PLAN.md, "The active quest").

import {Button} from '@mui/material';
import classNames from 'classnames';
import {useId, useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './quests.module.css';
import {useQuests} from './questsContext';
import {QuestSteps} from './QuestSteps';

export const ActiveQuest = () => {
  const quests = useQuests();
  const [open, setOpen] = useState(false);
  const steps = useId();
  const state = quests?.active;
  if (!quests || !state) {
    return null;
  }
  const {quest, ticked} = state;
  if (state.status === 'complete') {
    return (
      <div className={styles.strip}>
        <button
          type="button"
          className={classNames(styles.stripBar, styles.stripDone)}
          onClick={quests.open}
        >
          <FontAwesomeV6Icon iconName="gift" iconStyle="solid" />
          <span className={styles.stripTitle}>Quest complete</span>
          <span className={styles.stripNext}>
            {quest.title}: accept your reward
          </span>
        </button>
      </div>
    );
  }
  return (
    <div className={styles.strip}>
      <button
        type="button"
        className={styles.stripBar}
        aria-expanded={open}
        aria-controls={steps}
        onClick={() => setOpen(!open)}
      >
        <FontAwesomeV6Icon iconName="scroll" iconStyle="solid" />
        <span className={styles.stripTitle}>{quest.title}</span>
        <span className={styles.stripCount}>
          {ticked} of {quest.steps.length}
        </span>
        <span className={styles.stripNext}>{quest.steps[ticked]?.says}</span>
        <FontAwesomeV6Icon
          iconName={open ? 'chevron-up' : 'chevron-down'}
          iconStyle="solid"
        />
      </button>
      {open && (
        <div id={steps} className={styles.stripSteps}>
          <QuestSteps state={state} />
          <div>
            <Button variant="text" size="small" onClick={quests.open}>
              Open Quests
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
