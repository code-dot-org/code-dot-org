// How an animation is played from code and heard to end, shown under the
// animation it is for (specs/ANIMATION_EDITOR_PLAN.md, step 8).

import {Typography} from '@mui/material';

import {BlockPreview, type PreviewBlock} from '../../progression/BlockPreview';

import styles from './actorEditor.module.css';

export interface AnimationBlocksProps {
  /** The animation's name. */
  name: string;
  /** Whether it loops, and so never ends. */
  loop: boolean;
}

/** A drawn block, named by its words for a screen reader. */
const Block = ({block, words}: {block: PreviewBlock; words: string}) => (
  <span role="img" aria-label={words} className={styles.animationBlock}>
    <BlockPreview block={block} />
  </span>
);

export const AnimationBlocks = ({name, loop}: AnimationBlocksProps) => (
  <section className={styles.animationBlocks} aria-label={`${name} in code`}>
    <Typography variant="body3" component="p" className={styles.note}>
      To play {name} from code, use this block:
    </Typography>
    <Block
      block={{type: 'world_play_animation', fields: {ANIMATION: name}}}
      words={`play animation ${name} on this actor`}
    />
    <Typography variant="body3" component="p" className={styles.note}>
      To stop it before it ends, use this one:
    </Typography>
    <Block
      block={{type: 'world_stop_animation', fields: {ANIMATION: name}}}
      words={`stop animation ${name} on this actor`}
    />
    <Typography variant="body3" component="p" className={styles.note}>
      To stop it and put back what it changed, use this one:
    </Typography>
    <Block
      block={{type: 'world_reset_animation', fields: {ANIMATION: name}}}
      words={`reset animation ${name} on this actor`}
    />
    {!loop && (
      <>
        <Typography variant="body3" component="p" className={styles.note}>
          To do something when it ends, use this one. Its event value is the
          name of the animation that ended:
        </Typography>
        <Block
          block={{type: 'world_on_Appearance_AnimationEndedEvent'}}
          words="when this actor's animation ends"
        />
      </>
    )}
  </section>
);

export default AnimationBlocks;
