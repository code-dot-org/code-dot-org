// What changed between two readings of the quests, in words, for a screen
// reader (specs/QUESTS_PLAN.md, "Accessibility").

import type {QuestState} from './record';

export function saidOf(
  before: readonly QuestState[],
  after: readonly QuestState[],
): string[] {
  const was = new Map(before.map(state => [state.quest.id, state]));
  return after.flatMap(now => {
    const then = was.get(now.quest.id);
    if (!then || then === now) {
      return [];
    }
    const {title, steps} = now.quest;
    const unlockedNow =
      now.status === 'unlocked' &&
      (then.status === 'locked' || then.status === 'hidden');
    if (unlockedNow) {
      return [`New quest: ${title}.`];
    }
    if (now.status === 'complete' && then.status === 'unlocked') {
      return [`Quest complete: ${title}. Your reward is waiting in Quests.`];
    }
    if (now.status !== 'unlocked' || !now.active) {
      return [];
    }
    if (now.ticked > then.ticked) {
      return [`Done: ${steps[now.ticked - 1].says}`];
    }
    if (now.ticked < then.ticked) {
      return [`No longer done: ${steps[now.ticked].says}`];
    }
    return [];
  });
}
