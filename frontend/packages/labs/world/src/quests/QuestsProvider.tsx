// Holds a learner's quests while a level that has them is open: reads the
// game on each edit and each change in what has run, and keeps the record.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {useMaybeLevelProperties} from '@code-dot-org/lab/contexts';

import {setWithheldEffects} from '../blockly/domainBlocks';
import {useWorldSources} from '../files/useWorldSources';
import {showsQuests, type WorldLevelProperties} from '../levelData';
import {projectFiles} from '../runtime/projectFiles';
import {useMaybeWorldRuntime} from '../runtime/WorldRuntimeContext';

import {
  questPaying,
  QUESTS,
  EFFECTS_PAID,
  questPayingEffect,
} from './catalogue';
import {readGame, type Game} from './game';
import styles from './quests.module.css';
import {QUESTS_TAB, QuestsContext, type QuestsValue} from './questsContext';
import {loadQuests, saveQuests} from './questStore';
import {
  accepted,
  activated,
  advance,
  opened,
  questStates,
  type QuestState,
} from './record';
import {saidOf} from './said';

const NO_GAME: Game = {kinds: [], blocks: []};
const NO_RUNS: never[] = [];

const Held = ({children}: {children: ReactNode}) => {
  const {currentSources} = useWorldSources();
  const runs = useMaybeWorldRuntime()?.runs ?? NO_RUNS;
  const [record, setRecord] = useState(loadQuests);
  const [requestedTab, setRequestedTab] = useState<{id: string}>();
  const [said, setSaid] = useState('');

  const source = currentSources.source;
  const lastGame = useRef(NO_GAME);
  const game = useMemo(() => {
    try {
      lastGame.current = readGame(projectFiles(source));
    } catch {
      // A file half-written is read as the game was before it.
    }
    return lastGame.current;
  }, [source]);

  useEffect(() => {
    setRecord(held => advance(held, QUESTS, game, runs, Date.now()));
  }, [game, runs]);
  useEffect(() => saveQuests(record), [record]);

  const states = useMemo(
    () => questStates(record, QUESTS, game, runs),
    [record, game, runs],
  );
  const before = useRef<readonly QuestState[]>(states);
  useEffect(() => {
    const news = saidOf(before.current, states);
    before.current = states;
    if (news.length) {
      setSaid(news.join(' '));
    }
  }, [states]);

  const open = useCallback(() => setRequestedTab({id: QUESTS_TAB}), []);
  const seen = useCallback(
    () =>
      setRecord(held =>
        opened(
          held,
          Object.keys(held.unlocked).filter(id => !held.opened.includes(id)),
        ),
      ),
    [],
  );
  const activate = useCallback(
    (id: string | undefined) => setRecord(held => activated(held, id)),
    [],
  );
  const accept = useCallback(
    (id: string) => setRecord(held => accepted(held, id)),
    [],
  );

  const paidOut = record.accepted;
  const holdsActor = useCallback(
    (id: string) => {
      const quest = questPaying(id);
      return !quest || paidOut.includes(quest.id);
    },
    [paidOut],
  );
  const holdsEffect = useCallback(
    (id: string) => {
      const quest = questPayingEffect(id);
      return !quest || paidOut.includes(quest.id);
    },
    [paidOut],
  );
  // The `play … on …` block's list is a dropdown's, read outside React.
  useEffect(() => {
    setWithheldEffects(new Set(EFFECTS_PAID.filter(id => !holdsEffect(id))));
    return () => setWithheldEffects(new Set());
  }, [holdsEffect]);

  const value = useMemo<QuestsValue>(() => {
    const fresh = states.filter(state => state.isNew).length;
    const waiting = states.filter(state => state.status === 'complete').length;
    const badge = [
      waiting ? `${waiting} ${waiting === 1 ? 'reward' : 'rewards'}` : '',
      fresh ? `${fresh} new` : '',
    ]
      .filter(Boolean)
      .join(', ');
    return {
      states: states.filter(state => state.status !== 'hidden'),
      active: states.find(state => state.active),
      ...(badge ? {badge} : {}),
      holdsActor,
      holdsEffect,
      requestedTab,
      open,
      seen,
      activate,
      accept,
    };
  }, [
    states,
    holdsActor,
    holdsEffect,
    requestedTab,
    open,
    seen,
    activate,
    accept,
  ]);

  return (
    <QuestsContext.Provider value={value}>
      {children}
      <div className={styles.visuallyHidden} role="status" aria-live="polite">
        {said}
      </div>
    </QuestsContext.Provider>
  );
};

export const QuestsProvider = ({children}: {children: ReactNode}) =>
  showsQuests(useMaybeLevelProperties<WorldLevelProperties>()) ? (
    <Held>{children}</Held>
  ) : (
    <>{children}</>
  );
