// Whether the call about to be made is a block in the learner's own code.
// A rule's code and a learner's compile through the same generators, so the
// generator says which it is: a learner's file writes `mine()` before a call
// that is counted (`World.countRun`, specs/QUESTS_PLAN.md).

let next = false;

/** Say that the next counted call is a block of the learner's own. */
export const mine = (): void => {
  next = true;
};

/** Whether `mine` was said since the last asking. Asking forgets it. */
export const takeMine = (): boolean => {
  const was = next;
  next = false;
  return was;
};
