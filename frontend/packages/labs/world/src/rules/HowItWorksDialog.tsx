// "How does it work?": a rule, read-only, open on the page an ability or a
// block comes from (specs/HOW_IT_WORKS.md). The dialog keeps its own trail, so
// the Rule Editor opens its pages here and not on the layout's breadcrumb.

import {Button, Typography} from '@mui/material';
import {useMemo, useState} from 'react';

import {MuiCustomDialog as CustomDialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {useWorldSources} from '../files/useWorldSources';
import type {ScriptStep} from '../layout/trail';
import {TrailContext, type TrailContextValue} from '../layout/TrailContext';
import {fileIdAt} from '../runtime/projectFiles';

import {RuleEditor} from './editor/RuleEditor';
import type {Explained} from './explain';
import styles from './howItWorks.module.css';
import {ruleDataOf} from './ruleEdits';
import {stockReferencedIn} from './ruleReference';
import {useStock} from './stock/useStock';
import {RuleHeadingShown, RuleTraitOpener} from './switch/RuleHeading';

/** One step out: a member to its trait, a trait to the rule. */
const outOf = (script: ScriptStep): ScriptStep | null =>
  'trait' in script && script.trait ? {kind: 'trait', id: script.trait} : null;

export const HowItWorksDialog = ({
  explained,
  onClose,
}: {
  explained: Explained;
  onClose: () => void;
}) => {
  const {currentSources} = useWorldSources();
  const source = currentSources.source;
  // Where it is: a link to another rule moves it there.
  const [at, setAt] = useState(explained);
  const fileId = fileIdAt(source, `${at.rulePath}.rule`);
  const contents = fileId ? (source.files[fileId]?.contents ?? '') : '';
  const loaded = useStock(stockReferencedIn([{contents}]));
  const [script, setScript] = useState<ScriptStep | null>(at.script);
  const trail = useMemo<TrailContextValue | null>(
    () =>
      fileId
        ? {
            trail: [{fileId}, ...(script ? [{fileId, script}] : [])],
            goTo: index => index === 0 && setScript(null),
            setScript: (_, next) => setScript(next),
          }
        : null,
    [fileId, script],
  );
  const name =
    (loaded ? ruleDataOf(contents)?.name : undefined) ??
    source.files[fileId ?? '']?.name?.replace(/\.rule$/, '');

  return (
    <CustomDialog
      className={styles.dialog}
      onClose={onClose}
      closeLabel="Close"
      aria-label="How it works"
    >
      <div className={styles.layout}>
        <header className={styles.header}>
          {script && (
            <Button
              variant="text"
              color="secondary"
              size="small"
              startIcon={
                <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
              }
              onClick={() => setScript(outOf(script))}
            >
              Back
            </Button>
          )}
          <FontAwesomeV6Icon iconName="book-open" iconStyle="solid" />
          <Typography variant="h6" component="h2">
            {name ? `How ${name} works` : 'How it works'}
          </Typography>
          <Typography variant="body2" component="p" className={styles.note}>
            You can look, but not change anything here.
          </Typography>
        </header>
        <div className={styles.body}>
          {fileId && trail && loaded ? (
            <TrailContext.Provider value={trail}>
              <RuleHeadingShown.Provider value={false}>
                <RuleTraitOpener.Provider
                  value={(rulePath, trait) => {
                    const page: ScriptStep | null = trait
                      ? {kind: 'trait', id: trait}
                      : null;
                    setAt({rulePath, script: page});
                    setScript(page);
                  }}
                >
                  <RuleEditor
                    key={fileId}
                    fileId={fileId}
                    initialContents={contents}
                    language="rule"
                    isReadOnly
                    onChange={() => {}}
                  />
                </RuleTraitOpener.Provider>
              </RuleHeadingShown.Provider>
            </TrailContext.Provider>
          ) : (
            <Typography variant="body2" component="p">
              {fileId ? `Loading ${name ?? 'the rule'}…` : 'Nothing to show.'}
            </Typography>
          )}
        </div>
      </div>
    </CustomDialog>
  );
};
