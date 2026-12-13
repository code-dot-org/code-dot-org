import classNames from 'classnames';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './quests.module.css';
import type {QuestState} from './record';

/** A quest's steps: ticked while it is being done, plain points once it is. */
export const QuestSteps = ({state}: {state: QuestState}) =>
  state.status === 'unlocked' ? (
    <ol className={styles.steps}>
      {state.quest.steps.map((step, at) => {
        const done = at < state.ticked;
        return (
          <li
            key={step.says}
            className={classNames(styles.step, done && styles.stepDone)}
          >
            <span className={styles.stepMark} aria-hidden="true">
              <FontAwesomeV6Icon
                iconName={done ? 'circle-check' : 'circle'}
                iconStyle={done ? 'solid' : 'regular'}
              />
            </span>
            <span>
              <span className={styles.visuallyHidden}>
                {done ? 'Done: ' : 'To do: '}
              </span>
              {step.says}
            </span>
          </li>
        );
      })}
    </ol>
  ) : (
    <ul className={styles.plainSteps}>
      {state.quest.steps.map(step => (
        <li key={step.says}>{step.says}</li>
      ))}
    </ul>
  );
