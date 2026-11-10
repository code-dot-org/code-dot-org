// The rules of a project, to move between: what the Rules mode's header name
// opens, and what the mode opens on when no rule has been yet
// (specs/SHELL_PLAN.md, "Modes").
//
// A rule written in another language (`.js`) is not listed: it has no Rule
// Editor to be a page of.

import {useMemo, useState} from 'react';

import {activateFile} from '@code-dot-org/codebridge';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {purposeHere} from '../../actors/PurposeFilter';
import {requestFileAct} from '../../files/fileActs';
import {Switcher} from '../../layout/Switcher';
import {refreshFor} from '../../library/refreshRegistries';
import {ImportRuleDialog} from '../ImportRuleDialog';
import {importStockRule} from '../importStockRule';
import {heldRules} from '../removeRule';

export interface RuleSwitcherProps {
  /** The rule's file open now, if one is. */
  currentId?: string;
  onClose: () => void;
  isReadOnly: boolean;
}

export const RuleSwitcher = ({
  currentId,
  onClose,
  isReadOnly,
}: RuleSwitcherProps) => {
  const {currentSources, updateSources} = useSources<MultiFileSource>();
  const source = currentSources.source;
  const [shelf, setShelf] = useState(false);
  const items = useMemo(
    () =>
      heldRules(source)
        .filter(rule => rule.fileName.endsWith('.rule'))
        .map(rule => ({fileId: rule.fileId, name: rule.name}))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [source],
  );

  if (shelf) {
    return (
      <ImportRuleDialog
        purpose={purposeHere(source)}
        onImport={rule => {
          const {source: next, path} = importStockRule(source, rule);
          updateSources({...currentSources, source: next});
          refreshFor(next);
          onClose();
          void requestFileAct({act: 'open', path: `${path}.rule`});
        }}
        onCancel={onClose}
      />
    );
  }

  return (
    <Switcher
      title="Rules"
      sections={[
        {
          title: 'Rules',
          icon: 'scroll',
          items,
          list: true,
          adds: [
            {
              label: 'New rule',
              onAdd: () => {
                onClose();
                void requestFileAct({act: 'make', folder: 'rules'});
              },
            },
            {
              label: 'Add from the library',
              icon: 'book',
              onAdd: () => setShelf(true),
            },
          ],
        },
      ]}
      currentId={currentId}
      onOpen={fileId => {
        onClose();
        updateSources({
          ...currentSources,
          source: activateFile(source, fileId),
        });
      }}
      onClose={onClose}
      isReadOnly={isReadOnly}
    />
  );
};
