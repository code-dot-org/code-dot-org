// How an animation is played from code and heard to end, said under the
// animation it is for (specs/ANIMATION_EDITOR_PLAN.md, step 8).
//
// An animation is made here and played from code, and nothing here said
// how. The blocks are written as their words, with this animation's name
// in place: the lab's inline block pictures measure their labels wrongly in
// this pane, and overlap.

import {Typography} from '@mui/material';

import styles from './actorEditor.module.css';

export interface AnimationBlocksProps {
  /** The animation's name. */
  name: string;
  /** Whether it loops, and so never ends. */
  loop: boolean;
}

export const AnimationBlocks = ({name, loop}: AnimationBlocksProps) => (
  <section className={styles.animationBlocks} aria-label={`${name} in code`}>
    <Typography variant="body3" component="p" className={styles.note}>
      To play {name} from code, use this block:
    </Typography>
    <code className={styles.blockWords}>
      play animation ⟨{name}⟩ on ⟨this actor⟩
    </code>
    {!loop && (
      <>
        <Typography variant="body3" component="p" className={styles.note}>
          To do something when it ends, use this one. Its event value is the
          name of the animation that ended:
        </Typography>
        <code className={styles.blockWords}>
          when ⟨this actor⟩ animation ends
        </code>
      </>
    )}
  </section>
);

export default AnimationBlocks;
