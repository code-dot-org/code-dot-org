// "Your game has new blocks!": what an ability just put in the drawers, each
// drawn as it looks there (specs/NEW_BLOCKS.md).

import {Button, Typography} from '@mui/material';
import {useMemo, useState} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import {MuiCustomDialog as CustomDialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {MemberPicture} from '../actors/editor/MemberPicture';

import {type OfferedBlock} from './newBlocks';
import styles from './newBlocks.module.css';

export interface NewBlocksDialogProps {
  blocks: readonly OfferedBlock[];
  /** The definitions the pictures are drawn from. */
  definitions: Parameters<typeof MemberPicture>[0]['palette']['blocks'];
  /** Close, and whether to keep announcing new blocks. */
  onClose: (keepShowing: boolean) => void;
  /** Close, and open the drawer, pointing at the block. */
  onShow: (drawer: string, type: string, keepShowing: boolean) => void;
}

const listed = (names: readonly string[]): string =>
  names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export const NewBlocksDialog = ({
  blocks,
  definitions,
  onClose,
  onShow,
}: NewBlocksDialogProps) => {
  const [quiet, setQuiet] = useState(false);
  const palette = useMemo(() => ({blocks: definitions}), [definitions]);
  const drawers = useMemo(() => {
    const by = new Map<string, {icon: string; blocks: OfferedBlock[]}>();
    for (const block of blocks) {
      const held = by.get(block.drawer) ?? {icon: block.icon, blocks: []};
      held.blocks.push(block);
      by.set(block.drawer, held);
    }
    return [...by];
  }, [blocks]);
  const rules = [
    ...new Set(blocks.flatMap(block => (block.rule ? [block.rule] : []))),
  ];
  let order = 0;
  return (
    <CustomDialog
      className={styles.dialog}
      onClose={() => onClose(!quiet)}
      closeLabel="Close"
      aria-labelledby="new-blocks-heading"
    >
      <div className={styles.layout}>
        <header className={styles.header}>
          <Typography
            id="new-blocks-heading"
            variant="h4"
            component="h2"
            tabIndex={-1}
          >
            <FontAwesomeV6Icon iconName="sparkles" iconStyle="solid" /> Your
            game has new blocks!
          </Typography>
          <Typography variant="body2" component="p">
            {blocks.length === 1 ? 'It came' : `These ${blocks.length} came`}
            {rules.length ? ` with ${listed(rules)}` : ''}. You will find
            {blocks.length === 1 ? ' it' : ' them'} in the toolbox.
          </Typography>
        </header>
        <div className={styles.body}>
          {drawers.map(([drawer, {icon, blocks: held}]) => (
            <section
              key={drawer}
              className={styles.drawer}
              aria-labelledby={`new-blocks-${drawer}`}
            >
              <div className={styles.drawerHead}>
                <Typography
                  id={`new-blocks-${drawer}`}
                  variant="h5"
                  component="h3"
                >
                  <FontAwesomeV6Icon iconName={icon} iconStyle="solid" /> In{' '}
                  {drawer}
                </Typography>
                <Button
                  variant="text"
                  size="small"
                  aria-label={`Show me ${drawer}`}
                  onClick={() => onShow(drawer, held[0].type, !quiet)}
                >
                  Show me
                </Button>
              </div>
              <ul className={styles.blocks}>
                {held.map(block => (
                  <li
                    key={block.type}
                    className={styles.block}
                    // The sheen passes over each in turn.
                    style={{animationDelay: `${0.25 * order++}s`}}
                  >
                    <span className={styles.picture}>
                      <MemberPicture
                        palette={palette}
                        type={block.type}
                        inputs={block.inputs}
                      />
                    </span>
                    {block.description && (
                      <Typography variant="body3" component="p">
                        {block.description}
                      </Typography>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <footer className={styles.footer}>
          <Checkbox
            name="new-blocks-quiet"
            label="Don't show new blocks again"
            size="s"
            checked={quiet}
            onChange={event => setQuiet(event.target.checked)}
          />
          <Button variant="contained" onClick={() => onClose(!quiet)}>
            Got it
          </Button>
        </footer>
      </div>
    </CustomDialog>
  );
};
